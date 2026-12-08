/**
 * An error in a `.stories.vue` file that tools can report without running it: a rule of the
 * format is broken. The message names the file.
 */
export class VueCsfError extends Error {
  readonly filename: string;

  constructor(filename: string, message: string, options?: ErrorOptions) {
    super(`[@storybook/addon-vue-csf] ${filename}: ${message}`, options);
    this.name = 'VueCsfError';
    this.filename = filename;
  }
}
