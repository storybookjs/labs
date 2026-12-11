import { randomUUID } from 'node:crypto';
import EventEmitter from 'node:events';
import type { IncomingMessage, Server as HttpServer, ServerResponse } from 'node:http';
import type { Duplex } from 'node:stream';

import { SERVER_CHANNEL_PATH, type Channel } from 'storybook/internal/channels';
import {
  loadMainConfig,
  normalizeStories,
  optionalEnvToBoolean,
  resolvePathInStorybookCache,
} from 'storybook/internal/common';

import {
  buildStaticStandalone,
  doTelemetry,
  experimental_loadStorybook,
  getBuilders,
  getServerChannel,
  internal_universalStatusStore,
  internal_universalTestProviderStore,
  registerIndexJsonRoute,
  type StoryIndexGenerator,
  useStatics,
  withTelemetry,
} from 'storybook/internal/core-server';
import { logger } from 'storybook/internal/node-logger';
import type { Builder, CoreConfig, Options, Presets } from 'storybook/internal/types';

import polka, { type Polka } from 'polka';
import { resolve } from 'pathe';
import type {
  ConfigEnv,
  HmrOptions,
  HttpServer as ViteHttpServer,
  PluginOption,
  UserConfig,
  ViteBuilder,
} from 'vite';

import { assertStorybookOutputDir, resolveAppBuildOutputDir } from './build-with-app.ts';
import { startChangeDetection } from './change-detection.ts';
import {
  createRuntimeInstanceRecord,
  getMcpMetadataFromMainConfig,
  registerRuntimeInstance,
  type RuntimeInstanceRegistration,
} from './instance-registry.ts';
import { createPrefixGuard, createTrailingSlashRedirect } from './prefix-guard.ts';
import type { VitePluginPresetOptions } from './preset.ts';
import { startPreview } from './preview-lifecycle.ts';
import { isRunningInVitePlugin, withPluginContext } from './self-guard.ts';
import { normalizeBase, trimTrailingSlashes } from './base-path.ts';
import { getSocketPaths } from './socket-paths.ts';
import { markPluginTelemetry } from './telemetry.ts';
import type { UserOptions } from './types.ts';
import { minimalDevtoolsDock } from './devtools';
import { DEFAULT_STORYBOOK_BASE } from './storybook-middleware.ts';
export type { UserOptions as experimental_VitePluginUserOptions } from './types.ts';
export { isRunningInVitePlugin } from './self-guard.ts';

type StorybookApp = {
  options: Options;
  app: Polka;
  previewBuilder: Builder<unknown>;
  storyIndexGeneratorPromise: Promise<StoryIndexGenerator>;
};

type ServerChannelOptions = Parameters<typeof getServerChannel>[1];

const PLUGIN_NAME = 'storybook:vite-plugin';

const PRESET_PATH = new URL(
  import.meta.url.endsWith('.ts') ? './preset.ts' : './preset.mjs',
  import.meta.url
).href;

const GLOBAL_WITH_CHANNEL = globalThis as typeof globalThis & {
  __SB_CHANNEL_UPGRADE__?: EventEmitter;
  __SB_CHANNEL__?: Channel;
  __SB_CHANNEL_INITIALIZED__?: Promise<void>;
  __SB_CHANNEL_OWNER__?: string;
  STORYBOOK_WEBSOCKET_TOKEN?: string;
};

export function experimental_vitePlugin(_options?: UserOptions): PluginOption {
  // Avoid nested activation and activation through the Storybook CLI.
  if (isRunningInVitePlugin() || optionalEnvToBoolean(process.env.STORYBOOK_CLI)) {
    return [];
  }
  const options = {
    ..._options,
    devtools: _options?.devtools ?? true,
    base: _options?.base ?? DEFAULT_STORYBOOK_BASE,
  };
  const plugins = [main(options)];
  if (options.devtools) {
    plugins.push(
      minimalDevtoolsDock({
        base: options.base,
      })
    );
  }
  return plugins;
}

function main(options?: UserOptions): PluginOption {
  const finalOptions = {
    base: normalizeBase(options?.base ?? '/__storybook'),
    configDir: resolve(options?.configDir ?? '.storybook'),
    outputDir: options?.outputDir ?? './storybook-static',
    buildWithApp: options?.buildWithApp ?? false,
  };
  const telemetryOptions = {
    cliOptions: {
      configDir: finalOptions.configDir,
      disableTelemetry: optionalEnvToBoolean(process.env.STORYBOOK_DISABLE_TELEMETRY),
    },
    skipPrompt: true,
  };
  let basePath = finalOptions.base === '/' ? '/' : `${finalOptions.base}/`;
  let storybookPromise: Promise<StorybookApp> | undefined;
  // The preview server is bound to the host HTTP server and must be replaced on restart.
  let previewApp = polka();
  // One registry record per host server; a Vite restart replaces it.
  let registration: Promise<RuntimeInstanceRegistration | undefined> = Promise.resolve(undefined);
  // Set for an app build that also builds Storybook; tracks whether the client was written.
  let appBuild: { written: boolean } | undefined;

  const buildStorybook = async (outputDir: string): Promise<void> => {
    // Storybook's build sets this for good, which would disable the plugin for later builds and
    // previews in this process.
    const { STORYBOOK_CLI } = process.env;
    try {
      await withPluginContext(() =>
        withTelemetry('build', telemetryOptions, () =>
          buildStaticStandalone({ configDir: finalOptions.configDir, outputDir })
        )
      );
    } finally {
      if (STORYBOOK_CLI === undefined) {
        delete process.env.STORYBOOK_CLI;
      } else {
        process.env.STORYBOOK_CLI = STORYBOOK_CLI;
      }
    }
  };

  /** Where the app build's Storybook goes, given the client build's root and output directory. */
  const appBuildOutputDir = (root: string, outDir: string): string =>
    resolveAppBuildOutputDir({
      root,
      outDir,
      base: finalOptions.base,
      buildWithApp: finalOptions.buildWithApp || true,
    });

  const loadStorybookApp = (
    channel: Channel,
    server: HttpServer,
    vitePlugin: VitePluginPresetOptions['vitePlugin']
  ): Promise<StorybookApp> =>
    (storybookPromise ??= withPluginContext(async () => {
      const sb = await experimental_loadStorybook({
        configDir: finalOptions.configDir,
        channel,
        overridePresets: [{ name: PRESET_PATH, options: { vitePlugin } }],
      });
      // Manager addon bundles use the CLI's dev cache rather than the static output directory.
      sb.outputDir = resolvePathInStorybookCache('public', sb.cacheKey);
      await initializeServerChannelOnce(channel, sb.presets);

      const app = polka();
      const storyIndexGeneratorPromise =
        sb.presets.apply<StoryIndexGenerator>('storyIndexGenerator');
      registerIndexJsonRoute({
        app,
        storyIndexGeneratorPromise,
        channel,
        configDir: sb.configDir,
        normalizedStories: normalizeStories(await sb.presets.apply('stories'), {
          configDir: sb.configDir,
          workingDir: process.cwd(),
        }),
      });
      await sb.presets.apply('experimental_devServer', app);
      const [previewBuilder, managerBuilder] = await getBuilders(sb);
      await useStatics(app, sb);
      await managerBuilder.start({
        startTime: process.hrtime(),
        options: sb,
        router: app,
        server,
        channel,
      });
      app.use((req, res) => handlePolkaApp(previewApp, req, res));

      const core = await sb.presets.apply<CoreConfig>('core', {});
      void doTelemetry(app, core, storyIndexGeneratorPromise, sb);

      return { options: sb, app, previewBuilder, storyIndexGeneratorPromise };
    }));

  const applyToStorybook = (_: unknown, env: ConfigEnv): boolean => {
    // Vitest loads the host config but must not start a nested Storybook server.
    if (process.env.VITEST) {
      return false;
    }
    if (env.isPreview) {
      // `vite preview` serves the app's output, which holds Storybook when it was built into it.
      return Boolean(finalOptions.buildWithApp);
    }
    if (env.command === 'serve' || env.mode === 'storybook') {
      return true;
    }
    // The app's own build: only the client build carries Storybook along.
    return Boolean(finalOptions.buildWithApp) && !env.isSsrBuild;
  };

  return {
    name: PLUGIN_NAME,
    apply: applyToStorybook,

    config(_, { command, mode }): UserConfig {
      if (mode === 'storybook') {
        basePath = '/';
      }
      // Runs before `withTelemetry` sends `boot`, so every event carries the plugin context.
      markPluginTelemetry({ mode: mode === 'storybook' ? 'standalone' : 'embedded' });
      if (!(command === 'build' && mode === 'storybook')) {
        return {};
      }
      return {
        builder: {
          buildApp: async (builder: ViteBuilder): Promise<void> => {
            await buildStorybook(resolve(builder.config.root, finalOptions.outputDir));
            // Prevent Vite from falling back to building every host environment.
            for (const environment of Object.values(builder.environments)) {
              environment.isBuilt = true;
            }
          },
        },
      };
    },

    configResolved(config): void {
      appBuild = undefined;
      if (config.command !== 'build' || config.mode === 'storybook' || !finalOptions.buildWithApp) {
        return;
      }
      if (config.build.watch) {
        logger.warn('Storybook is not built alongside the app in watch mode.');
        return;
      }
      // Fails before the app build starts rather than after it. One plugin instance can serve
      // several environments, each with its own output directory; only the client's counts.
      const outputDir = appBuildOutputDir(
        config.root,
        (config.environments?.client ?? config).build.outDir
      );
      if (typeof finalOptions.buildWithApp === 'object' && finalOptions.buildWithApp.outputDir) {
        assertStorybookOutputDir(outputDir);
      }
      appBuild = { written: false };
    },

    writeBundle(): void {
      if (appBuild && this.environment.name === 'client') {
        appBuild.written = true;
      }
    },

    closeBundle: {
      sequential: true,
      async handler(): Promise<void> {
        // Also runs for the other environments and for a build that wrote nothing.
        if (!appBuild?.written || this.environment.name !== 'client') {
          return;
        }
        appBuild.written = false;
        const { root, build } = this.environment.config;
        const outputDir = appBuildOutputDir(root, build.outDir);
        // Vite has emptied and written the app's output by now, so Storybook can nest inside it,
        // unless the app itself wrote there.
        assertStorybookOutputDir(outputDir);
        await buildStorybook(outputDir);
      },
    },

    configurePreviewServer(preview): void {
      const nested =
        typeof finalOptions.buildWithApp !== 'object' ||
        finalOptions.buildWithApp.outputDir === undefined;
      if (!nested || finalOptions.base === '/') {
        return;
      }
      // As in development; the preview server would serve Storybook's index without the slash.
      preview.middlewares.use(
        createTrailingSlashRedirect(
          `${trimTrailingSlashes(preview.config.base)}${finalOptions.base}`
        )
      );
    },

    async configureServer(host): Promise<void> {
      const upgradeServer = host.httpServer ?? hmrServerOf(host.config.server.hmr);
      if (!upgradeServer) {
        throw new Error(
          'The Storybook Vite plugin needs the host HTTP server to attach its WebSockets.When Vite runs in middleware mode, pass your server as `server.hmr.server`.'
        );
      }

      await withTelemetry('dev', telemetryOptions, async () => {
        const channel = getOrCreateServerChannel(finalOptions.configDir, {
          allowedHosts: host.config.server.allowedHosts,
          host: typeof host.config.server.host === 'string' ? host.config.server.host : undefined,
        });
        const { channelPath, hmrPath } = getSocketPaths({
          middlewareMode: Boolean(host.config.server.middlewareMode),
          hostBase: host.config.base,
          previewBase: basePath,
        });
        forwardServerChannelUpgrades(upgradeServer, getSharedUpgradeEmitter(), channelPath);
        const builderServer = toBuilderServer(upgradeServer);

        const storybook = await loadStorybookApp(channel, builderServer, {
          base: basePath,
          hmrPath,
          channelPath,
          allowedHosts: host.config.server.allowedHosts,
        });
        const onListening = (): void => {
          const address = upgradeServer.address();
          if (!address || typeof address !== 'object') {
            return;
          }
          storybook.options.port = address.port;
          const protocol = host.config.server.https ? 'https' : 'http';
          registration = registration
            .then((previous) => previous?.cleanup())
            .then(async () => {
              const mainConfig = await loadMainConfig({ configDir: finalOptions.configDir });
              return registerRuntimeInstance(
                createRuntimeInstanceRecord({
                  address: `${protocol}://127.0.0.1:${address.port}${basePath}`,
                  configDir: finalOptions.configDir,
                  mcp: getMcpMetadataFromMainConfig(mainConfig),
                  port: address.port,
                  token: getWebSocketToken(),
                })
              );
            })
            .catch((error: unknown) => {
              logger.warn('Storybook failed to write its runtime instance registry record.');
              logger.debug(error instanceof Error ? (error.stack ?? error.message) : String(error));
              return undefined;
            });
        };
        if (upgradeServer.listening) {
          onListening();
        } else {
          upgradeServer.once('listening', onListening);
        }

        previewApp = polka();
        const closePreview = await withPluginContext(() =>
          startPreview(storybook.previewBuilder, {
            startTime: process.hrtime(),
            options: storybook.options,
            router: previewApp,
            server: builderServer,
            channel,
          })
        );
        // The Vite builder's adapter needs the preview server `startPreview` just created.
        const stopChangeDetection = startChangeDetection({
          previewBuilder: storybook.previewBuilder,
          storyIndexGeneratorPromise: storybook.storyIndexGeneratorPromise,
          workingDir: process.cwd(),
        });
        upgradeServer.once('close', () => {
          upgradeServer.off('listening', onListening);
          void stopChangeDetection();
          void closePreview();
          registration = registration.then(async (current) => {
            await current?.cleanup();
            return undefined;
          });
        });
        host.middlewares.use(
          createPrefixGuard(basePath, (req, res) => handlePolkaApp(storybook.app, req, res))
        );
      });
    },
  };
}

function getSharedUpgradeEmitter(): EventEmitter {
  return (GLOBAL_WITH_CHANNEL.__SB_CHANNEL_UPGRADE__ ??= new EventEmitter());
}

function getOrCreateServerChannel(
  configDir: string,
  options: Omit<ServerChannelOptions, 'token'>
): Channel {
  GLOBAL_WITH_CHANNEL.__SB_CHANNEL_OWNER__ ??= configDir;
  if (GLOBAL_WITH_CHANNEL.__SB_CHANNEL_OWNER__ !== configDir) {
    throw new Error(
      `The Storybook Vite plugin is already running for '${GLOBAL_WITH_CHANNEL.__SB_CHANNEL_OWNER__}' in this process, ` +
        `so it cannot also serve '${configDir}'. Run each Storybook in its own dev-server process.`
    );
  }
  return (GLOBAL_WITH_CHANNEL.__SB_CHANNEL__ ??= getServerChannel(getSharedUpgradeEmitter(), {
    ...options,
    token: getWebSocketToken(),
  }));
}

/** The channel token, shared with Storybook's own `getWsToken` through the same global. */
function getWebSocketToken(): string {
  return (GLOBAL_WITH_CHANNEL.STORYBOOK_WEBSOCKET_TOKEN ??= randomUUID());
}

function initializeServerChannelOnce(channel: Channel, presets: Presets): Promise<void> {
  return (GLOBAL_WITH_CHANNEL.__SB_CHANNEL_INITIALIZED__ ??= (async () => {
    // Accessing actors creates the server-side leaders.
    void internal_universalStatusStore.actor;
    void internal_universalTestProviderStore.actor;
    await presets.apply('experimental_serverChannel', channel);
  })());
}

function hmrServerOf(hmr: HmrOptions | boolean | undefined): ViteHttpServer | undefined {
  return typeof hmr === 'object' && hmr ? hmr.server : undefined;
}

function forwardServerChannelUpgrades(
  upgradeServer: ViteHttpServer,
  emitter: EventEmitter,
  channelPath: string
): void {
  const forward = (req: IncomingMessage, socket: Duplex, head: Buffer): void => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    if (url.pathname !== channelPath) {
      return;
    }
    // The server channel only accepts its default path; other host listeners still see the original URL.
    const forwarded: IncomingMessage =
      channelPath === SERVER_CHANNEL_PATH
        ? req
        : Object.create(req, { url: { value: `${SERVER_CHANNEL_PATH}${url.search}` } });
    emitter.emit('upgrade', forwarded, socket, head);
  };
  upgradeServer.on('upgrade', forward);
  upgradeServer.once('close', () => upgradeServer.off('upgrade', forward));
}

function toBuilderServer(server: ViteHttpServer): HttpServer {
  return server as HttpServer;
}

function handlePolkaApp(app: Polka, req: IncomingMessage, res: ServerResponse): void {
  (app.handler as (req: IncomingMessage, res: ServerResponse) => void)(req, res);
}
