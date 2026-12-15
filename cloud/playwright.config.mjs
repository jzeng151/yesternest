import { defineConfig } from '@playwright/test'
import { mkdtempSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
const root = fileURLToPath(new URL('../', import.meta.url))
const baseURL = 'http://127.0.0.1:8796'
const state = (process.env.YN_TEST_STATE ??= mkdtempSync(join(root, 'test-results-worker-')))
export default defineConfig({
  testDir: '../tests',
  testMatch: '**/*.spec.ts',
  workers: 2,
  timeout: 30000,
  expect: { timeout: 7000 },
  use: { baseURL },
  outputDir: '../test-results/worker',
  webServer: {
    command: `node node_modules/wrangler/bin/wrangler.js dev --local -c cloud/wrangler.jsonc --ip 127.0.0.1 --port 8796 --inspector-port 9247 --persist-to "${state}"`,
    cwd: root,
    env: { CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV: 'false', WRANGLER_SEND_METRICS: 'false' },
    url: baseURL,
    reuseExistingServer: false,
  },
})
