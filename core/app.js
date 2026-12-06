// Noodle without a screen: the engine, the log and the day's numbers behind one object.
// A platform gives it storage, sensors and a clock, calls tick() once a second, and draws what it reports.
// Nothing here knows which desktop it runs on. The contract is in core/README.md.
import {Engine} from './engine.js';
import {dayKey, streak, summarize} from './stats.js';
import {Store} from './store.js';

const SAVE_EVERY_TICKS = 30;
const DAY_ENDS_AT_HOUR = 4; // "done for today" lasts until this hour, so a late evening is still today

// The next DAY_ENDS_AT_HOUR o'clock after `now`, in local time.
export function endOfDay(now) {
    const d = new Date(now);
    d.setHours(DAY_ENDS_AT_HOUR, 0, 0, 0);
    if (d.getTime() <= now)
        d.setDate(d.getDate() + 1);
    return d.getTime();
}

export class App {
    // storage: {read(name), write(name, data)}
    // sense:   () => ({quietReasons: [...], idleMs})
    // clock:   () => milliseconds since the epoch
    constructor({storage, sense, clock = () => Date.now(), config = {}, waterGoal = 8}) {
        this._sense = sense;
        this._clock = clock;
        this._listeners = [];
        this._ticks = 0;
        this.waterGoal = waterGoal;
        this.store = new Store(storage);
        this._newEngine(config);
    }

    _newEngine(config) {
        this.engine = new Engine(config, this._clock());
        this.engine.connect((name, data) => this._onEngine(name, data));
    }

    // fn(name, data) hears every engine event, plus 'update' whenever the picture may have changed.
    connect(fn) {
        this._listeners.push(fn);
    }

    _emit(name, data = {}) {
        for (const fn of this._listeners)
            fn(name, data);
    }

    _onEngine(name, data) {
        if (name === 'log')
            this.store.append(data, this._clock());
        else if (name === 'break-start')
            data = this._breakContext();
        this._emit(name, data);
    }

    _breakContext() {
        const b = this.engine.brk;
        return {forced: b.forced, early: b.early, owed: this.engine.debt, lateMin: Math.floor(b.lateMs / 60000)};
    }

    // ---- life cycle

    // Call once the UI is connected. Picks up the saved timer, and reopens a break that was running.
    start() {
        this.engine.restore(this.store.loadState(), this._clock());
        if (this.engine.mode === 'break')
            this._emit('break-start', this._breakContext());
        this.tick();
    }

    // Call when the app quits, and when the screen locks if the platform stops the app then.
    stop() {
        this.save();
    }

    save() {
        this.store.saveState(this.engine.serialize(this._clock()));
    }

    // Throws the current cycle away and starts a fresh one with the same config.
    reset() {
        this._newEngine(this.engine.cfg);
        this.refresh();
    }

    setConfig(config) {
        this.engine.setConfig(config);
    }

    // ---- the clock

    // Moves the engine to now without telling the UI.
    step() {
        this.engine.tick(this._clock(), this._sense());
    }

    refresh() {
        this._emit('update');
    }

    tick() {
        this.step();
        if (++this._ticks % SAVE_EVERY_TICKS === 0)
            this.save();
        this.refresh();
    }

    // ---- what the user can do

    _do(fn) {
        fn(this._clock());
        this.refresh();
    }

    startBreak() {
        this._do(now => this.engine.startBreak(now));
    }

    snooze() {
        this._do(now => this.engine.snooze(now));
    }

    skip() {
        this._do(now => this.engine.skip(now));
    }

    hold(minutes) {
        this._do(now => this.engine.hold(now, minutes));
    }

    releaseHold() {
        this._do(() => this.engine.releaseHold());
    }

    leaveBreak() {
        this._do(now => this.engine.leaveBreak(now));
    }

    // Stop counting for a while. minutes = null means until the end of the day.
    pause(minutes = null) {
        this._do(now => this.engine.pause(now, minutes ? now + minutes * 60000 : endOfDay(now)));
        this.save();
    }

    resume() {
        this._do(now => this.engine.resume(now));
        this.save();
    }

    water(delta = 1) {
        this._do(now => this.store.addWater(now, delta));
    }

    // ---- what to draw

    view() {
        const now = this._clock();
        const v = this.engine.view(now);
        v.now = now;
        v.cfg = this.engine.cfg;
        return v;
    }

    day() {
        const now = this._clock();
        const e = this.engine;
        const open = e.mode === 'work' && !e.pausedUntil ? {start: e.sitStart, now} : null;
        const day = summarize(this.store.day(now), open);
        day.waterGoal = this.waterGoal;
        day.streak = streak(this.store.days, dayKey(now));
        return day;
    }

    // view() and day() as one plain object, for a command line or an IPC call.
    status() {
        const v = this.view();
        delete v.cfg;
        return {...v, day: this.day()};
    }
}
