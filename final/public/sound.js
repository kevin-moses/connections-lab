// What the room should sound like right now, from what the room knows. Pure: no Tone.js and no
// DOM, so scripts/check-sound.js can run it in Node. audio.js plays what this returns.
//
// Two layers, both heard through headphones:
// - A pad through a low-pass filter. The filter opens as the room breathes in and closes as it
//   breathes out, following the average of every phone's light.
// - A binaural beat: one sine in the left ear, one slightly higher in the right, heard as a slow
//   pulse at the difference. As the room breathes together the pulse slows into the delta range
//   and gets louder, and the carrier, the left ear's tone, climbs a step with each smoke ring
//   that stages in: 80 Hz bare, 130 with the inner ring, 180 with the middle, 230 with the outer.
//   It slides back down as the rings clear.

// Defaults for the Sound rows of the Tune panel (params.js).
export const SOUND_DEFAULTS = {
    soundVolume: -18, // dB, the whole mix
    soundIdle: 0.3, // share of the volume left playing while no phone is connected
    soundCarrierRest: 80, // Hz, the left ear's tone with no ring in; the right ear's sits beat Hz above it
    soundCarrierStep: 50, // Hz the carrier climbs as each smoke ring fades fully in
    soundCutoffMin: 200, // Hz, the filter fully exhaled
    soundCutoffMax: 2000, // Hz, the filter fully inhaled
    soundQRest: 1, // filter resonance while the room is apart
    soundQHeld: 4, // filter resonance while the room counts as breathing together
    soundBeatRest: 4, // Hz, the binaural beat while the room is apart
    soundBeatSynced: 1, // Hz, the binaural beat once the room is fully in step
    soundBinauralRest: 0.15, // binaural layer's level while the room is apart
    soundBinauralSynced: 0.5, // binaural layer's level once the room is fully in step
};

const clamp01 = (v) => Math.max(Math.min(Number(v) || 0, 1), 0);
const lerp = (a, b, t) => a + (b - a) * t;
const dbToGain = (db) => 10 ** (db / 20);

// levels: each phone's light, 0 exhaled to 1 inhaled (room:lights). sync: 0..1, how far the room
// has changed from breathing together (room:sync). held: whether it counts as together right now
// (room:held). stages: how far the inner, middle and outer rings have faded in, each 0..1
// (room:stages). Returns the targets audio.js glides toward.
export function soundTargets({ levels = [], sync = 0, held = false, stages = [] }, params) {
    const p = { ...SOUND_DEFAULTS, ...params };
    const phones = levels.length;
    const breath = phones ? levels.reduce((sum, v) => sum + clamp01(v), 0) / phones : 0;
    const s = clamp01(sync);
    const low = Math.max(Math.min(p.soundCutoffMin, p.soundCutoffMax), 20);
    const high = Math.max(p.soundCutoffMin, p.soundCutoffMax, low);
    const rings = stages.slice(0, 3).reduce((sum, v) => sum + clamp01(v), 0);
    return {
        breath,
        rings,
        // Each ring adds its step as it fades in, so the carrier slides rather than jumps.
        carrier: Math.max(p.soundCarrierRest + p.soundCarrierStep * rings, 20),
        // Exponential, so each part of a breath moves the cutoff by the same musical interval.
        cutoff: low * (high / low) ** breath,
        q: held ? p.soundQHeld : p.soundQRest,
        beatHz: Math.max(lerp(p.soundBeatRest, p.soundBeatSynced, s), 0),
        binauralGain: clamp01(lerp(p.soundBinauralRest, p.soundBinauralSynced, s)),
        masterGain: dbToGain(p.soundVolume) * (phones ? 1 : clamp01(p.soundIdle)),
    };
}
