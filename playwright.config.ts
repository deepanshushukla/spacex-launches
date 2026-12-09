import { defineConfig, devices } from '@playwright/test'

const PORT = 4174

// One end-to-end spec against a production build made in `test` mode, so the
// API base URL is the unresolvable https://ll.test.invalid (see .env.test).
// The spec intercepts every non-localhost request and answers from /fixtures.
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  reporter: 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `vite build --mode test --outDir dist-e2e && vite preview --outDir dist-e2e --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
})
