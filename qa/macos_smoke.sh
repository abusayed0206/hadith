#!/bin/bash
# Installs the app from the .dmg and opens it twice. WKWebView has no WebDriver, so the finished
# database and the screenshots are the evidence; look at the screenshots as well.
# Usage: bash qa/macos_smoke.sh <file.dmg> <arm64|x86_64>
set -euo pipefail

app="/Applications/Hadith Bangla.app"
data="$HOME/Library/Application Support/app.sayed.hadith"

mount=$(mktemp -d)
hdiutil attach -quiet -nobrowse -mountpoint "$mount" "$1"
cp -R "$mount/Hadith Bangla.app" /Applications/
hdiutil detach -quiet "$mount"
codesign --verify --deep --strict "$app"
lipo "$app/Contents/MacOS/"* -verify_arch "$2"

shot() {
  pgrep -f "$app" > /dev/null || { echo "The app is not running"; exit 1; }
  screencapture -x "macos-$2-$1.png"
}

open "$app"
sleep 5
shot 1-first-launch "$2"
for _ in $(seq 180); do ls "$data"/hadith-*.sqlite > /dev/null 2>&1 && break; sleep 1; done
db=$(ls "$data"/hadith-*.sqlite)
hadiths=$(sqlite3 "$db" 'SELECT count(*) FROM hadiths')
echo "Database has $hadiths hadiths"
[ "$hadiths" -gt 37000 ]
[ ! -e "$data/hadith.tmp" ]
sleep 5
shot 2-home "$2"
# Only for the screenshot: a Mac may refuse key presses from a script
osascript -e 'tell application "System Events"' -e 'keystroke "k" using command down' -e 'delay 1' \
  -e 'keystroke "fasting"' -e 'key code 36' -e 'end tell' || true
sleep 4
shot 2-search "$2"

osascript -e 'tell application "Hadith Bangla" to quit'
sleep 3
made=$(stat -f %m "$db")
open "$app"
sleep 10
shot 3-second-launch "$2"
[ "$(stat -f %m "$db")" = "$made" ] || { echo "The database was unpacked again"; exit 1; }

# Pictures for the website, in both languages: only the window, without the desktop
osascript -e 'tell application "Hadith Bangla" to quit'
sleep 2
settings="$data/settings.json"
for language in Bn En; do
  texts='"Ar","Bn"'; word=রোযা; folder=screens/bn
  [ "$language" = Bn ] || { texts='"Ar","Bn","En"'; word=fasting; folder=screens/en; }
  mkdir -p "$folder"
  for theme in Light Dark; do
    printf '{"ui_language":"%s","content_languages":[%s],"theme":"%s","last":"bukhari-8"}' "$language" "$texts" "$theme" > "$settings"
    open "$app"
    sleep 5
    window() {
      box=$(osascript -e 'tell application "System Events" to tell process "Hadith Bangla" to get {position, size} of window 1' | tr -d ' ')
      screencapture -x -R"$box" "$folder/$1.png"
    }
    window "home-$theme" || true
    if [ "$theme" = Light ]; then
      printf '%s' "$word" | pbcopy
      osascript -e 'tell application "System Events"' -e 'keystroke "k" using command down' -e 'delay 1' \
        -e 'keystroke "v" using command down' -e 'key code 36' -e 'end tell' || true
      sleep 4
      window search || true
    fi
    osascript -e 'tell application "Hadith Bangla" to quit'
    sleep 2
  done
done
echo "macOS app works"
