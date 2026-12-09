<p align="center"><img src="assets/icon.png" width="112" alt="Scanly logo: a document inside scanner corners with a glowing scan line"></p>

# Scanly

*Renamed from **Paperwork** in 1.3.0.*

Scan bills, receipts, ID cards, warranties and prescriptions. Scanly reads them on the phone, finds the dates that matter, and reminds you before anything expires or falls due. Every page is encrypted; nothing is uploaded.

**[Download the latest APK](https://github.com/muhammadahmad545-code/scanly/releases/latest)**

Pick the file ending in **`-arm64-v8a.apk`**: that is the right one for almost every phone from the last several years. `-armeabi-v7a.apk` is for older 32-bit phones and `-x86_64.apk` for emulators and Chromebooks. Installed apps update themselves to the matching file.

## What's new in 1.7

- **Mark a bill paid or a card renewed:** on a document's dates, *Mark paid* / *Mark renewed* / *Mark done* turns that date's reminders off and takes it off Upcoming and the widget. *Not paid yet* brings it back.
- **Reminders when you want them:** any heads-up from the day itself up to 60 days before (not only 1, 3, 7, 14 or 30), at any time of day (not only 9:00). Changing either moves every reminder that is already on.
- **Sort by highest amount** in the Library.
- Clearer labels: the image button says *Page 1* when a document has several pages, and the reminder note shows your own time and lead.
- Accessibility: the number steppers' − and + buttons can now be reached with TalkBack.

## What's new in 1.6

- **Updates keep going in the background:** after you tap Update you can leave the app or let the phone sleep; the download continues (progress is in the notification shade) and a notification says when it is ready to install. Opening the app picks it up where it is.
- **Clearer Updates section:** Settings → Updates shows *Check for updates* with your version and the app's size, and a Check button. Release notes are tidied and hidden while downloading.

## What's new in 1.5

- **Appearance, your way:** Settings → Appearance. Pick the theme (system, light, dark), an accent from 12 presets or any colour with the colour picker, a background tone (neutral, warm, cool, tinted or pure black), the font (Inter, Manrope, Space Grotesk, Lora or the system font), text size and bold text, density, corner shape, depth (flat, soft shadows or glass), the navigation bar style and animations.
- **Live preview:** the Appearance screen redraws itself with your choices before you press Apply, and Reset to default is one tap away. Custom colours are adjusted just enough to stay readable in both themes.
- **Calmer motion when you want it:** reduced motion (or Android's Remove animations) turns sliding, scaling and springs into simple fades.

## What's new in 1.4

- **Backup and restore for a new phone:** Settings → *Back up to a file* saves every document, page, date and your settings into one `.zip`, through Android's own "Save to" screen (Downloads, Drive, a USB stick…). On the new phone, install Scanly and use *Restore from a backup*.
- **Password protection (recommended):** each entry is sealed with AES-256-GCM under a key derived from your password (PBKDF2-SHA256, 210,000 rounds). A wrong password is caught before anything changes. The phone's own vault key never leaves the Keystore; restored pages are re-encrypted with the new phone's key.
- **Safe to repeat:** documents already on the phone are skipped, and reminders are set again for upcoming dates.

## What's new in 1.2

- **Calmer, cleaner design:** plain surfaces, a docked tab bar, clear type and no distracting motion.
- **Sort the library:** newest, oldest, A–Z, or expiring soon (nearest upcoming expiry, due or warranty date first).
- **Tested end to end on every build:** an Android emulator runs the app like a user before any release.

## What's new in 1.1

- **Saving works reliably.** Version 1.0 opened write transactions on a second database connection that SQLCipher had no key for; all writes now run on the keyed connection.
- **Redesigned** with tab navigation (Library, Upcoming, Insights, Settings), a capture hero, progress ring while reading, and a first-run introduction.
- **Safer pages:** every page is decoded at a bounded size (no out-of-memory on 100 MP photos), stored as an encrypted JPEG plus a thumbnail, and the plaintext scanner and picker copies are deleted. Leftover files are swept on launch.
- **Scans survive Android killing the app** while the camera is open, and can be finished on the next launch.
- **New:** pin documents, add or remove dates by hand, full-screen page viewer, share a single page, spending insights by month and type, coverage ring for reminders.
- **Privacy:** with the lock on, documents are hidden from screenshots and the recent-apps view; reminders are only scheduled after a document is saved, and follow title changes.
- **Smarter reading:** dates of birth no longer hide an expiry on the same line; item counts, savings and dates are no longer mistaken for totals.

## What's new in 1.3

- **New name and logo:** Paperwork is now **Scanly**, with a document-in-scanner logo.
- **Scan in one tap:** a Quick Settings tile (*Scan document*) and shortcuts on the app icon (*Scan*, *Import*).
- **“Coming up” home-screen widget:** your next three expiry, due and warranty dates. While the app lock is on it says “A document” instead of the title, so nothing private shows on the home screen.

## What it does

- **Scan** with automatic edge detection, perspective correction and cleanup, or **import** photos you already have.
- **Reads every page on the device** with a text-recognition model bundled in the APK. Works in airplane mode.
- **Understands the text:**
  - finds dates in many formats (`12/03/2027`, `2027-03-12`, `12 Mar 2027`, `March 12, 2027`, card-style `EXP 08/27`);
  - labels each as expiry, due, issue or other from the nearest keyword, and skips dates of birth;
  - turns “1 year warranty” plus the purchase date into a warranty end date;
  - picks the final total over subtotals, with currency;
  - classifies the document (bill, receipt, invoice, ID card, warranty, prescription) and suggests a title.
- **Reminders** a chosen number of days before each expiry, due or warranty date, and on the day. Tapping one opens the document.
- **Full-text search** across everything you have scanned, by word prefix.
- **Upcoming** view of every date: overdue, next 30 days, later.
- **Export** any document as a multi-page PDF and share it.
- **App lock** with fingerprint or the phone's screen lock. **Self-updating** from this repository's releases.

## Security

| Data | Protection |
|---|---|
| Page images | AES-256-GCM, with a key generated inside the Android Keystore (hardware-backed on most phones) that cannot be exported |
| Text, titles, dates | SQLCipher-encrypted database; its random key is stored with `expo-secure-store` (Keystore-wrapped) |
| Decrypted previews | Written to the cache only for display, and wiped whenever the app goes to the background |
| Search input | Quoted before reaching the full-text index, so typed text can never be interpreted as query syntax |
| Unsaved scans | Removed if you leave the review screen without saving |
| Backup files | Made only when you ask. With a password, the data and every page are encrypted (AES-256-GCM, PBKDF2-SHA256); without one, the zip is readable by anyone who has it |

Android's automatic cloud backup is disabled, so data only leaves the phone in a backup file you save yourself. The only network request Scanly makes is the update check against GitHub.

**One dependency stated plainly:** the scanner screen is Google's ML Kit document scanner, which ships with Google Play services and is downloaded by Play services the first time it is used. On a phone without Play services, use **Import** instead; text recognition is bundled in the app and needs nothing extra.

## Built with

- React Native 0.88 + Expo SDK 58, TypeScript, Expo Router
- Kotlin Expo module: ML Kit document scanner and on-device text recognition, Keystore-backed file encryption, PDF generation with `PdfDocument`
- `expo-sqlite` with SQLCipher and FTS5, `expo-notifications` for scheduled reminders
- [Basalt Core](https://github.com/muhammadahmad545-code/basalt-core) for the shared theme, UI kit, settings and updater
- Tests for date parsing in every supported format, kind detection, warranty arithmetic, totals, document classification, reminder timing and search-query sanitising

## Development

```bash
npm install
npm test
npm run typecheck
npm run prebuild
npx expo run:android
```

Pushing a tag `vX.Y.Z` that matches `package.json` builds a signed APK in GitHub Actions and publishes it as a release.

## License

MIT
