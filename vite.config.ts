import fs from 'node:fs';
import path from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

const LICENSE_FILE = 'THIRD-PARTY-LICENSES.md';

/** CSS から読むフォント（Geist、OFL-1.1）は Vite の一覧に載らないので、ライセンスを書き足す */
function fontLicense(): Plugin {
  return {
    name: 'skillman-font-license',
    apply: 'build',
    closeBundle() {
      const pkg = path.resolve(import.meta.dirname, 'node_modules/@fontsource-variable/geist');
      const { version } = JSON.parse(fs.readFileSync(path.join(pkg, 'package.json'), 'utf8')) as {
        version: string;
      };
      const text = fs.readFileSync(path.join(pkg, 'LICENSE'), 'utf8').trim();
      fs.appendFileSync(
        path.resolve(import.meta.dirname, 'dist/web', LICENSE_FILE),
        `\n## @fontsource-variable/geist - ${version} (OFL-1.1)\n\n${text}\n`,
      );
    },
  };
}

export default defineConfig({
  root: 'src/web',
  plugins: [react(), tailwindcss(), fontLicense()],
  resolve: {
    alias: { '@': path.resolve(import.meta.dirname, 'src/web') },
  },
  build: {
    outDir: '../../dist/web',
    emptyOutDir: true,
    // shiki の言語ごとのチャンク（使うときだけ読み込む）が大きいため
    chunkSizeWarningLimit: 1000,
    // 束ねたライブラリのライセンスを dist/web に同梱する（npm で配るため）
    license: { fileName: LICENSE_FILE },
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': 'http://127.0.0.1:3456',
    },
  },
});
