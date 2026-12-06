// Raw window and screen calls: showing without stealing focus, the topmost band, grey, beeps.
use std::sync::atomic::{AtomicBool, Ordering};
use tauri::WebviewWindow;
use windows::Win32::Foundation::HWND;
use windows::Win32::System::Diagnostics::Debug::MessageBeep;
use windows::Win32::UI::Magnification::{MagInitialize, MagSetFullscreenColorEffect, MAGCOLOREFFECT};
use windows::Win32::UI::WindowsAndMessaging::{
    SetWindowPos, HWND_TOPMOST, MB_ICONWARNING, MB_OK, SWP_NOACTIVATE, SWP_NOMOVE,
    SWP_NOSIZE, SWP_SHOWWINDOW,
};

// Tauri's HWND may come from another windows crate version; pass the raw pointer across.
fn hwnd(win: &WebviewWindow) -> Option<HWND> {
    win.hwnd().ok().map(|h| HWND(h.0 as _))
}

// Windows built with focused(false) are shown by Tauri without activation; then go to the top.
pub fn show_no_activate(win: &WebviewWindow) {
    let _ = win.show();
    raise(win);
}

// Top of the topmost band, without taking focus: cards above the red glow.
pub fn raise(win: &WebviewWindow) {
    if let Some(h) = hwnd(win) {
        unsafe {
            let _ = SetWindowPos(h, Some(HWND_TOPMOST), 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_SHOWWINDOW);
        }
    }
}

static MAG: AtomicBool = AtomicBool::new(false);

#[rustfmt::skip]
const GREY: [f32; 25] = [
    0.3, 0.3, 0.3, 0.0, 0.0,
    0.6, 0.6, 0.6, 0.0, 0.0,
    0.1, 0.1, 0.1, 0.0, 0.0,
    0.0, 0.0, 0.0, 1.0, 0.0,
    0.0, 0.0, 0.0, 0.0, 1.0,
];

#[rustfmt::skip]
const IDENTITY: [f32; 25] = [
    1.0, 0.0, 0.0, 0.0, 0.0,
    0.0, 1.0, 0.0, 0.0, 0.0,
    0.0, 0.0, 1.0, 0.0, 0.0,
    0.0, 0.0, 0.0, 1.0, 0.0,
    0.0, 0.0, 0.0, 0.0, 1.0,
];

// The whole screen in grey (opt-in, for pressure). Called on the main thread only.
pub fn set_grayscale(on: bool) {
    unsafe {
        if on && !MAG.load(Ordering::SeqCst) {
            if !MagInitialize().as_bool() {
                return;
            }
            MAG.store(true, Ordering::SeqCst);
        }
        if MAG.load(Ordering::SeqCst) {
            let effect = MAGCOLOREFFECT { transform: if on { GREY } else { IDENTITY } };
            let _ = MagSetFullscreenColorEffect(&effect);
        }
    }
}

// "complete" when a forced break starts, "dialog-warning" when the ladder gets loud.
pub fn beep(name: &str) {
    let kind = if name == "complete" { MB_OK } else { MB_ICONWARNING };
    unsafe {
        let _ = MessageBeep(kind);
    }
}
