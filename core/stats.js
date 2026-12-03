// Numbers for the popover and the stats window. Pure functions over the log, no GNOME imports.

export function dayKey(ts) {
    const d = new Date(ts);
    const p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function emptyDay() {
    return {events: [], water: 0};
}

// openSit: {start, now} for the stretch still running, so today's number includes it.
export function summarize(day, openSit = null) {
    const s = {taken: 0, skipped: 0, snoozed: 0, forced: 0, away: 0, eye: 0, longestSitMs: 0, water: day?.water ?? 0};
    for (const e of day?.events ?? []) {
        if (e.type === 'eye') {
            s.eye++;
        } else if (e.type === 'sit') {
            s.longestSitMs = Math.max(s.longestSitMs, e.end - e.start);
        } else if (e.type === 'move') {
            if (e.result === 'skipped') {
                s.skipped++;
            } else if (e.result === 'taken' || (e.result === 'away' && e.counted)) {
                s.taken++;
                if (e.snoozes > 0)
                    s.snoozed++;
                if (e.forced)
                    s.forced++;
                if (e.result === 'away')
                    s.away++;
            }
        }
    }
    if (openSit)
        s.longestSitMs = Math.max(s.longestSitMs, openSit.now - openSit.start);
    s.total = s.taken + s.skipped;
    s.pct = s.total > 0 ? s.taken / s.total : null;
    return s;
}

// Days in a row with at least `threshold` of move breaks taken. Days with no breaks at all
// (weekends, holidays) neither count nor break the run. Today counts once it qualifies.
export function streak(days, todayKey, threshold = 0.8) {
    const keys = Object.keys(days).filter(k => k <= todayKey).sort().reverse();
    let n = 0;
    for (const k of keys) {
        const s = summarize(days[k]);
        if (s.pct === null)
            continue;
        if (s.pct >= threshold)
            n++;
        else if (k === todayKey)
            continue; // today can still be saved
        else
            break;
    }
    return n;
}

// The last `count` days ending today, oldest first, with gaps filled in.
export function lastDays(days, now, count = 7) {
    const out = [];
    for (let i = count - 1; i >= 0; i--) {
        const d = new Date(now);
        d.setDate(d.getDate() - i);
        const key = dayKey(d.getTime());
        out.push({key, date: d, ...summarize(days[key])});
    }
    return out;
}

export function fmtDuration(ms) {
    const m = Math.round(ms / 60000);
    if (m < 60)
        return `${m} min`;
    return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`;
}
