mod project_index;
pub mod mcp;
mod php;
mod runner;
mod execution;
mod menus;
use php::{detect_php_binaries, resolve_php_runtime};
use runner::{run_snippet, test_ssh_connection};
use execution::{prepare_run, cancel_run, finish_run, Runs};
use menus::{select_theme, sync_shortcuts, ThemeItems};
use tauri::{Emitter, Manager};

#[tauri::command]
fn open_project_url(url: String) -> Result<(), String> {
    if !url.starts_with("https://github.com/m-popa/laravel-lab/") { return Err("Unsupported URL".into()); }
    #[cfg(target_os = "macos")]
    {
        let status = std::process::Command::new("open").arg("--").arg(url).status().map_err(|e| e.to_string())?;
        if status.success() { Ok(()) } else { Err("Could not open browser".into()) }
    }
    #[cfg(not(target_os = "macos"))]
    { Err("External links are currently supported on macOS only".into()) }
}

pub fn run() {
    if std::env::args().any(|arg| arg == "--smoke-test") {
        if let Err(error) = runner::smoke_test() { eprintln!("{error}"); std::process::exit(1); }
        return;
    }
    tauri::Builder::default()
        .manage(Runs::default())
        .manage(mcp::Bridge::default())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .setup(menus::setup)
        .on_menu_event(|app, event| {
            let id = event.id().0.as_str();
            if let Some(theme) = id.strip_prefix("theme:") {
                menus::check(&app.state::<ThemeItems>().0, theme);
                let _ = app.emit("set-theme", theme);
            } else if let Some(action) = id.strip_prefix("action:") {
                let _ = app.emit("menu-action", action);
            }
        })
        .invoke_handler(tauri::generate_handler![project_index::index_php_project, project_index::read_project_columns, mcp::mcp_enable, mcp::mcp_disable, mcp::mcp_sync, run_snippet, runner::test_docker_connection, test_ssh_connection, prepare_run, cancel_run, finish_run, select_theme, sync_shortcuts, open_project_url, detect_php_binaries, resolve_php_runtime])
        .build(tauri::generate_context!())
        .expect("error while building Laravel Lab")
        .run(|app, event| {
            if matches!(event, tauri::RunEvent::Exit) {
                app.state::<mcp::Bridge>().disable();
                app.state::<Runs>().cancel_all();
                execution::stop_processes();
            }
        });
}
