import { defineConfig, devices } from '@playwright/test';

/**
 * Browser e2e against a running stack (`npm run stack:up` in the repo root): nginx serves the app
 * and proxies /api, so the session cookie works like in production. Unit tests stay in Vitest.
 */
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 1 : 0,
  reporter: process.env['CI'] ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: process.env['E2E_WEB_URL'] ?? 'http://localhost:8080',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
