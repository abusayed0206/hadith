// Drives the packaged Linux app through WebKitWebDriver.
// Usage: node qa/linux_smoke.mjs <app binary or AppImage> <screenshot prefix>
import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { writeFileSync } from "node:fs";
import { checkApp, checkRestart } from "./checks.mjs";

const [app, prefix] = process.argv.slice(2);
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

async function call(method, path, body) {
  const response = await fetch(`http://127.0.0.1:4444${path}`, {
    method,
    body: body && JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
  });
  const { value } = await response.json();
  if (!response.ok) throw new Error(`${path}: ${JSON.stringify(value)}`);
  return value;
}

async function open() {
  const options = { "webkitgtk:browserOptions": { binary: resolve(app), args: [] } };
  const started = Date.now();
  const { sessionId } = await call("POST", "/session", { capabilities: { alwaysMatch: options } });
  const session = `/session/${sessionId}`;
  return {
    started,
    js: (expression) => call("POST", `${session}/execute/sync`, { script: `return (${expression})`, args: [] }),
    shot: async (name) =>
      writeFileSync(`${prefix}-${name}.png`, Buffer.from(await call("GET", `${session}/screenshot`), "base64")),
    close: () => call("DELETE", session),
  };
}

const driver = spawn("WebKitWebDriver", ["--port=4444"], {
  stdio: "inherit",
  env: { ...process.env, TAURI_AUTOMATION: "true", TAURI_WEBVIEW_AUTOMATION: "true" },
});
try {
  await sleep(2000);
  let page = await open();
  await checkApp(page);
  await page.close();
  await sleep(2000);
  page = await open();
  await checkRestart(page);
  await page.close();
  console.log("Linux app works");
} finally {
  driver.kill();
}
