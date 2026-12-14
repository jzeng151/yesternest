import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: './tests',
  timeout: 20000,
  expect: { timeout: 4000 },
  workers: 2,
  use: { baseURL: 'http://127.0.0.1:4197', trace: 'retain-on-failure' },
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 4197 --strictPort',
    url: 'http://127.0.0.1:4197',
    reuseExistingServer: false,
  },
})
