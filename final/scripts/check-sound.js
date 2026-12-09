import assert from "node:assert/strict";
import { SOUND_DEFAULTS, soundTargets } from "../public/sound.js";

const d = SOUND_DEFAULTS;
const at = (state, params = {}) => soundTargets(state, params);
const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-9, `${msg}: ${a} vs ${b}`);

// The filter opens with the breath and stays inside its limits.
near(at({ levels: [0] }).cutoff, d.soundCutoffMin, "fully exhaled sits at the low cutoff");
near(at({ levels: [1] }).cutoff, d.soundCutoffMax, "fully inhaled sits at the high cutoff");
const half = at({ levels: [0.5] }).cutoff;
near(half, Math.sqrt(d.soundCutoffMin * d.soundCutoffMax), "halfway is the geometric middle");
let last = 0;
for (let b = 0; b <= 1; b += 0.05) {
    const { cutoff } = at({ levels: [b] });
    assert.ok(cutoff >= last, `cutoff rises with breath at ${b.toFixed(2)}`);
    assert.ok(cutoff >= d.soundCutoffMin - 1e-9 && cutoff <= d.soundCutoffMax + 1e-9, "cutoff in range");
    last = cutoff;
}
near(at({ levels: [-3] }).cutoff, d.soundCutoffMin, "levels below 0 are cut off");
near(at({ levels: [7] }).cutoff, d.soundCutoffMax, "levels above 1 are cut off");

// The room's breath is the average of every phone's.
near(at({ levels: [0, 1] }).breath, 0.5, "two phones average");
near(at({ levels: [0, 1] }).cutoff, half, "two phones at 0 and 1 sound like one at 0.5");

// Swapped limits still give a working range.
near(at({ levels: [1] }, { soundCutoffMin: 3000, soundCutoffMax: 300 }).cutoff, 3000, "swapped limits");

// The binaural beat slows and grows as the room comes into step.
near(at({ levels: [0.5], sync: 0 }).beatHz, d.soundBeatRest, "apart beats at rest rate");
near(at({ levels: [0.5], sync: 1 }).beatHz, d.soundBeatSynced, "in step beats at synced rate");
last = Infinity;
let lastGain = -Infinity;
for (let s = 0; s <= 1; s += 0.1) {
    const t = at({ levels: [0.5], sync: s });
    assert.ok(t.beatHz <= last, `beat slows as sync rises at ${s.toFixed(1)}`);
    assert.ok(t.binauralGain >= lastGain, `binaural grows as sync rises at ${s.toFixed(1)}`);
    assert.ok(t.beatHz >= 0.5 && t.beatHz <= 4, "default beat stays in the delta range");
    last = t.beatHz;
    lastGain = t.binauralGain;
}

// The carrier climbs a step per smoke ring as it stages in: 80, 130, 180, 230 Hz with the
// defaults, sliding in between, and back down as the rings clear.
const carrierAt = (stages) => at({ levels: [0.5], stages }).carrier;
near(carrierAt([]), 80, "bare room");
near(carrierAt([0, 0, 0]), 80, "no ring in");
near(carrierAt([1, 0, 0]), 130, "inner ring in");
near(carrierAt([1, 1, 0]), 180, "middle ring in");
near(carrierAt([1, 1, 1]), 230, "outer ring in");
near(carrierAt([1, 0.5, 0]), 155, "halfway through the middle ring");
near(carrierAt([2, -1, 9]), 180, "ring progress is cut to 0..1");
near(at({ levels: [0.5], stages: [1, 1, 1] }, { soundCarrierRest: 100, soundCarrierStep: 20 }).carrier, 160, "carrier settings");

// Resonance follows whether the room counts as together.
near(at({ levels: [0.5], held: false }).q, d.soundQRest, "q at rest");
near(at({ levels: [0.5], held: true }).q, d.soundQHeld, "q while held");

// No phones: a quiet idle drone, exhaled.
const idle = at({ levels: [] });
const live = at({ levels: [0.5] });
near(idle.masterGain, live.masterGain * d.soundIdle, "no phones drops to the idle share");
near(idle.cutoff, d.soundCutoffMin, "no phones sits exhaled");
near(at({ levels: [] }, { soundIdle: 0 }).masterGain, 0, "idle 0 is silence");
near(live.masterGain, 10 ** (d.soundVolume / 20), "volume is in dB");

console.log("sound: ok");
