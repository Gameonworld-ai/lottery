import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Production builds are served from the game's domain at /admin/ (see
// frontend/Dockerfile + frontend/nginx.conf). The dev server stays at /.
export default defineConfig(({ command }) => ({
  base: command === 'build' ? process.env.ADMIN_BASE_PATH || '/admin/' : '/',
  plugins: [react()],
  server: { port: 5174, host: true },
}));
