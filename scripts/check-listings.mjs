// Fails if a store text is missing or longer than Google Play and F-Droid allow.
import { existsSync, readFileSync } from "node:fs";

const code = JSON.parse(readFileSync("src-tauri/tauri.android.conf.json", "utf8")).bundle.android.versionCode;
const limits = { "title.txt": 30, "short_description.txt": 80, "full_description.txt": 4000, [`changelogs/${code}.txt`]: 500 };
let failed = false;
for (const language of ["en-US", "bn"]) {
  for (const [file, limit] of Object.entries(limits)) {
    const path = `fastlane/metadata/android/${language}/${file}`;
    const length = existsSync(path) ? readFileSync(path, "utf8").trim().length : 0;
    const ok = length > 0 && length <= limit;
    if (!ok) failed = true;
    console.log(`${ok ? "ok  " : "FAIL"} ${path}: ${length} of ${limit}`);
  }
}
process.exit(failed ? 1 : 0);
