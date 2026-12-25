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
  if (!running()) console.log("The app is not running");
  shot("failed");
  console.log("last tap:", await js("window.lastTap").catch(String));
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
    // Not while the system shows its own animation: it would swallow the tap
    const front = /topResumedActivity.*app\.sayed\.hadith/.test(adb("shell", "dumpsys", "activity", "activities").toString());
    return front && point && point === before;
  });
  adb("shell", "input", "tap", ...point.split(" ").map((n) => String(Math.round(Number(n)))));
}
const count = (selector) => `document.querySelectorAll(${JSON.stringify(selector)}).length`;
const back = () => adb("shell", "input", "keyevent", "KEYCODE_BACK");
const fits = async (where) => {
  const overflow = await js(`{
    const page = document.querySelector("#app-content");
    Math.max(document.documentElement.scrollWidth - innerWidth, page.scrollWidth - page.clientWidth);
  }`);
  if (overflow > 0) throw new Error(`${where} is ${overflow}px wider than the screen`);
};

await js(`addEventListener("pointerdown", (e) => { window.lastTap = [e.clientX, e.clientY, e.target.outerHTML.slice(0, 120)].join(" "); }, true)`);
shot("1-first-launch");
const started = Date.now();
await until("the books", 420, () => js(`${count(".book-card")} === 8`));
console.log(`    after ${Math.round((Date.now() - started) / 1000)} s`);
if (adb("shell", "run-as", APP, "ls", "cache").toString().includes("_assets")) throw new Error("The packed copy is still in the cache");
await sleep(4000); // the emulator paints it late
shot("2-home");
await fits("Home");
const top = await js(`document.querySelector("#title").getBoundingClientRect().top * devicePixelRatio`);
console.log(`    the title starts at ${top}px`);
if (top < 60) throw new Error("The title is under the status bar");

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
const activities = () => adb("shell", "dumpsys", "activity", "activities").toString();
// Back once closed the whole app here, one time in four
for (let round = 1; round <= 5; round++) {
  await tap("[data-picture]");
  await until("a picture", 5, () => js(`document.querySelector(".picture img")?.naturalWidth === 1080 && !document.querySelector("[data-do=share]").disabled`));
  await sleep(3000); // the emulator paints it late
  if (round === 1) shot("4-picture");
  await tap("[data-do=share]");
  await until("the share window of Android", 30, () => /topResumedActivity.*(chooser|resolver|intentresolver)/i.test(activities()));
  await sleep(1500);
  if (round === 1) shot("4-share");
  back();
  await until("the app after sharing", 15, () => /topResumedActivity.*app\.sayed\.hadith/.test(activities()));
  const shared = adb("shell", "run-as", APP, "sh", "-c", "'wc -c cache/*.png cache/pictures/*.png'").toString();
  console.log(shared);
  if ([...shared.matchAll(/(\d+) cache/g)].some(([, bytes]) => Number(bytes) < 10000)) throw new Error("The shared picture is empty");
  if (await js(`document.querySelector(".picture [role=status]").textContent`)) throw new Error("Sharing showed an error");
  back();
  await until("the hadith after Back from the picture", 15, () => js(`${count("dialog")} === 0 && ${count(".copy-link")} === 1`));
}
back();
await until("the results after Back", 30, () => js(`${count("#results .hadith")} === 20`));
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
// Quick readers: Back must never leave the app from inside a book
for (let i = 0; i < 10; i++) {
  await tap(".book-card");
  await until(`chapters, round ${i + 1}`, 30, () => js(`${count(".chapter-card")} > 50`));
  await tap(".chapter-card");
  await until("hadiths", 30, () => js(`${count(".hadith")} > 5`));
  back();
  await until("chapters", 15, () => js(`${count(".chapter-card")} > 50`));
  back();
  await until("home", 15, () => js(`${count(".book-card")} === 8`));
  await sleep(500);
  // A picture on the first page: Back closes it and stays in the app
  await tap("#today [data-picture]");
  await until("a picture on the home page", 10, () => js(`document.querySelector(".picture img")?.naturalWidth === 1080`));
  back();
  await until("home without the picture", 15, () => js(`${count("dialog")} === 0 && ${count(".book-card")} === 8`));
  if (i === 9) await tap("[data-keep]");
  if (!/topResumedActivity.*app\.sayed\.hadith/.test(activities())) throw new Error("Back closed the app");
}

// Android closes an app together with a service it uses, and this one is offline
const used = adb("shell", "dumpsys", "activity", "processes", APP).toString();
if (/com\.google\.android\.gms\/\.fonts/.test(used)) throw new Error("The app uses the font service of Google Play services");

if (/permission\.INTERNET/.test(adb("shell", "dumpsys", "package", APP).toString())) throw new Error("The app may go online");

await tap("#nav-settings");
await until("settings", 15, () => js(`${count(".settings")} === 1`));
await tap("[name=theme][value=Light]");
await until("the light theme", 15, () => js(`document.documentElement.dataset.theme === "light"`));
await sleep(500);
shot("7-settings-light");
await fits("Settings");
await tap("#to-about");
await until("About", 15, () => js(`location.hash === "#/about"`));
await sleep(500);
shot("8-about");
await fits("About");
if (await js(count("#download"))) throw new Error("Download is shown on a phone");
back();
await until("settings after About", 15, () => js(`${count(".settings")} === 1`));
back();
await until("home after About", 15, () => js(`${count(".book-card")} === 8`));
back();
await until("Back on the first screen leaves the app", 15, () =>
  !adb("shell", "dumpsys", "activity", "activities").toString().match(/topResumedActivity.*app\.sayed\.hadith/));
socket.close();

adb("shell", "am", "force-stop", APP);
await sleep(2000);
const opened = Number(adb("shell", "date", "+%s%3N").toString());
adb("shell", "am", "start", "-W", "-n", `${APP}/.MainActivity`);
const again = await until("the app process after a restart", 15, running);
adb("forward", "tcp:9223", `localabstract:webview_devtools_remote_${again}`);
const fresh = await until("the page after a restart", 15, async () =>
  (await (await fetch("http://127.0.0.1:9223/json")).json()).find((p) => p.type === "page"));
await sleep(3000);
const second = new WebSocket(fresh.webSocketDebuggerUrl);
await new Promise((resolve, reject) => Object.assign(second, { onopen: resolve, onerror: reject }));
const [ready, page2] = await new Promise((resolve) => {
  second.onmessage = ({ data }) => resolve(JSON.parse(JSON.parse(data).result.result.value));
  second.send(JSON.stringify({ id: 1, method: "Runtime.evaluate", params: { expression:
    `{ const at = performance.getEntriesByName("ready")[0].startTime; JSON.stringify([performance.timeOrigin + at, at]); }` } }));
});
console.log(`ok  START: the home page is ready ${Math.round(ready - opened)} ms after opening the app; our own page took ${Math.round(page2)} ms of it`);
shot("9-second-start");
second.close();
console.log("Android app works");
process.exit(0);
