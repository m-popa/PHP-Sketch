use serde_json::{json, Value};
use std::io::{BufRead, BufReader, Write};
use std::os::unix::net::{UnixListener, UnixStream};
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::time::Duration;

#[derive(Default)]
struct Session {
    context: Value,
    shared: Value,
    drafts: Vec<Value>,
}

#[derive(Default)]
pub struct Bridge(Mutex<Option<(PathBuf, Arc<Mutex<Session>>)>>);

#[tauri::command]
pub fn mcp_enable(app: tauri::AppHandle, bridge: tauri::State<Bridge>) -> Result<String, String> {
    use std::os::unix::fs::{DirBuilderExt, PermissionsExt};
    use tauri::Manager;

    let mut slot = bridge.0.lock().map_err(|e| e.to_string())?;
    if let Some((path, _)) = slot.as_ref() {
        return Ok(path.to_string_lossy().into_owned());
    }
    let dir = app
        .path()
        .cache_dir()
        .map_err(|e| e.to_string())?
        .join("php-sketch")
        .join("mcp");
    std::fs::DirBuilder::new()
        .recursive(true)
        .mode(0o700)
        .create(&dir)
        .map_err(|e| e.to_string())?;
    std::fs::set_permissions(&dir, std::fs::Permissions::from_mode(0o700))
        .map_err(|e| e.to_string())?;
    let path = dir.join(format!("{}.sock", std::process::id()));
    let listener = UnixListener::bind(&path).map_err(|e| e.to_string())?;
    let session = Arc::new(Mutex::new(Session::default()));
    listener.set_nonblocking(true).map_err(|e| {
        let _ = std::fs::remove_file(&path);
        e.to_string()
    })?;
    spawn_listener(listener, &session);
    let display = path.to_string_lossy().into_owned();
    *slot = Some((path, session));
    Ok(display)
}

fn spawn_listener(
    listener: UnixListener,
    session: &Arc<Mutex<Session>>,
) -> std::thread::JoinHandle<()> {
    let worker = Arc::downgrade(session);
    std::thread::spawn(move || {
        while worker.strong_count() > 0 {
            let mut stream = match listener.accept() {
                Ok((stream, _)) => stream,
                Err(error) if error.kind() == std::io::ErrorKind::WouldBlock => {
                    std::thread::sleep(Duration::from_millis(50));
                    continue;
                }
                Err(_) => break,
            };
            let _ = stream.set_nonblocking(false);
            let _ = stream.set_read_timeout(Some(Duration::from_secs(2)));
            let _ = stream.set_write_timeout(Some(Duration::from_secs(2)));
            let Some(request) = read_message(BufReader::new(&stream)) else {
                continue;
            };
            let Some(worker) = worker.upgrade() else {
                break;
            };
            if let Ok(mut session) = worker.lock() {
                let response = call(&mut session, &request);
                let _ = writeln!(stream, "{response}");
            };
        }
    })
}

impl Bridge {
    pub fn disable(&self) {
        if let Ok(mut slot) = self.0.lock() {
            if let Some((path, _)) = slot.take() {
                let _ = std::fs::remove_file(path);
            }
        }
    }
}

#[tauri::command]
pub fn mcp_disable(bridge: tauri::State<Bridge>) {
    bridge.disable();
}

#[tauri::command]
pub fn mcp_sync(
    bridge: tauri::State<Bridge>,
    context: Value,
    shared: Option<Value>,
    accept_drafts: bool,
) -> Result<Vec<Value>, String> {
    let slot = bridge.0.lock().map_err(|e| e.to_string())?;
    let Some((_, session)) = slot.as_ref() else {
        return Err("MCP is disabled".into());
    };
    let mut session = session.lock().map_err(|e| e.to_string())?;
    session.context = context;
    if let Some(shared) = shared {
        session.shared = shared;
    }
    Ok(if accept_drafts {
        std::mem::take(&mut session.drafts)
    } else {
        Vec::new()
    })
}

fn read_message(reader: impl BufRead) -> Option<Value> {
    let mut line = String::new();
    let size = reader.take(128 * 1024).read_line(&mut line).ok()?;
    if size == 0 || !line.ends_with('\n') {
        return None;
    }
    serde_json::from_str(&line).ok()
}

fn call(session: &mut Session, request: &Value) -> Value {
    let success = |value: Value| json!({"content":[{"type":"text","text":value.to_string()}]});
    let failure =
        |message: &str| json!({"isError":true,"content":[{"type":"text","text":message}]});
    match request["name"].as_str() {
        Some("project_context") => success(session.context.clone()),
        Some("shared_result") => success(session.shared.clone()),
        Some("draft_snippet") => {
            let Some(code) = request["arguments"]["code"].as_str() else {
                return failure("Provide PHP code");
            };
            if code.trim().is_empty() || code.len() > 32_768 || session.drafts.len() >= 8 {
                return failure("Draft is empty, exceeds 32 KiB, or the draft queue is full");
            }
            if session.context.is_null() {
                return failure("Select a local tab in PHP Sketch before drafting");
            }
            session.drafts.push(json!({
                "code": code,
                "project": session.context["project"],
                "phpPath": session.context["phpPath"],
            }));
            success(
                json!({"queued":true,"message":"Review the draft in PHP Sketch and click Run when ready."}),
            )
        }
        _ => failure("Unknown tool"),
    }
}

pub fn serve(path: &str) -> std::io::Result<()> {
    serve_io(path, std::io::stdin().lock(), std::io::stdout().lock())
}

fn serve_io(path: &str, mut input: impl BufRead, mut output: impl Write) -> std::io::Result<()> {
    let tools = json!({"tools":[
        {"name":"project_context","description":"Read the selected local project and PHP executable","inputSchema":{"type":"object","properties":{}}},
        {"name":"draft_snippet","description":"Queue PHP in PHP Sketch for review, without running it","inputSchema":{"type":"object","properties":{"code":{"type":"string"}},"required":["code"]}},
        {"name":"shared_result","description":"Read the last result summary explicitly shared in PHP Sketch","inputSchema":{"type":"object","properties":{}}}
    ]});
    while let Some(request) = read_message(&mut input) {
        let Some(id) = request.get("id") else {
            continue;
        };
        let response = match request["method"].as_str() {
            Some("initialize") => Ok(json!({
                "protocolVersion":"2025-11-25","capabilities":{"tools":{}},
                "serverInfo":{
                    "name":"php-sketch",
                    "title":"PHP Sketch",
                    "version":env!("CARGO_PKG_VERSION")
                }
            })),
            Some("ping") => Ok(json!({})),
            Some("tools/list") => Ok(tools.clone()),
            Some("tools/call") => {
                let result = (|| {
                    let mut stream = UnixStream::connect(path).ok()?;
                    stream.set_read_timeout(Some(Duration::from_secs(3))).ok()?;
                    stream
                        .set_write_timeout(Some(Duration::from_secs(3)))
                        .ok()?;
                    writeln!(stream, "{}", request["params"]).ok()?;
                    read_message(BufReader::new(stream))
                })();
                result.ok_or(json!({"code":-32000,"message":"Enable MCP in PHP Sketch and check the socket path"}))
            }
            _ => Err(json!({"code":-32601,"message":"Method not found"})),
        };
        let message = match response {
            Ok(result) => json!({"jsonrpc":"2.0","id":id,"result":result}),
            Err(error) => json!({"jsonrpc":"2.0","id":id,"error":error}),
        };
        writeln!(output, "{message}")?;
        output.flush()?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn stdio_client_can_discover_tools_and_queue_a_local_draft() {
        let path = std::env::temp_dir().join(format!("ll-mcp-test-{}.sock", std::process::id()));
        let listener = UnixListener::bind(&path).unwrap();
        listener.set_nonblocking(true).unwrap();
        let context = json!({"project":"/example", "phpPath":"/usr/bin/php"});
        let shared = json!({"success":true,"queryTimingsMs":[1.25]});
        let session = Arc::new(Mutex::new(Session {
            context: context.clone(),
            shared: shared.clone(),
            drafts: Vec::new(),
        }));
        let worker = spawn_listener(listener, &session);
        let requests = [
            json!({"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-11-25","capabilities":{},"clientInfo":{"name":"smoke-test","version":"1"}}}),
            json!({"jsonrpc":"2.0","method":"notifications/initialized"}),
            json!({"jsonrpc":"2.0","id":2,"method":"tools/list"}),
            json!({"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"project_context"}}),
            json!({"jsonrpc":"2.0","id":4,"method":"tools/call","params":{"name":"draft_snippet","arguments":{"code":"return 2 + 2;"}}}),
            json!({"jsonrpc":"2.0","id":5,"method":"tools/call","params":{"name":"shared_result"}}),
        ];
        let input = requests
            .iter()
            .map(|value| format!("{value}\n"))
            .collect::<String>();
        let mut output = Vec::new();
        let result = serve_io(path.to_str().unwrap(), input.as_bytes(), &mut output);
        let drafts = std::mem::take(&mut session.lock().unwrap().drafts);
        drop(session);
        worker.join().unwrap();
        std::fs::remove_file(path).unwrap();

        result.unwrap();
        let responses: Vec<Value> = String::from_utf8(output)
            .unwrap()
            .lines()
            .map(|line| serde_json::from_str(line).unwrap())
            .collect();
        let content = |index: usize| -> Value {
            serde_json::from_str(
                responses[index]["result"]["content"][0]["text"]
                    .as_str()
                    .unwrap(),
            )
            .unwrap()
        };
        assert_eq!(responses.len(), 5);
        assert_eq!(responses[0]["result"]["serverInfo"]["name"], "php-sketch");
        assert_eq!(responses[0]["result"]["serverInfo"]["title"], "PHP Sketch");
        assert_eq!(responses[1]["result"]["tools"].as_array().unwrap().len(), 3);
        assert_eq!(content(2), context);
        assert_eq!(content(3)["queued"], true);
        assert_eq!(content(4), shared);
        assert_eq!(
            drafts,
            vec![json!({"code":"return 2 + 2;","project":"/example","phpPath":"/usr/bin/php"})]
        );
    }
}
