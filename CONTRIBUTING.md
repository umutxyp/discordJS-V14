# Contributing

Thanks for helping. A few things keep the app small, fast and safe:

- **Never commit secrets.** There are none in this project, and there must not
  be: no API keys, tokens, `.env` files or signing keys. Release signing keys
  live only in the CI secret store.
- **Keep the permission surface small.** A new Rust command must be added to
  `src-tauri/build.rs` and only to the capability file of the window that needs
  it. A new Beatra API path must be added to the allow-list in
  `src-tauri/src/api.rs`.
- **No new network origins in the web views.** Requests go through Rust.
- **Design:** follow the existing look (neutral greys, one accent, system
  fonts, hairlines). Check your change at a narrow window too — the
  `#preview` mode in the README makes that quick.
- Before a pull request, run `npm run typecheck`, `npm test`,
  `npm run check:locales` and `cargo test --manifest-path src-tauri/Cargo.toml`.

## Translations

Text shown in the app lives in `src/locales/`, one JSON file per language;
`en.json` is the source. A new string goes into `en.json` and every other file
(`npm run check:locales` lists anything missing or with mismatched
placeholders). Write the way the app already speaks in that language: short,
plain, the platform's usual words. Corrections from native speakers are very
welcome.
