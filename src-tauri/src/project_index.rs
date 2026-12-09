use crate::execution::execute;
use serde_json::Value;
use std::path::Path;
use std::process::Command;
use std::sync::{atomic::AtomicBool, Arc};
use std::time::Duration;

#[tauri::command]
pub async fn index_php_project(project: String, executable: String) -> Result<Value, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let project = Path::new(&project);
        if !project.is_absolute() || !project.is_dir() {
            return Err("Select a local project first.".into());
        }
        let mut command = Command::new(executable);
        command
            .args([
                "-d",
                "display_errors=stderr",
                "-r",
                include_str!("../resources/project-index.php"),
                "--",
            ])
            .arg(project);
        let output = execute(
            command,
            Vec::new(),
            Arc::new(AtomicBool::new(false)),
            Duration::from_secs(30),
        )?;
        serde_json::from_slice(&output).map_err(|error| error.to_string())
    })
    .await
    .map_err(|error| error.to_string())?
}

#[tauri::command]
pub async fn read_project_columns(
    project: String,
    executable: String,
    classes: Vec<String>,
) -> Result<Value, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let project = Path::new(&project);
        if !project.is_absolute() || !project.is_dir() {
            return Err("Select a local project first.".into());
        }
        if !project.join("bootstrap/app.php").is_file() {
            return Ok(Value::Null);
        }
        if !project.join("vendor/autoload.php").is_file() {
            return Err("Install Composer dependencies to index database columns.".into());
        }
        if classes.len() > 1500 {
            return Err("The schema refresh supports up to 1,500 indexed classes.".into());
        }
        let input = serde_json::to_vec(&classes).map_err(|error| error.to_string())?;
        let mut command = Command::new(executable);
        command
            .args([
                "-d",
                "display_errors=stderr",
                "-r",
                include_str!("../resources/project-columns.php"),
                "--",
            ])
            .arg(project)
            .current_dir(project);
        let output = execute(
            command,
            input,
            Arc::new(AtomicBool::new(false)),
            Duration::from_secs(30),
        )?;
        serde_json::from_slice(&output)
            .map_err(|_| "Laravel did not return valid schema metadata.".into())
    })
    .await
    .map_err(|error| error.to_string())?
}
