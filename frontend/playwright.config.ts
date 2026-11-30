import { defineConfig, devices } from '@playwright/test';

// End-to-end tests run against a running dashboard + API:
//   - `ng serve` + API on :5000          -> default base URL http://localhost:4200
//   - `docker compose up` (nginx on 8081) -> E2E_BASE_URL=http://localhost:8081
export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.e2e.ts',
  fullyParallel: false,
  workers: 1,
  retries: process.env['CI'] ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: process.env['E2E_BASE_URL'] ?? 'http://localhost:4200',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
});
