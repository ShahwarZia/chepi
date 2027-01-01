import { defineConfig } from 'vitest/config'

// Tests of the built app in the installed Chrome. Only two files run at the same time, because
// one test measures how smooth the app stays.
export default defineConfig({
  test: {
    include: ['tests/browser/**/*.test.js'],
    globalSetup: 'tests/browser/build.js',
    maxWorkers: 2,
    testTimeout: 120_000,
    hookTimeout: 120_000,
  },
})
