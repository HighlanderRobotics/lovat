// The commands are implemented in Swift; Tauri forwards `plugin:live-activity|…`
// invokes to the iOS plugin. Listing them here generates their permissions.
const COMMANDS: &[&str] = &["status", "sync", "stop"];

fn main() {
    tauri_plugin::Builder::new(COMMANDS).ios_path("ios").build();
}
