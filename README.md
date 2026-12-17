<p align="center"><img src="assets/icon.png" width="112" alt="Scanly logo: a document inside scanner corners with a glowing scan line"></p>

<h1 align="center">Scanly</h1>

<p align="center"><b>Scan your papers once, and never miss a date on them again.</b><br>
Scanly reads bills, receipts, ID cards and warranties on the phone, finds the dates that matter, and reminds you before they pass. Every page is encrypted: no account, no server, no tracking.</p>

<p align="center">
<a href="https://github.com/muhammadahmad545-code/scanly/releases/latest"><img src="https://img.shields.io/github/v/release/muhammadahmad545-code/scanly?label=Download%20APK&style=for-the-badge&color=b45309" alt="Download the latest APK"></a>
<a href="https://github.com/muhammadahmad545-code/scanly/actions/workflows/build.yml"><img src="https://img.shields.io/github/actions/workflow/status/muhammadahmad545-code/scanly/build.yml?branch=main&style=for-the-badge&label=build%20and%20tests" alt="Build and test status"></a>
<a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-b45309?style=for-the-badge" alt="MIT licence"></a>
</p>

<p align="center">
<img src="docs/screenshots/library.png" width="24%" alt="The library: scanned documents, with the next dates coming up at the top">
<img src="docs/screenshots/document.png" width="24%" alt="An electricity bill with its total, its due date and a reminder">
<img src="docs/screenshots/upcoming.png" width="24%" alt="Upcoming: every expiry, due and warranty date, soonest first">
<img src="docs/screenshots/library-dark.png" width="24%" alt="The library in the dark theme">
</p>
<p align="center"><sub>Real screens from an Android emulator. The documents in them are made up.</sub></p>

## Why it is interesting

- **It understands what it scans.** A photo of a receipt becomes a title, a type, a total and a warranty end date worked out from “1 year warranty” and the purchase date.
- **All of that happens on the phone.** The text-recognition model is inside the app and works in airplane mode.
- **Encrypted in layers.** Pages are sealed with a key held in Android's Keystore, text and dates live in an SQLCipher database, and previews are wiped when you leave the app.
- **Big scans stay safe.** Photos are decoded at a bounded size, backups stream to a file, and a scan survives Android closing the app while the camera is open.
- **Tested like a person would use it.** Every code change installs the app on an emulator, imports a receipt image, checks what was read, then backs up, erases and restores it.

## Install

1. Download **`scanly-<version>-arm64-v8a.apk`** from the [latest release](https://github.com/muhammadahmad545-code/scanly/releases/latest). It fits almost every phone from the last several years; `armeabi-v7a` is for older 32-bit phones.
2. Open it and allow the install.

New versions are offered inside the app. See the [changelog](CHANGELOG.md) for what changed.

## What it does

**Scan and read**
- **Scan** with automatic edges, perspective and cleanup, or **import** photos you already have.
- **Dates** in many formats (`12/03/2027`, `12 Mar 2027`, card-style `EXP 08/27`), each labelled as expiry, due or issue from the words near it. Dates of birth are skipped.
- **Totals**: the final figure rather than the subtotal, including amounts written in lakhs.
- **Type and title** suggested from the text. You can correct everything before saving.

**Remember**
- **Reminders** up to 60 days ahead and on the day, at a time you choose. Tap one to open the document.
- **Upcoming** lists every date. Mark a bill paid or a card renewed and it stops reminding you.
- **“Coming up” widget**, a Quick Settings **scan tile**, and shortcuts on the app icon.

**Find and use**
- **Search inside every document** by the start of any word.
- **Share** a document as a PDF or a picture, or copy its text.
- **Insights**: what your receipts, bills and invoices add up to each month.

**Yours to keep**
- **Backup file** with every page, date and setting, optionally sealed with a password.
- **App lock** with fingerprint or screen lock. It also hides documents from screenshots, recent apps and the widget.
- **Your style**: light and dark themes, accent colours, fonts, text size and reduced motion.
- **Updates itself** from this repository's releases.

## How it works

```
Scanner or photo picker
   └─▶ decode at a safe size ─▶ on-device text recognition
          ├─▶ page + thumbnail ─▶ AES-256-GCM files (Android Keystore key)
          └─▶ text ─▶ dates · total · type · title ─▶ you review ─▶ SQLCipher + full-text index
                                                                      ├─▶ reminders
                                                                      └─▶ home-screen widget
```

| Data | Protection |
|---|---|
| Pages | AES-256-GCM with a key made inside the Android Keystore (hardware-backed on most phones) that cannot be exported |
| Text, titles, dates | SQLCipher database; its random key is wrapped by the Keystore |
| Previews on screen | Decrypted into the cache only for display, wiped when the app goes to the background |
| Backup files | With a password: AES-256-GCM, key from PBKDF2-SHA256 with 210,000 rounds. Without one, anyone who has the file can read it |

The code that understands text ([`extract.ts`](src/lib/extract.ts)) is made of plain functions with no Android in them, so every date format and total rule is covered by fast tests.

## Built with

- React Native 0.88 + Expo SDK 58, TypeScript, Expo Router
- Kotlin Expo module: ML Kit scanner and text recognition, Keystore encryption, streaming backups, PDF export, widget and tile
- `expo-sqlite` with SQLCipher and FTS5, `expo-notifications` for reminders
- [Basalt Core](https://github.com/muhammadahmad545-code/basalt-core) for the shared theme, UI kit, settings and updater
- **32 unit tests** for dates, totals, warranties, document types, reminders, search and backups
- **End-to-end tests** that drive the finished app on an Android emulator before a change counts as passing

## Privacy

Documents stay in the app's private storage, are left out of Android's cloud backup, and are never uploaded. The usage statistics that Google's text-recognition library normally sends are switched off. The only network request Scanly makes is the update check against GitHub.

The camera screen is Google's document scanner, which belongs to Google Play services and is downloaded by it the first time you scan.

## Honest limits

- On a phone without Google Play services the scanner is not available. **Import** works everywhere.
- Text recognition reads Latin letters. Urdu and other scripts are stored as pictures but not read.
- Faded, crumpled or handwritten papers can be misread, so check the dates and the total before you save.
- Insights counts a document in the month you scanned it, and only in your most used currency.
- The encryption keys live in the phone. If it is lost or reset, only a backup file brings your documents back.

## Development

```bash
npm install
npm test
npm run typecheck
npm run prebuild
npx expo run:android
```

Pushing a tag `vX.Y.Z` that matches `package.json` builds a signed APK in GitHub Actions and publishes it as a release.

Scanly was called **Paperwork** before 1.3, which is why the package is named `dev.basalt.paperwork`.

## Part of Basalt

Scanly belongs to **Basalt**, a family of offline Android apps that share one design and one update system:
[Nearchat](https://github.com/muhammadahmad545-code/nearchat) ·
[Gymdesk](https://github.com/muhammadahmad545-code/gymdesk) ·
[Relay](https://github.com/muhammadahmad545-code/relay) ·
[Autopilot](https://github.com/muhammadahmad545-code/autopilot) ·
[Notivault](https://github.com/muhammadahmad545-code/notivault) ·
[Clocked](https://github.com/muhammadahmad545-code/clocked) ·
[Plania](https://github.com/muhammadahmad545-code/plania)

## Licence

[MIT](LICENSE)
