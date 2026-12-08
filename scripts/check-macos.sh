#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
npm ci
npm test
npm run build
cargo test --locked --manifest-path src-tauri/Cargo.toml
npm run tauri build -- --bundles app
"src-tauri/target/release/bundle/macos/Laravel Lab.app/Contents/MacOS/laravel-lab" --smoke-test
