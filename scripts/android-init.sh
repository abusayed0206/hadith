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
# Our own main window. Both system bars lie on the app's dark green, so their icons must be light in every theme.
# Back goes straight to the page: through Tauri's listener it sometimes closed the app after a picture was shared.
activity=$(find src-tauri/gen/android/app/src/main/java -name MainActivity.kt)
cat > "$activity" <<'E'
package app.sayed.hadith

import android.annotation.SuppressLint
import android.graphics.Color
import android.os.Bundle
import android.webkit.WebView
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge

class MainActivity : TauriActivity() {
  private var page: WebView? = null

  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge(SystemBarStyle.dark(Color.TRANSPARENT), SystemBarStyle.dark(Color.TRANSPARENT))
    super.onCreate(savedInstanceState)
  }

  override fun onWebViewCreate(webView: WebView) {
    page = webView
  }

  @SuppressLint("MissingSuperCall")
  @Deprecated("Android 16 has a newer way, which the manifest turns off so that all versions behave the same")
  override fun onBackPressed() {
    val view = page
    if (view == null) {
      moveTaskToBack(true)
      return
    }
    view.evaluateJavascript("window.goBack ? window.goBack() : false") { wentBack ->
      if (wentBack != "true") moveTaskToBack(true)
    }
  }
}
E
# The app's green from the first moment, instead of a white screen
themes=$(find src-tauri/gen/android/app/src/main/res -name 'themes.xml')
sed -i.bak 's|</style>|  <item name="android:windowBackground">#0c3b38</item>\
    </style>|' $themes
grep -L 'windowBackground' $themes | grep . && exit 1
find src-tauri/gen/android/app/src/main/res -name '*.bak' -delete
# AppCompat asks Google Play services for an emoji font at every start. The app is offline and needs none,
# and Android would close it whenever Play services restart.
manifest=src-tauri/gen/android/app/src/main/AndroidManifest.xml
grep -q 'xmlns:tools' $manifest || sed -i.bak 's|<manifest |<manifest xmlns:tools="http://schemas.android.com/tools" |' $manifest
sed -i.bak 's|</application>|  <provider android:name="androidx.startup.InitializationProvider"\
            android:authorities="${applicationId}.androidx-startup" android:exported="false" tools:node="merge">\
            <meta-data android:name="androidx.emoji2.text.EmojiCompatInitializer" tools:node="remove" />\
        </provider>\
    </application>|' $manifest
rm -f $manifest.bak
grep -q 'EmojiCompatInitializer' $manifest
# The app never goes online, so Android may as well forbid it
sed -i.bak 's|<uses-permission android:name="android.permission.INTERNET" */>|<uses-permission android:name="android.permission.INTERNET" tools:node="remove" />|' $manifest
rm -f $manifest.bak
grep -q 'INTERNET" tools:node="remove"' $manifest
sed -i.bak 's|<application|<application android:enableOnBackInvokedCallback="false"|' $manifest
rm -f $manifest.bak
grep -q 'enableOnBackInvokedCallback="false"' $manifest
