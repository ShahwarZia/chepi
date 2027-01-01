import { defineConfig } from 'vitest/config'

// Tests of the built app in the installed Chrome. They run one after another, because each
// needs the whole computer: some measure how smooth the app stays.
export default defineConfig({
  test: {
    include: ['tests/browser/**/*.test.js'],
    globalSetup: 'tests/browser/build.js',
    fileParallelism: false,
    testTimeout: 120_000,
    hookTimeout: 120_000,
  },
})
