/** @type {import('jest').Config} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  setupFiles: ['reflect-metadata'],
  rootDir: '.',
  testRegex: '.*\\.spec\\.ts$',
  testPathIgnorePatterns: ['\\.integration\\.spec\\.ts$', '/node_modules/', '/dist/'],
  moduleNameMapper: {
    '^@qa/shared$': '<rootDir>/../../packages/shared/src/index.ts',
  },
};
