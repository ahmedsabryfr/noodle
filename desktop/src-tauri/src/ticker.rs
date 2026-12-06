// Once a second, tell the brain what the sensors see. A lock or unlock goes straight through.
use crate::platform;
use serde_json::json;
use std::{
    sync::{
        atomic::{AtomicBool, Ordering},
        Arc,
    },
    thread,
    time::Duration,
};
use tauri::{AppHandle, Emitter};

pub fn start(app: AppHandle) {
    let locked = Arc::new(AtomicBool::new(false));

    let (app2, locked2) = (app.clone(), locked.clone());
    platform::watch_session(move |is_locked| {
        locked2.store(is_locked, Ordering::SeqCst);
        let _ = app2.emit(if is_locked { "lock" } else { "unlock" }, json!({}));
    });

    thread::spawn(move || {
        platform::init_thread();
        loop {
            thread::sleep(Duration::from_secs(1));
            // while locked the brain has stepped aside, as the GNOME extension is disabled
            if locked.load(Ordering::SeqCst) {
                continue;
            }
            let s = platform::sense();
            let _ = app.emit("tick", json!({"reasons": s.reasons, "idleMs": s.idle_ms}));
        }
    });
}
