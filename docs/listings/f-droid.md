# F-Droid submission

Recipe: `docs/fdroid/app.sayed.hadith.yml`. Texts and pictures: `fastlane/metadata/android`. The F-Droid workflow builds the recipe twice, and the release publishes that build with our signature.

## Labels F-Droid shows
- NonFreeAssets: the MIT licence covers the code, not the hadith texts.
- NonFreeNet: the optional AI link.

## Before submitting
- [x] Licence file and `NOTICE.md`
- [x] F-Droid workflow: both builds identical (run 51860580153, 26 December 2026), and the release checks that our signature fits them. Without this, F-Droid signs with its own key, and that cannot be changed later.
- [ ] Release the tag, with the APK attached
- [ ] In the merge request, replace `commit: v0.2.0` with the full commit hash, and use LF line endings
- [ ] After the [Quran app](https://gitlab.com/fdroid/fdroiddata/-/merge_requests/61961) is accepted: open the merge request titled "New app: Hadith Bangla" in `fdroid/fdroiddata`, from a public fork, one app per request
