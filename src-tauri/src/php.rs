use serde::Serialize;
use std::{
    collections::HashSet,
    path::{Path, PathBuf},
    process::{Command, Stdio},
    time::{Duration, Instant},
};

#[derive(Clone, Debug, Serialize)]
pub struct PhpBinary {
    pub path: String,
    pub version: String,
    pub label: String,
}
#[derive(Clone, Debug, Serialize)]
pub struct PhpRuntime {
    pub path: String,
    pub version: String,
    pub source: String,
}

fn home() -> PathBuf {
    std::env::var_os("HOME")
        .or_else(|| std::env::var_os("USERPROFILE"))
        .map(PathBuf::from)
        .unwrap_or_default()
}
fn output(mut command: Command) -> Result<String, String> {
    let mut child = command
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| e.to_string())?;
    let start = Instant::now();
    loop {
        if child.try_wait().map_err(|e| e.to_string())?.is_some() {
            break;
        }
        if start.elapsed() > Duration::from_secs(5) {
            let _ = child.kill();
            let _ = child.wait();
            return Err("PHP discovery timed out after 5 seconds".into());
        }
        std::thread::sleep(Duration::from_millis(20));
    }
    let result = child.wait_with_output().map_err(|e| e.to_string())?;
    if !result.status.success() {
        return Err(String::from_utf8_lossy(&result.stderr).trim().to_string());
    }
    Ok(String::from_utf8_lossy(&result.stdout).trim().to_string())
}
fn probe(bin: &str, cwd: &Path, source: &str) -> Result<PhpRuntime, String> {
    let mut cmd = Command::new(bin);
    cmd.current_dir(cwd)
        .args(["-r", "echo json_encode([PHP_VERSION, PHP_BINARY]);"]);
    let raw = output(cmd).map_err(|e| format!("Cannot use PHP at {bin}: {e}"))?;
    let values: Vec<String> = serde_json::from_str(&raw)
        .map_err(|_| format!("Invalid PHP response from {bin}: {raw}"))?;
    if values.len() != 2 || values[1].is_empty() {
        return Err(format!("Invalid PHP runtime: {bin}"));
    }
    Ok(PhpRuntime {
        version: values[0].clone(),
        path: values[1].clone(),
        source: source.into(),
    })
}
fn entries(dir: &Path) -> Vec<PathBuf> {
    let mut paths: Vec<_> = std::fs::read_dir(dir)
        .into_iter()
        .flatten()
        .filter_map(Result::ok)
        .map(|e| e.path())
        .collect();
    paths.sort();
    paths
}
fn candidates() -> Vec<(String, String)> {
    let h = home();
    let mut bins = vec![("php".into(), "PATH".into())];
    for manager in ["Flock", "Herd"] {
        let root = h.join("Library/Application Support").join(manager);
        bins.push((
            root.join("bin/php").to_string_lossy().into(),
            manager.into(),
        ));
        for path in entries(&root.join("bin")) {
            let name = path.file_name().unwrap_or_default().to_string_lossy();
            let is_cli = name == "php"
                || name.strip_prefix("php").is_some_and(|suffix| {
                    !suffix.is_empty() && suffix.bytes().all(|c| c.is_ascii_digit() || c == b'.')
                });
            if is_cli && path.is_file() {
                bins.push((path.to_string_lossy().into(), manager.into()));
            }
        }
        for version in entries(&root.join("php")) {
            bins.push((
                version.join("bin/php").to_string_lossy().into(),
                manager.into(),
            ));
        }
    }
    for prefix in ["/opt/homebrew", "/usr/local"] {
        bins.push((format!("{prefix}/bin/php"), "Homebrew".into()));
        for path in entries(&Path::new(prefix).join("opt")) {
            let name = path.file_name().unwrap_or_default().to_string_lossy();
            if name == "php" || name.starts_with("php@") {
                bins.push((
                    path.join("bin/php").to_string_lossy().into(),
                    "Homebrew".into(),
                ));
            }
        }
    }
    // Herd for Windows keeps versioned PHP executables under this directory.
    for dir in entries(&h.join(".config/herd/bin")) {
        if dir.is_dir() {
            bins.push((dir.join("php.exe").to_string_lossy().into(), "Herd".into()));
        } else if dir.file_name().unwrap_or_default() == "php.exe" {
            bins.push((dir.to_string_lossy().into(), "Herd".into()));
        }
    }
    bins
}
fn discover(cwd: &Path) -> Vec<PhpRuntime> {
    let mut seen_candidates = HashSet::new();
    let mut seen_paths = HashSet::new();
    candidates()
        .into_iter()
        .filter(|(bin, _)| seen_candidates.insert(bin.clone()))
        .filter(|(bin, _)| bin == "php" || Path::new(bin).is_file())
        .filter_map(|(bin, source)| probe(&bin, cwd, &source).ok())
        .filter(|runtime| {
            seen_paths.insert(
                std::fs::canonicalize(&runtime.path)
                    .unwrap_or_else(|_| PathBuf::from(&runtime.path)),
            )
        })
        .collect()
}
fn matches_version(actual: &str, requested: &str) -> bool {
    actual == requested
        || actual
            .strip_prefix(requested)
            .is_some_and(|suffix| suffix.starts_with('.'))
}
fn requested_version(project: &Path) -> Result<Option<String>, String> {
    let path = project.join(".php-version");
    let raw = match std::fs::read_to_string(&path) {
        Ok(raw) => raw,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(None),
        Err(e) => return Err(format!("Cannot read {}: {e}", path.display())),
    };
    let version = raw.trim().trim_start_matches("php-");
    let parts: Vec<_> = version.split('.').collect();
    if !(2..=3).contains(&parts.len())
        || parts
            .iter()
            .any(|part| part.is_empty() || !part.bytes().all(|c| c.is_ascii_digit()))
    {
        return Err(".php-version must contain a version such as 8.4 or 8.4.28".into());
    }
    Ok(Some(version.into()))
}
pub fn resolve(project: Option<&Path>, explicit: Option<&str>) -> Result<PhpRuntime, String> {
    let neutral = home();
    let cwd = project.unwrap_or(&neutral);
    if let Some(bin) = explicit.map(str::trim).filter(|s| !s.is_empty()) {
        return probe(bin, cwd, "Explicit selection");
    }
    if let Some(project) = project {
        if let Some(version) = requested_version(project)? {
            let mut available = discover(cwd);
            available.sort_by(|a, b| {
                b.version
                    .split('.')
                    .map(|s| s.parse::<u32>().unwrap_or(0))
                    .cmp(a.version.split('.').map(|s| s.parse::<u32>().unwrap_or(0)))
            });
            return available.into_iter().find(|r| matches_version(&r.version, &version))
                .map(|r| PhpRuntime { source: ".php-version".into(), ..r })
                .ok_or_else(|| format!("Project requires PHP {version}, but no matching executable was found. Install it or select a binary explicitly."));
        }
        // Flock's registered sites must win over an unrelated Homebrew installation.
        let root = home().join("Library/Application Support/Flock");
        if let Ok(raw) = std::fs::read_to_string(root.join("config.json")) {
            if let Ok(config) = serde_json::from_str::<serde_json::Value>(&raw) {
                let canonical = std::fs::canonicalize(project).ok();
                let managed = config["sites"].as_array().is_some_and(|sites| {
                    sites.iter().any(|site| {
                        site["path"].as_str().is_some_and(|path| {
                            canonical.is_some() && std::fs::canonicalize(path).ok() == canonical
                        })
                    })
                });
                if managed {
                    return probe(
                        &root.join("bin/php").to_string_lossy(),
                        cwd,
                        "Flock project",
                    );
                }
            }
        }
        // Herd's plain php command does not necessarily honor isolated sites.
        for cli in [
            home().join("Library/Application Support/Herd/bin/herd"),
            home().join(".config/herd/bin/herd.bat"),
            PathBuf::from("herd"),
        ] {
            if cli != Path::new("herd") && !cli.is_file() {
                continue;
            }
            let mut cmd = Command::new(cli);
            cmd.current_dir(cwd).arg("which-php");
            if let Ok(path) = output(cmd) {
                let path = path.trim().trim_matches('"');
                if Path::new(path).is_file() {
                    return probe(path, cwd, "Herd project");
                }
            }
        }
    }
    discover(cwd)
        .into_iter()
        .next()
        .ok_or_else(|| "No usable PHP CLI found. Install PHP or select a custom binary.".into())
}
#[tauri::command]
pub async fn resolve_php_runtime(
    project_path: Option<String>,
    php_path: Option<String>,
) -> Result<PhpRuntime, String> {
    tauri::async_runtime::spawn_blocking(move || {
        resolve(project_path.as_deref().map(Path::new), php_path.as_deref())
    })
    .await
    .map_err(|e| e.to_string())?
}
#[tauri::command]
pub async fn detect_php_binaries() -> Result<Vec<PhpBinary>, String> {
    tauri::async_runtime::spawn_blocking(|| {
        discover(&home())
            .into_iter()
            .map(|r| PhpBinary {
                label: format!("PHP {} · {}", r.version, r.source),
                path: r.path,
                version: r.version,
            })
            .collect()
    })
    .await
    .map_err(|e| e.to_string())
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn version_boundaries() {
        assert!(matches_version("8.4.28", "8.4"));
        assert!(!matches_version("8.40.1", "8.4"));
        assert!(!matches_version("8.5.1", "8.4"));
        assert!(matches_version("8.4.28", "8.4.28"));
        assert!(!matches_version("8.4.29", "8.4.28"));
    }
    #[test]
    fn explicit_missing_binary_fails() {
        assert!(resolve(None, Some("/nonexistent/laravel-lab/php")).is_err());
    }
    #[test]
    fn invalid_or_missing_pin_never_falls_back() {
        let dir = std::env::temp_dir().join(format!("laravel-lab-php-test-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        std::fs::write(dir.join(".php-version"), "not-a-version").unwrap();
        assert!(resolve(Some(&dir), None)
            .unwrap_err()
            .contains(".php-version"));
        std::fs::write(dir.join(".php-version"), "99.99").unwrap();
        assert!(resolve(Some(&dir), None)
            .unwrap_err()
            .contains("requires PHP 99.99"));
        std::fs::remove_dir_all(&dir).unwrap();
    }
    #[test]
    #[ignore = "requires the developer's local Flock projects"]
    fn local_project_versions() {
        for (name, version) in [("cofetariavilceanu", "8.4"), ("nowtrade", "8.5")] {
            let runtime = resolve(Some(&home().join("Sites").join(name)), None).unwrap();
            assert!(matches_version(&runtime.version, version), "{runtime:?}");
            assert!(Path::new(&runtime.path).is_file());
            // Display resolution and the exact binary used for execution agree.
            let execution =
                resolve(Some(&home().join("Sites").join(name)), Some(&runtime.path)).unwrap();
            assert_eq!(execution.version, runtime.version);
        }
    }
}
