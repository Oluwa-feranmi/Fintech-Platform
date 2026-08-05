import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: './',          // relative paths – required for S3 / CloudFront
  build: {
    outDir: 'build',
  },
  // Vite automatically exposes any env var that starts with VITE_
  // No need for the old process.env polyfill
});