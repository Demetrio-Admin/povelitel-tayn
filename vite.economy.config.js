import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
// The boot screen is a plain deferred script and style that must run before the
// bundle. Serve and emit it verbatim at the page root, beside economy.html.
const startup = ['eco-startup-v4.js', 'eco-startup-v4.css'];
const source = name => readFileSync(resolve('src/economy/startup', name));
const bootScreen = {
  name: 'economy-boot-screen',
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      const name = startup.find(n => req.url?.split('?')[0] === '/' + n);
      if (!name) return next();
      res.setHeader('Content-Type', name.endsWith('.js') ? 'text/javascript' : 'text/css');
      res.end(source(name));
    });
  },
  generateBundle() {
    for (const fileName of startup) this.emitFile({ type: 'asset', fileName, source: source(fileName) });
  },
};
// Isolated entry and output. Never change the existing production entry points.
export default defineConfig({ base:'./', plugins:[bootScreen], server:{host:true,allowedHosts:['terminal.local']}, build:{rollupOptions:{input:{economy:'economy.html'}},outDir:'dist-economy',assetsInlineLimit:0} });
