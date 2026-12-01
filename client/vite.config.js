import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const googleClientId = process.env.GOOGLE_CLIENT_ID || env.GOOGLE_CLIENT_ID || env.VITE_GOOGLE_CLIENT_ID || '';
  return {
    plugins: [react()],
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('/node_modules/@daily-co/')) return 'daily-video';
            if (id.includes('/node_modules/monaco-editor/')) return 'monaco-editor';
          }
        }
      }
    },
    // The OAuth client ID is public; mapping it to VITE_* lets Vercel use one
    // Google client ID setting for both the browser and the server function.
    define: { 'import.meta.env.VITE_GOOGLE_CLIENT_ID': JSON.stringify(googleClientId) },
    resolve: {
      alias: {
        'monaco-editor/esm/vs/editor/editor.api.js': path.resolve(__dirname, 'node_modules/monaco-editor/esm/vs/editor/editor.api.js'),
      }
    },
    server: {
      host: '127.0.0.1',
      port: 5173,
      proxy: {
        '/api': {
          target: 'http://127.0.0.1:5001',
          changeOrigin: true
        },
        '/socket.io': {
          target: 'http://127.0.0.1:5001',
          ws: true
        },
      }
    }
  };
});
