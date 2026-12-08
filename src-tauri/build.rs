fn main() {
    // Tauri embeds icons into the executable; regenerate that context when artwork changes.
    println!("cargo:rerun-if-changed=icons");
    tauri_build::build()
}
