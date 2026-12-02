// Decides whether the people in a room are breathing together. Each phone's light level, 0 at the
// bottom of an exhale and 1 at the top of an inhale, is sampled on a shared clock into a trail.
// Two trails match when, after sliding one by at most the allowed offset, their last few seconds
// differ on average by less than MATCH_TOLERANCE. Pure, so scripts/check-sync.js can test it.

export const TICK_MS = 50;
const WINDOW_TICKS = 60; // compare the last 3 s
const MATCH_TOLERANCE = 0.15; // mean level difference that still counts as the same wave
const MIN_SWING = 0.3; // a level that moves less than this over the window is not breathing

const lagTicks = (offsetS) => Math.round((offsetS * 1000) / TICK_MS);

// How many ticks of history together() needs for this offset, so callers know how much to keep.
export const trailLength = (offsetS) => WINDOW_TICKS + lagTicks(offsetS);

function swing(trail) {
    const recent = trail.slice(-WINDOW_TICKS);
    return Math.max(...recent) - Math.min(...recent);
}

// Mean difference between a's latest window and b's, letting b run up to maxLag ticks behind a.
function mismatch(a, b, maxLag) {
    let best = Infinity;
    for (let lag = 0; lag <= maxLag; lag++) {
        let sum = 0;
        for (let i = 1; i <= WINDOW_TICKS; i++) sum += Math.abs(a[a.length - i] - b[b.length - i - lag]);
        best = Math.min(best, sum / WINDOW_TICKS);
    }
    return best;
}

// True when at least two people are breathing and every one of them matches the first, each
// allowed to lead or trail by up to offsetS seconds. Trails too short to judge yet, or too flat to
// be breathing, sit out instead of breaking the sync, so someone pressing Start does not reset it.
export function together(trails, offsetS) {
    const maxLag = lagTicks(offsetS);
    const breathing = trails.filter((t) => t.length >= WINDOW_TICKS + maxLag && swing(t) >= MIN_SWING);
    if (breathing.length < 2) return false;
    const [first, ...rest] = breathing;
    return rest.every((t) => Math.min(mismatch(first, t, maxLag), mismatch(t, first, maxLag)) <= MATCH_TOLERANCE);
}
