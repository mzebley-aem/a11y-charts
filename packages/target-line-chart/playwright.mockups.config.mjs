import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./browser-tests",
  testMatch: "mockups.spec.ts",
  outputDir: "../../tmp/mockups/test-results",
  workers: 1,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:5193",
    browserName: "chromium",
    channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL || "chrome",
    viewport: { width: 1440, height: 1000 },
  },
  // The built mock-ups; run `npm run mockup:build` first.
  webServer: {
    command:
      "python3 -m http.server 5193 --bind 127.0.0.1 --directory ../../dist/mockups",
    url: "http://127.0.0.1:5193/",
    reuseExistingServer: false,
  },
});
