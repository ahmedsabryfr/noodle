// Everything that talks to the OS directly. Windows has the real thing; other systems get stubs
// so the crate still builds there (Linux keeps the GNOME extension).
#[cfg(windows)]
mod win;
#[cfg(windows)]
pub use win::*;

#[cfg(not(windows))]
mod other;
#[cfg(not(windows))]
pub use other::*;

// What the sensors see right now. Reasons use the core's names: mic, camera, share, video, dnd.
pub struct Sensed {
    pub reasons: Vec<&'static str>,
    pub idle_ms: u64,
}

// The brain asks for a sound only when the sounds setting is on.
#[tauri::command]
pub async fn sound(name: String) {
    beep(&name);
}
