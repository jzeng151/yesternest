import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  timeout: 20000,
  expect: { timeout: 4000 },
  workers: 2,
  use: { baseURL: 'http://127.0.0.1:4298', trace: 'retain-on-failure' },
  webServer: {
    command: 'node server/app.ts',
    env: {
      PORT: '4298',
      HOST: '127.0.0.1',
      YN_DATA: ':memory:',
      NODE_ENV: 'test',
      LINQ_API_KEY: '',
      LINQ_PHONE_NUMBER: '',
      LINQ_WEBHOOK_SECRET: '',
      NEBIUS_API_KEY: '',
      MS_PROJECT_ID: '',
      MS_INGEST_KEY: '',
    },
    url: 'http://127.0.0.1:4298',
    reuseExistingServer: false,
  },
})
