import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    // These run against the real Neon database over the network — see the note
    // at the top of src/__tests__/orders.test.ts.
    testTimeout: 30_000,
    hookTimeout: 60_000,
    // Shared database, so no parallel files racing each other's fixtures.
    fileParallelism: false,
  },
});
