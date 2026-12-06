// The tray icon: the backup way in. The icon is the current pose, the tooltip the minutes left.
use serde::Deserialize;
use serde_json::json;
use std::{thread, time::Duration};
use tauri::{
    image::Image,
    menu::{Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter,
};

const ID: &str = "noodle";

pub fn build(app: &AppHandle) -> tauri::Result<()> {
    let item = |id: &str, text: &str| MenuItem::with_id(app, id, text, true, None::<&str>);
    let menu = Menu::with_items(
        app,
        &[
            &item("break", "Take a break now")?,
            &item("hold30", "Hold for 30 minutes")?,
            &item("hold60", "Hold for an hour")?,
            &item("release", "Release the hold")?,
            &PredefinedMenuItem::separator(app)?,
            &item("settings", "Settings")?,
            &item("stats", "Today's stats")?,
            &PredefinedMenuItem::separator(app)?,
            &item("quit", "Quit Noodle")?,
        ],
    )?;
    let mut tray = TrayIconBuilder::with_id(ID)
        .tooltip("Noodle")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, e| on_menu(app, e.id().as_ref()))
        .on_tray_icon_event(|tray, e| {
            if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = e {
                crate::shell::toggle(tray.app_handle());
            }
        });
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.build(app)?;
    Ok(())
}

fn on_menu(app: &AppHandle, id: &str) {
    let act = |name: &str, arg: serde_json::Value| {
        let _ = app.emit("action", json!({"name": name, "arg": arg}));
    };
    match id {
        "break" => act("startBreak", json!(null)),
        "hold30" => act("hold", json!(30)),
        "hold60" => act("hold", json!(60)),
        "release" => act("releaseHold", json!(null)),
        "settings" | "stats" => {
            let (app, name) = (app.clone(), id.to_string());
            tauri::async_runtime::spawn(async move { crate::shell::open(&app, &name).await });
        }
        "quit" => {
            // let the brain save its state first
            let _ = app.emit("quit", json!({}));
            let app = app.clone();
            thread::spawn(move || {
                thread::sleep(Duration::from_millis(800));
                app.exit(0);
            });
        }
        _ => {}
    }
}

#[derive(Deserialize)]
pub struct Icon {
    w: u32,
    h: u32,
    rgba: Vec<u8>,
}

// The brain draws the pose into RGBA bytes (desktop/ui/js/tray-icon.js) and sends it here.
#[tauri::command]
pub async fn set_tray(app: AppHandle, tooltip: String, icon: Option<Icon>) -> Result<(), String> {
    let Some(tray) = app.tray_by_id(ID) else { return Ok(()) };
    tray.set_tooltip(Some(&tooltip)).map_err(|e| e.to_string())?;
    if let Some(i) = icon {
        if i.rgba.len() == (i.w * i.h * 4) as usize {
            tray.set_icon(Some(Image::new_owned(i.rgba, i.w, i.h))).map_err(|e| e.to_string())?;
        }
    }
    Ok(())
}
