import { defineConfig } from "@playwright/test";

const port = Number(process.env.MERITLOOM_TEST_PORT ?? 4100);
if (!Number.isInteger(port) || port < 1024 || port > 65535)
  throw new Error("Invalid browser test port");
const baseURL = "http://127.0.0.1:" + port;
export default defineConfig({
  testDir: "./e2e",
  use: { baseURL, channel: process.platform === "win32" ? "msedge" : undefined },
  webServer: { command: "npx --no-install serve out -l tcp://127.0.0.1:" + port, url: baseURL },
});
