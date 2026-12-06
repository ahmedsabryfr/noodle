// Every window Noodle opens, and where it goes. desktop/mock/mock.js plays this part in a browser
// and the UI is tested against it, so keep the two in step.
//
// Windows, by label:
//   brain       hidden, runs core/
//   pill        always on top, above the taskbar corner (or where it was dragged)
//   popover     opens above the pill, hides when it loses focus
//   card        the eye toast (clicks go through) or the nudge, above the pill
//   alert-<i>   the nag or the pressure card, one per monitor
//   glow-<i>    the red edge for pressure, whole monitor, clicks go through
//   take-<i>    the break itself, whole monitor
//   settings, stats   ordinary windows
//
// Never hold the lock while calling a window method: window calls from a command thread wait for
// the main thread, and the main thread may be waiting for the lock in on_window_event.
use crate::{files, platform};
use serde::Deserialize;
use serde_json::json;
use std::{
    collections::HashMap,
    sync::{Mutex, MutexGuard},
    time::{Duration, Instant},
};
use tauri::{
    AppHandle, Manager, Monitor, PhysicalPosition, PhysicalSize, WebviewUrl, WebviewWindow,
    WebviewWindowBuilder, Window, WindowEvent,
};

// Every webview must get the same arguments, or WebView2 refuses to create the later ones.
// They stop Chromium slowing timers in hidden and covered windows, which the brain is.
#[cfg(windows)]
const BROWSER_ARGS: &str = "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection \
    --disable-background-timer-throttling --disable-renderer-backgrounding \
    --disable-backgrounding-occluded-windows";

#[derive(Deserialize, Default, Clone, PartialEq)]
pub struct Want {
    card: Option<String>,  // "toast" or "nudge"
    alert: Option<String>, // "nag" or "pressure"
    #[serde(default)]
    glow: bool,
    #[serde(default)]
    gray: bool,
    #[serde(default)]
    takeover: bool,
}

#[derive(Default)]
struct Inner {
    want: Want,
    sizes: HashMap<String, (f64, f64)>, // the size each page last asked for, in CSS px
    pill_at: Option<(i32, i32)>,        // where the user dragged the pill to, if anywhere
    pill_placed: Option<(i32, i32)>,    // where we last put it ourselves
    popover_hidden: Option<Instant>,
}

#[derive(Default)]
pub struct Shell(Mutex<Inner>);

fn inner(app: &AppHandle) -> MutexGuard<'_, Inner> {
    app.state::<Shell>().inner().0.lock().unwrap_or_else(|e| e.into_inner())
}

// ---- making windows

fn role_of(label: &str) -> (&str, Option<usize>) {
    match label.split_once('-') {
        Some((role, i)) => (role, i.parse().ok()),
        None => (label, None),
    }
}

fn build(app: &AppHandle, label: &str, role: &str, kind: Option<&str>) -> tauri::Result<WebviewWindow> {
    // bridge.js reads this before anything else runs
    let boot = format!("window.__NOODLE__ = {};", json!({"w": role, "label": label, "kind": kind}));
    let b = WebviewWindowBuilder::new(app, label, WebviewUrl::App("index.html".into()))
        .initialization_script(&boot)
        .visible(false);
    #[cfg(windows)]
    let b = b.additional_browser_args(BROWSER_ARGS);
    let b = match role {
        "settings" | "stats" => b
            .title(if role == "stats" { "Noodle · today's stats" } else { "Noodle settings" })
            .inner_size(760.0, 780.0)
            .min_inner_size(520.0, 480.0)
            .center(),
        _ => b
            .title("Noodle")
            .decorations(false)
            .transparent(true)
            .shadow(false)
            .resizable(false)
            .skip_taskbar(true)
            .always_on_top(true)
            .focused(false)
            .inner_size(10.0, 10.0),
    };
    let b = if matches!(role, "brain" | "glow") { b.focusable(false) } else { b };
    b.build()
}

// The brain, the pill and the (hidden) popover live for the whole run.
pub fn start(app: &AppHandle) -> tauri::Result<()> {
    if let Some(at) = files::read(app, "place").get("pill").and_then(|p| serde_json::from_value::<(i32, i32)>(p.clone()).ok()) {
        inner(app).pill_at = Some(at);
    }
    build(app, "brain", "brain", None)?;
    build(app, "pill", "pill", None)?;
    build(app, "popover", "popover", None)?;
    Ok(())
}

// ---- where things go, in physical pixels

#[derive(Clone, Copy)]
struct Rect {
    x: i32,
    y: i32,
    w: i32,
    h: i32,
}

impl Rect {
    fn has(&self, x: i32, y: i32) -> bool {
        x >= self.x && x < self.x + self.w && y >= self.y && y < self.y + self.h
    }
}

fn work(m: &Monitor) -> Rect {
    let a = m.work_area();
    Rect { x: a.position.x, y: a.position.y, w: a.size.width as i32, h: a.size.height as i32 }
}

fn whole(m: &Monitor) -> Rect {
    let (p, s) = (m.position(), m.size());
    Rect { x: p.x, y: p.y, w: s.width as i32, h: s.height as i32 }
}

fn monitors(app: &AppHandle) -> Vec<Monitor> {
    app.available_monitors().unwrap_or_default()
}

fn primary(app: &AppHandle, mons: &[Monitor]) -> usize {
    let p = app.primary_monitor().ok().flatten();
    p.and_then(|p| mons.iter().position(|m| m.position() == p.position())).unwrap_or(0)
}

fn monitor_at(mons: &[Monitor], x: i32, y: i32) -> Option<usize> {
    mons.iter().position(|m| whole(m).has(x, y))
}

fn clamp(v: i32, lo: i32, hi: i32) -> i32 {
    v.min(hi).max(lo)
}

fn rect_of(app: &AppHandle, label: &str) -> Option<Rect> {
    let w = app.get_webview_window(label)?;
    let (p, s) = (w.outer_position().ok()?, w.outer_size().ok()?);
    Some(Rect { x: p.x, y: p.y, w: s.width as i32, h: s.height as i32 })
}

// Work out a window's rectangle from the size its page asked for, then move it there.
fn place(app: &AppHandle, label: &str) {
    let Some(win) = app.get_webview_window(label) else { return };
    let mons = monitors(app);
    if mons.is_empty() {
        return;
    }
    let (role, idx) = role_of(label);
    let (size, want, pill_at) = {
        let s = inner(app);
        (s.sizes.get(label).copied(), s.want.clone(), s.pill_at)
    };
    let px = |m: &Monitor, (w, h): (f64, f64)| {
        let k = m.scale_factor();
        ((w * k).round() as i32, (h * k).round() as i32)
    };
    let gap = |m: &Monitor, v: f64| (v * m.scale_factor()).round() as i32;

    let r = match role {
        "glow" | "take" => match mons.get(idx.unwrap_or(0)) {
            Some(m) => whole(m),
            None => return,
        },
        _ => {
            let Some(size) = size else { return };
            match role {
                "pill" => {
                    let mi = pill_at
                        .and_then(|(x, y)| mons.iter().position(|m| work(m).has(x, y)))
                        .unwrap_or_else(|| primary(app, &mons));
                    let (m, wa) = (&mons[mi], work(&mons[mi]));
                    let (w, h) = px(m, size);
                    let (x, y) = match pill_at {
                        Some((x, y)) if mons.iter().any(|m| work(m).has(x, y)) => (x, y),
                        _ => (wa.x + wa.w - w - gap(m, 12.0), wa.y + wa.h - h - gap(m, 12.0)),
                    };
                    let (x, y) = (clamp(x, wa.x, wa.x + wa.w - w), clamp(y, wa.y, wa.y + wa.h - h));
                    inner(app).pill_placed = Some((x, y));
                    Rect { x, y, w, h }
                }
                // above the pill, right edges lined up, kept inside the pill's monitor
                "popover" | "card" => {
                    let Some(p) = rect_of(app, "pill") else { return };
                    let m = &mons[monitor_at(&mons, p.x, p.y).unwrap_or_else(|| primary(app, &mons))];
                    let (wa, (w, h)) = (work(m), px(m, size));
                    let g = gap(m, if role == "popover" { 4.0 } else { 0.0 });
                    let mut y = p.y - h - g;
                    if y < wa.y {
                        y = p.y + p.h + g;
                    }
                    Rect {
                        x: clamp(p.x + p.w - w, wa.x, wa.x + wa.w - w),
                        y: clamp(y, wa.y, wa.y + wa.h - h),
                        w,
                        h,
                    }
                }
                "alert" => {
                    let mi = idx.unwrap_or(0);
                    let Some(m) = mons.get(mi) else { return };
                    let (full, wa, (w, h)) = (whole(m), work(m), px(m, size));
                    if want.alert.as_deref() == Some("pressure") {
                        Rect { x: full.x + (full.w - w) / 2, y: full.y + (full.h - h) / 2 - gap(m, 40.0), w, h }
                    } else {
                        // bottom right, above the pill when the pill is on this monitor
                        let bottom = match rect_of(app, "pill") {
                            Some(p) if monitor_at(&mons, p.x, p.y) == Some(mi) => p.y,
                            _ => wa.y + wa.h,
                        };
                        Rect { x: wa.x + wa.w - w - gap(m, 8.0), y: bottom - h - gap(m, 8.0), w, h }
                    }
                }
                _ => return,
            }
        }
    };
    let _ = win.set_size(PhysicalSize::new(r.w.max(1) as u32, r.h.max(1) as u32));
    let _ = win.set_position(PhysicalPosition::new(r.x, r.y));
}

// Show without taking focus from what the user is doing, and come to the top of the topmost band.
fn reveal(win: &WebviewWindow) {
    if !win.is_visible().unwrap_or(false) {
        platform::show_no_activate(win);
    }
}

// ---- commands

// The page measured itself; size and place its window, then show it (the popover waits for a click).
#[tauri::command]
pub async fn fit(app: AppHandle, window: WebviewWindow, w: f64, h: f64) {
    let label = window.label().to_string();
    let (role, _) = role_of(&label);
    if !matches!(role, "pill" | "popover" | "card" | "alert") {
        return;
    }
    inner(&app).sizes.insert(label.clone(), (w.ceil(), h.ceil()));
    place(&app, &label);
    if role == "pill" {
        // the pill changed width: whatever hangs off it moves too
        place(&app, "card");
        place(&app, "popover");
    }
    if role != "popover" {
        reveal(&window);
    }
}

// What the brain wants on screen. Same rules as commands.surfaces in mock.js.
#[tauri::command]
pub async fn surfaces(app: AppHandle, want: Want) {
    let was = std::mem::replace(&mut inner(&app).want, want.clone());
    let mons = monitors(&app);
    let n = mons.len().max(1);
    let main = primary(&app, &mons);

    // the glow first, so cards made after it sit above it
    for i in 0..n {
        let label = format!("glow-{i}");
        if want.glow && app.get_webview_window(&label).is_none() {
            if let Ok(w) = build(&app, &label, "glow", None) {
                let _ = w.set_ignore_cursor_events(true);
                place(&app, &label);
                reveal(&w);
            }
        }
    }
    for i in 0..n {
        let label = format!("alert-{i}");
        if want.alert.is_some() {
            match app.get_webview_window(&label) {
                // nag to pressure: same window, new spot (the page refits too)
                Some(_) if was.alert != want.alert => place(&app, &label),
                Some(_) => {}
                None => drop(build(&app, &label, "alert", None)),
            }
        }
    }
    match want.card.as_deref() {
        Some(kind) => {
            let w = match app.get_webview_window("card") {
                Some(w) => Some(w),
                None => build(&app, "card", "card", None).ok(),
            };
            if let Some(w) = w {
                let _ = w.set_ignore_cursor_events(kind == "toast");
            }
        }
        None => close(&app, "card"),
    }
    for i in 0..n {
        let label = format!("take-{i}");
        if want.takeover && app.get_webview_window(&label).is_none() {
            let kind = if n == 1 { "both" } else if i == main { "main" } else { "stretch" };
            if let Ok(w) = build(&app, &label, "take", Some(kind)) {
                place(&app, &label);
                if i == main {
                    let _ = w.show();
                    let _ = w.set_focus();
                } else {
                    reveal(&w);
                }
            }
        }
    }

    // take down what is no longer wanted, on any monitor (one may have been unplugged)
    for (label, _) in app.webview_windows() {
        let (role, _) = role_of(&label);
        let keep = match role {
            "glow" => want.glow,
            "alert" => want.alert.is_some(),
            "take" => want.takeover,
            _ => true,
        };
        if !keep {
            close(&app, &label);
        }
    }

    if want.glow && !was.glow {
        for (label, w) in app.webview_windows() {
            if matches!(role_of(&label).0, "pill" | "card" | "alert") && w.is_visible().unwrap_or(false) {
                platform::raise(&w);
            }
        }
    }
    if want.gray != was.gray {
        // the magnifier is kept on one thread, the main one
        let on = want.gray;
        let _ = app.run_on_main_thread(move || platform::set_grayscale(on));
    }
}

fn close(app: &AppHandle, label: &str) {
    if let Some(w) = app.get_webview_window(label) {
        let _ = w.destroy();
    }
    inner(app).sizes.remove(label);
}

#[tauri::command]
pub async fn toggle_popover(app: AppHandle) {
    toggle(&app);
}

// From the pill, the tray icon, or a second launch of the app.
pub fn toggle(app: &AppHandle) {
    let Some(w) = app.get_webview_window("popover") else { return };
    if w.is_visible().unwrap_or(false) {
        hide(app);
        return;
    }
    // the click that took focus away from the popover should not open it again
    let recent = inner(app).popover_hidden.is_some_and(|t| t.elapsed() < Duration::from_millis(300));
    if recent {
        return;
    }
    place(app, "popover");
    let _ = w.show();
    let _ = w.set_focus();
}

fn hide(app: &AppHandle) {
    let Some(w) = app.get_webview_window("popover") else { return };
    if w.is_visible().unwrap_or(false) {
        let _ = w.hide();
        inner(app).popover_hidden = Some(Instant::now());
    }
}

#[tauri::command]
pub async fn hide_popover(app: AppHandle) {
    hide(&app);
}

#[tauri::command]
pub async fn open_window(app: AppHandle, name: String) {
    open(&app, &name).await;
}

pub async fn open(app: &AppHandle, name: &str) {
    if !matches!(name, "settings" | "stats") {
        return;
    }
    let w = match app.get_webview_window(name) {
        Some(w) => {
            let _ = w.unminimize();
            w
        }
        None => match build(app, name, name, None) {
            Ok(w) => w,
            Err(e) => return eprintln!("Noodle: could not open {name}: {e}"),
        },
    };
    let _ = w.show();
    let _ = w.set_focus();
}

// The mouse went down on the pill and moved: let Windows move the window from here.
#[tauri::command]
pub async fn drag_pill(app: AppHandle, window: WebviewWindow) {
    hide(&app);
    let _ = window.start_dragging();
}

// ---- window events, on the main thread

pub fn on_window_event(window: &Window, event: &WindowEvent) {
    let app = window.app_handle();
    let label = window.label();
    match event {
        // Alt+F4 does not dismiss a break or a card; settings and stats close as usual
        WindowEvent::CloseRequested { api, .. } if !matches!(label, "settings" | "stats") => api.prevent_close(),
        WindowEvent::Focused(false) if label == "popover" => hide(app),
        WindowEvent::Moved(p) if label == "pill" => pill_moved(app, p.x, p.y),
        _ => {}
    }
}

// A move we did not make is the user dragging the pill: remember it, and keep the card with it.
fn pill_moved(app: &AppHandle, x: i32, y: i32) {
    let by_user = {
        let mut s = inner(app);
        let ours = s.pill_placed.is_some_and(|(px, py)| (px - x).abs() <= 2 && (py - y).abs() <= 2);
        if !ours {
            s.pill_at = Some((x, y));
            s.pill_placed = Some((x, y));
        }
        !ours
    };
    if by_user {
        let _ = files::write(app, "place", &json!({"pill": [x, y]}));
        place(app, "card");
    }
}
