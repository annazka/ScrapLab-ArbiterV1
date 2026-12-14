import { defineConfig } from '@playwright/test'
import { existsSync } from 'node:fs'
const baseURL = process.env.TEST_URL || 'http://localhost:3001'
export default defineConfig({
  testDir: 'e2e',
  workers: 1,
  timeout: 60000,
  use: {
    baseURL,
    launchOptions: {
      executablePath: existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined,
      args: ['--enable-unsafe-swiftshader'],
    },
  },
  webServer: process.env.TEST_URL
    ? undefined
    : {
        command: 'npm run start -- -p 3001',
        url: baseURL,
        timeout: 60000,
        env: { SUPABASE_URL: '', SUPABASE_PUBLISHABLE_KEY: '', GEMINI_API_KEY: '' },
      },
})
