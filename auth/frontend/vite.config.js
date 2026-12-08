import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5175,
    strictPort: true,
    // /api goes to the Auth backend. Google redirects back to http://localhost:5175/api/auth/google/callback,
    // so the session cookie belongs to this origin and the browser never handles tokens.
    proxy: {
      '/api': 'http://localhost:5003',
    },
  },
});
