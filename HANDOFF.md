# Handoff: building and publishing Hadith Bangla

Written 24 December 2026. It explains how to turn this Windows app into one release for Windows, Linux, macOS and Android, and how to submit it to each store.

**Template:** [`lawsofbangladesh/apps`](https://github.com/lawsofbangladesh/apps) (your Laws app). Its release 0.2.0 went through this whole pipeline on 24 December 2026, in about 15 minutes. Copy from there first. The Quran app ([`abusayed0206/banglaquran-apps`](https://github.com/abusayed0206/banglaquran-apps)) is the second example, mainly for F-Droid.

> **Update, 25 December 2026.** Section 3 is done, the app has a new design ([DESIGN.md](DESIGN.md)), and the pipeline in section 4 is in place except F-Droid, the store texts and `check-listings.mjs`. The repository is public. The Release workflow builds and tests Windows, Linux, macOS and Android ([first complete run](https://github.com/abusayed0206/hadith/actions/runs/51690538528)). The database is made by `python data/build.py` in the workflow, not committed. Without the signing secrets a manual run gives a `TEST-ONLY` APK with a throwaway key, and a tag stops. Sections 1, 3 and 12 describe the state before this.

> **Update, 26 December 2026.** [0.2.0](https://github.com/abusayed0206/hadith/releases/tag/v0.2.0) is published on GitHub for Windows, Linux, macOS and Android, and the website links to its files. The F-Droid pipeline and the store texts and pictures are ready. Nothing has been submitted to a store: the next step is the Microsoft Store update, then see section 9.

**Rule:** never build Android, Windows or Rust on the PC without asking Abu Sayed first. Use GitHub Actions. Never tag, release or submit to a store until they ask.

## 1. Where things stand

| Part | State |
|---|---|
| Hadith data | Done, in `data/`. `python data/build.py` writes `data/out/hadith.sqlite.gz` (about 30 MB, 184 MB unpacked) |
| Website | Live at [hadith.sayed.app](https://hadith.sayed.app), from the private repository `lawsofbangladesh/hadith-site` |
| Windows app | 0.1.0 is in the Microsoft Store. It still uses the **old** database, where most Bangla texts stand beside the wrong hadith |
| Linux, macOS, Android | Not started |
| Branch | Everything is on `main` |

**The first release must fix the data for existing users.** That matters more than the new platforms.

## 2. Names and IDs

An app ID can never change after publishing. Check these before the first release.

| | Value | Status |
|---|---|---|
| Microsoft Store package ID | `abusayed.dev.HadithBangla` | Fixed: it is the published one |
| Microsoft Store publisher | `CN=8EA73F0A-0DC1-449F-A896-493A34649C49` | Fixed |
| Microsoft Store name | `Hadith Bangla` | Published. Also reserved: বাংলা হাদিস, হাদিস বাংলা, Bangla Hadith |
| Windows program file | `HadithBangla.exe` | Published |
| ID on every other platform | `app.sayed.hadith` | Decided 24 December 2026 |
| Phone label | `Hadith Bangla` | Proposed |
| Help address | hello@sayed.app | |

## 3. What the app needs first

Do these in order. Each one can be tested on Windows before any new platform is added.

1. **Repair what changed on `main` after the 0.1.0 release:**
   - `src-tauri/tauri.conf.json`: `productName` is now "Hadith Bangla - হাদিস বাংলা", which is not a reserved Store name, and `mainBinaryName` is gone. Put back `"productName": "Hadith Bangla"` and `"mainBinaryName": "HadithBangla"`.
   - `src-tauri/.cargo/config.toml`: `rustc-wrapper = "sccache"` stops every build on a machine without sccache, such as GitHub, F-Droid, Linux and macOS. Remove it.
   - `src-tauri/gen/windows/Assets/Wide310x150Logo.png` is now a solid black picture. Copy `src-tauri/icons/Wide310x150Logo.png` over it, and look at the other logos there too.
2. **Switch to the new database.** The tables are different, so every query in `src-tauri/src/commands/` changes. The new tables are described in `data/README.md` and `data/build.py`; `db.md` describes the old ones and must be rewritten.
3. **Replace the unpacking code** in `src-tauri/src/db_setup.rs`. Today it unpacks only if no file exists, so people who update would **keep the old, wrong data forever**. It must:
   - unpack again when the packed database is newer (keep the version or checksum beside the file)
   - unpack to a temporary file, then rename it, so that a closed app never leaves half a database
   - create the search index after unpacking, with `SEARCH` from `data/build.py` (it is not packed, to save space)
   - delete the old `unified_hadith.sqlite`
   - do this off the main thread and show progress
4. **Make it work on Android.** `File::open` on a packed file fails there, because Android keeps packed files inside the APK. The [Tauri guide](https://v2.tauri.app/develop/resources/) says to read them with the file system plugin (`app.fs()`), which is not installed yet. If that gives trouble, `include_bytes!` works everywhere, but the APK then holds the database once per processor type.
5. **Pack the database in every build.** It must be in `bundle.resources`. `data/out/` is not in git, so either commit the `.gz` as `src-tauri/resources/` does today, or run `python data/build.py` in the workflow. F-Droid builds from source, so it must also work there without any download.
6. **Android library type:** add `cdylib` to `crate-type` in `src-tauri/Cargo.toml`.
7. **Phone screens:** check every page at 360 pixels wide, with the Android back button and the status bar.
8. **"Download database" button:** `commands/download.rs` saves to a normal file path. Hide it on phones, or rewrite it.
9. **Security:** `csp` is `null`. Copy the policy from the Laws app.
10. **Small things:** remove the unused React packages. Show the data notes, the hadith link and the share card (see `site/share.js`).

## 4. Setting up the pipeline

Copy these from the Laws app and replace its names and IDs:

| File | What it does |
|---|---|
| `.github/workflows/release.yml` | Builds and tests everything, then makes one draft release. Replaces our Windows-only file |
| `.github/workflows/ci.yml` | Type check, format, Clippy and tests on every push |
| `.github/workflows/fdroid.yml` | Builds twice the way F-Droid does, and compares |
| `scripts/android-init.sh` | Creates the Android project. It is generated, not committed |
| `scripts/check-version.mjs`, `check-listings.mjs` | Stop a release with wrong versions or too long store texts |
| `qa/` | Starts the real app on each system and takes screenshots. **The checks must be rewritten for our screens** |
| `src-tauri/tauri.android.conf.json` | Phone name and `versionCode` |
| `src-tauri/tauri.windows.conf.json` | Keeps the Store ID and program name |
| `src-tauri/tauri.nsis.conf.json` | Gives the installer the general ID |
| `src-tauri/gen/windows/AppxManifest.xml.template` | Store package, with the reserved name written in |
| `docs/fdroid/`, `docs/listings/`, `fastlane/metadata/android/` | Store recipes, answers, texts and pictures |
| `LICENSE`, `NOTICE.md`, `PRIVACY.md` | All three are missing here |

Then:
- In `check-version.mjs`, replace the crate name `bdlaws` with `hadith-bangla`.
- Add the npm scripts `typecheck` (`tsc --noEmit`) and `msix:build` (`tauri-windows-bundle build`), and update `@choochmeque/tauri-windows-bundle` (Laws uses 0.3, we have 0.1).
- The Laws F-Droid build is pinned to Rust 1.99.1, Node 26.13.1, Java 21 and NDK 29.0.14206865. Keep one set of versions everywhere.
- **Old Windows installer users:** 0.1.0 used `abusayed.dev.HadithBangla` for the installer too. If the installer moves to `app.sayed.hadith`, its settings folder changes. Test an update over 0.1.0 and move the settings, or keep the old ID for the installer.

## 5. Making a release

1. Set the same version in `package.json`, `package-lock.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml` and `src-tauri/Cargo.lock`.
2. Set `RELEASED` in `src/release.ts` to the day of publishing. The six-month update reminder counts from it.
2. Set `versionCode` in `src-tauri/tauri.android.conf.json`: major × 1000000 + minor × 1000 + patch, so 0.2.0 is `2000`.
3. Write `fastlane/metadata/android/{en-US,bn}/changelogs/<versionCode>.txt`, at most 500 characters.
4. Run the check:

```powershell
node scripts/check-version.mjs
```

5. Do a trial run, which builds and tests everything but publishes nothing:

```powershell
gh workflow run release.yml -f fdroid=true
```

6. After Abu Sayed says yes, push the tag. This makes a **draft** release that only people with write access to the repository can see:

```powershell
git tag v0.2.0
```

```powershell
git push origin v0.2.0
```

7. Try the draft files, publish the release on GitHub, then upload to the stores. Then set `RELEASE` in `data/pages.py` and publish the website, so that its home page links to the apps.

The release should hold 12 files plus checksums:

| Platform | Files | Built on |
|---|---|---|
| Windows | NSIS `.exe`, Store `.msixbundle` | `windows-latest` |
| Linux, x64 and arm64 | `.deb`, `.rpm`, `.AppImage` each | `ubuntu-22.04` and `ubuntu-22.04-arm` (old on purpose, so they run on older systems) |
| macOS | `.dmg` for Apple Silicon, `.dmg` for Intel | `macos-latest`, `macos-15-intel` |
| Android | signed `.apk`, signed `.aab` | `ubuntu-latest` |

**Repository:** `abusayed0206/hadith` is private. Standard GitHub runners are free for public repositories; private ones use up monthly minutes, and macOS costs the most. F-Droid needs a public repository anyway.

**Decided: it becomes public.** It is still private today. On 24 December 2026 the whole history was searched, and no keys, passwords or private paths were found. Before switching it on GitHub (Settings > General > Change visibility), add `LICENSE`, `NOTICE.md` and a README that describes the current app. If it should also move to `lawsofbangladesh`, do that first, because the F-Droid recipe and all links use the address.

## 6. Each platform

### Windows installer (NSIS)
- **Build:** `npm run tauri -- build --ci --target x86_64-pc-windows-msvc --bundles nsis --config src-tauri/tauri.nsis.conf.json`
- It is not signed, so Windows SmartScreen may warn. Signing needs a paid certificate. The Store version has no such warning.
- **Submission:** none. It is a download on GitHub.

### Microsoft Store
- **Build:** `npm run msix:build -- --arch x64 --runner npm`, which gives `src-tauri/target/msix/*.msixbundle`. It needs no signing: Microsoft signs it.
- The workflow must stop if the package ID is not `abusayed.dev.HadithBangla` or the name is not reserved. The Laws workflow already checks both.
- **Submission:** [Partner Center](https://partner.microsoft.com/dashboard) > the app > new submission > Packages > upload the `.msixbundle` > update the texts, "What's new" and screenshots (at least 4, 1366 × 768 or larger) > submit.
- The version must be higher than the published 0.1.0.0.

### Linux
- **Build:** `npm run tauri -- build --ci --bundles deb,rpm,appimage`
- **Needs:** `libwebkit2gtk-4.1-dev librsvg2-dev patchelf xdg-utils libfuse2`
- Test the packages on a newer Ubuntu and on Fedora, as the Laws workflow does. Check that Bangla and Arabic show correctly on a system without those fonts.
- The AppImage is far bigger than the others (78 MB in Laws, before our 30 MB database).
- **Submission:** none needed. Flathub or Snap could come later; nothing is prepared for them.

### macOS
- **Build:** `npm run tauri -- build --ci --bundles app,dmg` with `APPLE_SIGNING_IDENTITY: '-'`. This signs without an Apple account. Apple Silicon does not run unsigned apps.
- It is not notarized, so people must open it once, then choose **System Settings > Privacy & Security > Open Anyway**. Say this on the download page.
- To remove the warning, or to use the Mac App Store, a paid Apple Developer account is needed.
- **Submission:** none. It is a download on GitHub.

### Android APK
- **Build:** `sh scripts/android-init.sh`, then `npm run tauri -- android build --apk --aab --target aarch64 armv7 --ci`
- The public APK comes from the F-Droid build, signed with our key. This way the GitHub and F-Droid files are identical.
- People can install it from GitHub. Google is rolling out [developer verification](https://developer.android.com/developer-verification) worldwide in 2027, so register the app ID and key in Play Console.

### Google Play
- **File:** the `.aab` from the release, or from `gh workflow run release.yml -f play=true`. (The one in the 0.2.0 release is not for Google Play.) It must target Android 16 (API 36) or higher, [required since 31 August 2026](https://support.google.com/googleplay/android-developer/answer/11926878), and support 16 KB pages. The workflow checks both.
- **Size:** 30 MB of data is no problem; the [limit](https://support.google.com/googleplay/android-developer/answer/9859372) is 500 MB for the base module.
- **Submission:**
  1. [Play Console](https://play.google.com/console) > Create app > Free, app, Bangla or English.
  2. **App signing: choose your own key before the first open test or production release.** Afterwards it is too late, and people could not switch between Play and the APK without uninstalling.
  3. Fill in App content: no ads, no login, not a government app, no data collected (only true if the app really sends nothing), target age 13 and over, content rating.
  4. Store listing: category Books & Reference, texts from `fastlane/`, privacy policy link, contact address.
  5. Upload to internal testing first, and try it on a real phone.
  6. **Personal accounts created after 13 November 2023** need a [closed test with at least 12 testers for 14 days in a row](https://support.google.com/googleplay/android-developer/answer/14151465) before production. Check which kind of account this is.
- **A `versionCode` can be uploaded only once.** Laws had to make a second build, 2001, because Google did not accept 2000 again.

### F-Droid
- Needs a **public** repository, a free licence for the code, and a build from source without downloads of ready-made programs.
- **Recipe:** copy `docs/fdroid/app.sayed.laws.yml` to `docs/fdroid/app.sayed.hadith.yml`. Change the ID, links, version, `commit` and `AllowedAPKSigningKeys`.
- **Labels:** `NonFreeAssets` for assets whose licence does not allow changes (BCC Purno, if the app keeps it; Quran also uses this label for its texts). `TetheredNet` and `NonFreeNet` only if the app goes online or links to such services.
- Both builds must be identical, otherwise F-Droid signs with its own key, which cannot be changed later.
- **Submission:** fork [`fdroid/fdroiddata`](https://gitlab.com/fdroid/fdroiddata) publicly > add `metadata/app.sayed.hadith.yml` with LF line endings and the full commit hash > open a merge request titled "New app: Hadith Bangla". One app per request. `docs/fdroid/merge-request.md` in the Quran app is a good example.
- F-Droid asks for [six months of public development](https://f-droid.org/docs/Inclusion_Policy/), or proven users, or other apps by the same author there. The Quran request ([61961](https://gitlab.com/fdroid/fdroiddata/-/merge_requests/61961)) is still open. Wait until it is accepted, then mention it.

## 7. The Android key

- The workflow needs three repository secrets: `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD` and `ANDROID_KEY_ALIAS`. They are set.

**Done on 25 December 2026.** Abu Sayed made the key; it and its password are in their own keys folder, and the three secrets are on GitHub. SHA-256 of the certificate: `F1:92:31:D3:6F:BE:B5:93:B4:3E:52:4B:D0:58:4D:B0:2B:82:8A:EA:89:A4:D8:5A:1E:67:AC:93:62:24:FA:0A`. The release workflow refuses any other key. The steps below are only for a loss of the secrets.

**Decided: a new key for this app, with backups in two places.** Only Abu Sayed does this step. Never put the key or password in chat, in git or in a log.

1. Create it, outside this repository. It asks for a password; use a long one and the same for store and key. This needs Java (`keytool`):

```powershell
keytool -genkeypair -v -keystore "$HOME\hadith-release.jks" -alias hadith -keyalg RSA -keysize 4096 -validity 10000
```

2. Back up the file **and** the password in two separate places, for example a password manager that stores files, and a USB stick kept somewhere else. Open both copies once to check them:

```powershell
keytool -list -v -keystore "$HOME\hadith-release.jks"
```

3. Add the three secrets. The second and third commands ask for the value (the alias is `hadith`):

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("$HOME\hadith-release.jks")) | gh secret set ANDROID_KEYSTORE_BASE64 -R abusayed0206/hadith
```

```powershell
gh secret set ANDROID_KEYSTORE_PASSWORD -R abusayed0206/hadith
```

```powershell
gh secret set ANDROID_KEY_ALIAS -R abusayed0206/hadith
```

If the key is lost, people who installed the APK can never update.

- After the first signed build, copy the certificate's SHA-256 into `AllowedAPKSigningKeys`.

## 8. Store texts and pictures

One text for all stores, in `fastlane/metadata/android/en-US` and `bn`:

| File | Limit |
|---|---|
| `title.txt` | 30 characters |
| `short_description.txt` | 80 |
| `full_description.txt` | 4000 |
| `changelogs/<versionCode>.txt` | 500 |

- **Pictures:** icon 512 × 512, Google Play feature graphic 1024 × 500, 4 to 8 phone screenshots at least 1080 wide, and at least 4 Windows screenshots. Take them from the finished app.
- **Privacy policy:** `hadith.sayed.app/privacy` does not exist yet and must be online before the Google Play submission. Add it through `data/pages.py`. The Laws page is an example: [laws.sayed.app/privacy](https://laws.sayed.app/privacy).
- **Credits:** name only the Islamic Foundation and the GitHub repositories, as decided.
- **Be honest about the data:** computers checked it, but no scholar has reviewed it, and the Bangla chapter names are drafts. Take the wording from [hadith.sayed.app/data](https://hadith.sayed.app/data).
- No em dashes in published text.

## 9. Order of work

- [x] Licence, notice and README, then make the repository public
- [x] Android key made (section 7). A second backup outside Yandex Disk is still needed
- [x] Section 3, points 1 to 3: names repaired, new database, safe update. Test an update over 0.1.0
- [x] Section 4: pipeline copied, Windows and Linux building
- [x] macOS
- [x] Android: packed database, phone screens, signing key
- [x] Privacy page, store texts and screenshots: see [docs/listings](docs/listings/README.md)
- [x] Trial run of the whole release, then the tag (0.2.0 published on 26 December 2026)
- [ ] Microsoft Store update first, because its users have the wrong data
- [ ] Google Play test, then production
- [ ] F-Droid, after the Quran app is accepted. Everything is ready: [checklist](docs/listings/f-droid.md)

**Decisions, 24 December 2026**
- App ID `app.sayed.hadith` everywhere, except the Microsoft Store, which keeps `abusayed.dev.HadithBangla`.
- The repository becomes public.
- A new Android key, backed up in two places.
- Licence: Abu Sayed wants it free for everyone and left the choice open. Use **MIT for the code**, as in Laws. `NOTICE.md` should say that MIT covers only the code, and name the sources of the hadith texts and fonts. F-Droid requires a licence file.

**Still open**
- Does the repository stay at `abusayed0206/hadith`, or move to `lawsofbangladesh`?
- Who reads a sample of the data before the release, ideally someone trained in hadith?

## 10. Updating the website

1. Change the data in this repository and run `python data/build.py`, then `python data/pages.py`.
2. Copy the contents of `site/`, except `.gitignore`, into the `hadith-site` checkout, then commit and push. Mintlify publishes in about 2 minutes; search takes 10 to 20.
3. Keep `PER_PAGE = 40` and the English name inside each heading (`## … <span>Muslim 2100</span>`). Without it, search by number dropped from 64 to 40 of 66.

### Changes Abu Sayed plans for the website

| Plan | Where | Good to know |
|---|---|---|
| Hadith menu in the sidebar | `navigation.json`, written by `data/pages.py` | Never edit `navigation.json` by hand; it is overwritten. The preview reads the menu only when it starts |
| MCP instructions | A new page in `data/pages.py`, listed under the "হোম" tab | Address: `https://hadith.sayed.app/mcp`. Show the steps for Claude, ChatGPT and Cursor. The Laws app has a finished MCP screen (`src/components/McpSetup.tsx`) |
| "Open in" other chat apps | `contextual.options` in `site/docs.json` | Now `["copy", "mcp"]`. I removed `view`, `chatgpt`, `claude` and `perplexity` because they stood beside the hadiths. Put back what you want. `"display": "header"` moves them into a small menu at the title, which is calmer |
| SEO check | `data/pages.py` for titles and descriptions, `site/docs.json` for the rest | See below |

**SEO reading, 24 December 2026.** Good: all 1,161 pages are in the site map, official addresses use `hadith.sayed.app`, and every page has one main heading and a description. To look at:
- **Pages say they are in English** (`<html lang="en">`), although Bangla leads. The Bangla, Arabic and English texts are marked correctly inside the page. Check whether Mintlify can set the site language to Bangla.
- **Titles are only in Bangla** ("সূর্যগ্রহণের সালাত"), without the book name. Someone searching in English for "Sahih Muslim eclipse prayer" finds these words only in the description. Consider "সূর্যগ্রহণের সালাত, সহিহ মুসলিম".
- The English translation is hidden until the reader chooses it. Google may give hidden text less weight.
- The site is not in Google Search Console yet. Add it and submit `https://hadith.sayed.app/sitemap.xml`.
- `robots.txt` allows AI training (`ai-train=yes`). That is Mintlify's default; decide whether you want it.

**After any change to headings or page texts, test search again.** Ask the MCP for about 20 numbers, such as "Muslim 2100" and "সহিহ মুসলিম ২১০০". This caught a real problem on 24 December.

**Local preview:** `.claude/launch.json` points to a temporary folder and will stop working. Use this instead, in `site/`, and restart it after changing scripts or the menu:

```powershell
npx mint dev
```

## 11. Feedback for the next session

What I would do, and what I learned the hard way:

1. **Update the Windows app first, before any new platform.** People are reading wrong Bangla texts today. A small Windows-only release with the new database helps them weeks earlier than waiting for all platforms.
2. **Have a person read a sample.** The checks compare sources; they cannot judge a translation. Start with `data/review.csv` and three doubtful hadiths: abudawud-1183, ibnmajah-3512 and ibnmajah-3709. Then the 397 drafted chapter names in `data/chapter_names_bn.csv`.
3. **Keep one source of truth.** Correct a text only in `data/`, never on the website or in the app. The build fails if a change is not recorded, and that is on purpose.
4. **Hadith addresses are permanent now.** Links and shared cards point to `/book/chapter#book-number`. Do not change `PER_PAGE`, the chapter numbers or the IDs.
5. **Topic search is only fair.** The right hadith came up for 86 of 132 searches by words, and "actions are judged by intentions" did not find Bukhari 1. In the app, the built-in search index can do better than the website.
6. **Always show grades and doubt notes** wherever a hadith can be shared. The website cards do this; the apps should too.
7. **Test on the real thing.** The search problem, the stale preview and the phone's share menu all looked fine until they were really tried.
8. **Update `AGENTS.md` and `db.md`** before giving this to another agent. They still describe the old database.

## 12. Not verified

- Nothing in sections 3 to 6 has been built for this app yet. The commands come from the Laws app, where they work.
- How long it takes a phone to unpack the database and create the search index.
- Whether the file system plugin reads a 30 MB packed file well on Android.
- Sharing a Story card from a real phone. The Post size worked on a Pixel 10a.
- Store forms change. Check each one on the day.
