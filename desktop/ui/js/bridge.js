// The one door between the web side and the native side. No other file touches window.__TAURI__.
//
// Every window loads index.html and learns who it is from window.__NOODLE__ (set by Rust before the
// page runs) or else from the query string (?w=<role>&label=<label>, as the mock does). Three ways to run:
//   - inside Tauri: commands and events go to Rust;
//   - inside the mock desktop (desktop/mock/): the page that hosts the iframes plays the native side;
//   - opened alone in a browser: a quiet stand-in, so a page can be looked at without crashing.
const params = new URLSearchParams(location.search);
const injected = window.__NOODLE__ ?? {};

export const param = name => injected[name] ?? params.get(name);
export const role = param('w') ?? 'brain';
export const label = param('label') ?? role;

function tauriPort(t) {
    return {
        invoke: (cmd, args = {}) => t.core.invoke(cmd, args),
        emit: (name, data = {}) => t.event.emit(name, data),
        listen: (name, fn) => t.event.listen(name, e => fn(e.payload)),
        now: () => Date.now(),
    };
}

function alonePort() {
    console.info(`Noodle ${label}: no native side, nothing will happen`);
    return {
        invoke: async () => null,
        emit: () => {},
        listen: async () => () => {},
        now: () => Date.now(),
    };
}

function pick() {
    if (window.__TAURI__)
        return tauriPort(window.__TAURI__);
    try {
        if (window.parent !== window && window.parent.__noodleMock)
            return window.parent.__noodleMock.port(label, window);
    } catch {
        // a parent from another origin: not ours
    }
    return alonePort();
}

const port = pick();

// invoke(cmd, args) -> Promise: a native command, see desktop/README.md for the list.
export const invoke = port.invoke;
// emit(name, data): to every window. listen(name, fn): fn(data) for each one.
export const emit = port.emit;
export const listen = port.listen;
// The clock the core runs on. The mock moves it forward on request.
export const now = port.now;

// UI windows ask the brain to do something.
export function act(name, arg) {
    emit('action', {name, arg});
}
