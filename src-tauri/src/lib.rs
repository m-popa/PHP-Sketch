use serde::{Deserialize, Serialize};
use std::{
    io::Write,
    path::{Path, PathBuf},
    process::{Command, Stdio},
};
use tauri::menu::{CheckMenuItem, IsMenuItem, Menu, MenuItem, Submenu};
use tauri::{Emitter, Manager, State, Wry};

// ---------------------------------------------------------------------------
// Theme menu
// ---------------------------------------------------------------------------

const THEMES: [(&str, &str); 5] = [
    ("github-dark", "GitHub Dark"),
    ("github-light", "GitHub Light"),
    ("dracula", "Dracula"),
    ("one-dark", "One Dark"),
    ("monokai", "Monokai"),
];

struct ThemeItems(Vec<CheckMenuItem<Wry>>);

fn check(items: &[CheckMenuItem<Wry>], id: &str) {
    let key = format!("theme:{id}");

    for item in items {
        let _ = item.set_checked(item.id().0 == key);
    }
}

#[tauri::command]
fn select_theme(id: String, items: State<ThemeItems>) {
    check(&items.0, &id);
}

// ---------------------------------------------------------------------------
// Snippet runner
// ---------------------------------------------------------------------------

#[derive(Serialize)]
struct RunResponse {
    success: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    output: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    result: Option<serde_json::Value>,
    #[serde(skip_serializing_if = "Option::is_none")]
    error: Option<serde_json::Value>,
    #[serde(skip_serializing_if = "Option::is_none")]
    meta: Option<serde_json::Value>,
}

fn validate_project(path: &Path) -> Result<(), String> {
    if !path.join("artisan").is_file() {
        return Err("Selected directory does not contain an artisan file.".into());
    }

    if !path.join("vendor/autoload.php").is_file() {
        return Err("This project has no vendor/autoload.php. Run composer install first.".into());
    }

    if !path.join("bootstrap/app.php").is_file() {
        return Err("This does not look like a supported Laravel application.".into());
    }

    Ok(())
}

#[derive(Serialize)]
struct PhpBinary {
    path: String,
    version: String,
    label: String,
}

fn probe_php(bin: &str) -> Option<PhpBinary> {
    let out = Command::new(bin).arg("-r").arg("echo PHP_VERSION;").output().ok()?;
    if !out.status.success() {
        return None;
    }
    let version = String::from_utf8_lossy(&out.stdout).trim().to_string();
    if version.is_empty() {
        return None;
    }
    let label = if bin == "php" {
        format!("System PHP ({version})")
    } else {
        format!("PHP {version} ({bin})")
    };
    Some(PhpBinary {
        path: bin.to_string(),
        version,
        label,
    })
}

#[tauri::command]
fn detect_php_binaries() -> Vec<PhpBinary> {
    let mut candidates: Vec<String> = vec!["php".into()];

    for fixed in ["/opt/homebrew/bin/php", "/usr/local/bin/php"] {
        candidates.push(fixed.into());
    }

    if let Ok(home) = std::env::var("HOME") {
        candidates.push(format!("{home}/Library/Application Support/Flock/bin/php"));
        candidates.push(format!("{home}/Library/Application Support/Herd/bin/php"));
    }

    if let Ok(entries) = std::fs::read_dir("/opt/homebrew/opt") {
        for entry in entries.flatten() {
            let name = entry.file_name();
            let name = name.to_string_lossy();
            if name.starts_with("php@") || name == "php" {
                let bin = entry.path().join("bin/php");
                if bin.is_file() {
                    candidates.push(bin.to_string_lossy().into_owned());
                }
            }
        }
    }

    let mut found = Vec::new();
    let mut seen = std::collections::HashSet::new();

    for candidate in candidates {
        if candidate != "php" && !Path::new(&candidate).is_file() {
            continue;
        }
        if !seen.insert(candidate.clone()) {
            continue;
        }
        if let Some(info) = probe_php(&candidate) {
            found.push(info);
        }
    }

    found
}

#[derive(Deserialize)]
struct SshConfig {
    host: String,
    port: Option<u16>,
    user: String,
    app_folder: String,
    private_key: Option<String>,
    php_path: Option<String>,
}

fn shell_escape(s: &str) -> String {
    format!("'{}'", s.replace('\'', "'\\''"))
}

fn run_ssh_snippet(ssh: &SshConfig, code: &str) -> Result<RunResponse, String> {
    let host = ssh.host.trim();
    let user = ssh.user.trim();
    let app_folder = ssh.app_folder.trim();
    if host.is_empty() || user.is_empty() || app_folder.is_empty() {
        return Err("SSH host, username, and application folder are required.".into());
    }

    let worker = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("../worker/laravel-worker.php")
        .canonicalize()
        .map_err(|e| format!("Cannot find PHP worker: {e}"))?;

    let worker_src = std::fs::read_to_string(&worker)
        .map_err(|e| format!("Cannot read PHP worker: {e}"))?;

    let port = ssh.port.unwrap_or(22).to_string();
    let php_bin = ssh
        .php_path
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("php");

    let mut cmd = Command::new("ssh");
    cmd.args([
        "-T",
        "-o",
        "BatchMode=yes",
        "-o",
        "StrictHostKeyChecking=yes",
        "-o",
        "ConnectTimeout=10",
        "-p",
        &port,
    ]);

    if let Some(key) = ssh.private_key.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        let expanded = if let Some(rest) = key.strip_prefix("~/") {
            if let Ok(home) = std::env::var("HOME") {
                format!("{home}/{rest}")
            } else {
                key.to_string()
            }
        } else {
            key.to_string()
        };
        cmd.arg("-i").arg(expanded);
    }

    // Stream the worker script + JSON request over stdin; never interpolate snippet code into the shell.
    let remote_cmd = format!(
        "cd {} && {} -r {}",
        shell_escape(app_folder),
        shell_escape(php_bin),
        shell_escape("$argv=[1=>getcwd()]; $len=(int)fgets(STDIN); $w=fread(STDIN,$len); eval('?>'.$w);")
    );

    cmd.arg(format!("{user}@{host}"))
        .arg(remote_cmd)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

    let mut child = cmd
        .spawn()
        .map_err(|e| format!("Could not start ssh: {e}"))?;

    let mut stdin = child.stdin.take().ok_or("Could not open ssh stdin")?;
    let header = format!("{}\n", worker_src.len());
    stdin.write_all(header.as_bytes()).map_err(|e| e.to_string())?;
    stdin.write_all(worker_src.as_bytes()).map_err(|e| e.to_string())?;

    let request = serde_json::json!({ "id": 1, "code": code });
    serde_json::to_writer(&mut stdin, &request).map_err(|e| e.to_string())?;
    stdin.write_all(b"\n").map_err(|e| e.to_string())?;
    drop(stdin);

    let output = child
        .wait_with_output()
        .map_err(|e| format!("SSH execution failed: {e}"))?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr).to_string();
        return Err(if stderr.is_empty() {
            "SSH command exited unsuccessfully.".into()
        } else {
            stderr
        });
    }

    let stdout = String::from_utf8_lossy(&output.stdout);
    let line = stdout
        .lines()
        .last()
        .ok_or("Remote PHP worker returned no response")?;

    let value: serde_json::Value = serde_json::from_str(line)
        .map_err(|e| format!("Invalid remote worker response: {e}. Output: {stdout}"))?;

    Ok(RunResponse {
        success: value["success"].as_bool().unwrap_or(false),
        output: value["output"].as_str().map(str::to_owned),
        result: value.get("result").cloned(),
        error: value.get("error").cloned(),
        meta: value.get("meta").cloned(),
    })
}

fn resolve_php_bin(php_path: Option<&str>) -> String {
    if let Some(p) = php_path.map(str::trim).filter(|s| !s.is_empty() && *s != "php") {
        return p.to_string();
    }

    let mut candidates = vec![
        "/opt/homebrew/bin/php".to_string(),
        "/usr/local/bin/php".to_string(),
    ];
    if let Ok(home) = std::env::var("HOME") {
        candidates.push(format!("{home}/Library/Application Support/Flock/bin/php"));
        candidates.push(format!("{home}/Library/Application Support/Herd/bin/php"));
    }
    if let Ok(entries) = std::fs::read_dir("/opt/homebrew/opt") {
        for entry in entries.flatten() {
            let name = entry.file_name();
            let name = name.to_string_lossy();
            if name.starts_with("php@") || name == "php" {
                candidates.push(entry.path().join("bin/php").to_string_lossy().into_owned());
            }
        }
    }

    for candidate in candidates {
        if Path::new(&candidate).is_file() {
            return candidate;
        }
    }

    "php".to_string()
}

#[tauri::command]
fn run_snippet(
    project_path: Option<String>,
    php_path: Option<String>,
    ssh: Option<SshConfig>,
    code: String,
) -> Result<RunResponse, String> {
    if let Some(ref ssh_cfg) = ssh {
        return run_ssh_snippet(ssh_cfg, &code);
    }
    let php_bin = resolve_php_bin(php_path.as_deref());

    let project_dir = project_path
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|p| {
            let canonical = PathBuf::from(p)
                .canonicalize()
                .map_err(|e| format!("Cannot open project: {e}"))?;
            validate_project(&canonical)?;
            Ok::<PathBuf, String>(canonical)
        })
        .transpose()?;

    let worker_rel = if project_dir.is_some() {
        "../worker/laravel-worker.php"
    } else {
        "../worker/php-worker.php"
    };

    // Locate the PHP worker in the Laravel Lab project.
    // CARGO_MANIFEST_DIR points to the src-tauri directory.
    let worker = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join(worker_rel)
        .canonicalize()
        .map_err(|e| format!("Cannot find PHP worker ({worker_rel}): {e}"))?;

    if !worker.is_file() {
        return Err(format!("PHP worker does not exist: {}", worker.display()));
    }

    let mut cmd = Command::new(&php_bin);
    cmd.arg(&worker);
    if let Some(ref canonical) = project_dir {
        cmd.arg(canonical).current_dir(canonical);
    }

    let mut child = cmd
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("Could not start PHP ({php_bin}): {e}"))?;

    let request = serde_json::json!({
        "id": 1,
        "code": code
    });

    let mut stdin = child
        .stdin
        .take()
        .ok_or("Could not open PHP worker stdin")?;

    serde_json::to_writer(&mut stdin, &request).map_err(|e| e.to_string())?;

    stdin.write_all(b"\n").map_err(|e| e.to_string())?;

    drop(stdin);

    let output = child
        .wait_with_output()
        .map_err(|e| format!("PHP worker failed: {e}"))?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr).to_string();

        return Err(if stderr.is_empty() {
            "PHP worker exited unsuccessfully.".into()
        } else {
            stderr
        });
    }

    let stdout = String::from_utf8_lossy(&output.stdout);

    // The worker prints {"ready":true} first and the response last.
    let line = stdout
        .lines()
        .last()
        .ok_or("PHP worker returned no response")?;

    let value: serde_json::Value = serde_json::from_str(line)
        .map_err(|e| format!("Invalid worker response: {e}. Output: {stdout}"))?;

    Ok(RunResponse {
        success: value["success"].as_bool().unwrap_or(false),
        output: value["output"].as_str().map(str::to_owned),
        result: value.get("result").cloned(),
        error: value.get("error").cloned(),
        meta: value.get("meta").cloned(),
    })
}

// ---------------------------------------------------------------------------
// App
// ---------------------------------------------------------------------------

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let handle = app.handle();

            let items = THEMES
                .iter()
                .enumerate()
                .map(|(i, (id, label))| {
                    CheckMenuItem::with_id(
                        handle,
                        format!("theme:{id}"),
                        *label,
                        true,
                        i == 0,
                        None::<&str>,
                    )
                })
                .collect::<Result<Vec<_>, _>>()?;

            let refs: Vec<&dyn IsMenuItem<Wry>> =
                items.iter().map(|i| i as &dyn IsMenuItem<Wry>).collect();

            let theme_menu = Submenu::with_items(handle, "Theme", true, &refs)?;

            let action_ssh = MenuItem::with_id(handle, "action:ssh", "Connect via SSH", true, None::<&str>)?;
            let action_run = MenuItem::with_id(handle, "action:run", "Run", true, Some("CmdOrCtrl+R"))?;
            let action_open = MenuItem::with_id(handle, "action:open-project", "Set Working Directory", true, Some("CmdOrCtrl+O"))?;
            let action_menu = Submenu::with_items(
                handle,
                "Action",
                true,
                &[
                    &action_ssh as &dyn IsMenuItem<Wry>,
                    &action_run as &dyn IsMenuItem<Wry>,
                    &action_open as &dyn IsMenuItem<Wry>,
                ],
            )?;

            // Default macOS menu: app, File, Edit, View, Window, Help.
            let menu = Menu::default(handle)?;
            if let Ok(items) = menu.items() {
                if let Some(tauri::menu::MenuItemKind::Submenu(app_menu)) = items.first() {
                    let settings_item = MenuItem::with_id(
                        handle,
                        "action:settings",
                        "Settings...",
                        true,
                        Some("CmdOrCtrl+,"),
                    )?;
                    let updates_item = MenuItem::with_id(
                        handle,
                        "action:check-updates",
                        "Check for Updates...",
                        true,
                        None::<&str>,
                    )?;
                    let _ = app_menu.insert(&settings_item, 1);
                    let _ = app_menu.insert(&updates_item, 2);
                }
            }
            menu.insert(&action_menu, 4)?;
            menu.insert(&theme_menu, 5)?;
            app.set_menu(menu)?;

            app.manage(ThemeItems(items));

            Ok(())
        })
        .on_menu_event(|app, event| {
            let id_str = event.id().0.as_str();
            if let Some(id) = id_str.strip_prefix("theme:") {
                check(&app.state::<ThemeItems>().0, id);
                let _ = app.emit("set-theme", id);
            } else if id_str.starts_with("action:") {
                let _ = app.emit(id_str, ());
            }
        })
        .invoke_handler(tauri::generate_handler![
            run_snippet,
            select_theme,
            detect_php_binaries
        ])
        .run(tauri::generate_context!())
        .expect("error while running Laravel Lab");
}