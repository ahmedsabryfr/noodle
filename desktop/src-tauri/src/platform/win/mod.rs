// The Windows sensors and the few raw Win32 calls Tauri does not cover.
mod consent;
mod notify;
mod screen;
mod session;
mod share;

pub use screen::{beep, raise, set_grayscale, show_no_activate};
pub use session::watch_session;

use super::Sensed;
use windows::Win32::System::Com::{CoInitializeEx, COINIT_MULTITHREADED};
use windows::Win32::System::SystemInformation::GetTickCount;
use windows::Win32::UI::Input::KeyboardAndMouse::{GetLastInputInfo, LASTINPUTINFO};

// The sensor thread makes WinRT calls (the Focus session), which need COM on that thread.
pub fn init_thread() {
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
    }
}

pub fn sense() -> Sensed {
    let mut reasons = Vec::new();
    let (video, quiet) = notify::state();
    if consent::in_use("microphone") {
        reasons.push("mic");
    }
    if consent::in_use("webcam") {
        reasons.push("camera");
    }
    if share::sharing() {
        reasons.push("share");
    }
    if video {
        reasons.push("video");
    }
    if quiet || notify::focus_session() {
        reasons.push("dnd");
    }
    Sensed { reasons, idle_ms: idle_ms() }
}

// Time since the last key or mouse input anywhere in this session.
fn idle_ms() -> u64 {
    let mut info = LASTINPUTINFO { cbSize: std::mem::size_of::<LASTINPUTINFO>() as u32, dwTime: 0 };
    unsafe {
        if GetLastInputInfo(&mut info).as_bool() {
            GetTickCount().wrapping_sub(info.dwTime) as u64
        } else {
            0
        }
    }
}
