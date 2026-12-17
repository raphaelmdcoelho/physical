import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Relative base so the build works under any GitHub Pages sub-path.
export default defineConfig({
  base: './',
  plugins: [react()],
  // `npm run dev:server` serves the API on :3000; Vite forwards /api there.
  server: { proxy: { '/api': 'http://localhost:3000' } },
  test: { environment: 'node' },
});
