// Drives the packaged Linux app through WebKitWebDriver.
// Usage: node qa/linux_smoke.mjs <app binary or AppImage> <screenshot prefix>
import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { mkdirSync, writeFileSync } from "node:fs";
import { checkApp, checkRestart } from "./checks.mjs";
import { takeScreens } from "./screens.mjs";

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
  const save = async (path) => writeFileSync(path, Buffer.from(await call("GET", `${session}/screenshot`), "base64"));
  return {
    started,
    js: (expression) => call("POST", `${session}/execute/sync`, { script: `return (${expression})`, args: [] }),
    shot: (name) => save(`${prefix}-${name}.png`),
    save,
    resize: (width, height) => call("POST", `${session}/window/rect`, { x: 0, y: 0, width, height }),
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
  // Pictures for the stores and the website
  if (process.env.SCREENS) {
    await page.resize(1280, 800);
    for (const lang of ["bn", "en"]) {
      const folder = `${process.env.SCREENS}/${lang}`;
      mkdirSync(folder, { recursive: true });
      await takeScreens({ js: page.js, shot: (name) => page.save(`${folder}/${name}.png`) }, lang);
    }
  }
  await page.close();
  console.log("Linux app works");
} finally {
  driver.kill();
}
