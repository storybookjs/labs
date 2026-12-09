import { defineConfig } from 'vite-plus';

export default defineConfig({
  pack: {
    entry: {
      index: 'src/index.ts',
      preset: 'src/preset.ts',
      vite: 'src/plugins/vite.ts',
    },
    dts: true,
    exports: { customExports: {} },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
