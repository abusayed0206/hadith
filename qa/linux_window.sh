#!/bin/bash
# Opens the app the way a person does, without automation, and waits until its window really shows
# something. WebDriver screenshots come from inside WebKit and look fine even when the window is blank.
# Run under xvfb-run. Usage: qa/linux_window.sh <app binary or AppImage> <screenshot.png>
set -uo pipefail
export GDK_BACKEND=x11 # otherwise GTK opens the window on a real Wayland desktop if there is one
"$1" > window.log 2>&1 &
app=$!
trap 'kill $app 2> /dev/null' EXIT
for second in $(seq 90); do
  sleep 1
  kill -0 $app 2> /dev/null || { echo "The app closed by itself"; cat window.log; exit 1; }
  import -silent -window root "$2" || continue
  colours=$(identify -format %k "$2")
  if [ "$colours" -gt 50 ]; then
    sleep 1
    import -silent -window root "$2"
    echo "Window shows the app after $second s ($colours colours)"
    exit 0
  fi
done
echo "The window is still blank after 90 s ($colours colours)"
cat window.log
exit 1
