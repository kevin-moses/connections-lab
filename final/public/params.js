import { SOUND_DEFAULTS as SD } from "./sound.js"; // relative, so check-detector.js can load this in Node

// Every tweakable knob lives in this table. The settings panel is generated from it,
// so adding a row here is all it takes to expose a new slider.
export const PARAMS = [
    { group: "Signal", key: "axis", label: "Axis", kind: "select", options: ["auto", "x", "y", "z"], value: "z",
        hint: "Phone axis to read. Auto picks the one moving most." },
    { group: "Signal", key: "invert", label: "Invert", kind: "toggle", value: true,
        hint: "On for a phone held screen facing in, as people are asked to. Each phone's calibration flips its own reading on top of this if it reads backwards." },
    { group: "Signal", key: "smoothing", label: "Smoothing", kind: "range", min: 0.05, max: 2, step: 0.05, value: 0.6, unit: "s",
        hint: "Low-pass time constant. Higher is calmer but laggier." },
    { group: "Signal", key: "baseline", label: "Drift removal", kind: "range", min: 2, max: 30, step: 0.5, value: 8, unit: "s",
        hint: "How fast slow posture drift is subtracted." },
    { group: "Signal", key: "envelope", label: "Amplitude window", kind: "range", min: 3, max: 30, step: 1, value: 9, unit: "s",
        hint: "How long the auto-scaling remembers breath size." },
    { group: "Signal", key: "gain", label: "Gain", kind: "range", min: 0.2, max: 4, step: 0.05, value: 1.4 },
    { group: "Signal", key: "noiseFloor", label: "Noise floor", kind: "range", min: 0.001, max: 0.2, step: 0.001, value: 0.073, unit: "m/s²",
        hint: "Signals smaller than this are not scaled up." },

    { group: "Phases", key: "threshold", label: "Slope threshold", kind: "range", min: 0.01, max: 1.5, step: 0.01, value: 0.14,
        hint: "How steep the signal must move to count as inhale or exhale." },
    { group: "Phases", key: "minPhase", label: "Min phase length", kind: "range", min: 0.2, max: 4, step: 0.1, value: 2.7, unit: "s",
        hint: "Ignore reversals faster than this." },
    { group: "Phases", key: "holdTime", label: "Hold after", kind: "range", min: 0.2, max: 5, step: 0.1, value: 1.2, unit: "s",
        hint: "Flat this long becomes a hold." },
    { group: "Phases", key: "motionLimit", label: "Motion reject", kind: "range", min: 0.2, max: 5, step: 0.1, value: 1.5, unit: "m/s²",
        hint: "Bigger jolts pause detection." },
    { group: "Phases", key: "warmup", label: "Warm-up", kind: "range", min: 0, max: 10, step: 0.5, value: 8.5, unit: "s" },

    { group: "Display", key: "lightEase", label: "Light easing", kind: "range", min: 0.01, max: 1, step: 0.01, value: 0.12,
        hint: "How quickly each light follows its phone's breath. Lower is smoother." },

    // Sync: when the room counts as breathing together (sync.js). The readout's apart and match lines
    // show the live values these limits are held against. Defaults are sync.js's SYNC_DEFAULTS.
    { group: "Sync", key: "syncOffset", label: "Sync offset", kind: "range", min: 0, max: 4, step: 0.1, value: 1.9, unit: "s",
        hint: "How far apart in time two people's breaths can be and still count as together." },
    { group: "Sync", key: "syncMatch", label: "Match tolerance", kind: "range", min: 0.05, max: 0.8, step: 0.01, value: 0.3,
        hint: "How different two breaths' shapes may be, after sliding by up to the offset. Higher is easier. Readout: match." },
    { group: "Sync", key: "syncApart", label: "Max apart", kind: "range", min: 0.1, max: 1, step: 0.01, value: 0.52,
        hint: "How far apart two breaths may be with no sliding, so one breathing in while the other breathes out never counts. About 0.5 is a third of a breath; 0.64 is half. Readout: apart." },
    { group: "Sync", key: "syncWindow", label: "Compare window", kind: "range", min: 2, max: 15, step: 0.5, value: 6, unit: "s",
        hint: "How many seconds of each breath are compared. Longer is steadier but slower to notice." },
    { group: "Sync", key: "syncSwing", label: "Min swing", kind: "range", min: 0, max: 0.6, step: 0.01, value: 0.15,
        hint: "A light that moves less than this over the window is not breathing, and sits out." },
    { group: "Sync", key: "syncAfter", label: "Start after", kind: "range", min: 0, max: 10, step: 0.5, value: 1, unit: "s",
        hint: "How long breaths stay together before the room counts it: the warm color and the smoke stages start then." },
    { group: "Sync", key: "syncGrace", label: "Slip grace", kind: "range", min: 0, max: 15, step: 0.5, value: 4, unit: "s",
        hint: "How long a slip may last without breaking the sync." },
    { group: "Sync", key: "syncRise", label: "Warm up", kind: "range", min: 1, max: 30, step: 1, value: 6, unit: "s",
        hint: "How long the room takes to turn fully amber once together." },
    { group: "Sync", key: "syncFall", label: "Cool down", kind: "range", min: 1, max: 30, step: 1, value: 8, unit: "s",
        hint: "How long the room takes to settle back once apart." },

    // Sound: what the headphones hear (sound.js maps the room to it, audio.js plays it). Changes are
    // heard within a tenth of a second.
    { group: "Sound", key: "soundVolume", label: "Volume", kind: "range", min: -40, max: 0, step: 1, value: SD.soundVolume, unit: "dB",
        hint: "The whole mix. A limiter keeps the loudest peaks under -3 dB." },
    { group: "Sound", key: "soundIdle", label: "Idle level", kind: "range", min: 0, max: 1, step: 0.05, value: SD.soundIdle,
        hint: "Share of the volume left playing while no phone is connected. 0 is silence." },
    { group: "Sound", key: "soundPad", label: "Pad", kind: "select", options: ["saws", "noise", "both"], value: "saws",
        hint: "What the low-pass filter shapes: detuned saws an octave under the carrier, pink noise, or both." },
    { group: "Sound", key: "soundCutoffMin", label: "Cutoff exhaled", kind: "range", min: 40, max: 2000, step: 10, value: SD.soundCutoffMin, unit: "Hz",
        hint: "Where the low-pass filter closes at the bottom of the room's breath." },
    { group: "Sound", key: "soundCutoffMax", label: "Cutoff inhaled", kind: "range", min: 200, max: 8000, step: 50, value: SD.soundCutoffMax, unit: "Hz",
        hint: "Where the low-pass filter opens at the top of the room's breath." },
    { group: "Sound", key: "soundQRest", label: "Resonance apart", kind: "range", min: 0.5, max: 12, step: 0.1, value: SD.soundQRest,
        hint: "The filter's ring while the room is apart." },
    { group: "Sound", key: "soundQHeld", label: "Resonance together", kind: "range", min: 0.5, max: 12, step: 0.1, value: SD.soundQHeld,
        hint: "The filter's ring while the room counts as breathing together." },
    { group: "Sound", key: "soundCarrierRest", label: "Carrier bare", kind: "range", min: 40, max: 400, step: 1, value: SD.soundCarrierRest, unit: "Hz",
        hint: "The left ear's tone before any smoke ring stages in. The right ear's sits the beat above it, and the pad an octave below." },
    { group: "Sound", key: "soundCarrierStep", label: "Carrier per ring", kind: "range", min: 0, max: 150, step: 1, value: SD.soundCarrierStep, unit: "Hz",
        hint: "How far the carrier climbs as each smoke ring fades in: inner, middle, outer. It slides back as they clear." },
    { group: "Sound", key: "soundBeatRest", label: "Beat apart", kind: "range", min: 0.5, max: 12, step: 0.1, value: SD.soundBeatRest, unit: "Hz",
        hint: "Binaural beat while the room is apart. Delta is 0.5 to 4 Hz." },
    { group: "Sound", key: "soundBeatSynced", label: "Beat together", kind: "range", min: 0.5, max: 12, step: 0.1, value: SD.soundBeatSynced, unit: "Hz",
        hint: "Binaural beat once the room is fully in step. It glides there as the room changes." },
    { group: "Sound", key: "soundBinauralRest", label: "Binaural apart", kind: "range", min: 0, max: 1, step: 0.01, value: SD.soundBinauralRest,
        hint: "The binaural layer's level while the room is apart." },
    { group: "Sound", key: "soundBinauralSynced", label: "Binaural together", kind: "range", min: 0, max: 1, step: 0.01, value: SD.soundBinauralSynced,
        hint: "The binaural layer's level once the room is fully in step." },
];

const STORAGE_KEY = "breath.params.v1";
const defaults = () => Object.fromEntries(PARAMS.map((d) => [d.key, d.value]));

export function loadParams() {
    try {
        return { ...defaults(), ...JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}") };
    } catch {
        return defaults();
    }
}

export function saveParams(params) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(params));
}

export function resetParams(params) {
    Object.assign(params, defaults());
    saveParams(params);
}

const CONTROLS = {
    range: (def, params, onInput) => {
        const input = el("input", { type: "range", min: def.min, max: def.max, step: def.step, value: params[def.key] });
        const out = el("output");
        const show = () => { out.textContent = `${params[def.key]}${def.unit ? " " + def.unit : ""}`; };
        input.addEventListener("input", () => { params[def.key] = Number(input.value); show(); onInput(); });
        show();
        return [input, out];
    },
    select: (def, params, onInput) => {
        const select = el("select");
        for (const option of def.options) select.append(el("option", { value: option, textContent: option }));
        select.value = params[def.key];
        select.addEventListener("change", () => { params[def.key] = select.value; onInput(); });
        return [select];
    },
    toggle: (def, params, onInput) => {
        const box = el("input", { type: "checkbox", checked: params[def.key] });
        box.addEventListener("change", () => { params[def.key] = box.checked; onInput(); });
        return [box];
    },
};

// groups: only these groups' rows, as the lab does for Sound. Every group by default.
export function renderControls(container, params, onChange, { groups } = {}) {
    container.replaceChildren();
    const onInput = () => { saveParams(params); onChange?.(); };
    let group = null;
    for (const def of PARAMS) {
        if (groups && !groups.includes(def.group)) continue;
        if (def.group !== group) {
            group = def.group;
            container.append(el("h3", { textContent: group }));
        }
        const row = el("label", { className: `row ${def.kind}`, title: def.hint ?? "" });
        row.append(el("span", { textContent: def.label }), ...CONTROLS[def.kind](def, params, onInput));
        container.append(row);
    }
}

function el(tag, props = {}) {
    return Object.assign(document.createElement(tag), props);
}
