# Laravel Lab

A local-first, open-source PHP & Laravel snippet workbench for macOS, built with Tauri, Rust, and React.

## Features

- **Laravel & Standalone PHP**: Run snippets against any local Laravel project (`artisan`, `vendor/autoload.php`, `bootstrap/app.php`) or run standalone PHP without selecting a project. No `<?php` tag required.
- **Multi-Tab Workspace**: Open multiple tabs (`⌘T`), close tabs (`⌘W`), and switch with `⌘1`–`⌘9`, each with its own project/SSH target, PHP binary, editor history, and output.
- **SSH Remote Execution**: Connect to remote servers via OpenSSH (`Action → Connect via SSH` or the topbar **SSH** button) with saved connection profiles, private key selection, and color-coded `SSH` / `LOCAL` badges.
- **PHP Binary Selector**: Uses `php` on `PATH` by default and auto-detects Homebrew and Laravel Herd PHP binaries.
- **Eloquent & Query Inspector**: Collapsible model/collection cards with preserved column order, formatted timestamps, **Copy JSON**, and a **Queries** panel showing SQL, bindings, and execution time (`ms`).
- **Themes**: Full UI + Monaco Editor themes (`GitHub Dark`, `GitHub Light`, `Dracula`, `One Dark`, `Monokai`) synced with the native `Theme` menu.
- **Customizable Shortcuts & Settings**: Open Settings (`⌘,` or `Laravel Lab → Settings...`) to customize keyboard shortcuts.

## Requirements

- macOS with Xcode Command Line Tools
- Node.js 20+
- Rust stable
- PHP CLI available as `php` on `PATH` (or via Homebrew / Herd)
- OpenSSH (`ssh`) for remote connections

## Run

```bash
npm install
npm run tauri dev
```

Write a snippet and press **Run** (`⌘R` or `⌘Enter`). Return a value (or leave the final expression) to inspect it:

```php
$user = User::first();
$user;
```

## Build

```bash
npm run tauri build
```

The macOS bundle will be generated under `src-tauri/target/release/bundle/`.

## App icons

`app-icon.png` is the source artwork. Regenerate the desktop icons with:

```bash
npm run icons:generate
```

The script uses Tauri's icon generator in a temporary directory and copies only
our five configured desktop assets into `src-tauri/icons`: three PNG sizes,
`icon.icns` for macOS, and `icon.ico` for Windows. Mobile and Windows Store
assets are not retained. The ICNS and ICO files contain multiple resolutions.

## Important security note

Laravel Lab executes arbitrary PHP snippets in the selected local or remote environment. A snippet has the same filesystem, database, network, and process permissions as the PHP process. Use trusted code and exercise caution when connected to remote/production servers.

## License

MIT. See [LICENSE](LICENSE).
