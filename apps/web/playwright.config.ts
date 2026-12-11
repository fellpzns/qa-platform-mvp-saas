import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env.WEB_PORT ?? 3000);

export default defineConfig({
  testDir: './e2e',
  globalSetup: './e2e/global-setup.ts',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    ...devices['Desktop Chrome'],
  },
  webServer: [
    {
      command: 'pnpm dev',
      cwd: '../api',
      url: 'http://127.0.0.1:3001/health',
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      env: {
        DATABASE_URL: 'postgresql://db_app:app_password@127.0.0.1:5432/qa_platform',
        API_PORT: '3001',
        WEB_ORIGIN: 'http://127.0.0.1:3000',
        NODE_ENV: 'development',
        EXPOSE_INVITE_TOKEN_FOR_DEV: 'true',
      },
    },
    {
      command: 'pnpm dev',
      url: `http://127.0.0.1:${port}`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
  ],
});
