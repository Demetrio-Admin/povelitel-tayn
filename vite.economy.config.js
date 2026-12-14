import { defineConfig } from 'vite';
// Isolated entry and output. Never change the existing production entry points.
export default defineConfig({ base:'./', server:{host:true,allowedHosts:['terminal.local']}, build:{rollupOptions:{input:{economy:'economy.html'}},outDir:'dist-economy',assetsInlineLimit:0} });
