#!/bin/bash
# README screenshots: the normal app on an emulator, showing made-up documents restored from a
# backup file. Usage: screenshots.sh <apk>
set -eu
PKG=dev.basalt.paperwork; OUT=$PWD/screenshots
mkdir -p "$OUT"
adb wait-for-device
# Let the emulator settle, and never let a "not responding" pop-up cover a picture.
adb shell settings put global hide_error_dialogs 1
adb shell cmd alarm set-timezone Asia/Karachi || true
sleep 30
adb install -r -g "$1"

adb shell settings put global sysui_demo_allowed 1
demo() { adb shell am broadcast -a com.android.systemui.demo -e command "$@" >/dev/null; }
clean_bar() {
  demo enter
  demo clock -e hhmm "$(adb shell date +%H%M | tr -d '\r')"
  demo battery -e level 100 -e plugged false
  demo network -e mobile hide -e wifi show -e level 4 -e fully true
  demo notifications -e visible false
}
snap() { clean_bar; sleep 2; adb exec-out screencap -p > "$OUT/$1.png"; echo "took $1"; }

find_it() {
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 && adb pull /sdcard/ui.xml /tmp/ui.xml >/dev/null 2>&1 || true
  python3 - "$1" <<'PY'
import html, re, sys
hit = None
for n in re.findall(r'<node [^>]*>', open('/tmp/ui.xml', encoding='utf-8', errors='ignore').read()):
    names = [html.unescape(v).lower() for v in re.findall(r' (?:text|content-desc)="([^"]*)"', n)]
    if sys.argv[1].lower() in names:
        x1, y1, x2, y2 = map(int, re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', n).groups())
        hit = ((x1 + x2) // 2, (y1 + y2) // 2)
if hit: print(*hit)
PY
}
# tap <text or label>: waits up to a minute for it, then taps the last match.
tap() {
  local xy
  for i in $(seq 1 20); do
    xy=$(find_it "$1")
    if [ -n "$xy" ]; then adb shell input tap $xy; sleep 2; return 0; fi
    sleep 2
  done
  echo "::error::could not find '$1'"; adb exec-out screencap -p > "$OUT/problem.png"; exit 1
}
open_app() { adb shell am force-stop $PKG; sleep 1; adb shell am start -W -n $PKG/.MainActivity >/dev/null; sleep 8; }

# bring <text>: scrolls down until it is well inside the screen.
bring() {
  local y
  for i in $(seq 1 14); do
    y=$(find_it "$1" | cut -d' ' -f2)
    if [ -n "$y" ] && [ "$y" -gt 300 ] && [ "$y" -lt 1900 ]; then return 0; fi
    adb shell input swipe 540 1700 540 900 400; sleep 1
  done
}

DOC=$(python3 scripts/sample_documents.py /tmp/scanly-backup.zip)
adb push /tmp/scanly-backup.zip /sdcard/Download/scanly-backup.zip >/dev/null
adb shell content call --uri content://media --method scan_volume --arg external_primary >/dev/null 2>&1 || true

open_app
tap "Skip"
tap "Settings"; bring "Restore from a backup"
tap "Restore from a backup"; sleep 4
if [ -z "$(find_it scanly-backup.zip)" ]; then tap "Show roots"; tap "Downloads"; sleep 3; fi
tap "scanly-backup.zip"
tap "Restore"; sleep 8
tap "OK"

page() { adb shell am start -W -a android.intent.action.VIEW -d "paperwork://$1" $PKG >/dev/null; sleep 6; }
open_app; sleep 4; snap library
tap "Upcoming"; sleep 4; snap upcoming
tap "Insights"; sleep 4; snap insights
page "doc/$DOC"; snap document
adb shell cmd uimode night yes; sleep 2
open_app; sleep 4; snap library-dark
tap "Upcoming"; sleep 4; snap upcoming-dark
adb logcat -d | grep -E "FATAL EXCEPTION|ReactNativeJS.*Error" | head -20 || true
ls -la "$OUT"
