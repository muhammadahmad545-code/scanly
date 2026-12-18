# Scanly end-to-end: import a receipt image through the system picker, check that on-device
# text recognition finds the title, total and warranty date, save it encrypted, and search it.
# Sourced by smoke.sh (helpers come from there).

adb push e2e/receipt.png /sdcard/Download/receipt.png >/dev/null
adb shell content call --uri content://media --method scan_volume --arg external_primary >/dev/null 2>&1
sleep 5

tap_text "Library"; sleep 3
tap_text "Import"; sleep 6
shot e2e-picker
# "Recent" depends on the media index, which may not have caught up; Downloads lists files directly.
if ! has_text "receipt.png"; then
  tap_text "Show roots"; sleep 2
  tap_text "Downloads" || tap_text "Download"; sleep 4
fi
if wait_contains "receipt.png" 6; then
  tap_text "receipt.png"; sleep 2
# Tap the lower-left of the thumbnail: its top-right corner opens a preview instead of picking.
elif tap_res "icon_thumb" 0.25 0.8 || tap_res "thumbnail" 0.25 0.8; then
  sleep 2
else
  fail "the receipt is visible in the system picker"
  shot e2e-picker-missing
fi
# Some picker versions need a confirming tap on Select.
has_text "Select" && tap_text "Select"

expect "Save document" 60 "the page is read and the review screen opens"
shot e2e-review
expect "Imtiaz Super Market" 5 "title suggested from the text"
expect "1860" 5 "total recognised"
expect "Receipt" 5 "type recognised as a receipt"
expect "Warranty ends" 5 "warranty end date worked out from '1 Year Warranty'"

tap_alert() { tap_text "$1" || tap_text "$(echo "$1" | tr '[:lower:]' '[:upper:]')"; }
adb shell input keyevent KEYCODE_BACK; sleep 2
expect "Discard this document?" 8 "leaving an unsaved document asks first"
tap_alert "Stay"; sleep 2
tap_text "Save document"; sleep 6
expect "Copy text" 20 "the document saved and its page opened"
shot e2e-document

# A misread total can be corrected.
scroll_top
tap_text "Edit"; sleep 2
scroll_to "Save changes" >/dev/null
tap_text "Total"; sleep 1
adb shell input keyevent KEYCODE_MOVE_END; type_text "5"; sleep 1
adb shell dumpsys input_method | grep -q "mInputShown=true" && adb shell input keyevent KEYCODE_BACK; sleep 1
scroll_to "Save changes" >/dev/null; tap_text "Save changes"; sleep 3
scroll_top
expect "18,605" 8 "a corrected total is saved"
shot e2e-total-corrected
adb shell input keyevent KEYCODE_BACK; sleep 3
expect "Imtiaz Super Market" 10 "the saved document is in the library"

tap_text "Search text inside every document"; sleep 1
type_text "kettle"; sleep 4
expect "Imtiaz Super Market" 10 "full-text search finds a word printed on the receipt"
shot e2e-search
for i in $(seq 1 8); do adb shell input keyevent KEYCODE_DEL; done
type_text "1,860"; sleep 4
expect "Imtiaz Super Market" 10 "search finds an amount written with a comma"
adb shell input keyevent KEYCODE_BACK; sleep 1

# Reminders: Android drops an app's alarms when it is force-stopped; opening the app sets them again.
alarms() { adb shell dumpsys alarm | grep -c "expo.modules.notifications.NOTIFICATION_EVENT"; }
[ "$(alarms)" -gt 0 ] && pass "saving a document sets its reminders" || { fail "saving a document sets its reminders"; adb shell dumpsys alarm | grep -i paperwork | head -20; }
adb shell am force-stop dev.basalt.paperwork; sleep 2
echo "alarm lines after a force-stop: $(alarms)"
adb shell monkey -p dev.basalt.paperwork -c android.intent.category.LAUNCHER 1 >/dev/null; sleep 15
[ "$(alarms)" -gt 0 ] && pass "reminders are set again after a force-stop" || fail "reminders are set again after a force-stop"

# Quick access: launcher shortcuts, the "Coming up" widget and the Scan tile.
adb shell dumpsys shortcut > "$OUT/shortcuts.txt" 2>/dev/null
grep -A40 "Package: dev.basalt.paperwork" "$OUT/shortcuts.txt" | grep -q "id=scan" && pass "launcher shortcuts installed" || fail "launcher shortcuts installed"
adb shell dumpsys appwidget > "$OUT/appwidget.txt" 2>/dev/null
grep -q "dev.basalt.paperwork/expo.modules.paperworknative.ComingUpWidget" "$OUT/appwidget.txt" && pass "Coming up widget is offered" || fail "Coming up widget is offered"
TILE=dev.basalt.paperwork/expo.modules.paperworknative.ScanTileService
adb shell cmd statusbar add-tile $TILE >/dev/null 2>&1
adb logcat -c
# Android ignores a click on a tile it has not loaded yet, so open the panel first.
adb shell cmd statusbar expand-settings >/dev/null 2>&1; sleep 3
adb shell cmd statusbar click-tile $TILE >/dev/null 2>&1; sleep 6
shot e2e-scan-tile
adb logcat -d | grep -q "FATAL EXCEPTION" && fail "Scan tile opens the app without crashing" || pass "Scan tile opens the app without crashing"
adb shell cmd statusbar collapse >/dev/null 2>&1
adb shell input keyevent KEYCODE_BACK; sleep 2

# Backup and restore: save a password-protected backup through Android's "Save to" screen, erase
# everything, then restore from the file picker (wrong password first) and check the document, its
# page and its searchable text all came back.
hide_keyboard() { adb shell dumpsys input_method | grep -q "mInputShown=true" && adb shell input keyevent KEYCODE_BACK; sleep 1; }
# Scroll until the text is on screen, then a little further so it is clear of the floating tab bar.
reach() { scroll_to "$1" >/dev/null; adb shell input swipe 160 420 160 270 300; sleep 1; }
open_backup_file() {
  if ! has_text "$1"; then tap_text "Show roots"; sleep 2; tap_text "Downloads" || tap_text "Download"; sleep 4; fi
  tap_text "$1"; sleep 5
}
adb shell "find /sdcard/Download -name 'scanly-backup-*' -delete" >/dev/null 2>&1
adb shell am force-stop dev.basalt.paperwork; sleep 1
adb shell monkey -p dev.basalt.paperwork -c android.intent.category.LAUNCHER 1 >/dev/null; sleep 6
tap_text "Settings"; sleep 3
reach "Back up to a file"
tap_text "Back up to a file"; sleep 2
expect "Protect this backup?" 10 "backup asks about a password"
tap_text "Password"; sleep 1; type_text "secret123"; sleep 1
tap_text "Repeat password"; sleep 1; type_text "secret123"; sleep 1
hide_keyboard
tap_text "Save with password"; sleep 5
shot e2e-backup-save-screen
tap_alert "Save"; sleep 2
expect "are in the file" 30 "backup saved through Android's Save screen"
shot e2e-backup-saved
tap_alert "OK"; sleep 1
BACKUP=$(adb shell "find /sdcard/Download -name 'scanly-backup-*.zip'" 2>/dev/null | tr -d '\r' | head -1)
if [ -n "$BACKUP" ]; then pass "backup file written ($BACKUP)"; else fail "backup file written to Downloads"; fi
adb exec-out cat "$BACKUP" > "$OUT/backup.zip" 2>/dev/null
python3 - "$OUT/backup.zip" <<'PY' && pass "backup holds the page and thumbnail, each encrypted" || fail "backup holds the page and thumbnail, each encrypted"
import sys, zipfile, json
z = zipfile.ZipFile(sys.argv[1])
names = z.namelist()
print(names)
assert names[0] == 'backup.json' and names[1] == 'data.json.enc', names
assert json.loads(z.read('backup.json'))['encrypted'] is True
pages = [n for n in names if n.startswith('pages/')]
assert any(n.endswith('page-1.jpg.enc') for n in pages) and any(n.endswith('page-1.thumb.jpg.enc') for n in pages), pages
assert b'Imtiaz' not in open(sys.argv[1], 'rb').read()
assert not z.read(pages[0]).startswith(b'\xff\xd8'), 'page stored as a plain JPEG'
PY

reach "Erase all documents"
tap_text "Erase all documents"; sleep 2
tap_alert "Erase"; sleep 4
tap_text "Library"; sleep 4
expect_not "Imtiaz Super Market" 3 "library erased before the restore"

tap_text "Settings"; sleep 3
reach "Restore from a backup"
tap_text "Restore from a backup"; sleep 5
shot e2e-restore-picker
NAME=$(basename "${BACKUP:-scanly-backup.zip}")
open_backup_file "$NAME"
expect "Backup password" 15 "a protected backup asks for its password"
type_text "wrongpass"; sleep 1
tap_text "Open backup"; sleep 8
expect "That password is not right" 15 "a wrong password is refused"
adb shell input keyevent KEYCODE_MOVE_END
for i in $(seq 1 12); do adb shell input keyevent KEYCODE_DEL; done
type_text "secret123"; sleep 1
tap_text "Open backup"; sleep 8
expect "Restore this backup?" 15 "the right password opens the backup"
shot e2e-restore-confirm
tap_alert "Restore"; sleep 2
expect "Restore finished" 30 "restore reports what it brought back"
expect "1 document added" 3 "the document is restored"
shot e2e-restore-done
tap_alert "OK"; sleep 1
tap_text "Library"; sleep 4
expect "Imtiaz Super Market" 15 "the restored document is in the library"
tap_text "Search text inside every document"; sleep 1
type_text "kettle"; sleep 4
expect "Imtiaz Super Market" 10 "search works on the restored text"
adb shell input keyevent KEYCODE_BACK; sleep 1
tap_text "Imtiaz Super Market"; sleep 5
expect "Copy text" 20 "the restored document opens"
shot e2e-restored-document
adb logcat -d | grep -q "The stored page is damaged" && fail "the restored page decrypts on this phone" || pass "the restored page decrypts on this phone"
adb shell input keyevent KEYCODE_BACK; sleep 2

# Restoring the same file again adds nothing.
tap_text "Settings"; sleep 3
reach "Restore from a backup"
tap_text "Restore from a backup"; sleep 5
open_backup_file "$NAME"
type_text "secret123"; sleep 1
tap_text "Open backup"; sleep 8
tap_alert "Restore"; sleep 2
expect "0 documents added" 20 "restoring the same backup twice adds no duplicates"
tap_alert "OK"; sleep 1

# Appearance: change accent, font, background, depth and navigation; the screen previews the draft,
# Apply uses it everywhere, and it is still there after the app restarts.
# Swatches and font rows are found by their accessibility label (content-desc), not their text.
desc_y() { dump; python3 - "$1" <<'PY'
import re, sys
xml = open('/tmp/ui.xml', encoding='utf-8', errors='ignore').read()
for m in re.finditer(r'<node [^>]*>', xml):
    n = m.group(0)
    if f'content-desc="{sys.argv[1]}"' in n:
        b = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', n)
        x1, y1, x2, y2 = map(int, b.groups())
        print((x1 + x2) // 2, (y1 + y2) // 2, 'selected' if ('selected="true"' in n or 'checked="true"' in n) else 'no')
        break
PY
}
# Scroll until the labelled control sits in the upper two thirds of the screen, then tap it.
tap_desc() {
  local last=""
  for i in $(seq 1 12); do
    read -r x y _ <<<"$(desc_y "$1")"
    # Tap once it is in the upper part of the screen, or when scrolling no longer moves it (end of list).
    if [ -n "$y" ] && { { [ "$y" -gt 80 ] && [ "$y" -lt 420 ]; } || [ "$y" = "$last" ]; }; then adb shell input tap $x $y; echo "tapped '$1'"; sleep 1; return 0; fi
    last="$y"
    if [ -n "$y" ] && [ "$y" -le 80 ]; then adb shell input swipe 160 250 160 450 300; else adb shell input swipe 160 450 160 250 300; fi
    sleep 1
  done
  echo "could not reach '$1'"; return 1
}
is_selected_desc() {
  for i in $(seq 1 12); do
    read -r x y state <<<"$(desc_y "$1")"
    if [ -n "$y" ]; then [ "$state" = selected ]; return; fi
    adb shell input swipe 160 450 160 250 300; sleep 1
  done
  return 1
}
adb shell am force-stop $PKG; sleep 1
adb shell monkey -p $PKG -c android.intent.category.LAUNCHER 1 >/dev/null; sleep 6
wait_contains "Settings" 20 >/dev/null
tap_text "Settings"; sleep 3
tap_desc "Appearance" || { scroll_to "Appearance" >/dev/null; tap_text "Appearance"; }
sleep 3
expect "your way" 15 "Appearance screen opens with a live preview"
shot e2e-appearance-default
tap_desc "Teal accent"
tap_desc "Manrope font"
tap_desc "Warm background"
tap_desc "Glass"
tap_desc "Floating"
shot e2e-appearance-draft
expect "Apply" 5 "changes wait for Apply"
tap_text "Apply"; sleep 2
expect_not "Discard" 2 "Apply saves the draft"
adb shell input keyevent KEYCODE_BACK; sleep 2
shot e2e-appearance-applied
adb shell am force-stop $PKG; sleep 1
adb shell monkey -p $PKG -c android.intent.category.LAUNCHER 1 >/dev/null; sleep 6
wait_contains "Settings" 20 >/dev/null
tap_text "Settings"; sleep 3
tap_desc "Appearance" || { scroll_to "Appearance" >/dev/null; tap_text "Appearance"; }
sleep 3
scroll_top
if is_selected_desc "Teal accent"; then pass "accent choice survives a restart"; else fail "accent choice survives a restart"; fi
if is_selected_desc "Manrope font"; then pass "font choice survives a restart"; else fail "font choice survives a restart"; fi
if is_selected_desc "Floating"; then pass "navigation choice survives a restart"; else fail "navigation choice survives a restart"; fi
# Dark mode with the same choices, for the screenshots.
scroll_top
tap_desc "Dark"; tap_text "Apply"; sleep 2
scroll_top; shot e2e-appearance-dark
tap_desc "Reset to default"; tap_text "Apply"; sleep 2
scroll_top
if is_selected_desc "Scanly accent"; then pass "Reset to default returns to the app colour"; else fail "Reset to default returns to the app colour"; fi
adb shell input keyevent KEYCODE_BACK; sleep 1

# Updates: Settings shows "Check for updates" with the version and size and a Check button, and no
# GitHub wording. Then a real update download (the latest release, via the test intent extra) keeps
# going while the app is left and the screen is off, and is ready to install afterwards.
adb shell am force-stop $PKG; sleep 1
adb shell am start -n $PKG/.MainActivity --ez basalt.update.test true >/dev/null 2>&1; sleep 8
wait_contains "Settings" 20 >/dev/null
tap_text "Settings"; sleep 3
tap_desc "Check" >/dev/null
expect "Check for updates" 10 "Settings shows Check for updates"
if has_text " MB"; then pass "the installed version and size are shown"; else fail "the installed version and size are shown"; fi
shot e2e-updates-row
dump; if grep -qi "github" /tmp/ui.xml; then fail "Settings does not mention GitHub"; else pass "Settings does not mention GitHub"; fi
# GitHub's API sometimes rate-limits the shared CI address; wait and check again.
for i in 1 2 3; do
  wait_contains "is available" 10 && break
  if [ "$i" -lt 3 ] && has_text "Update problem"; then tap_text "Dismiss"; sleep 20; tap_desc "Check" >/dev/null || tap_text "Check"; sleep 5; fi
done
# Only GitHub's exact rate-limit answer skips the download; any other update problem still fails.
if ! has_text "is available" && has_text "The update server is busy right now"; then
  shot e2e-update-rate-limited
  echo "::warning title=Update test skipped::GitHub rate-limited this runner, so the update download was not tested in this run."
  echo "E2E SKIP: update download (GitHub rate-limited this runner)"
else
  expect "is available" 30 "Check finds the update (test mode)"
  shot e2e-update-available
  # Slow the emulator's network (about 14 Mbit/s) so the download is still running when the app is left.
  adb emu network speed hsdpa >/dev/null 2>&1
  tap_desc "Update"; sleep 2
  # On the CI network the whole APK can arrive within a second or two, so either the downloading
  # state or the finished state counts as a good start; what matters is that it never errors.
  if wait_contains "continues in the background" 5; then
    pass "the download starts and says it continues in the background"
    shot e2e-update-downloading
    if adb shell dumpsys notification --noredact | grep -qE "Updating |Update ready"; then pass "download progress is in the notification shade"; else fail "download progress is in the notification shade"; fi
  elif has_text "Ready to install"; then
    pass "the download finished straight away (fast network)"
    shot e2e-update-downloading
  else
    fail "the download starts (saw neither downloading nor ready)"
    shot fail-update-download
  fi
  adb shell input keyevent KEYCODE_HOME; sleep 1
  adb shell input keyevent 223; sleep 30
  adb shell input keyevent 224; sleep 2
  adb shell wm dismiss-keyguard >/dev/null 2>&1; sleep 1
  for i in $(seq 1 20); do adb shell dumpsys notification --noredact | grep -q "Update ready" && break; sleep 3; done
  if adb shell dumpsys notification --noredact | grep -q "Update ready"; then pass "an Update ready notification appears"; else fail "an Update ready notification appears"; fi
  adb shell monkey -p $PKG -c android.intent.category.LAUNCHER 1 >/dev/null; sleep 6
  wait_contains "Settings" 20 >/dev/null
  tap_text "Settings"; sleep 3
  for i in $(seq 1 6); do has_text "Ready to install" && break; adb shell input swipe 160 450 160 250 300; sleep 1; done
  expect "Ready to install" 60 "after leaving the app with the screen off, the update is ready to install"
  expect "Install update" 10 "Install update is offered"
  expect_not "Update problem" 1 "leaving the app did not turn the download into an error"
  shot e2e-update-ready
  adb emu network speed full >/dev/null 2>&1
fi

# The tab bar sits at the bottom edge of the small test screen, where Android can take a tap as its
# go-home gesture. Bring Scanly back to the front when that happens, then open the tab again.
front() { adb shell dumpsys window | grep -E "mCurrentFocus|mFocusedApp" | grep -q "$PKG" || { echo "Scanly was sent to the background: bringing it back"; adb shell monkey -p $PKG -c android.intent.category.LAUNCHER 1 >/dev/null; sleep 6; }; }
library() { tap_text "Library"; sleep 3; front; has_text "Search documents" || { tap_text "Library"; sleep 3; front; }; }
# --- 1.7: reminders at any time and lead, a paid/renewed date stops its reminders ---------------
adb emu network speed full >/dev/null 2>&1
adb shell am force-stop $PKG; sleep 1
adb shell monkey -p $PKG -c android.intent.category.LAUNCHER 1 >/dev/null; sleep 6
wait_contains "Settings" 20 >/dev/null
tap_text "Settings"; sleep 3
tap_desc "Increase Days before" >/dev/null || { scroll_to "Heads-up" >/dev/null; tap_text "Increase Days before"; }
sleep 1
expect "8 days before" 8 "the heads-up can be any number of days"
expect "Time of day" 5 "the reminder time can be chosen"
shot e2e-17-reminder-settings
library
# The library card shortens long titles ("Imtiaz Super M…"), so match the start of the title.
tap_starting() { dump; xy=$(python3 - "$1" <<'PY'
import re, sys
xml = open('/tmp/ui.xml', encoding='utf-8', errors='ignore').read()
for m in re.finditer(r'<node [^>]*>', xml):
    n = m.group(0)
    if re.search(r'(text|content-desc)="' + re.escape(sys.argv[1]), n):
        b = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', n)
        x1, y1, x2, y2 = map(int, b.groups()); print((x1 + x2) // 2, (y1 + y2) // 2); break
PY
); [ -n "$xy" ] && adb shell input tap $xy && echo "tapped '$1…' at $xy"; }
# Open the receipt and check that its page really opened ("Edit" and "Add date" are only on a document's page): a
# tap while the keyboard is still closing can land on the old layout, so look and try again.
open_imtiaz() {
  for i in 1 2 3; do
    sleep 2
    # Say why a try fails: a screen read that fails leaves the previous one in place.
    adb shell uiautomator dump /sdcard/ui.xml 2>&1 | tail -1
    # After the update test a tall "Ready to install" card tops the library and pushes the receipt below
    # the small test screen, so scroll down to it first.
    scroll_to "Imtiaz Super" >/dev/null
    tap_text "Imtiaz Super Market" || tap_starting "Imtiaz Super" || echo "receipt not found on screen (try $i)"
    sleep 4
    { has_text "Add date" || has_text "Edit"; } && return 0
    shot "open-receipt-try-$i"
    front; has_text "Search documents" || adb shell input keyevent KEYCODE_BACK
    scroll_top
  done
  return 1
}
# Open it the way the backup check does (search, then the full-width result), which is proven to work.
tap_text "Search text inside every document"; sleep 1
type_text "kettle"; sleep 4
adb shell input keyevent KEYCODE_BACK; sleep 1
open_imtiaz
scroll_to "Mark done" >/dev/null; adb shell input swipe 160 420 160 300 300; sleep 1
tap_text "Mark done"; sleep 3
expect "marked done" 8 "a warranty date can be marked done"
shot e2e-17-marked-done
adb shell input keyevent KEYCODE_BACK; sleep 2
tap_text "Upcoming"; sleep 3
expect_not "Imtiaz Super Market" 2 "a date marked done leaves Upcoming"
shot e2e-17-upcoming

# --- 1.7.1: the app lock covers an open page, and unlocking does not restart a review ------------
PIN=2580
adb shell locksettings set-pin $PIN >/dev/null 2>&1
open_scanly() { adb shell monkey -p $PKG -c android.intent.category.LAUNCHER 1 >/dev/null; sleep 6; }
unlock() { adb shell input text $PIN; sleep 1; adb shell input keyevent KEYCODE_ENTER; sleep 5; }
away() { adb shell input keyevent KEYCODE_HOME; sleep 36; open_scanly; }
tap_text "Settings"; sleep 3; scroll_top
tap_desc "App lock"; sleep 2
library
open_imtiaz
tap_desc "Open page 1"; sleep 4
expect "Page 1 of 1" 8 "a page opens full screen"
away
# Close Android's own unlock prompt to see what the app shows underneath. Wait for it to be fully up
# first: a Back pressed while it is still opening is lost.
for i in 1 2 3 4 5 6; do dump; grep -q "Unlock Scanly" /tmp/ui.xml && break; sleep 2; done
sleep 2
for i in 1 2 3; do
  adb shell input keyevent KEYCODE_BACK; sleep 3; dump
  grep -q "Tap to cancel authentication" /tmp/ui.xml || break
done
if grep -q "Page 1 of 1" /tmp/ui.xml; then fail "the lock covers an open page"; else expect "Scanly is locked" 8 "the lock covers an open page"; fi
tap_text "Unlock"; sleep 4; unlock
expect "Page 1 of 1" 10 "the page is back after unlocking"
adb shell input keyevent KEYCODE_BACK; sleep 2; adb shell input keyevent KEYCODE_BACK; sleep 3

scroll_top
tap_text "Import"; sleep 6
open_backup_file "receipt.png"
has_text "Select" && tap_text "Select"
# Android's file picker may show pictures as a grid, where a tap can land on the small preview button
# and open the photo viewer instead. Switch to the list, where the name is plain text, and pick it there.
dump; if grep -q 'content-desc="receipt.png, ' /tmp/ui.xml; then
  tap_desc "List view"; sleep 3
  tap_text "receipt.png" || tap_starting "receipt.png, "; sleep 3
  has_text "Select" && tap_text "Select"; sleep 3
fi
expect "Save document" 60 "a second document reaches the review screen"
away; unlock
expect "Save document" 15 "a review is still there after the app locks and unlocks"
dump; grep -q "Show roots\|Something went wrong" /tmp/ui.xml && fail "unlocking does not start another import" || pass "unlocking does not start another import"
# If the emulator itself crashed, stop now instead of waiting for it until the job times out.
[ "$(timeout 10 adb get-state 2>/dev/null)" = device ] || { echo "::error::the emulator stopped responding"; exit 1; }
adb shell locksettings clear --old $PIN >/dev/null 2>&1
