import {defineConfig} from 'vite';
import {resolve} from 'node:path';

export default defineConfig({
  base:'./',
  // Do not copy the full game asset library or expose the normal endpoint.
  publicDir:false,
  envPrefix:'VITE_ECONOMY_ONLINE_',
  build:{outDir:'dist-economy-online',rollupOptions:{input:resolve(process.cwd(),'economy-online.html')}},
});
