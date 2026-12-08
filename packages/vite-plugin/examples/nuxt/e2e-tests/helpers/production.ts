import { type ChildProcess, execFile, spawn } from 'node:child_process';
import path from 'node:path';
import { promisify } from 'node:util';

const FIXTURE = path.resolve(import.meta.dirname, '../..');
const ENV = { ...process.env, STORYBOOK_DISABLE_TELEMETRY: '1' };

/** Runs `nuxt build`, which also builds the static Storybook. */
export async function buildNuxt(): Promise<void> {
  await promisify(execFile)('pnpm', ['exec', 'nuxt', 'build'], { cwd: FIXTURE, env: ENV });
}

/** Starts the built Nitro server and resolves with a function that stops it. */
export async function startNuxtServer(port: number, readyUrl: string): Promise<() => void> {
  const server: ChildProcess = spawn(process.execPath, ['.output/server/index.mjs'], {
    cwd: FIXTURE,
    env: { ...ENV, HOST: '127.0.0.1', PORT: String(port) },
    stdio: 'ignore',
  });
  const stop = (): void => void server.kill('SIGTERM');

  for (let attempt = 0; attempt < 60 && server.exitCode === null; attempt++) {
    const ready = await fetch(readyUrl, { signal: AbortSignal.timeout(1_000) }).then(
      (response) => response.ok,
      () => false
    );
    if (ready) {
      return stop;
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  stop();
  throw new Error(`The built Nuxt server did not serve ${readyUrl}.`);
}
