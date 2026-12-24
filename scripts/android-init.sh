#!/bin/sh
# Creates the Android project in src-tauri/gen/android. It holds nothing hand-written, so it is not committed.
set -e
npm run tauri -- android init --ci
npm run tauri -- icon src-tauri/icons/icon.png
# F-Droid rejects the dependency list that Gradle encrypts for Google.
cat >> src-tauri/gen/android/app/build.gradle.kts <<'E'

android {
    dependenciesInfo {
        includeInApk = false
    }
}
E
