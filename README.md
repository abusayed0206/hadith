<div align="center">

<img src="public/logo.png" width="128" height="128" alt="">

# Hadith Bangla<br>হাদিস বাংলা

Read and search 37,735 hadiths from 8 books in Bangla, Arabic and English, without internet.<br>
Free, with no ads, no account and no tracking.

[![Release](https://img.shields.io/github/v/release/abusayed0206/hadith?color=0b5a52)](https://github.com/abusayed0206/hadith/releases/latest)
[![CI](https://github.com/abusayed0206/hadith/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/abusayed0206/hadith/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/code-MIT-0b5a52)](LICENSE)

**[Download](https://github.com/abusayed0206/hadith/releases/latest)** · **[Read online](https://hadith.sayed.app)** · **[About the data](https://hadith.sayed.app/data)** · **[Report a mistake](https://github.com/abusayed0206/hadith/issues)**

<img src="docs/listings/windows/bn/1-home.png" width="800" alt="The home page on Windows, with the hadith of the day and the books">

</div>

## Download

| System | File on the [latest release](https://github.com/abusayed0206/hadith/releases/latest) |
|---|---|
| Windows 10 and 11 | `_x64-setup.exe` |
| Android | `.apk` |
| Mac with Apple Silicon (M1 or newer) | `_aarch64.dmg` |
| Mac with Intel | `_x64.dmg` |
| Linux, x64 and arm64 | `.deb`, `.rpm` or `.AppImage` |

The app is also in the [Microsoft Store](https://apps.microsoft.com/detail/9p7l7bvszjq3). F-Droid is planned.

On Windows you can also install the Store version with winget:

```powershell
winget install 9P7L7BVSZJQ3 --source msstore
```

- **Windows** may show a SmartScreen warning, because the installer is not signed. Choose **More info**, then **Run anyway**.
- **macOS** blocks the app the first time, because it is not notarized by Apple. Go to **System Settings > Privacy & Security** and choose **Open Anyway**.

> [!IMPORTANT]
> Version 0.1.0 shows many Bangla translations beside the wrong hadith. This is corrected from 0.2.0 on. If **Settings** shows 0.1.0, also after a Store update, please install the latest release.

## Features

- **Search** in Bangla, Arabic or English, or type a reference such as `বুখারী ৫২` or `bukhari 52`
- **Narrow a search** by book, chapter, narrator or grade
- **Hadith of the day**, and a link back to where you stopped reading
- **Keep** hadiths in your own list
- **Copy** a hadith with its reference, grades and link
- **Make a picture** for a post or a story, or a 4K wallpaper on a computer
- **Read comfortably** with three text sizes, light and dark, and menus in Bangla or English
- **See the doubts:** grades, and notes where a text is missing or doubtful
- **Offline:** on Android the app does not even have permission to use the internet

## Screenshots

<div align="center">
<table>
  <tr>
    <td><img src="fastlane/metadata/android/bn/images/phoneScreenshots/1-home.png" width="200" alt="Home on a phone"></td>
    <td><img src="fastlane/metadata/android/bn/images/phoneScreenshots/3-hadith.png" width="200" alt="A hadith on a phone"></td>
    <td><img src="fastlane/metadata/android/bn/images/phoneScreenshots/4-picture.png" width="200" alt="Making a picture of a hadith"></td>
    <td><img src="fastlane/metadata/android/bn/images/phoneScreenshots/7-dark.png" width="200" alt="The dark theme"></td>
  </tr>
</table>

<table>
  <tr>
    <td align="center"><img src="docs/listings/macos/bn/1-home.png" width="400" alt="Home on a Mac"><br>macOS</td>
    <td align="center"><img src="docs/listings/linux/bn/3-hadith.png" width="400" alt="A hadith on Linux"><br>Linux</td>
  </tr>
</table>
</div>

## The books

Sahih al-Bukhari, Sahih Muslim, Sunan Abi Dawud, Jami' al-Tirmidhi, Sunan al-Nasa'i, Sunan Ibn Majah, Muwatta Malik and Sunan al-Daraqutni.

A computer compared the texts with independent copies and marks the doubtful ones. **No scholar has reviewed this collection yet**, and the Bangla chapter names are drafts. Ask a scholar about rulings. If you find a mistake, please [report it](https://github.com/abusayed0206/hadith/issues).

The texts come from Islamic Foundation Bangladesh, [hadith-api](https://github.com/fawazahmed0/hadith-api), [hadith-json](https://github.com/AhmedBaset/hadith-json) and [Open-Hadith-Data](https://github.com/mhashim6/Open-Hadith-Data).

## Development

Tauri 2 (Rust) with TypeScript and Tailwind. You need Node.js 22, Python 3.12, Rust, and the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) for your system.

```sh
python data/build.py   # makes the database from data/master
npm ci
npm run tauri dev
```

| Folder | Content |
|---|---|
| `data/` | The master copy of all texts, with checks. See [data/README.md](data/README.md) |
| `src/`, `src-tauri/` | Interface, and the Rust code that unpacks, reads and searches the database ([db.md](db.md)) |
| `qa/` | Tests that use the finished app on each platform |
| `site/` | The website |

The **Release** workflow builds and tests every platform. App ID: `app.sayed.hadith`. The Microsoft Store package keeps its first ID, `abusayed.dev.HadithBangla`, because a published ID cannot change.

## License

[MIT](LICENSE) for the code. The hadith texts and fonts are not covered by it: see [NOTICE.md](NOTICE.md). [Privacy policy](PRIVACY.md).

## Contact

Abu Sayed, [sayed.app](https://sayed.app), [hello@sayed.app](mailto:hello@sayed.app)
