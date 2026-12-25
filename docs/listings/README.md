# Store listings

The texts are the same for every store. Pictures are taken from the real app with `qa/screenshots.mjs`.

| Where | What |
|---|---|
| `fastlane/metadata/android/en-US`, `bn` | Title, descriptions, news and pictures for F-Droid and Google Play. The folder names are fixed by both |
| `docs/listings/windows`, `macos`, `linux` | Pictures for each system, in `en` and `bn` |
| `docs/listings/*.md` | What to fill in at each store |

`node scripts/check-listings.mjs` stops a release with a missing or too long text.
