import { defineConfig } from '@playwright/test';

const baseURL = 'http://127.0.0.1:5195';

export default defineConfig({
  testDir: './tests',
  testIgnore: '**/api.spec.ts',
  fullyParallel: true,
  workers: 3,
  use: { baseURL, viewport: { width: 1280, height: 960 } },
  webServer: [{
    command: 'npm run dev -- --mode e2e --host 127.0.0.1 --port 5195 --strictPort',
    port: 5195,
    reuseExistingServer: false,
  }, {
    command: 'npm run preview -- --mode e2e --host 127.0.0.1 --port 5196 --strictPort',
    port: 5196,
    reuseExistingServer: false,
  }],
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' } },
    { name: 'firefox', use: { browserName: 'firefox' } },
    { name: 'webkit', use: { browserName: 'webkit' } },
  ],
});
