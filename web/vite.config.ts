import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/**
 * Genera `quick.html` a partire dall'HTML di `index.html`, cambiando solo il
 * manifest e il titolo. Serve a far sì che l'icona «Spesa» aggiunta alla Home
 * apra direttamente `/quick` (il manifest dedicato ha `start_url: "/quick"`).
 */
function quickEntry(): Plugin {
  return {
    name: 'quota-quick-entry',
    apply: 'build',
    writeBundle(options) {
      const outDir = path.resolve(options.dir ?? 'dist');
      const indexPath = path.join(outDir, 'index.html');
      if (!fs.existsSync(indexPath)) return;
      const html = fs
        .readFileSync(indexPath, 'utf8')
        .replace(
          /<link rel="manifest" href="[^"]*"\s*\/?>/,
          '<link rel="manifest" href="/quick.webmanifest" />',
        )
        .replace(
          /<meta name="apple-mobile-web-app-title" content="[^"]*"\s*\/?>/,
          '<meta name="apple-mobile-web-app-title" content="Spesa" />',
        )
        .replace(/<title>[^<]*<\/title>/, '<title>Spesa rapida — Quota</title>');
      fs.writeFileSync(path.join(outDir, 'quick.html'), html);
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), quickEntry()],
  server: {
    host: true,
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:8787',
        changeOrigin: false,
      },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'vendor-react',
              test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/,
              priority: 30,
            },
            {
              name: 'vendor-motion',
              test: /node_modules[\\/](motion|framer-motion|motion-dom|motion-utils)[\\/]/,
              priority: 20,
            },
            {
              name: 'vendor-query',
              test: /node_modules[\\/]@tanstack[\\/](react-query|query-core)[\\/]/,
              priority: 20,
            },
            {
              name: 'vendor-router',
              test: /node_modules[\\/]react-router(-dom)?[\\/]/,
              priority: 20,
            },
            {
              name: 'vendor-icons',
              test: /node_modules[\\/]lucide-react[\\/]/,
              priority: 20,
            },
          ],
        },
      },
    },
  },
});
