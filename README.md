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

Write a snippet and press **Run** (`⌘R` or `⌘Enter`). Use an explicit return in either mode. Laravel projects with PsySH can also display the final expression.

```php
$user = User::first();
return $user;
```

## Build

```bash
npm run tauri build
```

The macOS bundle will be generated under `src-tauri/target/release/bundle/`.

## PHP selection

Click the PHP version in the editor heading to choose a runtime for the active tab.
New tabs inherit the standalone default from Settings. Opening another project resets
the tab override and uses that project's saved preference, or Automatic if none exists.
“Remember for project” saves the current selection for tabs using that project preference.
Selecting Automatic and remembering it removes the effect of a previously pinned binary.
SSH connections continue to use their separate remote PHP setting.

Automatic resolution checks `.php-version` first (for example `8.4` or `8.4.28`),
then Flock project registration, then Herd's `which-php` command. Otherwise it uses
PHP from PATH or a discovered installation. Discovery includes Flock, Herd,
Homebrew under both `/opt/homebrew` and `/usr/local`, and Herd's Windows bin directory.
Other managers can be used through a PHP wrapper on PATH or a custom executable.
Composer constraints are not treated as exact runtime pins.

The selector shows the resolved version, source, and executable path. Refresh rescans
installed binaries; Run resolves again before executing. A missing explicitly selected
binary or `.php-version` requirement produces an error rather than a silent fallback.
The old global PHP setting is migrated to the standalone default only.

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
