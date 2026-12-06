// The documents on disk: settings, log and state as JSON in the per-user app data folder
// (%APPDATA%\app.noodle.breakreminder). The brain owns their content; this only reads and writes.
use serde_json::{json, Value};
use std::{fs, path::PathBuf};
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_autostart::ManagerExt;

fn path(app: &AppHandle, name: &str) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join(format!("{name}.json")))
}

// A missing or broken file reads as null; the brain starts fresh for that document.
pub fn read(app: &AppHandle, name: &str) -> Value {
    path(app, name)
        .ok()
        .and_then(|p| fs::read_to_string(p).ok())
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or(Value::Null)
}

// Write next to it, then rename over it, so a crash mid-write never leaves half a file.
pub fn write(app: &AppHandle, name: &str, data: &Value) -> Result<(), String> {
    let target = path(app, name)?;
    let tmp = target.with_extension("json.tmp");
    let text = serde_json::to_vec_pretty(data).map_err(|e| e.to_string())?;
    fs::write(&tmp, text).map_err(|e| e.to_string())?;
    fs::rename(&tmp, &target).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn load(app: AppHandle) -> Value {
    json!({
        "settings": read(&app, "settings"),
        "log": read(&app, "log"),
        "state": read(&app, "state"),
    })
}

#[tauri::command]
pub async fn write_doc(app: AppHandle, name: String, data: Value) -> Result<(), String> {
    match name.as_str() {
        "log" | "state" => write(&app, &name, &data),
        _ => Err(format!("no document called {name}")),
    }
}

// The settings window saves; every window (the brain above all) hears the new values.
#[tauri::command]
pub async fn save_settings(app: AppHandle, settings: Value) -> Result<(), String> {
    write(&app, "settings", &settings)?;
    apply_autostart(&app, &settings);
    app.emit("settings", &settings).map_err(|e| e.to_string())
}

// Start with Windows unless the setting says no. Missing settings mean the default: yes.
pub fn apply_autostart(app: &AppHandle, settings: &Value) {
    let want = settings.get("autostart").and_then(Value::as_bool).unwrap_or(true);
    let launcher = app.autolaunch();
    if launcher.is_enabled().unwrap_or(false) != want {
        let done = if want { launcher.enable() } else { launcher.disable() };
        if let Err(e) = done {
            eprintln!("Noodle: autostart: {e}");
        }
    }
}
