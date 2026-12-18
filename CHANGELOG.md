# Changelog

## 1.7.1

**Fixed**
- An early reminder named the day it arrived instead of the day the document expires.
- With the app lock on, unlocking could open the scanner again and throw away a document you were reviewing. A page open in full screen also stayed visible on top of the lock screen.
- With the app lock on, taking more than 30 seconds to choose pictures to import could ask you to unlock as soon as you came back.
- Leaving a document you had not saved, or an edit you had not saved, erased it without asking. Turning a reminder on or off while editing also reset the edit.
- *Erase all documents* did nothing when the database could not be opened, which is exactly when the app told you to use it. Erasing now also clears the widget.
- Search found nothing for words with punctuation, such as “K-Electric” or “1,860”.
- Totals written in lakhs (1,25,000) were read as 1. Warranties ending in a shorter month landed a few days late, and warranties given in days were missed.
- Reminders came back only after a restart of the phone if the app had been force-stopped. They are now set again when you open the app.
- A restored backup changed the reminder lead time without moving the reminders already set, and did not include the time of day.
- A reminder problem while saving was reported as a failed save.
- The minutes of the reminder time jumped from 55 to 4. *This month* in Insights was wrong until 5:00 in the morning on the first day.
- Pictures with a transparent background were stored with a black one.

**Better**
- The total and its currency can be corrected, before saving and later with Edit. Dates can be corrected on the review screen.
- Insights shows months without spending as gaps and says how many documents are not counted because of their currency.
- Upcoming shows months and years instead of ∞ for dates far away.
- PDFs are sharper (150 dpi for up to 10 pages).
- Copied document text stays out of keyboard and clipboard previews.
- The usage statistics that Google's text reader sends by default are switched off.
- A backup that fails halfway no longer leaves a broken file behind.

## 1.7

- **Mark a bill paid or a card renewed:** on a document's dates, *Mark paid* / *Mark renewed* / *Mark done* turns that date's reminders off and takes it off Upcoming and the widget. *Not paid yet* brings it back.
- **Reminders when you want them:** any heads-up from the day itself up to 60 days before (not only 1, 3, 7, 14 or 30), at any time of day (not only 9:00). Changing either moves every reminder that is already on.
- **Sort by highest amount** in the Library.
- Clearer labels: the image button says *Page 1* when a document has several pages, and the reminder note shows your own time and lead.
- Accessibility: the number steppers' − and + buttons can now be reached with TalkBack.

## 1.6

- **Updates keep going in the background:** after you tap Update you can leave the app or let the phone sleep; the download continues (progress is in the notification shade) and a notification says when it is ready to install. Opening the app picks it up where it is.
- **Clearer Updates section:** Settings → Updates shows *Check for updates* with your version and the app's size, and a Check button. Release notes are tidied and hidden while downloading.

## 1.5

- **Appearance, your way:** Settings → Appearance. Pick the theme (system, light, dark), an accent from 12 presets or any colour with the colour picker, a background tone (neutral, warm, cool, tinted or pure black), the font (Inter, Manrope, Space Grotesk, Lora or the system font), text size and bold text, density, corner shape, depth (flat, soft shadows or glass), the navigation bar style and animations.
- **Live preview:** the Appearance screen redraws itself with your choices before you press Apply, and Reset to default is one tap away. Custom colours are adjusted just enough to stay readable in both themes.
- **Calmer motion when you want it:** reduced motion (or Android's Remove animations) turns sliding, scaling and springs into simple fades.

## 1.4

- **Backup and restore for a new phone:** Settings → *Back up to a file* saves every document, page, date and your settings into one `.zip`, through Android's own "Save to" screen (Downloads, Drive, a USB stick…). On the new phone, install Scanly and use *Restore from a backup*.
- **Password protection (recommended):** each entry is sealed with AES-256-GCM under a key derived from your password (PBKDF2-SHA256, 210,000 rounds). A wrong password is caught before anything changes. The phone's own vault key never leaves the Keystore; restored pages are re-encrypted with the new phone's key.
- **Safe to repeat:** documents already on the phone are skipped, and reminders are set again for upcoming dates.

## 1.3

- **New name and logo:** Paperwork is now **Scanly**, with a document-in-scanner logo.
- **Scan in one tap:** a Quick Settings tile (*Scan document*) and shortcuts on the app icon (*Scan*, *Import*).
- **“Coming up” home-screen widget:** your next three expiry, due and warranty dates. While the app lock is on it says “A document” instead of the title, so nothing private shows on the home screen.

## 1.2

- **Calmer, cleaner design:** plain surfaces, a docked tab bar, clear type and no distracting motion.
- **Sort the library:** newest, oldest, A–Z, or expiring soon (nearest upcoming expiry, due or warranty date first).
- **Tested end to end on every build:** an Android emulator runs the app like a user before any release.

## 1.1

- **Saving works reliably.** Version 1.0 opened write transactions on a second database connection that SQLCipher had no key for; all writes now run on the keyed connection.
- **Redesigned** with tab navigation (Library, Upcoming, Insights, Settings), a capture hero, progress ring while reading, and a first-run introduction.
- **Safer pages:** every page is decoded at a bounded size (no out-of-memory on 100 MP photos), stored as an encrypted JPEG plus a thumbnail, and the plaintext scanner and picker copies are deleted. Leftover files are swept on launch.
- **Scans survive Android killing the app** while the camera is open, and can be finished on the next launch.
- **New:** pin documents, add or remove dates by hand, full-screen page viewer, share a single page, spending insights by month and type, coverage ring for reminders.
- **Privacy:** with the lock on, documents are hidden from screenshots and the recent-apps view; reminders are only scheduled after a document is saved, and follow title changes.
- **Smarter reading:** dates of birth no longer hide an expiry on the same line; item counts, savings and dates are no longer mistaken for totals.
