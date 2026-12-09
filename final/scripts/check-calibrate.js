import assert from "node:assert/strict";
import { createDetector } from "../public/breath.js";
import { PARAMS } from "../public/params.js";
import { SAMPLE_S, judgeSample } from "../public/calibrate.js";

const params = Object.fromEntries(PARAMS.map((d) => [d.key, d.value]));
const G = 9.81;
const HZ = 60;
const SETTLE_S = 15; // the calibration room waits out the detector's warm-up first

function rng(seed) {
    return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32) - 0.5;
}

// A person on the shipped settings, phone flat on the chest, screen facing in. They breathe
// normally while it settles, then follow the sample breath's prompts: in for SAMPLE_S.in, out for
// SAMPLE_S.out. upsideDown flips the phone, so the signal runs backwards. lagS: how late they are.
// phaseS shifts their natural breathing, to press the button at a different point in a breath.
// slow: they breathe in steadily across the whole prompt instead of filling up and holding.
function sampleBreath({ upsideDown = false, tiltDeg = 0.8, lagS = 0.4, noise = 0.03, seed = 5, phaseS = 0, slow = false, settleS = SETTLE_S }) {
    const detector = createDetector();
    const rand = rng(seed);
    const values = [];
    const total = settleS + SAMPLE_S.in + SAMPLE_S.out;
    let x = 0; // breath, -1 out to 1 in
    for (let i = 0; i < total * HZ; i++) {
        const s = i / HZ;
        const k = s - settleS - lagS;
        const target = s < settleS ? Math.sin((2 * Math.PI * 6 * (s + phaseS)) / 60) : k < 0 ? -1 : k < SAMPLE_S.in ? 1 : -1;
        if (slow && s >= settleS && k >= 0) x = k < SAMPLE_S.in ? Math.min(x + 2 / SAMPLE_S.in / HZ, 1) : Math.max(x - 2 / SAMPLE_S.out / HZ, -1);
        else x += (target - x) * (1 - Math.exp(-1 / HZ / 1.2)); // a breath takes a moment to fill
        const angle = (tiltDeg * x * Math.PI) / 180;
        const z = (upsideDown ? 1 : -1) * G * Math.sin(angle); // screen facing in
        const reading = detector.push([s * 1000, rand() * noise, -G * Math.cos(angle) + rand() * noise, z + rand() * noise], params);
        if (s >= settleS) values.push([s - settleS, reading.value]);
    }
    return judgeSample(values);
}

const right = sampleBreath({});
assert.ok(right !== null && right > 0, `a phone held as asked reads forwards (${right})`);

const flipped = sampleBreath({ upsideDown: true });
assert.ok(flipped !== null && flipped < 0, `an upside-down phone reads backwards (${flipped})`);

const late = sampleBreath({ lagS: 1.2 });
assert.ok(late !== null && late > 0, `a person a second late still reads forwards (${late})`);

// Pressing the button anywhere in a breath reads the same way: every half second of a 10 s breath,
// for someone a beat late and for someone who switches the instant the prompt does.
for (let phaseS = 0; phaseS < 10; phaseS += 0.5) {
    for (const lagS of [0, 0.4, 1.2]) {
        const at = `${phaseS} s into a breath, ${lagS} s late`;
        assert.ok(sampleBreath({ phaseS, lagS }) > 0, `forwards when the sample starts ${at}`);
        assert.ok(sampleBreath({ phaseS, lagS, upsideDown: true }) < 0, `backwards when the sample starts ${at}`);
        assert.ok(sampleBreath({ phaseS, lagS, slow: true }) > 0, `a slow breath reads forwards when it starts ${at}`);
    }
}
// Right after the warm-up, as soon as the screen offers the sample breath.
for (let phaseS = 0; phaseS < 10; phaseS += 1) {
    assert.ok(sampleBreath({ phaseS, lagS: 0, settleS: 9 }) > 0, `forwards straight after warm-up, ${phaseS} s into a breath`);
}

assert.ok(sampleBreath({ slow: true }) > 0, "a slow, steady breath reads forwards");
assert.ok(sampleBreath({ slow: true, upsideDown: true }) < 0, "a slow, steady breath upside down reads backwards");
assert.ok(sampleBreath({ slow: true, phaseS: -2.5 }) > 0, "a slow breath begun at the top of a breath reads forwards");

const still = sampleBreath({ tiltDeg: 0 });
assert.equal(still, null, "a phone that does not move is not judged");

// Straight from synthetic values: the windows and the agreement rule.
const line = (f) => Array.from({ length: (SAMPLE_S.in + SAMPLE_S.out) * 20 }, (_, i) => [i / 20, f(i / 20)]);
const tent = (s) => (s < SAMPLE_S.in ? -0.6 + (1.2 * s) / SAMPLE_S.in : 0.6 - (1.2 * (s - SAMPLE_S.in)) / SAMPLE_S.out);
assert.ok(judgeSample(line(tent)) > 0, "rise then fall is forwards");
assert.ok(judgeSample(line((s) => -tent(s))) < 0, "fall then rise is backwards");
assert.equal(judgeSample(line((s) => Math.sin(s * 7) * 0.5)), null, "fast wobble is not the prompted breath");
assert.equal(judgeSample(line((s) => s / 10)), null, "a slow drift is not a breath");
assert.equal(judgeSample(line(() => 0.1)), null, "flat is not a breath");
assert.equal(judgeSample([]), null, "nothing recorded is not a breath");

console.log("calibrate ok", { right: right.toFixed(2), flipped: flipped.toFixed(2), late: late.toFixed(2) });
