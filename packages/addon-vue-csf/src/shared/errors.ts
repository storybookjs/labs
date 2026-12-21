/** Category of the addon's errors in Storybook's error codes: `SB_ADDON_VUE-CSF_<code>`. */
export const ERROR_CATEGORY = 'ADDON_VUE-CSF';

/** Starts every message, as core's indexer only shows the message. */
export const ERROR_PREFIX = '[@storybook/addon-vue-csf]';

/** Code of each error of the addon, unique in {@link ERROR_CATEGORY}. Never renumber or reuse one. */
export const ERROR_CODES = {
  VueCsfError: 1,
  VueCsfPluginOrderError: 2,
  VueCsfPackageExportError: 3,
  VueCsfExtractionError: 4,
  VueCsfMetaNotFoundError: 5,
  VueCsfMountError: 6,
} as const;

export interface AddonErrorProps {
  /** Name of the error class, kept in its `name` after the code. */
  name: keyof typeof ERROR_CODES;
  message: string;
  cause?: unknown;
}

/** The props of Storybook's `StorybookError` for an error of the addon. */
export function storybookErrorProps({ name, message, cause }: AddonErrorProps): {
  category: string;
  code: number;
  name: string;
  message: string;
  cause?: unknown;
} {
  return {
    category: ERROR_CATEGORY,
    code: ERROR_CODES[name],
    name,
    message: `${ERROR_PREFIX} ${message}`,
    cause,
  };
}
