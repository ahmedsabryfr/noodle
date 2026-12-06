// What Windows itself thinks about interrupting the user.
use windows::UI::Shell::FocusSessionManager;
use windows::Win32::System::Threading::GetCurrentProcessId;
use windows::Win32::UI::Shell::{
    SHQueryUserNotificationState, QUNS_BUSY, QUNS_PRESENTATION_MODE, QUNS_QUIET_TIME,
    QUNS_RUNNING_D3D_FULL_SCREEN,
};
use windows::Win32::UI::WindowsAndMessaging::{GetForegroundWindow, GetWindowThreadProcessId};

// (video, quiet): something full screen or a presentation; or Windows' quiet time.
pub fn state() -> (bool, bool) {
    let Ok(s) = (unsafe { SHQueryUserNotificationState() }) else { return (false, false) };
    let full = s == QUNS_BUSY || s == QUNS_RUNNING_D3D_FULL_SCREEN || s == QUNS_PRESENTATION_MODE;
    // our own takeover is full screen too; that is not a video
    (full && !ours_in_front(), s == QUNS_QUIET_TIME)
}

fn ours_in_front() -> bool {
    unsafe {
        let mut pid = 0u32;
        GetWindowThreadProcessId(GetForegroundWindow(), Some(&mut pid));
        pid == GetCurrentProcessId()
    }
}

// A Focus session (the Clock app, Windows 11). The API exists only on newer builds;
// anywhere it fails, the answer is no.
pub fn focus_session() -> bool {
    let active = || -> windows::core::Result<bool> {
        if !FocusSessionManager::IsSupported()? {
            return Ok(false);
        }
        FocusSessionManager::GetDefault()?.IsFocusActive()
    };
    active().unwrap_or(false)
}
