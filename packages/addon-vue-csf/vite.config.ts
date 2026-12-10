import { defineConfig } from 'vite-plus';

export default defineConfig({
  pack: {
    entry: {
      index: 'src/index.ts',
    },
    dts: true,
    exports: { customExports: {} },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
