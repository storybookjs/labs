export type UserOptions = {
  /**
   * The Storybook configuration directory, resolved against `process.cwd()`.
   *
   * @default '.storybook'
   */
  configDir?: string;
  /**
   * static Storybook output directory, resolved against Vite's project root.
   *
   * @default './storybook-static'
   */
  outputDir?: string;
  /**
   * Mounting point of Storybook in the Vite dev server
   *
   * @default '/__storybook'
   */
  base?: string;
  /**
   * Whether to build the static Storybook alongside the app's production build.
   *
   * `true` writes it inside the app's output at the mount path, `<build.outDir>/<base>` (`dist/__storybook` by default).
   * Pass `{ outputDir }`, resolved against Vite's project root, for hosts that assemble their own output.
   *
   * Only works where the production build runs through Vite.
   *
   * @default false
   */
  buildWithApp?: boolean | { outputDir?: string };
  /**
   * Enable or disable the minimal Devtools dock for Storybook.
   * Disable it if you are using Vite Devtools <= 0.9.1
   *
   * @default true
   */
  devtools?: boolean;
};
