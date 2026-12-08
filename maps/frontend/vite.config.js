import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    // Calls to /api go to the Maps backend, so the browser never needs the server key
    proxy: {
      '/api': 'http://localhost:5001',
    },
  },
});
