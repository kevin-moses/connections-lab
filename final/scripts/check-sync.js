import assert from "node:assert/strict";
import { SYNC_DEFAULTS, TICK_MS, createSyncTimer, together, trailLength } from "../public/sync.js";

const OFFSET = 0.8;
const SECONDS = 90;

function rng(seed) {
    return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32) - 0.5;
}

// A light level for someone breathing at bpm, starting lagS seconds late: 0 exhaled, 1 inhaled.
const level = (bpm, lagS, noise) => (t) => 0.5 + 0.5 * Math.sin((2 * Math.PI * bpm * (t - lagS)) / 60) + noise();

// Runs everyone on the shared tick clock for a minute, the way desktop.js does, and reports how
// often the room counted as together and the longest unbroken run in seconds.
function simulate(people, offset = OFFSET) {
    const rand = rng(3);
    const settings = { ...SYNC_DEFAULTS, syncOffset: offset };
    const trails = people.map(() => []);
    let hits = 0;
    let run = 0;
    let longest = 0;
    const ticks = (SECONDS * 1000) / TICK_MS;
    for (let i = 0; i < ticks; i++) {
        const t = (i * TICK_MS) / 1000;
        people.forEach((person, k) => {
            trails[k].push(person(t, () => rand() * 0.06));
            if (trails[k].length > trailLength(settings)) trails[k].shift();
        });
        const inStep = together(trails, settings);
        hits += inStep;
        run = inStep ? run + 1 : 0;
        longest = Math.max(longest, run);
    }
    return { share: hits / ticks, longestS: (longest * TICK_MS) / 1000 };
}

const person = (bpm, lagS = 0) => (t, noise) => level(bpm, lagS, noise)(t);
const still = () => (t, noise) => 0.5 + noise();

const inPhase = simulate([person(12), person(12)]);
assert.ok(inPhase.share > 0.9, `in phase counted together only ${(inPhase.share * 100).toFixed(0)}% of the time`);

const withinOffset = simulate([person(12), person(12, 0.6), person(12, -0.3)]);
assert.ok(withinOffset.share > 0.9, `breaths 0.6 s apart counted together only ${(withinOffset.share * 100).toFixed(0)}%`);

const tooFarApart = simulate([person(12), person(12, 2)]);
assert.ok(tooFarApart.longestS < 1, `breaths 2 s apart held together for ${tooFarApart.longestS} s`);

// A little more than the offset apart is close enough now.
const justPastOffset = simulate([person(12), person(12, 1.2)]);
assert.ok(justPastOffset.share > 0.85, `breaths 1.2 s apart counted together only ${(justPastOffset.share * 100).toFixed(0)}%`);

// The 4-7-8 guide's pace is slow: about 3 breaths a minute.
const slowInStep = simulate([person(3.2), person(3.2, 1)]);
assert.ok(slowInStep.share > 0.85, `slow breaths in step counted together only ${(slowInStep.share * 100).toFixed(0)}%`);

const slowOpposite = simulate([person(3.2), person(3.2, 9.4)]);
assert.ok(slowOpposite.longestS < 1, `opposite slow breaths held together for ${slowOpposite.longestS} s`);

// At 12 bpm the room's 1.9 s offset is almost half a breath, so only the cap stops opposite breaths matching.
const oppositeWideOffset = simulate([person(12), person(12, 2.5)], 1.9);
assert.ok(oppositeWideOffset.longestS < 1, `with a 1.9 s offset, opposite breaths held together for ${oppositeWideOffset.longestS} s`);

const opposite = simulate([person(12), person(12, 2.5)]);
assert.ok(opposite.longestS < 1, `opposite breaths held together for ${opposite.longestS} s`);

const differentPace = simulate([person(10), person(20)]);
assert.ok(differentPace.longestS < 1, `10 and 20 bpm held together for ${differentPace.longestS} s`);

const alone = simulate([person(12)]);
assert.equal(alone.share, 0, "one person is never together with nobody");

const oneStill = simulate([person(12), person(12, 0.2), still()]);
assert.ok(oneStill.share > 0.9, "a phone that is not breathing sits out instead of breaking the sync");

const noOffset = simulate([person(12), person(12, 1.2)], 0);
assert.ok(noOffset.longestS < 1, `with no offset allowed, 1.2 s apart held together for ${noOffset.longestS} s`);

// The timer, fed a repeating pattern of seconds in step then seconds slipping, for `seconds` in all.
function time(inStepS, slipS, seconds = 30) {
    const timer = createSyncTimer();
    const period = inStepS + slipS;
    let state;
    let longestMs = 0;
    let resets = 0;
    let previous = null;
    for (let i = 1; i <= (seconds * 1000) / TICK_MS; i++) {
        state = timer.tick(((i * TICK_MS) / 1000) % period < inStepS);
        if (previous !== null && state.togetherMs === null) resets++;
        previous = state.togetherMs;
        longestMs = Math.max(longestMs, state.togetherMs ?? 0);
    }
    return { ...state, longestS: longestMs / 1000, resets };
}

const shortSlips = time(3.5, 3.5);
assert.equal(shortSlips.resets, 0, "slips shorter than the grace never reset the together timer");
assert.ok(shortSlips.longestS > 29, `timer reached only ${shortSlips.longestS} s through short slips`);
assert.ok(shortSlips.amount > 0.9, `room changed only ${(shortSlips.amount * 100).toFixed(0)}% through short slips`);

const longSlips = time(3.5, 4.5);
assert.ok(longSlips.resets >= 3, `slips longer than the grace reset the timer only ${longSlips.resets} times`);
assert.ok(longSlips.longestS < 8, `timer ran ${longSlips.longestS} s across long slips`);

const brief = time(0.9, 10, 10);
assert.equal(brief.amount, 0, "under a second in step never starts changing the room");

console.log("sync ok", {
    inPhase: inPhase.share.toFixed(2),
    withinOffset: withinOffset.share.toFixed(2),
    tooFarApartLongest: tooFarApart.longestS,
    differentPaceLongest: differentPace.longestS,
});
