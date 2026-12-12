import fs from 'fs';
import path from 'path';
import {defineConfig, type Plugin} from 'vite';

function selfContainedHtmlPlugin(): Plugin {
  const htmlPath = path.resolve(__dirname, 'index.html');
  const stubId = 'virtual:hollin-build-stub';
  return {
    name: 'self-contained-html',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const urlPath = (req.url || '/').split('?')[0];
        if (urlPath === '/' || urlPath === '/index.html') {
          res.statusCode = 200;
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.end(fs.readFileSync(htmlPath, 'utf-8'));
          return;
        }
        next();
      });
    },
    resolveId(id) {
      if (id === stubId) return id;
      return null;
    },
    load(id) {
      if (id === stubId) return 'export {};';
      return null;
    },
    closeBundle() {
      const distDir = path.resolve(__dirname, 'dist');
      fs.mkdirSync(distDir, {recursive: true});
      fs.copyFileSync(htmlPath, path.resolve(distDir, 'index.html'));
    },
  };
}

export default defineConfig(({command}) => {
  return {
    plugins: [selfContainedHtmlPlugin()],
    build: {
      rollupOptions: {
        input: command === 'build' ? 'virtual:hollin-build-stub' : undefined,
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
