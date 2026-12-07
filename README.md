# Laravel Lab

A local-first, open-source Laravel snippet workbench for macOS. Early prototype, v0.1.0.

## Requirements

- macOS with Xcode Command Line Tools
- Node.js 20+
- Rust stable
- PHP CLI available as `php` on PATH
- A Laravel project with Composer dependencies installed

## Run

```bash
npm install
npm run tauri dev
```

Choose a Laravel project directory containing `artisan`, `vendor/autoload.php`, and `bootstrap/app.php`.

Write a snippet and press **Run** or `Cmd + Enter`. Return a value to inspect it:

```php
return App\Models\User::query()->count();
```

## Build

```bash
npm run tauri build
```

The macOS bundle will be generated under `src-tauri/target/release/bundle/`.

## Important security note

Laravel Lab executes arbitrary PHP snippets in the selected project's environment. A snippet has the same filesystem, database, network, and process permissions as the PHP process. Use trusted code and development projects only. This prototype is not a sandbox and should not be used against production environments.

## Current limitations

- Starts a fresh PHP process and Laravel bootstrap for each execution.
- Uses the `php` executable found on PATH; PHP version selection is not implemented yet.
- Supports snippets that use `return` to provide an inspectable result.
- Eloquent models are currently normalized through `toArray()`.
- No persistent variables between runs, saved snippets, or SQL inspector yet.

## License

MIT. See [LICENSE](LICENSE).
