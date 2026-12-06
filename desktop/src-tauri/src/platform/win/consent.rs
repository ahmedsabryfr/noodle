// Is the microphone or camera in use? Windows records each app's use under the ConsentStore key
// (the same data behind the privacy indicator in the taskbar): an entry whose LastUsedTimeStop is 0
// is using it now. Not a documented API, so it lives here alone and can be swapped out.
use windows_registry::{Key, CURRENT_USER};

const STORE: &str = r"Software\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore";

// what: "microphone" or "webcam"
pub fn in_use(what: &str) -> bool {
    let Ok(root) = CURRENT_USER.open(format!(r"{STORE}\{what}")) else { return false };
    // Store apps sit directly under the key, desktop apps under NonPackaged
    any_live(&root) || root.open("NonPackaged").is_ok_and(|k| any_live(&k))
}

fn any_live(key: &Key) -> bool {
    let Ok(names) = key.keys() else { return false };
    names
        .filter(|n| n != "NonPackaged")
        .any(|n| key.open(&n).is_ok_and(|app| live(&app)))
}

fn live(app: &Key) -> bool {
    let started = app.get_u64("LastUsedTimeStart").unwrap_or(0);
    let stopped = app.get_u64("LastUsedTimeStop").unwrap_or(1);
    started != 0 && stopped == 0
}
