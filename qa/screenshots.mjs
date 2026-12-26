// Takes the store pictures from the installed Windows app, through WebView2's DevTools connection.
// Phones and tablets get their own layout, because the app chooses it from the browser's name.
// Usage: node qa/screenshots.mjs <HadithBangla.exe>      It changes the app's settings.
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdirSync, writeFileSync } from "node:fs";
import { takeScreens } from "./screens.mjs";

const PHONE = "Mozilla/5.0 (Linux; Android 16; Pixel 10a) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0 Mobile Safari/537.36";
const android = (language, folder) => `fastlane/metadata/android/${language === "en" ? "en-US" : "bn"}/images/${folder}`;
// Google Play allows phones at most twice as high as wide, and tablets only 9:16
const formats = [
  { width: 360, height: 720, scale: 3, agent: PHONE, folder: (l) => android(l, "phoneScreenshots") },
  { width: 576, height: 1024, scale: 2, agent: PHONE, folder: (l) => android(l, "sevenInchScreenshots") },
  { width: 792, height: 1408, scale: 2, agent: PHONE, folder: (l) => android(l, "tenInchScreenshots") },
  { width: 1280, height: 720, scale: 1.5, agent: "", folder: (l) => `docs/listings/windows/${l}` },
];

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const app = spawn(process.argv[2], [], {
  env: { ...process.env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: "--remote-debugging-port=9333" },
});
let target;
for (let i = 0; i < 100 && !target; i++) {
  await sleep(200);
  const pages = await fetch("http://127.0.0.1:9333/json").then((r) => r.json()).catch(() => []);
  target = pages.find((page) => page.type === "page");
}
const socket = new WebSocket(target.webSocketDebuggerUrl);
await once(socket, "open");
let id = 0;
const waiting = new Map();
socket.addEventListener("message", ({ data }) => {
  const message = JSON.parse(data);
  waiting.get(message.id)?.(message.result ?? message);
});
const send = (method, params = {}) => new Promise((done) => {
  waiting.set(++id, done);
  socket.send(JSON.stringify({ id, method, params }));
});
const js = async (expression) => {
  const { result, exceptionDetails } = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (exceptionDetails) throw new Error(exceptionDetails.exception.description);
  return result.value;
};
const capture = async (path) => writeFileSync(path, Buffer.from((await send("Page.captureScreenshot")).data, "base64"));
const agent = await js("navigator.userAgent");

try {
  for (const format of formats) {
    await send("Emulation.setDeviceMetricsOverride", { width: format.width, height: format.height, deviceScaleFactor: format.scale, mobile: false });
    await send("Emulation.setUserAgentOverride", { userAgent: format.agent || agent });
    for (const lang of ["bn", "en"]) {
      await js("(location.hash = '#/')");
      await send("Page.reload");
      await sleep(1500);
      const folder = format.folder(lang);
      mkdirSync(folder, { recursive: true });
      await takeScreens({ js, shot: (name) => capture(`${folder}/${name}.png`) }, lang);
      console.log(`ok  ${folder}`);
    }
  }

  // The wide picture at the top of a Google Play page
  await send("Emulation.setUserAgentOverride", { userAgent: agent });
  await send("Emulation.setDeviceMetricsOverride", { width: 1024, height: 500, deviceScaleFactor: 1, mobile: false });
  await js("(location.hash = '#/')");
  await send("Page.reload");
  await sleep(1500);
  const books = await js(`[...document.querySelectorAll(".binding")].slice(0, 4).map((b) => b.outerHTML)`);
  for (const [lang, name, line] of [["bn", "হাদিস বাংলা", "৩৭,৭৩৫টি হাদিস, ইন্টারনেট ছাড়াই"], ["en", "Hadith Bangla", "37,735 hadiths, without internet"]]) {
    await js(`document.body.innerHTML = ${JSON.stringify(`
      <div style="position:fixed;inset:0;display:grid;grid-template-columns:1fr 470px;align-items:center;gap:30px;padding:0 48px 0 64px;background:#0c3b38;color:#fff;font-family:'Noto Serif Bengali',serif">
        <div><img src="/logo.png" width="104" height="104" style="margin-bottom:18px"><p style="font-size:60px;font-weight:700;line-height:1.3">${name}</p><p style="margin-top:14px;font-size:27px;line-height:1.5;color:#bcd6d1">${line}</p></div>
        <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:18px 22px;padding-inline:50px">${books.join("")}</div>
      </div>`)}`);
    await sleep(700);
    await capture(`${android(lang, "featureGraphic.png")}`);
    console.log(`ok  feature graphic ${lang}`);
  }
} finally {
  app.kill();
}
process.exit(0);
