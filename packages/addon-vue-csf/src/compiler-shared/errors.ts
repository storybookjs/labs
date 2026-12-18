/** Thrown when a `.stories.vue` file breaks a rule of the format. */
export class VueCsfError extends Error {
  readonly filename: string;

  constructor(filename: string, message: string, options?: ErrorOptions) {
    super(`[@storybook/addon-vue-csf] ${filename}: ${message}`, options);
    this.name = 'VueCsfError';
    this.filename = filename;
  }
}
