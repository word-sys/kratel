# Contributing Translations (i18n) to Kratel

Kratel externalizes all UI strings into flat JSON dictionaries under `web/locales/`. Adding or updating a translation requires **zero backend knowledge**.

## Built-In Locales
* `en` — English (`web/locales/en.json`)
* `tr` — Türkçe (`web/locales/tr.json`)
* `es` — Español (`web/locales/es.json`)
* `de` — Deutsch (`web/locales/de.json`)
* `zh` — 简体中文 (`web/locales/zh.json`)
* `fr` — Français (`web/locales/fr.json`)
* `it` — Italiano (`web/locales/it.json`)

## Adding a New Language
1. **Copy the English reference dictionary:**
   ```bash
   cp web/locales/en.json web/locales/<code>.json
   ```
   Use the lowercase ISO 639-1 code (for example `pt.json`, `pl.json`, or `ja.json`).

2. **Translate values only (never rename keys):**
   * Preserve every JSON key verbatim (e.g. `"scan.placeholder"`, `"dash.lowStockQueue"`).
   * Keep short technical tokens like `SKU`, `CSV`, `PDF`, `QR`, `FTS5`, `WAL`, `LOC:`, and `KRT` clear for workshop users.
   * Keep action button labels concise so tables and the top Quick-Scan bar stay clean on smaller screens.

3. **Register the locale in UI & settings:**
   * Add `{ code: '<code>', label: '<Native Name>', intl: '<BCP-47>' }` to `SUPPORTED_LOCALES` in `web/static/js/i18n.js`.
   * Add `"<code>": true` to `supportedLocales` in `internal/settings/settings.go`.
   * Add a full `README.<code>.md` translation matching the English README's sections and include it in the language links at the top of each README.

4. **Verify JSON syntax and 100% key parity:**
   ```bash
   python3 -c "
   import json, glob
   en = set(json.load(open('web/locales/en.json')))
   for path in sorted(glob.glob('web/locales/*.json')):
       keys = set(json.load(open(path)))
       assert keys == en, f'{path} key mismatch: missing={en-keys}, extra={keys-en}'
       print(f'OK: {path} ({len(keys)} keys)')
   "
   make test
   ```
