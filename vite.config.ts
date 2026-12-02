import { configDefaults, defineConfig } from 'vite-plus';

export default defineConfig({
  staged: {
    '*.{js,jsx,cjs,mjs,ts,tsx,cts,mts,vue}': 'vp lint --fix --no-error-on-unmatched-pattern',
    '*': 'vp fmt',
  },
  fmt: {
    tabWidth: 2,
    useTabs: false,
    singleQuote: true,
    semi: true,
    printWidth: 100,
    trailingComma: 'es5',
    endOfLine: 'lf',
    sortPackageJson: false,
    ignorePatterns: [],
  },
  lint: {
    // SvelteKit wants `"extends": "$app/tsconfig"` (it warns about anything else), and the
    // type-aware linter cannot resolve it: `svelte-kit sync` writes `node_modules/$app` without a
    // `package.json`. The example's sources are still linted.
    ignorePatterns: ['packages/vitest-plugin-sveltekit/examples/kit-app/tsconfig.json'],
    plugins: ['typescript', 'unicorn', 'oxc'],
    categories: {
      correctness: 'error',
    },
    rules: {
      'vite-plus/prefer-vite-plus-imports': 'error',
    },
    env: {
      builtin: true,
      node: true,
    },
    overrides: [
      {
        files: ['**/*.test.ts'],
        plugins: ['vitest'],
        rules: {
          'vitest/no-conditional-expect': 'off',
        },
      },
      {
        files: ['packages/*/examples/*/src/**', 'packages/*/examples/*/.storybook/preview.{js,ts}'],
        env: {
          node: false,
          browser: true,
        },
      },
      {
        // Examples and test fixtures are plain Vite apps, so they import `vite` and `vitest` directly.
        files: ['packages/*/examples/**', 'packages/*/test/fixtures/**'],
        rules: {
          'vite-plus/prefer-vite-plus-imports': 'off',
        },
      },
      {
        files: ['packages/vite-plugin/examples/react/**/*.{js,jsx,ts,tsx}'],
        plugins: ['react', 'jsx-a11y'],
      },
      {
        files: ['packages/vite-plugin/examples/vue/**/*.{js,ts,vue}'],
        plugins: ['vue'],
      },
    ],
    options: {
      typeAware: true,
      // tsgolint can't check `.vue`/Angular/Nuxt sources; `typecheck` scripts own type errors.
      typeCheck: false,
    },
    jsPlugins: [
      {
        name: 'vite-plus',
        specifier: 'vite-plus/oxlint-plugin',
      },
    ],
  },
  test: {
    projects: ['packages/*', { test: { name: 'scripts', include: ['scripts/**/*.test.ts'] } }],
    forceRerunTriggers: [
      ...configDefaults.forceRerunTriggers,
      '**/pnpm-lock.yaml',
      '**/tsconfig*.json',
    ],
    passWithNoTests: true,
  },
});
