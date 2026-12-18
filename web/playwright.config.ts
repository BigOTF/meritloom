import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:4100";
export default defineConfig({
  testDir: "./e2e",
  use: { baseURL, channel: process.platform === "win32" ? "msedge" : undefined },
  webServer: { command: "npm run start", url: baseURL },
});
