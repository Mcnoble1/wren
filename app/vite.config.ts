import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    include: process.env.BENCH ? ['src/bench/**/*.bench.test.ts'] : ['src/**/*.test.ts'],
    exclude: process.env.BENCH ? [] : ['src/bench/**', 'node_modules/**'],
    environment: 'node',
  },
});
