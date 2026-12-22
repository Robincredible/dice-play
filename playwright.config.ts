// How the browser check (test/browser/) runs: `npm run test:browser` starts the page on this computer, opens it
// in a browser without a window at the size of a phone and of a computer, and plays with it like a visitor.
import { defineConfig } from '@playwright/test';

/** Another port than `npm start` uses, so both can run at the same time. */
const PORT = 4322;

export default defineConfig({
  testDir: 'test/browser',
  timeout: 90_000,
  expect: { timeout: 30_000 }, // (a roll takes a few seconds, and longer without a graphics chip)
  forbidOnly: !!process.env.CI,
  workers: 2,
  reporter: 'list',
  use: {
    actionTimeout: 30_000, // (how long to look for a button before giving up)
    baseURL: `http://localhost:${PORT}`,
    browserName: 'chromium',
    // The computers that run this on GitHub have no graphics chip. So the processor draws the dice, and only a
    // quarter as many pixels across: at full sharpness one picture of dice up close can take over half a minute.
    deviceScaleFactor: 0.25,
    launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
  },
  projects: [
    { name: 'phone', use: { viewport: { width: 414, height: 896 }, isMobile: true, hasTouch: true } },
    { name: 'computer', use: { viewport: { width: 1280, height: 800 } } },
  ],
  webServer: { command: 'npm start', port: PORT, env: { PORT: String(PORT) } },
});
