import { defineConfig } from '@playwright/test';
import { existsSync } from 'node:fs';

// Use the machine's pre-installed Chromium when it is there (cloud sessions), else Playwright's own.
const preinstalled = '/opt/pw-browsers/chromium';
const launchOptions = existsSync(preinstalled) ? { executablePath: preinstalled } : {};

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 90_000,
  workers: 1,
  use: { baseURL: 'http://localhost:5173/', launchOptions },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1280, height: 720 } } },
    // A laptop-sized browser window (the size from a live check where the streets came out too small).
    { name: 'desktop-small', use: { viewport: { width: 1150, height: 631 } } },
    { name: 'portrait', use: { viewport: { width: 390, height: 844 }, hasTouch: true } },
    { name: 'phone-landscape', use: { viewport: { width: 844, height: 390 }, hasTouch: true } },
  ],
  webServer: {
    command: 'npx vite --port 5173 --strictPort',
    url: 'http://localhost:5173/',
    reuseExistingServer: true,
  },
});
