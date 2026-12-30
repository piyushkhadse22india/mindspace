import { defineConfig, devices } from '@playwright/test';

// Override with PW_PORT when several checkouts run tests at once on one machine.
const PORT = Number(process.env.PW_PORT ?? 4173);

/**
 * Safari's and Firefox's engines, one at a time, where they are installed (CI). They run the same
 * tests on the same build. Every browser on an iPhone uses Safari's.
 */
const OTHER_ENGINES = {
  webkit: { name: 'webkit', use: { ...devices['iPhone 14'] } },
  firefox: { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
};
const engine = process.env.PW_ENGINE as keyof typeof OTHER_ENGINES | undefined;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  // Drawn without a graphics card on a small machine, Safari's engine is several times slower.
  timeout: engine ? 60_000 : 30_000,
  expect: { timeout: engine ? 10_000 : 5_000 },
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}/mindspace/`,
    trace: 'off',
    // Local sandboxes may provide a pre-installed Chromium at a fixed path.
    ...(process.env.PW_CHROMIUM_PATH
      ? { launchOptions: { executablePath: process.env.PW_CHROMIUM_PATH } }
      : {}),
  },
  projects: engine
    ? [OTHER_ENGINES[engine]]
    : [
        { name: 'mobile', use: { ...devices['Pixel 7'] } },
        { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
      ],
  // Test the production build, with its Content Security Policy, not the dev server.
  webServer: {
    command: `npm run build && npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}/mindspace/`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
