import { defineConfig } from 'vite'; import { viteSingleFile } from 'vite-plugin-singlefile';
const headers = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' }, one = !!process.env.SINGLE; // SINGLE=1 packs the whole game into one html file
// a hosted build keeps the physics worker as its own file, so it can find the files next to it
const ownWorker = { name: 'own-worker', enforce: 'pre', transform: (code, id) => (id.endsWith('/src/main.js') ? code.replace('?worker&inline', '?worker') : null) };
export default defineConfig(({ command }) => ({
  base: './', server: { headers, port: 5188, strictPort: true, host: '127.0.0.1' }, preview: { headers, port: 5189, strictPort: true, host: '127.0.0.1' }, assetsInclude: ['**/*.glb', '**/*.hdr'], worker: { format: 'es' },
  build: { target: 'esnext', outDir: one ? 'dist-single' : 'dist', chunkSizeWarningLimit: 1e6, ...(one ? { assetsInlineLimit: 1e9, cssCodeSplit: false } : {}) }, plugins: command !== 'build' ? [] : one ? [viteSingleFile()] : [ownWorker], optimizeDeps: { exclude: ['jolt-physics'] },
}));
