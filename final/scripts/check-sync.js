import assert from "node:assert/strict";
import { TICK_MS, together, trailLength } from "../public/sync.js";

const OFFSET = 0.8;
const SECONDS = 60;

function rng(seed) {
    return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32) - 0.5;
}

// A light level for someone breathing at bpm, starting lagS seconds late: 0 exhaled, 1 inhaled.
const level = (bpm, lagS, noise) => (t) => 0.5 + 0.5 * Math.sin((2 * Math.PI * bpm * (t - lagS)) / 60) + noise();

// Runs everyone on the shared tick clock for a minute, the way desktop.js does, and reports how
// often the room counted as together and the longest unbroken run in seconds.
function simulate(people, offset = OFFSET) {
    const rand = rng(3);
    const trails = people.map(() => []);
    let hits = 0;
    let run = 0;
    let longest = 0;
    const ticks = (SECONDS * 1000) / TICK_MS;
    for (let i = 0; i < ticks; i++) {
        const t = (i * TICK_MS) / 1000;
        people.forEach((person, k) => {
            trails[k].push(person(t, () => rand() * 0.06));
            if (trails[k].length > trailLength(offset)) trails[k].shift();
        });
        const inStep = together(trails, offset);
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

const tooFarApart = simulate([person(12), person(12, 1.6)]);
assert.ok(tooFarApart.longestS < 1, `breaths 1.6 s apart held together for ${tooFarApart.longestS} s`);

const opposite = simulate([person(12), person(12, 2.5)]);
assert.ok(opposite.longestS < 1, `opposite breaths held together for ${opposite.longestS} s`);

const differentPace = simulate([person(10), person(20)]);
assert.ok(differentPace.longestS < 1, `10 and 20 bpm held together for ${differentPace.longestS} s`);

const alone = simulate([person(12)]);
assert.equal(alone.share, 0, "one person is never together with nobody");

const oneStill = simulate([person(12), person(12, 0.2), still()]);
assert.ok(oneStill.share > 0.9, "a phone that is not breathing sits out instead of breaking the sync");

const noOffset = simulate([person(12), person(12, 0.6)], 0);
assert.ok(noOffset.longestS < 1, `with no offset allowed, 0.6 s apart held together for ${noOffset.longestS} s`);

console.log("sync ok", {
    inPhase: inPhase.share.toFixed(2),
    withinOffset: withinOffset.share.toFixed(2),
    tooFarApartLongest: tooFarApart.longestS,
    differentPaceLongest: differentPace.longestS,
});
