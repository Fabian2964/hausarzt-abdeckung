import { defineConfig, devices } from "@playwright/test";
export default defineConfig({
  testDir: "tests", testMatch: "*.spec.mjs", fullyParallel: true, forbidOnly: true,
  use: { baseURL: "http://127.0.0.1:8124/" },
  webServer: { command: "python3 -m http.server 8124 --bind 127.0.0.1 -d docs", url: "http://127.0.0.1:8124/", stdout: "ignore", stderr: "ignore" },
  projects: [{ name: "chromium", use: devices["Desktop Chrome"] }, { name: "webkit", use: devices["Desktop Safari"] }],
});
