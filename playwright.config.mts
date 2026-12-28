import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests/e2e',
  workers: 2,
  use: {
    baseURL: 'http://127.0.0.1:4173/TP2D/',
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'npm run preview -- --base /TP2D/ --host 127.0.0.1 --port 4173 --strictPort',
    url: 'http://127.0.0.1:4173/TP2D/',
    gracefulShutdown: { signal: 'SIGTERM', timeout: 4000 },
  },
})
