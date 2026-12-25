// Drives the debug app on a running emulator through the WebView's DevTools connection.
// Usage: node qa/android_smoke.mjs <file.apk> <screenshot folder>
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";

const [apk, out] = process.argv.slice(2);
const APP = "app.sayed.hadith";
const adb = (...args) => execFileSync("adb", args, { maxBuffer: 1 << 26 });
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const shot = (name) => writeFileSync(`${out}/${name}.png`, adb("exec-out", "screencap", "-p"));
const running = () => {
  try {
    return adb("shell", "pidof", APP).toString().trim();
  } catch {
    return "";
  }
};

async function until(what, seconds, check) {
  for (let i = 0; i < seconds; i++) {
    const value = await Promise.resolve().then(check).catch(() => null);
    if (value) {
      console.log(`ok  ${what}`);
      return value;
    }
    await sleep(1000);
  }
  shot("failed");
  console.log("last tap:", await js("window.lastTap + ' now at ' + scrollY").catch(String));
  throw new Error(`Timed out waiting for: ${what}`);
}

mkdirSync(out, { recursive: true });
// A slow emulator shows "Pixel Launcher isn't responding" over the app
adb("shell", "settings", "put", "global", "hide_error_dialogs", "1");
adb("install", "-r", apk);
adb("shell", "am", "start", "-W", "-n", `${APP}/.MainActivity`);

const pid = await until("the app process", 30, running);
adb("forward", "tcp:9222", `localabstract:webview_devtools_remote_${pid}`);
const page = await until("the app page", 60, async () =>
  (await (await fetch("http://127.0.0.1:9222/json")).json()).find((p) => p.type === "page"));

const socket = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve, reject) => Object.assign(socket, { onopen: resolve, onerror: reject }));
let id = 0;
const js = (expression) =>
  new Promise((resolve, reject) => {
    const mine = ++id;
    const onMessage = ({ data }) => {
      const message = JSON.parse(data);
      if (message.id !== mine) return;
      socket.removeEventListener("message", onMessage);
      const { result, exceptionDetails } = message.result;
      exceptionDetails ? reject(new Error(exceptionDetails.exception.description)) : resolve(result.value);
    };
    socket.addEventListener("message", onMessage);
    setTimeout(() => reject(new Error("The app stopped answering")), 15000);
    socket.send(JSON.stringify({ id: mine, method: "Runtime.evaluate", params: { expression, returnByValue: true } }));
  });
// Real taps, not click(): the WebView skips history entries that were made without one.
async function tap(selector) {
  await js(`document.querySelector(${JSON.stringify(selector)}).scrollIntoView({ block: "center", behavior: "instant" })`);
  // Where a tap would land, or "" while something else is there
  const target = () => js(`{
    const element = document.querySelector(${JSON.stringify(selector)});
    const box = element.getBoundingClientRect();
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    element.contains(document.elementFromPoint(x, y)) ? [x * devicePixelRatio, y * devicePixelRatio].join(" ") : "";
  }`);
  let point = "";
  await until(`${selector} is still`, 15, async () => {
    const before = point;
    point = await target();
    return point && point === before;
  });
  adb("shell", "input", "tap", ...point.split(" ").map((n) => String(Math.round(Number(n)))));
}
const count = (selector) => `document.querySelectorAll(${JSON.stringify(selector)}).length`;
const back = () => adb("shell", "input", "keyevent", "KEYCODE_BACK");
const fits = async (where) => {
  const overflow = await js("document.documentElement.scrollWidth - innerWidth");
  if (overflow > 0) throw new Error(`${where} is ${overflow}px wider than the screen`);
};

await js(`addEventListener("pointerdown", (e) => { window.lastTap = [e.clientX, e.clientY, scrollY, e.target.outerHTML.slice(0, 120)].join(" "); }, true)`);
shot("1-first-launch");
const started = Date.now();
await until("the books", 420, () => js(`${count(".book-card")} === 8`));
console.log(`    after ${Math.round((Date.now() - started) / 1000)} s`);
if (adb("shell", "run-as", APP, "ls", "cache").toString().includes("_assets")) throw new Error("The packed copy is still in the cache");
await sleep(1000);
shot("2-home");
await fits("Home");
const top = await js(`document.querySelector("#site-header").getBoundingClientRect().top * devicePixelRatio`);
console.log(`    header starts at ${top}px`);

await js(`document.querySelector("#search [name=query]").value = "রোযা"`);
await tap("#search button");
await until("search results", 30, () => js(`${count("#results .hadith")} === 20`));
await js(`document.querySelector("#results").scrollIntoView({ behavior: "instant" })`);
await sleep(500);
shot("3-search");
await fits("Search");
await tap("#results .hadith-number");
await until("a hadith from the results", 30, () => js(`${count(".copy-link")} === 1`));
shot("4-hadith");
await fits("A hadith");
back();
await until("home after Back", 15, () => js(`${count(".book-card")} === 8`));

await tap(".book-card");
await until("chapters", 30, () => js(`${count(".chapter-card")} > 50`));
shot("5-book");
await fits("A book");
await tap(".chapter-card");
await until("hadiths of a chapter", 30, () => js(`${count(".hadith")} > 5`));
await sleep(500);
shot("6-chapter");
await fits("A chapter");
back();
await until("chapters after Back", 15, () => js(`${count(".chapter-card")} > 50`));
back();
await until("home after Back from a book", 15, () => js(`${count(".book-card")} === 8`));
if (!running()) throw new Error("Back closed the app");

await tap("#main-menu-trigger");
await sleep(1000);
shot("7-menu");
if (await js(`document.querySelector("#nav-download").offsetParent !== null`)) throw new Error("Download is shown on a phone");
await tap("#nav-about");
await until("About", 15, () => js(`location.hash === "#/about"`));
await sleep(500);
shot("8-about");
await fits("About");
back();
await until("home after About", 15, () => js(`${count(".book-card")} === 8`));
back();
await until("Back on the first screen leaves the app", 15, () =>
  !adb("shell", "dumpsys", "activity", "activities").toString().match(/topResumedActivity.*app\.sayed\.hadith/));
console.log("Android app works");
socket.close();
