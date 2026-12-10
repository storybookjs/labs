import { defineConfig } from 'vite-plus';

export default defineConfig({
  pack: {
    entry: {
      index: 'src/index.ts',
      preset: 'src/preset.ts',
      vite: 'src/plugins/vite.ts',
      // Imported by the compiled `.stories.vue` modules.
      'internal/runtime': 'src/runtime/index.ts',
      // Loaded by core's docgen worker (`experimental_docgenProvider`).
      'internal/docgen-worker': 'src/docgen/worker.ts',
    },
    dts: true,
    exports: { customExports: {} },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
