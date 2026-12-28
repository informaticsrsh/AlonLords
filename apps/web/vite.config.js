import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: process.env.GITHUB_PAGES === 'true' ? './' : '/',
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        // Keep the unit catalog and React cacheable across art and screen updates.
        manualChunks(id) {
          if (id.includes('/packages/game-core/')) return 'game-core';
          if (id.includes('/node_modules/')) return 'vendor';
        }
      }
    }
  }
});
