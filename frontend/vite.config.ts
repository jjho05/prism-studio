import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

function rootToAppHtmlPlugin(): Plugin {
  return {
    name: 'root-to-app-html',
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        if (req.url === '/' || req.url?.startsWith('/?')) {
          req.url = req.url.replace('/', '/app.html');
        }
        next();
      });
    },
  };
}

export default defineConfig({
  plugins: [
    rootToAppHtmlPlugin(),
    react(),
    viteSingleFile({
      removeViteModuleLoader: true,
      outputFileName: 'index.html',
    }),
  ],
  base: './',
  build: {
    outDir: '..',
    emptyOutDir: false,
    assetsInlineLimit: 100000000,
    chunkSizeWarningLimit: 10000,
    rollupOptions: {
      input: 'app.html',
    },
  },
});
