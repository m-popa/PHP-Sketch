use crate::{execution::{self, Runs}, php};
use serde::{Deserialize, Serialize};
use std::{path::PathBuf, process::Command, sync::{atomic::AtomicBool, Arc}};

const LARAVEL_WORKER: &str = include_str!("../../worker/laravel-worker.php");
const PHP_WORKER: &str = include_str!("../../worker/php-worker.php");
// Read exactly the framed source length; fread may return a partial chunk over SSH.
const BOOTSTRAP: &str = "$len=(int)fgets(STDIN);$w='';while(strlen($w)<$len){$part=fread(STDIN,$len-strlen($w));if($part===false||$part===''){exit(1);}$w.=$part;}eval($w);";

#[derive(Debug, Serialize)]
pub struct RunResponse {
    success: bool,
    output: Option<String>,
    result: Option<serde_json::Value>,
    error: Option<serde_json::Value>,
    meta: Option<serde_json::Value>,
}
#[derive(Deserialize)]
pub struct SshConfig {
    host: String, port: Option<u16>, user: String, app_folder: String,
    auth_method: Option<String>, password: Option<String>,
    private_key: Option<String>, php_path: Option<String>,
}
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DockerConfig {
    mode: Option<String>,
    laravel: Option<bool>,
    compose_folder: Option<String>,
    service: String,
    workdir: String,
    php_path: String,
}

fn docker_command(project: Option<String>, docker: &DockerConfig) -> Result<Command, String> {
    if docker.service.is_empty() || docker.service.starts_with('-')
        || !docker.service.bytes().all(|c| c.is_ascii_alphanumeric() || b"_.-".contains(&c)) {
        return Err("Enter a valid Compose service or container name.".into());
    }
    if !docker.workdir.starts_with('/') || docker.php_path.trim().is_empty() || docker.php_path.starts_with('-') {
        return Err("Enter an absolute container project path and a PHP executable.".into());
    }
    let binary = ["/opt/homebrew/bin/docker", "/usr/local/bin/docker"]
        .into_iter().find(|candidate| std::path::Path::new(candidate).is_file()).unwrap_or("docker");
    let mut cmd = Command::new(binary);
    if docker.mode.as_deref() == Some("container") {
        cmd.args(["exec", "-i", "--workdir", &docker.workdir, &docker.service]);
    } else {
        let project = project.filter(|path| !path.trim().is_empty())
            .or_else(|| docker.compose_folder.clone().filter(|path| !path.trim().is_empty()))
            .ok_or("Select the local Compose project folder first.")?;
        let project = PathBuf::from(project).canonicalize().map_err(|error| format!("Cannot open Compose project: {error}"))?;
        cmd.current_dir(project).args(["compose", "exec", "-T", "--workdir", &docker.workdir, &docker.service]);
    }
    Ok(cmd)
}

#[tauri::command]
pub async fn test_docker_connection(project_path: String, docker: DockerConfig) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let laravel = !project_path.trim().is_empty() || docker.laravel == Some(true);
        let mut cmd = docker_command(Some(project_path), &docker)?;
        let probe = if laravel { "foreach (['artisan', 'vendor/autoload.php', 'bootstrap/app.php'] as $file) { if (!is_file($file)) { fwrite(STDERR, 'Missing ' . $file . ' in container project folder'); exit(1); } } echo PHP_VERSION, PHP_EOL;" } else { "echo PHP_VERSION, PHP_EOL;" };
        cmd.args([&docker.php_path, "-r", probe]);
        let output = execution::execute(cmd, vec![], Arc::new(AtomicBool::new(false)), execution::TIMEOUT)?;
        Ok(String::from_utf8_lossy(&output).trim().to_owned())
    }).await.map_err(|error| error.to_string())?
}

fn container(project: Option<String>, docker: DockerConfig, code: &str, token: Arc<AtomicBool>) -> Result<RunResponse, String> {
    let laravel = project.as_ref().is_some_and(|path| !path.trim().is_empty()) || docker.laravel == Some(true);
    let mut cmd = docker_command(project, &docker)?;
    // Bound the container process even if the Docker CLI disconnects.
    const WATCHDOG: &str = r#"exec 3<&0
"$@" <&3 & worker=$!
(sleep 30; kill -KILL "$worker" 2>/dev/null) </dev/null >/dev/null 2>&1 & guard=$!
trap 'kill "$worker" "$guard" 2>/dev/null' HUP INT TERM
wait "$worker"; result=$?
kill "$guard" 2>/dev/null
wait "$guard" 2>/dev/null
exit "$result""#;
    cmd.args(["sh", "-c", WATCHDOG, "laravel-lab", &docker.php_path, "-d", "display_errors=stderr",
        "-d", "memory_limit=256M", "-d", "max_execution_time=30", "-r", BOOTSTRAP, "--", &docker.workdir]);
    let worker = if laravel { LARAVEL_WORKER } else { PHP_WORKER };
    parse_response(execution::execute(cmd, payload(worker, code), token, execution::TIMEOUT)?)
}

fn shell_escape(s: &str) -> String { format!("'{}'", s.replace('\'', "'\\''")) }
fn payload(worker: &str, code: &str) -> Vec<u8> {
    // eval starts in PHP mode. A closing and reopening tag before declare(strict_types)
    // can make PHP reject the worker before it emits a response.
    let worker = worker.strip_prefix("<?php").expect("embedded worker starts with a PHP tag");
    // Inline local dependencies so the same entry points also run over SSH.
    let mut worker = worker.to_owned();
    for (name, source) in [
        ("DdHalt.php", include_str!("../../worker/DdHalt.php")),
        ("worker-common.php", include_str!("../../worker/worker-common.php")),
    ] {
        let body = source.split_once("declare(strict_types=1);").expect("strict PHP helper").1;
        worker = worker.replace(&format!("require_once __DIR__.'/{name}';"), body);
    }
    format!("{}\n{}{}\n", worker.len(), worker, serde_json::json!({"code":code})).into_bytes()
}
fn parse_response(output: Vec<u8>) -> Result<RunResponse, String> {
    let stdout = String::from_utf8_lossy(&output);
    let line = stdout.lines().last().ok_or("Worker returned no response. The snippet may have called exit().")?;
    let value: serde_json::Value = serde_json::from_str(line).map_err(|_| "Worker returned invalid JSON. Avoid writing directly to STDOUT; use echo or dump().")?;
    let success = value["success"].as_bool().ok_or("Worker exited before completing the snippet.")?;
    Ok(RunResponse { success, output: value["output"].as_str().map(str::to_owned), result: value.get("result").cloned(), error: value.get("error").cloned(), meta: value.get("meta").cloned() })
}
fn ssh_command(ssh: &SshConfig) -> Result<Command, String> {
    if ssh.host.trim().is_empty() || ssh.user.trim().is_empty() || ssh.app_folder.trim().is_empty() {
        return Err("SSH host, username, and project folder are required.".into());
    }
    let mut cmd = Command::new("ssh");
    cmd.args(["-T", "-o", "StrictHostKeyChecking=yes", "-o", "ConnectTimeout=10", "-o", "ServerAliveInterval=5", "-o", "ServerAliveCountMax=2", "-p", &ssh.port.unwrap_or(22).to_string()]);
    if ssh.auth_method.as_deref() == Some("password") {
        let password = ssh.password.as_deref().filter(|s| !s.is_empty())
            .ok_or("Open SSH Connections and enter your password for this session.")?;
        cmd.args(["-o", "BatchMode=no", "-o", "PreferredAuthentications=password",
                  "-o", "PasswordAuthentication=yes", "-o", "NumberOfPasswordPrompts=1",
                  "-o", "ControlPath=none"]);
        cmd.env("SSH_ASKPASS", std::env::current_exe().map_err(|e| e.to_string())?)
            .env("SSH_ASKPASS_REQUIRE", "force")
            .env("DISPLAY", "laravel-lab")
            .env("LARAVEL_LAB_ASKPASS", password);
    } else {
        cmd.args(["-o", "BatchMode=yes"]);
    }
    if let Some(key) = ssh.private_key.as_deref().filter(|_| ssh.auth_method.as_deref() != Some("password")).filter(|s| !s.trim().is_empty()) {
        let key = if let Some(rest) = key.strip_prefix("~/") { PathBuf::from(std::env::var("HOME").unwrap_or_default()).join(rest) } else { PathBuf::from(key) };
        cmd.arg("-i").arg(key);
    }
    cmd.arg("--").arg(format!("{}@{}", ssh.user.trim(), ssh.host.trim()));
    Ok(cmd)
}

#[tauri::command]
pub async fn test_ssh_connection(ssh: SshConfig) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let mut cmd = ssh_command(&ssh)?;
        let php = ssh.php_path.as_deref().filter(|s| !s.trim().is_empty()).unwrap_or("php");
        cmd.arg(format!("cd {} && {} -r {}", shell_escape(&ssh.app_folder), shell_escape(php),
            shell_escape("echo PHP_EOL, 'laravel-lab-php:', PHP_VERSION, PHP_EOL;")));
        let output = execution::execute(cmd, vec![], Arc::new(AtomicBool::new(false)), execution::TIMEOUT)?;
        String::from_utf8_lossy(&output).lines().last()
            .and_then(|line| line.strip_prefix("laravel-lab-php:"))
            .map(str::to_owned).ok_or_else(|| "No PHP version received from the server.".to_string())
    }).await.map_err(|e| e.to_string())?
}

fn remote(ssh: SshConfig, code: &str, token: Arc<AtomicBool>) -> Result<RunResponse, String> {
    let mut cmd = ssh_command(&ssh)?;
    let php = ssh.php_path.as_deref().filter(|s| !s.trim().is_empty()).unwrap_or("php");
    // The remote watchdog remains effective even if the SSH client disconnects.
    let remote_cmd = format!(
        "cd {} && {{ {} -d display_errors=stderr -d memory_limit=256M -d max_execution_time=30 -r {} -- {} <&0 & worker=$!; (sleep 30; kill -KILL \"$worker\" 2>/dev/null) </dev/null >/dev/null 2>&1 & guard=$!; trap 'kill \"$worker\" \"$guard\" 2>/dev/null' HUP INT TERM; wait \"$worker\"; result=$?; kill \"$guard\" 2>/dev/null; wait \"$guard\" 2>/dev/null; exit \"$result\"; }}",
        shell_escape(&ssh.app_folder), shell_escape(php), shell_escape(BOOTSTRAP), shell_escape(&ssh.app_folder));
    cmd.arg(remote_cmd);
    parse_response(execution::execute(cmd, payload(LARAVEL_WORKER, code), token, execution::TIMEOUT)?)
}
fn local(project: Option<String>, selected_php: Option<String>, code: &str, token: Arc<AtomicBool>) -> Result<RunResponse, String> {
    let project = project.filter(|s| !s.trim().is_empty()).map(|path| {
        let path = PathBuf::from(path).canonicalize().map_err(|e| format!("Cannot open project: {e}"))?;
        for required in ["artisan", "vendor/autoload.php", "bootstrap/app.php"] {
            if !path.join(required).is_file() { return Err(format!("Missing {required} in {}", path.display())); }
        }
        Ok(path)
    }).transpose()?;
    let runtime = php::resolve(project.as_deref(), selected_php.as_deref())?;
    let mut cmd = Command::new(&runtime.path);
    cmd.args(["-d", "display_errors=stderr", "-d", "memory_limit=256M", "-d", "max_execution_time=30", "-r", BOOTSTRAP, "--"]);
    if let Some(project) = &project { cmd.arg(project).current_dir(project); }
    let worker = if project.is_some() { LARAVEL_WORKER } else { PHP_WORKER };
    let mut response = parse_response(execution::execute(cmd, payload(worker, code), token, execution::TIMEOUT)?)?;
    if let Some(meta) = response.meta.as_mut().and_then(serde_json::Value::as_object_mut) {
        meta.insert("php_version".into(), runtime.version.into());
    }
    Ok(response)
}
#[tauri::command]
pub async fn run_snippet(run_id: String, project_path: Option<String>, php_path: Option<String>, ssh: Option<SshConfig>, docker: Option<DockerConfig>, code: String, runs: tauri::State<'_, Runs>) -> Result<RunResponse, String> {
    let token = runs.0.lock().map_err(|e| e.to_string())?.get(&run_id).cloned().ok_or("Run was not prepared")?;
    tauri::async_runtime::spawn_blocking(move || {
        if code.len() > 1024 * 1024 { return Err("Snippet exceeds the 1 MiB limit.".into()); }
        match (ssh, docker) {
            (Some(ssh), None) => remote(ssh, &code, token),
            (None, Some(docker)) => container(project_path, docker, &code, token),
            (None, None) => local(project_path, php_path, &code, token),
            _ => Err("Choose one execution target per tab.".into()),
        }
    }).await.map_err(|e| e.to_string())?
}

/// Opt-in packaged executable smoke test; never boots a user project.
pub fn smoke_test() -> Result<(), String> {
    let response = local(None, None, "echo 'packaged-worker'; return 6 * 7;", Arc::new(AtomicBool::new(false)))?;
    if !response.success || response.result != Some(serde_json::json!(42)) || response.output.as_deref() != Some("packaged-worker") {
        return Err(format!("Packaged worker smoke test failed: {response:?}"));
    }
    // Exercise the embedded Laravel worker with a disposable minimal bootstrap.
    let root = std::env::temp_dir().join(format!("laravel-lab-smoke-{}", std::process::id()));
    std::fs::create_dir_all(root.join("vendor")).map_err(|e| e.to_string())?;
    std::fs::create_dir_all(root.join("bootstrap")).map_err(|e| e.to_string())?;
    std::fs::write(root.join("artisan"), "<?php").map_err(|e| e.to_string())?;
    std::fs::write(root.join("vendor/autoload.php"), "<?php namespace Symfony\\Component\\VarDumper; class VarDumper { static function setHandler($handler) {} }").map_err(|e| e.to_string())?;
    std::fs::write(root.join("bootstrap/app.php"), "<?php class SmokeApp extends ArrayObject { function make($name) { return $this; } function bootstrap() {} function listen($event, $handler) {} } $app = new SmokeApp(); $app['events'] = $app; return $app;").map_err(|e| e.to_string())?;
    let laravel = local(Some(root.to_string_lossy().into()), None, "return 21 * 2;", Arc::new(AtomicBool::new(false)));
    let _ = std::fs::remove_dir_all(&root);
    if laravel?.result != Some(serde_json::json!(42)) { return Err("Embedded Laravel worker smoke test failed".into()); }
    println!("Packaged standalone and Laravel workers passed (42).");
    Ok(())
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test] fn embedded_workers_execute() { smoke_test().unwrap(); }
    #[test] fn worker_reports_exceptions() {
        let result = local(None, None, "throw new Exception('test failure');", Arc::new(AtomicBool::new(false))).unwrap();
        assert!(!result.success); assert_eq!(result.error.unwrap()["message"], "test failure");
    }
    #[test] fn empty_protocol_is_not_success() { assert!(parse_response(b"{\"ready\":true}\n".to_vec()).is_err()); }
    #[test] fn bounds_captured_output() {
        let result = local(None, None, "echo str_repeat('x', 2 * 1024 * 1024); return 42;", Arc::new(AtomicBool::new(false))).unwrap();
        assert!(result.output.unwrap().len() <= 1024 * 1024);
        assert_eq!(result.meta.unwrap()["output_truncated"], true);
    }
}
