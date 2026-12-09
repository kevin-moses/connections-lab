// Decides whether the people in a room are breathing together. Each phone's light level, 0 at the
// bottom of an exhale and 1 at the top of an inhale, is sampled on a shared clock into a trail.
// Two trails match when, after sliding one by at most the allowed offset, their last few seconds
// differ on average by less than the match tolerance, and, without any sliding, they are never more
// than the max apart. Every limit is a Tune panel setting (params.js, Sync group); the defaults
// below are the same values. Pure, so scripts/check-sync.js can test it.

export const TICK_MS = 50;
export const SYNC_DEFAULTS = {
    syncOffset: 1.9, // s two breaths may lead or trail each other
    syncWindow: 6, // s of each trail compared, long enough to see a slow breath move
    syncMatch: 0.3, // mean level difference, after sliding, that still counts as the same wave
    syncApart: 0.52, // mean difference with no sliding: about a third of a breath apart, at any pace
    syncSwing: 0.15, // a level that moves less than this over the window is not breathing
    syncAfter: 1, // s in step before the room starts to change
    syncGrace: 4, // s a slip may last, such as the turn at the end of a breath, without counting
    syncRise: 6, // s the room takes to change all the way
    syncFall: 8, // s it takes to settle back once the breaths drift apart
};

const ticks = (seconds) => Math.round((seconds * 1000) / TICK_MS);

// How many ticks of history together() needs, so callers know how much to keep.
export const trailLength = (s = SYNC_DEFAULTS) => ticks(s.syncWindow) + ticks(s.syncOffset);

function swing(trail, window) {
    const recent = trail.slice(-window);
    return Math.max(...recent) - Math.min(...recent);
}

// Mean difference between a's latest window and b's, letting b run up to maxLag ticks behind a.
function mismatch(a, b, window, maxLag) {
    let best = Infinity;
    for (let lag = 0; lag <= maxLag; lag++) {
        let sum = 0;
        for (let i = 1; i <= window; i++) sum += Math.abs(a[a.length - i] - b[b.length - i - lag]);
        best = Math.min(best, sum / window);
    }
    return best;
}

// How the trails compare right now: how many are breathing, and the worst apart and match values
// against the first of them. together() is this held against the limits; the Tune readout shows it.
export function measure(trails, s = SYNC_DEFAULTS) {
    const window = ticks(s.syncWindow), maxLag = ticks(s.syncOffset);
    const breathing = trails.filter((t) => t.length >= window + maxLag && swing(t, window) >= s.syncSwing);
    let apart = 0, match = 0;
    const [first, ...rest] = breathing;
    for (const t of rest) {
        apart = Math.max(apart, mismatch(first, t, window, 0));
        match = Math.max(match, Math.min(mismatch(first, t, window, maxLag), mismatch(t, first, window, maxLag)));
    }
    return { breathing: breathing.length, apart, match };
}

// True when at least two people are breathing and every one of them matches the first, each
// allowed to lead or trail by up to the offset, but never so far that one is plainly breathing in
// while the other breathes out. At a fast pace a long offset alone would allow that. Trails too
// short to judge yet, or too flat to be breathing, sit out instead of breaking the sync, so
// someone pressing Start does not reset it.
export const inStep = (m, s = SYNC_DEFAULTS) => m.breathing >= 2 && m.apart <= s.syncApart && m.match <= s.syncMatch;
export const together = (trails, s = SYNC_DEFAULTS) => inStep(measure(trails, s), s);

// Turns the tick-by-tick answer from together() into how far the room has changed. The together
// timer keeps running through slips shorter than the grace, and the room keeps changing
// through them too. Only a longer slip resets the timer and lets the room settle back.
export function createSyncTimer() {
    let clock = 0;
    let since = null; // when the breaths fell into step, or null while they are apart
    let slipSince = null; // when the current slip began, or null while they are in step
    let amount = 0; // how far the room has changed, 0..1
    return {
        tick(inStep, s = SYNC_DEFAULTS) {
            clock += TICK_MS;
            if (inStep) {
                since ??= clock;
                slipSince = null;
            } else if (since !== null) {
                slipSince ??= clock;
                if (clock - slipSince >= s.syncGrace * 1000) since = slipSince = null;
            }
            const held = since !== null && clock - since >= s.syncAfter * 1000;
            amount = Math.min(Math.max(amount + (held ? TICK_MS / (s.syncRise * 1000) : -TICK_MS / (s.syncFall * 1000)), 0), 1);
            return { togetherMs: since === null ? null : clock - since, slipping: slipSince !== null, held, amount };
        },
    };
}
