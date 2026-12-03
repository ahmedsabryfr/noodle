// Is this a bad time for a break? Each check gives a reason, the engine holds the break while any is true.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gvc from 'gi://Gvc';
import Shell from 'gi://Shell';

// Apps that open the microphone without anyone talking into it.
const MIC_IGNORED = ['org.gnome.VolumeControl', 'org.PulseAudio.pavucontrol', 'org.gnome.Settings'];
const INHIBIT_IDLE = 8;

export class Sensors {
    constructor(settings) {
        this._settings = settings;
        this._dnd = new Gio.Settings({schema_id: 'org.gnome.desktop.notifications'});

        this._mixer = new Gvc.MixerControl({name: 'Noodle break reminder'});
        this._mixer.open();

        this._camera = new Shell.CameraMonitor();

        this._shares = new Set();
        this._remote = global.backend.get_remote_access_controller();
        this._remoteId = this._remote?.connect('new-handle', (_c, handle) => {
            this._shares.add(handle);
            handle.connect('stopped', () => this._shares.delete(handle));
        });

        this._idleInhibited = false;
        this._inhibitCheckAt = 0;
        this.forced = null; // test hook: a list of reasons that replaces the real ones
    }

    get idleMs() {
        return global.backend.get_core_idle_monitor().get_idletime();
    }

    _micLive() {
        try {
            return this._mixer.get_source_outputs().some(o => !MIC_IGNORED.includes(o.get_application_id()));
        } catch {
            return false;
        }
    }

    _anyFullscreen() {
        const n = global.display.get_n_monitors();
        for (let i = 0; i < n; i++) {
            if (global.display.get_monitor_in_fullscreen(i))
                return true;
        }
        return false;
    }

    // A fullscreen editor is still work. A fullscreen window that also stops the screen
    // from blanking is a film or a presentation.
    _refreshInhibit() {
        const now = GLib.get_monotonic_time();
        if (now < this._inhibitCheckAt)
            return;
        this._inhibitCheckAt = now + 5 * 1000000;
        Gio.DBus.session.call('org.gnome.SessionManager', '/org/gnome/SessionManager', 'org.gnome.SessionManager',
            'IsInhibited', new GLib.Variant('(u)', [INHIBIT_IDLE]), new GLib.VariantType('(b)'),
            Gio.DBusCallFlags.NONE, 1000, null, (conn, res) => {
                try {
                    [this._idleInhibited] = conn.call_finish(res).deepUnpack();
                } catch {
                    this._idleInhibited = false;
                }
            });
    }

    reasons() {
        if (this.forced)
            return this.forced;
        const s = this._settings;
        const out = [];
        if (s.get_boolean('pause-on-mic') && this._micLive())
            out.push('mic');
        if (s.get_boolean('pause-on-camera') && this._camera.cameras_in_use)
            out.push('camera');
        if (s.get_boolean('pause-on-share') && this._shares.size > 0)
            out.push('share');
        if (s.get_boolean('pause-on-video') && this._anyFullscreen()) {
            this._refreshInhibit();
            if (this._idleInhibited)
                out.push('video');
        }
        if (s.get_boolean('pause-on-dnd') && !this._dnd.get_boolean('show-banners'))
            out.push('dnd');
        return out;
    }

    destroy() {
        if (this._remoteId)
            this._remote.disconnect(this._remoteId);
        this._mixer.close();
        this._mixer = null;
        this._camera = null;
        this._dnd = null;
    }
}
