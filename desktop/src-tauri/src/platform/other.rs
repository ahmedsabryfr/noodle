// Not Windows: nothing is sensed, the session never locks, there is no grey and no sound.
use super::Sensed;
use tauri::WebviewWindow;

pub fn init_thread() {}

pub fn sense() -> Sensed {
    Sensed { reasons: Vec::new(), idle_ms: 0 }
}

pub fn watch_session(_on_lock: impl Fn(bool) + Send + Sync + 'static) {}

pub fn set_grayscale(_on: bool) {}

pub fn show_no_activate(win: &WebviewWindow) {
    let _ = win.show();
}

pub fn raise(_win: &WebviewWindow) {}

pub fn beep(_name: &str) {}
