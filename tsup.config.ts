import { defineConfig } from 'tsup';

export default defineConfig({
  entry: { cli: 'bin/cli.ts' },
  format: ['esm'],
  platform: 'node',
  target: 'node22',
  outDir: 'dist',
  // dist/web（Vite の出力）を消さない
  clean: false,
  banner: { js: '#!/usr/bin/env node' },
});
