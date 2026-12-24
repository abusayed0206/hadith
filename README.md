# Hadith Bangla (হাদিস বাংলা)

Read and search 37,735 hadiths from 8 books in Bangla, Arabic and English, without internet. Free, with no ads, no account and no tracking.

- **Read online:** [hadith.sayed.app](https://hadith.sayed.app)
- **Author:** Abu Sayed, [sayed.app](https://sayed.app)
- **Help:** [hello@sayed.app](mailto:hello@sayed.app)

A computer compared the texts with independent copies and marks the doubtful ones. No scholar has reviewed this collection yet: see [About the data](https://hadith.sayed.app/data).

**Version 0.1.0 shows many Bangla translations beside the wrong hadith.** This is corrected in 0.2.0, which is not released yet.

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

The macOS app is not notarized by Apple. Try to open it once, then go to **System Settings > Privacy & Security** and choose **Open Anyway**.

## License

[MIT](LICENSE) for the code. The hadith texts and fonts are not covered by it: see [NOTICE.md](NOTICE.md). [Privacy policy](PRIVACY.md).
