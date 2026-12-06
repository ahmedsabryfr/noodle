// Is the screen being shared? Windows has no API for this, so this is a best-effort guess
// (the settings say so): look for the small "you are sharing" bars that apps put on screen.
// Unverified titles; add to the list as real ones turn up.
use windows::core::BOOL;
use windows::Win32::Foundation::{HWND, LPARAM};
use windows::Win32::UI::WindowsAndMessaging::{EnumWindows, GetWindowTextW, IsWindowVisible};

const HINTS: &[&str] = &[
    "is sharing your screen",   // Chrome and Edge
    "is sharing a window",      // Chrome and Edge
    "is sharing this tab",      // Chrome and Edge
    "sharing control bar",      // Microsoft Teams
    "zoom share toolbar",       // Zoom
    "zoom share statusbar",     // Zoom
];

pub fn sharing() -> bool {
    let mut found = false;
    unsafe {
        let _ = EnumWindows(Some(each), LPARAM(&mut found as *mut bool as isize));
    }
    found
}

unsafe extern "system" fn each(hwnd: HWND, found: LPARAM) -> BOOL {
    if IsWindowVisible(hwnd).as_bool() {
        let mut buf = [0u16; 256];
        let n = GetWindowTextW(hwnd, &mut buf);
        if n > 0 {
            let title = String::from_utf16_lossy(&buf[..n as usize]).to_lowercase();
            if HINTS.iter().any(|h| title.contains(h)) {
                *(found.0 as *mut bool) = true;
                return BOOL(0); // stop looking
            }
        }
    }
    BOOL(1)
}
