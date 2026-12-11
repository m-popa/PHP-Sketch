#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    // OpenSSH invokes this executable separately with its password prompt.
    if let Some(password) = std::env::var_os("LARAVEL_LAB_ASKPASS") {
        if std::env::args().nth(1).is_some_and(|prompt| prompt.to_ascii_lowercase().contains("password")) {
            println!("{}", password.to_string_lossy());
            return;
        }
        std::process::exit(1);
    }
    if std::env::args().nth(1).as_deref() == Some("--mcp") {
        let Some(path) = std::env::args().nth(2) else {
            eprintln!("PHP Sketch MCP requires a socket path. Pass --mcp SOCKET_PATH.");
            std::process::exit(2);
        };
        if let Err(error) = php_sketch_lib::mcp::serve(&path) {
            eprintln!("{error}");
            std::process::exit(1);
        }
        return;
    }
    php_sketch_lib::run();
}
