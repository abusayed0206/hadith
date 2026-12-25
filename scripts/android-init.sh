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
# Both system bars lie on the app's dark green, so their icons must be light in every theme.
activity=$(find src-tauri/gen/android/app/src/main/java -name MainActivity.kt)
bars='androidx.activity.SystemBarStyle.dark(android.graphics.Color.TRANSPARENT)'
sed -i.bak "s/enableEdgeToEdge()/enableEdgeToEdge($bars, $bars)/" "$activity" && rm "$activity.bak"
grep -q 'SystemBarStyle' "$activity"
# The app's green from the first moment, instead of a white screen
themes=$(find src-tauri/gen/android/app/src/main/res -name 'themes.xml')
sed -i.bak 's|</style>|  <item name="android:windowBackground">#0c3b38</item>\
    </style>|' $themes
grep -L 'windowBackground' $themes | grep . && exit 1
find src-tauri/gen/android/app/src/main/res -name '*.bak' -delete
