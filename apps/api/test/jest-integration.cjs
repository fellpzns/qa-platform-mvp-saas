/** @type {import('jest').Config} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  setupFiles: ['reflect-metadata'],
  rootDir: '..',
  testRegex: '.*\\.integration\\.spec\\.ts$',
  testTimeout: 60000,
  maxWorkers: 1,
  moduleNameMapper: {
    '^@qa/shared$': '<rootDir>/../../packages/shared/src/index.ts',
  },
};
