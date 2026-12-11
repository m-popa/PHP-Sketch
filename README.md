# PHP Sketch

A local-first PHP scratchpad for macOS with first-class Laravel support. Run snippets against your app, inspect the results, and save useful code for later. Built with Tauri, Rust, React, and Monaco.

## Get started

Download a macOS build from [GitHub Releases](https://github.com/m-popa/PHP-Sketch/releases), or build from source using the instructions below.

1. Choose a Laravel project with Composer dependencies installed, or leave the project unset to run standalone PHP.
2. Write PHP without the opening `<?php` tag. Use an explicit `return` to display a result. Laravel projects with PsySH can also display the final expression.
3. Click **Run** or press **⌘R**. For example, in a Laravel project with an `App\Models\User` model:

```php
return \App\Models\User::first();
```

## Workspace

| Feature | What you can do |
| --- | --- |
| Results | Browse collapsible Eloquent models, relationships, and collections. Hidden attributes carry a **Hidden** badge. Load more items for paginated results, copy results, or inspect SQL, bindings, and timings in **Queries**. |
| Saved snippets | Open **Snippets** to preview and name the current editor contents before saving. Search by name or code, preview saved snippets, rename or delete them, and load them back into the editor. Snippets are stored locally. |
| Tabs | Keep separate projects, SSH targets, PHP runtimes, code, and output. Use **⌘T** to open a tab, **⌘W** to close it, and **⌘1–⌘9** to switch tabs. |
| Appearance | Choose PHP Sketch Dark, PHP Sketch Light, GitHub Dark, GitHub Light, Dracula, One Dark, or Monokai from the toolbar or native **Theme** menu. Themes apply to both the app and editor. |
| Settings and updates | Customize shortcuts in **Settings** (**⌘,**). Use **PHP Sketch → Check for Updates…** to find and install signed updates from GitHub Releases. |

## Project autocomplete

For a local project, click **Index project** above the editor to add project
classes and public methods to the built-in PHP and Laravel suggestions. For
example, after `$user = User::first();`, type `$user->` to see methods declared
on the indexed class.

Indexing runs in the background and reads PHP files under `app/`, `modules/`,
and `src/`. Declared attributes from `$fillable`, `$casts`, and `$appends`
appear as properties. For Laravel projects, the same action boots the app and
reads column names from its configured database connections. Source suggestions
remain available if schema lookup fails. Click **Reindex project** to refresh
the session cache after changing code or schema.

## PHP and SSH

- **Local PHP:** Click the PHP version above the editor to change the runtime for the active tab. Set a standalone default in **Settings**, or use **Remember for project** to save a project preference. Saving **Automatic** clears the project’s pinned runtime.
- **Automatic selection:** PHP Sketch checks `.php-version`, Flock, and Herd before falling back to PHP on `PATH` or a discovered installation such as Homebrew. An unavailable pinned runtime produces an error. Custom executables and wrappers are supported.
- **Remote PHP:** Open **SSH** to save a connection profile, choose **SSH key** (the default) or **Password**, and use **Test Connection** before connecting. Each profile has its own remote PHP path and optional color. Passwords are kept in memory for the session.

Snippets run with the PHP process’s permissions in the selected environment. Use trusted code and take care when connecting to production.

## Docker Compose

Open the local folder containing your Compose project, then click **Docker**
above the editor. For Laravel Sail, start with service `laravel.test`, project
folder `/var/www/html`, and executable `php`. Use **Test Connection** to check
the container's PHP and Laravel files, then select **Use Docker**.

On a standalone PHP tab, click **Docker** and select the Compose folder in the
dialog. Snippets use the service's PHP without booting Laravel.

For containers started outside Compose, choose **Running container** and enter
its name and working folder. On a standalone tab, enable **Boot Laravel from
the container folder** if the folder contains a Laravel app.

Keep the selected service or container running. PHP Sketch stays on macOS and runs snippets
and result pagination inside the selected service. The tab remembers its Docker
settings. Use **Use local PHP** in the Docker dialog to switch back. Project
indexing and MCP do not currently use the container runtime.

## Agent integration (MCP)

Open **Settings → MCP** in PHP Sketch and enable it for the current session. Copy the socket
path into your MCP client's local stdio server configuration. Use the executable
inside your installed app (adjust the path if you installed it elsewhere):

```json
{
  "mcpServers": {
    "php-sketch": {
      "command": "/Applications/PHP Sketch.app/Contents/MacOS/laravel-lab",
      "args": ["--mcp", "PASTE_SOCKET_PATH_HERE"]
    }
  }
}
```

If your MCP client displays an old server label, rename the entry in its
configuration to `php-sketch` and reconnect. Keep the executable path shown
above for an installation named `PHP Sketch.app`.

The agent can read the selected local project and PHP path, and queue PHP drafts
in new tabs. Review a draft and click **Run** when ready. To share run status and
query timings, click **Share run summary**. The bridge only supports local tabs
and uses a private Unix socket. Update the client's socket path after restarting
PHP Sketch.

### Try it

With MCP enabled and a local tab selected, ask your agent: “Use PHP Sketch to
draft `return 2 + 2;`.” Close Settings if it's still open. A new tab should appear.
Click **Run** and check for `4`. Then use **Settings → MCP → Share run summary**
and ask the agent to read the shared result.

## Build from source

You’ll need macOS, Xcode Command Line Tools, Node.js 20+, and stable Rust. Running snippets also requires a PHP CLI, and remote execution requires OpenSSH.

```bash
npm install
npm run tauri dev
```

| Command | Purpose |
| --- | --- |
| `npm test` | Run the project’s test suite |
| `npm run build` | Build the frontend |
| `npm run tauri build` | Build the desktop bundle in `src-tauri/target/release/bundle/` |
| `npm run icons:generate` | Regenerate desktop icons from `app-icon.png` |

The macOS build ad hoc signs the app while bundling it into the DMG. Browser
downloads may still require approval in macOS Privacy & Security because the
app is not notarized.

## Publishing macOS updates

Run `npm run release:build` on the Mac architecture you plan to publish. The
command uses the existing updater key at `~/.tauri/laravel-lab-updater.key`, or
`TAURI_SIGNING_PRIVATE_KEY` when set. For a password-protected key, also set
`TAURI_SIGNING_PRIVATE_KEY_PASSWORD`. Keep the private key backed up outside Git.
Installed apps trust the matching public key in the Tauri config.

Attach the DMG, signed updater archive, signature, and `latest.json` from the
printed output directory to the regular GitHub release tagged `v<version>`.
The manifest generated by this command covers the architecture just built.
In-app updates require version 0.5.0 or later. Older versions can install the DMG manually.
An in-app update installs into the existing app bundle, so a copy upgraded from
Laravel Lab may still have the filename `Laravel Lab.app` in Finder. Use that
bundle path in your MCP client if you upgraded in place.

## License

Created and open sourced by **Mihai Popa** under the [MIT License](LICENSE).
