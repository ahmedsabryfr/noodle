// Screen lock and unlock. Windows only tells a window, so a hidden one of our own listens,
// on its own thread with its own message loop.
use std::sync::OnceLock;
use windows::core::w;
use windows::Win32::Foundation::{HWND, LPARAM, LRESULT, WPARAM};
use windows::Win32::System::LibraryLoader::GetModuleHandleW;
use windows::Win32::System::RemoteDesktop::{WTSRegisterSessionNotification, NOTIFY_FOR_THIS_SESSION};
use windows::Win32::UI::WindowsAndMessaging::{
    CreateWindowExW, DefWindowProcW, DispatchMessageW, GetMessageW, RegisterClassW, TranslateMessage,
    MSG, WINDOW_EX_STYLE, WINDOW_STYLE, WM_WTSSESSION_CHANGE, WNDCLASSW, WTS_SESSION_LOCK,
    WTS_SESSION_UNLOCK,
};

static ON_LOCK: OnceLock<Box<dyn Fn(bool) + Send + Sync>> = OnceLock::new();

// on_lock(true) when the session locks, on_lock(false) when it unlocks.
pub fn watch_session(on_lock: impl Fn(bool) + Send + Sync + 'static) {
    if ON_LOCK.set(Box::new(on_lock)).is_ok() {
        std::thread::spawn(|| unsafe { listen() });
    }
}

unsafe fn listen() {
    let Ok(module) = GetModuleHandleW(None) else { return };
    let class = w!("NoodleSessionWatch");
    let wc = WNDCLASSW { lpfnWndProc: Some(proc), hInstance: module.into(), lpszClassName: class, ..Default::default() };
    RegisterClassW(&wc);
    // a plain top-level window that is never shown (message-only windows may not get this message)
    let Ok(hwnd) = CreateWindowExW(
        WINDOW_EX_STYLE(0), class, w!("Noodle"), WINDOW_STYLE(0),
        0, 0, 0, 0, None, None, Some(module.into()), None,
    ) else {
        return;
    };
    if WTSRegisterSessionNotification(hwnd, NOTIFY_FOR_THIS_SESSION).is_err() {
        eprintln!("Noodle: cannot watch for screen lock");
        return;
    }
    let mut msg = MSG::default();
    while GetMessageW(&mut msg, None, 0, 0).as_bool() {
        let _ = TranslateMessage(&msg);
        DispatchMessageW(&msg);
    }
}

unsafe extern "system" fn proc(hwnd: HWND, msg: u32, wp: WPARAM, lp: LPARAM) -> LRESULT {
    if msg == WM_WTSSESSION_CHANGE {
        if let Some(f) = ON_LOCK.get() {
            match wp.0 as u32 {
                WTS_SESSION_LOCK => f(true),
                WTS_SESSION_UNLOCK => f(false),
                _ => {}
            }
        }
    }
    DefWindowProcW(hwnd, msg, wp, lp)
}
