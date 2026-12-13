import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// The test workers inherit this. A zone with a non-zero offset makes date tests
// meaningful: code that wrongly works in UTC would otherwise still pass in CI.
if (process.env.VITEST) {
  process.env.TZ = 'Asia/Kolkata';
}

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // The port is fixed because the backend's CORS allowlist names this origin.
  server: { port: 5173, strictPort: true },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['src/test/setup.ts'],
    // A host that does not exist: a request no mock handles cannot reach a real API.
    env: { VITE_API_URL: 'http://api.test' },
    coverage: {
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/main.tsx', 'src/test/**', 'src/**/*.test.{ts,tsx}'],
    },
  },
});
