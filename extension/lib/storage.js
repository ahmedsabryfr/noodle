// Storage for the core on Linux: one JSON file per name in ~/.local/share/noodle-break.
import GLib from 'gi://GLib';

export class FileStorage {
    constructor() {
        this.dir = GLib.build_filenamev([GLib.get_user_data_dir(), 'noodle-break']);
    }

    _path(name) {
        return GLib.build_filenamev([this.dir, `${name}.json`]);
    }

    read(name) {
        try {
            const [ok, bytes] = GLib.file_get_contents(this._path(name));
            return ok ? JSON.parse(new TextDecoder().decode(bytes)) : null;
        } catch {
            return null;
        }
    }

    write(name, data) {
        try {
            GLib.mkdir_with_parents(this.dir, 0o755);
            GLib.file_set_contents(this._path(name), JSON.stringify(data));
        } catch (e) {
            console.error(`Noodle: could not write ${name}: ${e.message}`);
        }
    }
}
