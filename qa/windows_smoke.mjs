// Drives the installed Windows app through WebView2's DevTools connection.
// Usage: node qa/windows_smoke.mjs <HadithBangla.exe> <screenshot prefix>
import { spawn } from "node:child_process";
import { once } from "node:events";
import { writeFileSync } from "node:fs";
import { checkApp, checkRestart } from "./checks.mjs";

const [exe, prefix] = process.argv.slice(2);
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

async function open() {
  const started = Date.now();
  const app = spawn(exe, [], {
    env: { ...process.env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: "--remote-debugging-port=9333" },
  });
  let target;
  for (let i = 0; i < 300 && !target; i++) {
    await sleep(200);
    const pages = await fetch("http://127.0.0.1:9333/json").then((r) => r.json()).catch(() => []);
    target = pages.find((page) => page.type === "page");
  }
  if (!target) throw new Error(`The app shows no page (exit code ${app.exitCode})`);
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await once(socket, "open");
  let id = 0;
  const send = (method, params = {}) =>
    new Promise((done) => {
      const mine = ++id;
      socket.addEventListener("message", function receive({ data }) {
        const message = JSON.parse(data);
        if (message.id !== mine) return;
        socket.removeEventListener("message", receive);
        done(message.result);
      });
      socket.send(JSON.stringify({ id: mine, method, params }));
    });
  return {
    started,
    js: async (expression) => {
      const { result, exceptionDetails } = await send("Runtime.evaluate", { expression, returnByValue: true });
      if (exceptionDetails) throw new Error(exceptionDetails.exception.description);
      return result.value;
    },
    shot: async (name) =>
      writeFileSync(`${prefix}-${name}.png`, Buffer.from((await send("Page.captureScreenshot")).data, "base64")),
    close: async () => {
      socket.close();
      const closed = once(app, "exit");
      app.kill();
      await closed;
    },
  };
}

let page = await open();
await checkApp(page);
await page.close();
await sleep(2000);
page = await open();
await checkRestart(page);
await page.close();
console.log("Windows app works");
process.exit(0);
