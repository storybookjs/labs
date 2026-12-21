const ERROR_PREFIX = '[@storybook/addon-vue-csf]';

/** Base error of the addon: prefixes its message with `[@storybook/addon-vue-csf]`. */
export class AddonVueCsfError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(`${ERROR_PREFIX} ${message}`, options);
    this.name = 'AddonVueCsfError';
  }
}
