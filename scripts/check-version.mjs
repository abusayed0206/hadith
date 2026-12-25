// Fails unless every file agrees on the version. With an argument, that version must match it too.
import { readFileSync } from "node:fs";

const text = (file) => readFileSync(file, "utf8").replace(/\r/g, "");
const json = (file) => JSON.parse(text(file));

const version = json("src-tauri/tauri.conf.json").version;
const found = {
  "package.json": json("package.json").version,
  "package-lock.json": json("package-lock.json").version,
  "src-tauri/Cargo.toml": text("src-tauri/Cargo.toml").match(/^version = "(.+)"/m)[1],
  "src-tauri/Cargo.lock": text("src-tauri/Cargo.lock").match(/name = "hadith-bangla"\nversion = "(.+)"/)[1],
};
if (process.argv[2]) found["release tag"] = process.argv[2].replace(/^v/, "");

const wrong = Object.entries(found).filter(([, value]) => value !== version);
const [major, minor, patch] = version.split(".").map(Number);
const code = major * 1000000 + minor * 1000 + patch;
const androidCode = json("src-tauri/tauri.android.conf.json").bundle.android.versionCode;
if (androidCode !== code) wrong.push(["Android versionCode", `${androidCode} (expected ${code})`]);

// The update reminder in the app counts from this day
const released = text("src/release.ts").match(/RELEASED = "(.+)"/)[1];
if (process.argv[2] && Math.abs(Date.now() - new Date(released)) > 21 * 86400000) wrong.push(["RELEASED in src/release.ts", `${released} (expected about today)`]);

if (wrong.length) {
  console.error(`tauri.conf.json has ${version}, but:`);
  for (const [file, value] of wrong) console.error(`  ${file}: ${value}`);
  process.exit(1);
}
console.log(`Version ${version} everywhere`);
