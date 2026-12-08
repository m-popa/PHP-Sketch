use std::{
    collections::HashMap,
    io::{Read, Write},
    process::{Command, Stdio},
    sync::{atomic::{AtomicBool, Ordering}, Arc, Mutex},
    thread,
    time::{Duration, Instant},
};

static PROCESS_IDS: Mutex<Vec<u32>> = Mutex::new(Vec::new());
struct ProcessGuard(u32);
impl Drop for ProcessGuard {
    fn drop(&mut self) {
        if let Ok(mut ids) = PROCESS_IDS.lock() { ids.retain(|id| *id != self.0); }
    }
}
pub fn stop_processes() {
    if let Ok(ids) = PROCESS_IDS.lock() {
        for id in ids.iter() {
            #[cfg(unix)] unsafe { libc::kill(-(*id as i32), libc::SIGKILL); }
        }
    }
}
pub const TIMEOUT: Duration = Duration::from_secs(30);
pub const MAX_OUTPUT: usize = 4 * 1024 * 1024;
#[derive(Default)]
pub struct Runs(pub Mutex<HashMap<String, Arc<AtomicBool>>>);
impl Runs {
    pub fn prepare(&self, id: String) -> Result<(), String> {
        let mut runs = self.0.lock().map_err(|e| e.to_string())?;
        if runs.len() >= 16 { return Err("Too many concurrent runs (maximum 16).".into()); }
        if runs.contains_key(&id) { return Err("Run already exists.".into()); }
        runs.insert(id, Arc::new(AtomicBool::new(false)));
        Ok(())
    }
    pub fn cancel_all(&self) {
        if let Ok(runs) = self.0.lock() {
            for token in runs.values() { token.store(true, Ordering::SeqCst); }
        }
    }
}
#[tauri::command]
pub fn prepare_run(run_id: String, runs: tauri::State<'_, Runs>) -> Result<(), String> {
    runs.prepare(run_id)
}
#[tauri::command]
pub fn cancel_run(run_id: String, runs: tauri::State<'_, Runs>) -> Result<(), String> {
    if let Some(token) = runs.0.lock().map_err(|e| e.to_string())?.get(&run_id) {
        token.store(true, Ordering::SeqCst);
    }
    Ok(())
}
#[tauri::command]
pub fn finish_run(run_id: String, runs: tauri::State<'_, Runs>) {
    if let Ok(mut runs) = runs.0.lock() { runs.remove(&run_id); }
}
fn capture(mut reader: impl Read + Send + 'static, overflow: Arc<AtomicBool>) -> thread::JoinHandle<Vec<u8>> {
    thread::spawn(move || {
        let mut data = Vec::new();
        let mut buffer = [0; 8192];
        loop {
            match reader.read(&mut buffer) {
                Ok(0) | Err(_) => break,
                Ok(count) => {
                    let remaining = MAX_OUTPUT.saturating_sub(data.len());
                    data.extend_from_slice(&buffer[..count.min(remaining)]);
                    if count > remaining { overflow.store(true, Ordering::SeqCst); }
                }
            }
        }
        data
    })
}
pub fn execute(mut cmd: Command, input: Vec<u8>, cancelled: Arc<AtomicBool>, timeout: Duration) -> Result<Vec<u8>, String> {
    if cancelled.load(Ordering::SeqCst) { return Err("Execution stopped.".into()); }
    #[cfg(unix)] {
        use std::os::unix::process::CommandExt;
        cmd.process_group(0);
    }
    let mut child = cmd.stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped())
        .spawn().map_err(|e| format!("Could not start worker: {e}"))?;
    if let Ok(mut ids) = PROCESS_IDS.lock() { ids.push(child.id()); }
    let _guard = ProcessGuard(child.id());
    let mut stdin = child.stdin.take().ok_or("Missing worker stdin")?;
    let writer = thread::spawn(move || stdin.write_all(&input));
    let overflow = Arc::new(AtomicBool::new(false));
    let stdout = capture(child.stdout.take().ok_or("Missing worker stdout")?, overflow.clone());
    let stderr = capture(child.stderr.take().ok_or("Missing worker stderr")?, overflow.clone());
    let start = Instant::now();
    let mut failure = None;
    let status = loop {
        if cancelled.load(Ordering::SeqCst) { failure = Some("Execution stopped.".to_string()); }
        else if start.elapsed() >= timeout { failure = Some(format!("Execution exceeded the {} second limit.", timeout.as_secs())); }
        else if overflow.load(Ordering::SeqCst) { failure = Some("Worker output exceeded the 4 MiB limit.".to_string()); }
        if failure.is_some() {
            #[cfg(unix)] unsafe { libc::kill(-(child.id() as i32), libc::SIGKILL); }
            let _ = child.kill();
            break child.wait().map_err(|e| e.to_string());
        }
        match child.try_wait() {
            Ok(Some(status)) => break Ok(status),
            Ok(None) => thread::sleep(Duration::from_millis(20)),
            Err(e) => { let _ = child.kill(); break Err(e.to_string()); }
        }
    };
    // Also terminate descendants that inherited our pipes after their parent exits.
    #[cfg(unix)] unsafe { libc::kill(-(child.id() as i32), libc::SIGKILL); }
    let _ = writer.join();
    let out = stdout.join().map_err(|_| "Worker output reader failed")?;
    let err = stderr.join().map_err(|_| "Worker error reader failed")?;
    if let Some(error) = failure { return Err(error); }
    if overflow.load(Ordering::SeqCst) { return Err("Worker output exceeded the 4 MiB limit.".into()); }
    if !status?.success() {
        if let Some(message) = String::from_utf8_lossy(&out).lines().last()
            .and_then(|line| serde_json::from_str::<serde_json::Value>(line).ok())
            .filter(|value| value["ready"] == false)
            .and_then(|value| value["error"]["message"].as_str().map(str::to_owned))
        {
            return Err(format!("Laravel startup failed: {message}"));
        }
        let detail = String::from_utf8_lossy(&err);
        return Err(if detail.trim().is_empty() { "Worker exited without a result.".into() } else { detail.chars().take(4000).collect() });
    }
    Ok(out)
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test] fn stops_before_spawn() {
        assert_eq!(execute(Command::new("missing"), vec![], Arc::new(AtomicBool::new(true)), TIMEOUT).unwrap_err(), "Execution stopped.");
    }
    #[cfg(unix)]
    #[test] fn enforces_wall_clock_timeout() {
        let mut cmd = Command::new("/bin/sh"); cmd.args(["-c", "sleep 5"]);
        let start = Instant::now();
        assert!(execute(cmd, vec![], Arc::new(AtomicBool::new(false)), Duration::from_millis(100)).unwrap_err().contains("limit"));
        assert!(start.elapsed() < Duration::from_secs(2));
    }
    #[cfg(unix)]
    #[test] fn stops_running_process() {
        let token = Arc::new(AtomicBool::new(false)); let signal = token.clone();
        thread::spawn(move || { thread::sleep(Duration::from_millis(100)); signal.store(true, Ordering::SeqCst); });
        let mut cmd = Command::new("/bin/sh"); cmd.args(["-c", "sleep 5"]);
        assert_eq!(execute(cmd, vec![], token, TIMEOUT).unwrap_err(), "Execution stopped.");
    }
    #[cfg(unix)]
    #[test] fn bounds_output_without_pipe_deadlock() {
        let mut cmd = Command::new("/usr/bin/yes"); cmd.arg("output");
        assert!(execute(cmd, vec![], Arc::new(AtomicBool::new(false)), TIMEOUT).unwrap_err().contains("4 MiB"));
    }
}
