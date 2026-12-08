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
    laravel_lab_lib::run();
}
