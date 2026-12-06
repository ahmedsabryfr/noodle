// Noodle for Windows. The timer is core/ running in a hidden "brain" webview; this side only
// senses, stores, and opens and places windows. See desktop/README.md.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod files;
mod platform;
mod shell;
mod ticker;
mod tray;

use tauri::RunEvent;
use tauri_plugin_autostart::MacosLauncher;

fn main() {
    let app = tauri::Builder::default()
        // must be the first plugin: a second launch just opens the popover of the first one
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| shell::toggle(app)))
        .plugin(tauri_plugin_autostart::init(MacosLauncher::LaunchAgent, Some(vec!["--autostart"])))
        .manage(shell::Shell::default())
        .invoke_handler(tauri::generate_handler![
            files::load,
            files::write_doc,
            files::save_settings,
            shell::surfaces,
            shell::fit,
            shell::toggle_popover,
            shell::hide_popover,
            shell::open_window,
            shell::drag_pill,
            tray::set_tray,
            platform::sound,
        ])
        .on_window_event(shell::on_window_event)
        .setup(|app| {
            let handle = app.handle();
            files::apply_autostart(handle, &files::read(handle, "settings"));
            tray::build(handle)?;
            shell::start(handle)?;
            ticker::start(handle.clone());
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("Noodle could not start");

    app.run(|_app, event| match event {
        // no windows open is normal for Noodle: only the tray's Quit ends it
        RunEvent::ExitRequested { code: None, api, .. } => api.prevent_exit(),
        RunEvent::Exit => platform::set_grayscale(false),
        _ => {}
    });
}
