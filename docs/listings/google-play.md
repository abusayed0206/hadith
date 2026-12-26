# Google Play listing

App ID `app.sayed.hadith` (can never change after publishing). Texts and pictures are in `fastlane/metadata/android`; use `docs/listings/google-play-icon.png` as the icon, because Google Play makes the corners of the round one black.

| Field | Value |
|---|---|
| Category | Books & Reference |
| Contact email | hello@sayed.app |
| Website | https://sayed.app |
| Privacy policy | https://hadith.sayed.app/privacy |
| Price | Free |

## App content answers
- **Ads:** none
- **App access:** everything is available without a login
- **Data safety:** no data collected and none shared. The app has no permission to use the internet.
- **Target audience:** 13 and over. Not directed at children.
- **Content rating:** reference app with religious texts, without pictures of people

## Before the first open test or production release
- [ ] In Play App Signing, choose to provide your own key (`hadith-release.jks`). Later it is too late: Google creates another key, and people cannot switch between Play and the APK without uninstalling.
- [ ] Register the app and key for Android developer verification in Play Console
- [x] Link to the privacy policy inside the app (About page): Google Play requires it
- [x] No update button in the Play version: Google Play does not want apps to lead to updates elsewhere. `HADITH_STORE=play` does this in the build
- [ ] Make the upload key once. It is separate from the signing key; secrets `PLAY_UPLOAD_KEYSTORE_BASE64` and `PLAY_UPLOAD_PASSWORD`, alias `upload`
- [ ] Build with `gh workflow run release.yml -f play=true` and upload that `.aab`, not the one from the 0.2.0 release
- [ ] Answer the content rating questionnaire (IARC terms) and the AI asset question
- [ ] Closed test, then apply for production access
