// The break rhythm as a state machine. No GNOME imports, so it runs under plain gjs for tests.
// All times are milliseconds. The caller passes "now" in, the engine never reads a clock.

export const Level = {CALM: 0, HEADSUP: 1, NUDGE: 2, NAG: 3, PRESSURE: 4, TAKEOVER: 5};

export const DEFAULTS = {
    eyeEnabled: true,
    eyeEveryMin: 20,
    eyeSec: 20,
    postureEnabled: true,
    moveEveryMin: 50,
    moveMin: 5,
    headsUpMin: 2,
    nagAfterMin: 3,
    pressureAfterMin: 8,
    takeoverEnabled: true,
    takeoverAfterMin: 15,
    snoozeMin: 5,
    maxSnoozes: 2,
    typingGapSec: 3,
    typingWaitSec: 30,
    awayBreakMin: 5,
    graceSec: 60,
    holdCeilingMin: 90,
};

const MIN = 60000;
// A live mic, camera or screen share means the user is at the desk talking to someone.
const TALKING = ['mic', 'camera', 'share'];

export class Engine {
    constructor(config, now) {
        this.cfg = {...DEFAULTS, ...config};
        this._listeners = [];
        this._resetAll(now);
    }

    // ---- wiring

    connect(fn) {
        this._listeners.push(fn);
    }

    _emit(name, data = {}) {
        for (const fn of this._listeners)
            fn(name, data);
    }

    setConfig(config) {
        this.cfg = {...DEFAULTS, ...config};
    }

    // ---- state

    _resetAll(now) {
        this.mode = 'work';
        this.level = Level.CALM;
        this.sitStart = now;
        this.brk = null;
        this.manualHoldUntil = 0;
        this.pausedUntil = 0;
        this.quietSince = null;
        this.quietReasons = [];
        this.awaySince = null;
        this.lastTick = now;
        this._resetCycle(now);
    }

    _resetCycle(now) {
        this.workStart = now;
        this.snoozes = 0;
        this.snoozeUntil = 0;
        this.ladderAt = null;
        this.waitStart = null;
        this.held = false;
        this.heldSince = null;
        this.debt = false;
        this.graceUntil = 0;
        this.fired = {};
        this.manualHoldUsed = false;
        this._setLevel(Level.CALM);
    }

    get dueAt() {
        return this.workStart + this.cfg.moveEveryMin * MIN;
    }

    serialize(now) {
        const s = {savedAt: now};
        for (const k of ['mode', 'sitStart', 'workStart', 'snoozes', 'snoozeUntil', 'ladderAt', 'held', 'heldSince',
            'debt', 'graceUntil', 'fired', 'manualHoldUsed', 'manualHoldUntil', 'brk', 'pausedUntil'])
            s[k] = this[k];
        return s;
    }

    // Pick up where a saved state left off: after the screen was locked, or the shell restarted.
    // Call it after connect(), it logs what happened while the engine was not running.
    restore(s, now) {
        const gap = now - s?.savedAt;
        if (!(gap >= 0) || gap >= 12 * 60 * MIN)
            return; // a new day or a broken file: start fresh
        // A pause outlives a lock: "done for today" should still be done after lunch.
        const paused = s.pausedUntil > now;
        if (gap >= this.cfg.awayBreakMin * MIN || (s.pausedUntil && !paused)) {
            if (paused) {
                this.pausedUntil = s.pausedUntil;
                return;
            }
            if (s.pausedUntil)
                return; // the pause ran out while we were gone: nothing was sat, nothing is owed
            // The screen was locked long enough to count as a break.
            const wasDue = s.mode === 'break' || s.savedAt >= s.workStart + this.cfg.moveEveryMin * MIN;
            this._emit('log', {type: 'sit', start: s.sitStart, end: s.savedAt});
            this._emit('log', {type: 'move', t: now, result: 'away', counted: wasDue, snoozes: s.snoozes ?? 0});
            this._emit('welcome-back');
            return;
        }
        for (const k of Object.keys(s)) {
            if (k !== 'savedAt')
                this[k] = s[k];
        }
        this.fired = this.fired ?? {};
        this.pausedUntil = this.pausedUntil ?? 0;
        this.lastTick = now;
    }

    _setLevel(level) {
        if (level === this.level)
            return;
        const from = this.level;
        this.level = level;
        this._emit('level', {level, from});
    }

    // ---- the clock

    tick(now, {quietReasons = [], idleMs = 0} = {}) {
        const c = this.cfg;

        // Paused: nothing counts, nothing fires. When the pause runs out, a fresh cycle starts.
        if (this.pausedUntil) {
            this.lastTick = now;
            this.quietReasons = [];
            this.quietSince = null;
            if (now < this.pausedUntil)
                return;
            this.resume(now);
        }

        // A jump in time means the machine was suspended. Same rule as a locked screen.
        if (now - this.lastTick >= c.awayBreakMin * MIN && this.mode === 'work') {
            const wasDue = this.lastTick >= this.dueAt;
            this._emit('log', {type: 'sit', start: this.sitStart, end: this.lastTick});
            this._emit('log', {type: 'move', t: now, result: 'away', counted: wasDue, snoozes: this.snoozes});
            this.sitStart = now;
            this._resetCycle(now);
        }
        this.lastTick = now;

        const reasons = [...quietReasons];
        if (now < this.manualHoldUntil)
            reasons.push('manual');
        this.quietReasons = reasons;
        const quiet = reasons.length > 0;
        if (quiet)
            this.quietSince ??= now;
        else
            this.quietSince = null;

        if (this.mode === 'break') {
            if (this.brk.forced && reasons.some(r => TALKING.includes(r))) {
                // A call started in the middle of a takeover. Get out of the way and collect later.
                this.mode = 'work';
                this.brk = null;
                this.held = true;
                this.heldSince = now;
                this.debt = true;
                this.ladderAt = null;
                this._emit('fold');
                this._setLevel(Level.CALM);
            } else if (now >= this.brk.end) {
                this._finishBreak(now);
            }
            return;
        }

        // Away from the desk. Calls and films keep the keyboard idle too, so they don't count.
        const awayMs = c.awayBreakMin * MIN;
        if (!quiet && idleMs >= awayMs) {
            this.awaySince ??= now - idleMs;
        } else if (this.awaySince !== null && idleMs < awayMs) {
            const wasDue = this.awaySince + awayMs >= this.dueAt || now >= this.dueAt;
            this._emit('log', {type: 'sit', start: this.sitStart, end: this.awaySince});
            this._emit('log', {type: 'move', t: now, result: 'away', counted: wasDue && this.awaySince < this.dueAt + 60 * MIN, snoozes: this.snoozes});
            this.awaySince = null;
            this.sitStart = now;
            this._resetCycle(now);
            this._emit('welcome-back');
            return;
        }
        const away = this.awaySince !== null;

        this._fireSmallStuff(now, quiet || away);

        if (now < this.dueAt) {
            this._setLevel(this.dueAt - now <= c.headsUpMin * MIN ? Level.HEADSUP : Level.CALM);
            return;
        }

        // The move break is due.
        if (quiet || away) {
            if (!this.held) {
                this.held = true;
                this.heldSince = now;
            }
            if (quiet)
                this.debt = true;
            this.ladderAt = null;
            this.waitStart = null;
            this.graceUntil = 0;
            this._setLevel(Level.CALM);
            return;
        }
        if (this.held) {
            this.held = false;
            this.heldSince = null;
            this.graceUntil = now + c.graceSec * 1000;
        }
        if (now < this.graceUntil || now < this.snoozeUntil) {
            this._setLevel(Level.HEADSUP);
            return;
        }
        if (this.ladderAt === null) {
            // Don't drop a card into the middle of a sentence.
            this.waitStart ??= now;
            const gapOk = idleMs >= c.typingGapSec * 1000 || now - this.waitStart >= c.typingWaitSec * 1000;
            if (!gapOk) {
                this._setLevel(Level.HEADSUP);
                return;
            }
            this.ladderAt = now;
            this.waitStart = null;
        }

        const e = now - this.ladderAt;
        if (c.takeoverEnabled && e >= c.takeoverAfterMin * MIN) {
            this.startBreak(now, true);
            return;
        }
        if (e >= c.pressureAfterMin * MIN)
            this._setLevel(Level.PRESSURE);
        else if (e >= c.nagAfterMin * MIN)
            this._setLevel(Level.NAG);
        else
            this._setLevel(Level.NUDGE);
    }

    _fireSmallStuff(now, muted) {
        const c = this.cfg;
        const offset = now - this.workStart;
        const every = c.eyeEveryMin * MIN;
        const limit = c.moveEveryMin * MIN - MIN;
        for (let i = 1; i * every <= limit; i++) {
            const at = i * every;
            if (c.eyeEnabled && offset >= at && !this.fired[`eye${i}`]) {
                this.fired[`eye${i}`] = true;
                // An eye break that can't be shown on time is dropped, never queued.
                if (!muted && offset < at + MIN) {
                    this._emit('eye', {seconds: c.eyeSec});
                    this._emit('log', {type: 'eye', t: now});
                }
            }
            const half = at - every / 2;
            if (c.postureEnabled && offset >= half && !this.fired[`posture${i}`]) {
                this.fired[`posture${i}`] = true;
                if (!muted && offset < half + MIN)
                    this._emit('posture');
            }
        }
    }

    // ---- what the user can do

    startBreak(now, forced = false) {
        if (this.mode === 'break')
            return;
        this.resume(now); // a break wins over a pause, or the paused tick would never end it
        const lateMs = Math.max(0, now - this.dueAt);
        this.mode = 'break';
        this.brk = {start: now, end: now + this.cfg.moveMin * MIN, forced, lateMs, early: now < this.dueAt};
        this.ladderAt = null;
        this.held = false;
        this._setLevel(forced ? Level.TAKEOVER : Level.CALM);
        this._emit('break-start', {forced});
    }

    _finishBreak(now) {
        const b = this.brk;
        this._emit('log', {type: 'sit', start: this.sitStart, end: b.start});
        this._emit('log', {
            type: 'move', t: b.start, result: 'taken', counted: true, forced: b.forced,
            snoozes: this.snoozes, lateMin: Math.round(b.lateMs / MIN), owed: this.debt,
        });
        this.mode = 'work';
        this.brk = null;
        this.sitStart = now;
        this._resetCycle(now);
        this._emit('break-end', {result: 'taken'});
    }

    // Leaving a break before it ends. Past the halfway mark it still counts.
    leaveBreak(now) {
        if (this.mode !== 'break')
            return null;
        const b = this.brk;
        const done = (now - b.start) / (b.end - b.start);
        if (done >= 0.5) {
            this._finishBreak(now);
            return 'taken';
        }
        this.mode = 'work';
        this.brk = null;
        if (b.early) {
            // An early break the user changed their mind about. Nothing was owed, nothing is lost.
            this._emit('break-end', {result: 'cancelled'});
            return 'cancelled';
        }
        this._emit('log', {type: 'move', t: now, result: 'skipped', counted: true, forced: b.forced, snoozes: this.snoozes});
        this._resetCycle(now);
        this._emit('break-end', {result: 'skipped'});
        return 'skipped';
    }

    canSnooze(now) {
        return this.mode === 'work' && now >= this.dueAt && this.snoozes < this.cfg.maxSnoozes &&
            (this.level === Level.NUDGE || this.level === Level.NAG);
    }

    snooze(now) {
        if (!this.canSnooze(now))
            return false;
        this.snoozes++;
        this.snoozeUntil = now + this.cfg.snoozeMin * MIN;
        this.ladderAt = null;
        this.waitStart = null;
        this._setLevel(Level.HEADSUP);
        return true;
    }

    skip(now) {
        if (this.mode !== 'work' || now < this.dueAt)
            return false;
        this._emit('log', {type: 'move', t: now, result: 'skipped', counted: true, snoozes: this.snoozes});
        this._resetCycle(now);
        this._emit('break-end', {result: 'skipped'});
        return true;
    }

    canHold(now) {
        return this.mode === 'work' && !this.manualHoldUsed && now >= this.manualHoldUntil;
    }

    hold(now, minutes) {
        if (!this.canHold(now))
            return false;
        this.manualHoldUsed = true;
        this.manualHoldUntil = now + minutes * MIN;
        return true;
    }

    releaseHold() {
        this.manualHoldUntil = 0;
    }

    // Stop counting until `until`: the end of the working day, a long meeting off the desk.
    // The sitting so far is logged, and nothing is owed when it ends.
    canPause() {
        return this.mode === 'work' && !this.pausedUntil;
    }

    pause(now, until) {
        if (!this.canPause() || !(until > now))
            return false;
        this._emit('log', {type: 'sit', start: this.sitStart, end: now});
        this.pausedUntil = until;
        this.awaySince = null;
        this.manualHoldUntil = 0;
        this._resetCycle(now);
        return true;
    }

    resume(now) {
        if (!this.pausedUntil)
            return false;
        this.pausedUntil = 0;
        this.sitStart = now;
        this._resetCycle(now);
        return true;
    }

    // ---- a read-only picture of the state, for the UI

    view(now) {
        const c = this.cfg;
        const cycleMs = (c.moveEveryMin + c.moveMin) * MIN;
        const v = {
            mode: this.mode,
            level: this.level,
            held: this.held || (this.quietReasons.length > 0 && this.mode === 'work'),
            heldDue: this.held,
            quietReasons: this.quietReasons,
            debt: this.debt,
            away: this.awaySince !== null,
            snoozesLeft: c.maxSnoozes - this.snoozes,
            snoozedUntil: now < this.snoozeUntil ? this.snoozeUntil : 0,
            canSnooze: this.canSnooze(now),
            canHold: this.canHold(now),
            holdLeftMs: Math.max(0, this.manualHoldUntil - now),
            sitMs: now - this.sitStart,
            cycleMin: c.moveEveryMin + c.moveMin,
            ceiling: this.quietSince !== null && now - this.quietSince >= c.holdCeilingMin * MIN,
            paused: this.pausedUntil > 0,
            pausedUntil: this.pausedUntil,
            canPause: this.canPause(),
        };
        if (this.mode === 'break') {
            v.breakLeftMs = Math.max(0, this.brk.end - now);
            v.breakTotalMs = this.brk.end - this.brk.start;
            v.forced = this.brk.forced;
            v.early = this.brk.early;
            v.minute = c.moveEveryMin + Math.floor((now - this.brk.start) / MIN);
            v.progress = Math.min(1, (c.moveEveryMin * MIN + (now - this.brk.start)) / cycleMs);
            return v;
        }
        v.leftMs = this.dueAt - now;
        v.overdueMs = Math.max(0, -v.leftMs);
        v.minute = Math.min(c.moveEveryMin, Math.floor((now - this.workStart) / MIN));
        v.progress = Math.min(c.moveEveryMin * MIN, now - this.workStart) / cycleMs;
        v.workFraction = Math.min(1, (now - this.workStart) / (c.moveEveryMin * MIN));
        if (this.ladderAt !== null && c.takeoverEnabled)
            v.takeoverInMs = Math.max(0, this.ladderAt + c.takeoverAfterMin * MIN - now);
        return v;
    }
}
