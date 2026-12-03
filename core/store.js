// The log of each day and the saved timer state. Where they are kept is the platform's business:
// it passes in a storage with read(name) and write(name, data), see core/README.md.
import {dayKey, emptyDay} from './stats.js';

const KEEP_DAYS = 120;

export class Store {
    constructor(storage) {
        this._storage = storage;
        this.reload();
    }

    reload() {
        this.days = this._storage.read('log')?.days ?? {};
    }

    day(ts) {
        const key = dayKey(ts);
        this.days[key] ??= emptyDay();
        return this.days[key];
    }

    append(entry, now) {
        // A sitting stretch belongs to the day it ended on.
        this.day(entry.type === 'sit' ? entry.end : entry.t ?? now).events.push(entry);
        this._saveLog();
    }

    addWater(now, delta = 1) {
        const d = this.day(now);
        d.water = Math.max(0, d.water + delta);
        this._saveLog();
        return d.water;
    }

    _saveLog() {
        const keys = Object.keys(this.days).sort();
        for (const k of keys.slice(0, Math.max(0, keys.length - KEEP_DAYS)))
            delete this.days[k];
        this._storage.write('log', {days: this.days});
    }

    loadState() {
        return this._storage.read('state');
    }

    saveState(state) {
        this._storage.write('state', state);
    }
}
