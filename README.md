# VFD Vault

The settings of every variable frequency drive in the plant, whatever the brand, on your phone. By Caylor Made Technologies.

When a drive fails or gets reset, the settings that made it work are usually gone: the keypad copy is wiped, the laptop file is on someone else's laptop, and the brand's own app only knows that brand. VFD Vault keeps one record per drive, for any make:

## What it does
- **Every brand in one list.** Starter parameter lists for Allen-Bradley PowerFlex 523/525 and 40, ABB ACS580/ACH580, Yaskawa GA500, A1000 and V1000, Danfoss FC series and Invertek Optidrive E3, or a blank list for anything else. Add any parameter by number and name.
- **Change history.** Every save is a new version with who changed it and why, and can be labeled (As found, As left, Commissioned and so on). Compare any two versions side by side, or put an old version back (that becomes a new version, so nothing is lost).
- **Fill in fast.** Paste a list from a spreadsheet or the drive software's export (commas, tabs or semicolons, decimal commas understood), or copy the settings from a twin drive, with a warning when the motors differ. Find a setting by number or name, or show only what changed.
- **Wiring and I/O.** Terminals, switches and jumpers, and comms settings, with suggested starter rows. Printed on the panel-door sheet.
- **Fault log.** Each trip with its code, when it happened and what fixed it. Codes that keep coming back are flagged.
- **Checks against the drive.** Go down the saved settings and tap Matches, or type what the drive shows. If something differs, choose whether the drive or the record is right; the drive's values can be saved as an As found version. Critical drives are due every 3 months, others once a year.
- **Find what needs a look.** The list filters to drives that need attention, critical drives, or checks due, and reminds you when a backup is overdue.
- **Panel-door sheets.** Print a one-page sheet per drive with the current settings and a QR code, plus a small cut-out label. Scanning it opens that drive in the app.
- **Motor nameplate, photos and notes** for each drive. Photos are shrunk and stripped of location data.
- **Lifecycle flags.** Record whether a model is active, end of sale or discontinued, and when you checked. Drives that need a look are flagged on the list.
- **3D view** of each drive and its motor on capable phones, with a flat drawing of the same thing on everything else.
- **Backups, sharing and spreadsheets.** Download a backup file and restore it on any phone (restoring never deletes anything, and something deleted on either phone stays deleted), send one drive to a coworker's phone, copy a drive's settings as text, or export every drive's settings as CSV.
- **Installable and offline.** Works with no signal. No account, no server: data stays on the phone.

## Run it
Serve the folder with any static server and open it:
```bash
python3 -m http.server 8080
```
No build step to run the app. The 3D view and the shared styles are generated and committed. After changing `src3d/` or `caylor-ui/`:
```bash
npm ci
npm run build   # 3d/drive-scene.js (three.js, about 136 KB gzip, loaded after first paint) + ui/caylor-ui.css
npm run icons   # icons/ and favicon.ico from assets/mark.svg
npm test        # logic tests + screen tests (jsdom, fake IndexedDB, axe-core accessibility scans)
npm run verify  # the one check before any release: built files current, all tests, coverage floor, size budgets
npm run preview3d -- out.png   # a picture of the 3D scene without a GPU, for checking framing
```
Measured at 1.2.0: 121 tests pass; coverage of data logic, screens and the UI kit 96% of lines, 87% of branches, 92% of functions, and every data-logic file at 95% of lines or more; first screen 41.3 KB gzip; 3D chunk 135.9 KB gzip, 62 draw calls, about 8,200 triangles, and no frames drawn while the view is still. `npm run verify` fails on any failed, cancelled or skipped test.
Add `?3d=1` or `?3d=0` to the URL to force the 3D view or the drawing.

## Files
```
index.html            page shell (strict CSP: no inline scripts or styles, no outside requests)
app.css               the app's layout + print sheet styles
src/app.js            boot, routes, saving
src/core/             data: drive records, versions, diffs, templates, backups, CSV (no DOM; unit tested)
src/store.js          IndexedDB (falls back to localStorage, then memory) + photo shrinking
src/ui/               one file per screen, plus the drawing (art.js) and 3D loader (hero.js)
src3d/                3D source -> 3d/drive-scene.js
caylor-ui/            shared tokens + components (copied; version in caylor-ui/VERSION) -> ui/
vendor/qrcode.mjs     QR codes for the printed sheets
sw.js, manifest.webmanifest, icons/, fonts/, assets/   offline, install, brand
tests/                unit and screen tests
```

## Saved data
Everything is in IndexedDB database `vfd-vault`: the drive records in store `kv`, photos in store `photos`. The record has a `schema` number (now 2; 1.2.0 added wiring, faults, checks, version labels and the critical flag, all starting empty). Backup files have their own format number (now 2); older apps refuse a format 2 file rather than quietly dropping those records. Data saved by a newer version of the app is never overwritten: the app opens read-only and says so. Restored backups go through the same checks as saved data, and every field is capped. A record that can't be read is never thrown away: it is kept as found, saved with everything else, and included in backups, and More says how many there are. `tests/fixtures/v1.0.0-saved-state.json` is real data written by 1.0.0, and a test checks that every later version opens it unchanged.

## Updates
An installed copy checks for a new version each time it comes back to the screen. When one is ready it switches over at the next screen change, never in the middle of an unsaved edit.

## Privacy
- Everything stays on the phone that uses it. No accounts, no server, no analytics. Fonts are bundled (Inter and Montserrat, SIL Open Font License), so there are no outside requests.
- Clearing the browser's site data deletes the drives, so download a backup regularly (More tab).
- Only restore backups you made yourself.

## Disclaimer
VFD Vault is a record-keeping aid. It is not manufacturer documentation and does not connect to drives. The starter parameter lists are common settings to get started; check every value against the drive's own manual and nameplate, and follow lockout/tagout. Drive brand and model names belong to their owners and are used only to say which drive a record is for; VFD Vault is not affiliated with any drive maker.

Third-party licenses: see `THIRD_PARTY.md`.
