//! Match tracker Live Activity for the Lovat Dashboard.
//!
//! All behavior lives in the Swift plugin (`ios/`), because ActivityKit has no
//! Objective-C interface. Other platforms register an empty plugin, and the
//! frontend treats its rejected commands as "unsupported".

use tauri::{
    Runtime,
    plugin::{Builder, TauriPlugin},
};

#[cfg(target_os = "ios")]
tauri::ios_plugin_binding!(init_plugin_live_activity);

pub fn init<R: Runtime>() -> TauriPlugin<R> {
    Builder::new("live-activity")
        .setup(|_app, _api| {
            #[cfg(target_os = "ios")]
            _api.register_ios_plugin(init_plugin_live_activity)?;
            Ok(())
        })
        .build()
}
