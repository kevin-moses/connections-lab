// The room's look, shared by the room (room.js) and the lab (lab.js): every setting with its
// default, where each light is, its color, and the shader. The room's own values are in look.js.
// A classic script, so the room still runs when opened straight from disk.
window.Breathe = (() => {
    const MAX_LIGHTS = 15;
    const TAU = Math.PI * 2;
    const OVAL = [0.12, 0.18];

    const ORBITS = ["3d ellipse", "shared ellipse", "nested rings", "comets", "spirograph", "weave"];
    const COLOR_MODES = ["mono", "hue spread", "palette", "breath", "cycle"];
    const CYCLE_KEYS = ["cycle1", "cycle2", "cycle3", "cycle4", "cycle5"];
    const SMOKE_CYCLE_KEYS = ["smokeCycle1", "smokeCycle2", "smokeCycle3", "smokeCycle4", "smokeCycle5"];
    const INNER_CYCLE_KEYS = ["innerCycle1", "innerCycle2", "innerCycle3", "innerCycle4", "innerCycle5"];
    const MIDDLE_CYCLE_KEYS = ["middleCycle1", "middleCycle2", "middleCycle3", "middleCycle4", "middleCycle5"];
    const SMOKE_MODES = ["custom", "light colors", "room tint", "rainbow", "cycle"];
    // Five-color cycles: the lights have one, the oval's smoke its own. Each names its settings.
    const CYCLES = {
        light: { keys: CYCLE_KEYS, seconds: "cycleSeconds", hold: "cycleHold", offset: "cycleOffset", on: (p) => p.colorMode === "cycle" },
        smoke: { keys: SMOKE_CYCLE_KEYS, seconds: "smokeCycleSeconds", hold: "smokeCycleHold", offset: null, on: (p) => p.smokeColorMode === "cycle" },
        middle: { keys: MIDDLE_CYCLE_KEYS, seconds: "middleCycleSeconds", hold: "middleCycleHold", offset: null, on: (p) => p.middle > 0 },
        inner: { keys: INNER_CYCLE_KEYS, seconds: "innerCycleSeconds", hold: "innerCycleHold", offset: null, on: (p) => p.inner > 0 },
    };
    const PALETTES = {
        aurora: ["#3cf2c4", "#5b8cff", "#b46bff", "#2fd47a", "#4fd8ff"],
        ember: ["#ff6a2b", "#ffb347", "#ff3d3d", "#ffd27a", "#ff8c5a"],
        ocean: ["#2fa8ff", "#4ff0e0", "#2a5cff", "#8fd3ff", "#00c2a8"],
        candy: ["#ff5fa2", "#7a8cff", "#ffd15f", "#5ff2c8", "#c17aff"],
        sunset: ["#ff7b54", "#ffb26b", "#ffd56b", "#d65db1", "#9d65c9"],
        moonlight: ["#dfe8ff", "#a8c0ff", "#ffffff", "#8fa8d8", "#c9d6ff"],
        forest: ["#9be564", "#d7f75b", "#3fbf7f", "#f0ff9e", "#5fd39b"],
    };
    const isOrbit = (...modes) => (p) => modes.includes(p.orbit);

    // ---------------------------------------------------------------------------------------------
    // Settings. Each row becomes a control in the lab and the room's Tune panel. `when` hides rows that
    // the current mode ignores; labOnly rows only mean something in the lab, so the room leaves them out.
    // The defaults reproduce the room as first shipped; look.js holds what the room shows now.
    // ---------------------------------------------------------------------------------------------
    const PARAMS = [
        { group: "People (simulated)", labOnly: true, key: "count", label: "Lights", kind: "range", min: 1, max: MAX_LIGHTS, step: 1, value: 4 },
        { group: "People (simulated)", labOnly: true, key: "bpm", label: "Breaths/min", kind: "range", min: 3, max: 20, step: 0.5, value: 6 },
        { group: "People (simulated)", labOnly: true, key: "bpmSpread", label: "Pace spread", kind: "range", min: 0, max: 1, step: 0.05, value: 0.3,
            hint: "How different each person's pace is." },
        { group: "People (simulated)", labOnly: true, key: "phaseSpread", label: "Out of step", kind: "range", min: 0, max: 1, step: 0.05, value: 1,
            hint: "0 puts everyone's breath in step." },
        { group: "People (simulated)", labOnly: true, key: "warmth", label: "Room sync", kind: "range", min: 0, max: 1, step: 0.01, value: 0,
            hint: "Stands in for the sync amount: cool blue at 0, warm amber at 1." },

        { group: "Orbit", key: "orbit", label: "Path", kind: "select", options: ORBITS, value: "shared ellipse" },
        { group: "Orbit", key: "speed", label: "Speed", kind: "range", min: 0, max: 1.5, step: 0.01, value: 0.314, unit: "rad/s" },
        { group: "Orbit", key: "speedSpread", label: "Speed spread", kind: "range", min: 0, max: 1, step: 0.05, value: 0 },
        { group: "Orbit", key: "rateSpeed", label: "Breath sets speed", kind: "range", min: 0, max: 1, step: 0.05, value: 1,
            hint: "How much each person's breathing rate sets their light's orbit speed. At 1, speed is in proportion to breaths per minute; at 0, every light keeps Speed." },
        { group: "Orbit", key: "rateRef", label: "Speed's pace", kind: "range", min: 2, max: 20, step: 0.5, value: 12, unit: "bpm",
            hint: "The breathing rate that orbits at exactly Speed. Slower breathing orbits slower, faster breathing faster." },
        { group: "Orbit", key: "radiusX", label: "Width", kind: "range", min: 0.15, max: 0.8, step: 0.01, value: 0.32,
            hint: "Comets: closest approach to the oval." },
        { group: "Orbit", key: "radiusY", label: "Height", kind: "range", min: 0.15, max: 0.8, step: 0.01, value: 0.4 },
        { group: "Orbit", key: "radiusSpread", label: "Radius spread", kind: "range", min: 0, max: 1, step: 0.05, value: 0,
            hint: "Nested rings: gap between rings. Others: random size per light." },
        { group: "Orbit", key: "ecc", label: "Eccentricity", kind: "range", min: 0, max: 0.95, step: 0.01, value: 0.75,
            when: isOrbit("comets"), hint: "0 is a circle; near 1 is almost parabolic: a fast swing past the oval, a slow drift far out." },
        { group: "Orbit", key: "lobes", label: "Lobes", kind: "range", min: 1, max: 8, step: 1, value: 3,
            when: isOrbit("spirograph", "weave") },
        { group: "Orbit", key: "lobeSize", label: "Lobe size", kind: "range", min: 0, max: 1, step: 0.01, value: 0.35,
            when: isOrbit("spirograph") },
        { group: "Orbit", key: "ringAngle", label: "Ring angle", kind: "range", min: -90, max: 90, step: 1, value: -12, unit: "°",
            when: isOrbit("3d ellipse"), hint: "How far the rings are turned from flat." },
        { group: "Orbit", key: "ringSpread", label: "Ring fan", kind: "range", min: 0, max: 180, step: 1, value: 90, unit: "°",
            when: isOrbit("3d ellipse"), hint: "How far apart the lights' rings are turned from each other. 0 stacks them all on one ring." },
        { group: "Orbit", key: "tilt", label: "Tilt", kind: "range", min: 0, max: 89, step: 1, value: 0, unit: "°",
            hint: "Tips each orbit back into depth, each about a different axis. Lights crossing the oval pass behind it." },
        { group: "Orbit", key: "perspective", label: "Perspective", kind: "range", min: 0, max: 1, step: 0.05, value: 0.5,
            hint: "Near lights grow, far ones shrink." },
        { group: "Orbit", key: "behindDim", label: "Behind dim", kind: "range", min: 0, max: 1, step: 0.05, value: 0.4 },
        { group: "Orbit", key: "wobble", label: "Wander", kind: "range", min: 0, max: 0.4, step: 0.01, value: 0 },
        { group: "Orbit", key: "breathRadius", label: "Breath push", kind: "range", min: 0, max: 0.6, step: 0.01, value: 0,
            hint: "Inhale pushes a light outward, exhale draws it in." },
        { group: "Orbit", key: "frontPass", label: "Pass in front", kind: "toggle", value: false,
            hint: "Lights on the near half of their orbit cross in front of the oval instead of behind it." },
        { group: "Orbit", key: "alternate", label: "Counter-rotate", kind: "toggle", value: false, hint: "Every other light goes the other way." },
        { group: "Orbit", key: "paths", labOnly: true, label: "Show paths", kind: "toggle", value: false },

        { group: "Color", key: "colorMode", label: "Mode", kind: "select", options: COLOR_MODES, value: "mono" },
        { group: "Color", key: "color", label: "Color", kind: "color", value: "#8cadf2", when: (p) => p.colorMode === "mono" },
        { group: "Color", key: "palette", label: "Palette", kind: "select", options: Object.keys(PALETTES), value: "aurora",
            when: (p) => p.colorMode === "palette" },
        { group: "Color", key: "hue", label: "Hue", kind: "range", min: 0, max: 360, step: 1, value: 200, unit: "°",
            when: (p) => p.colorMode === "hue spread" },
        { group: "Color", key: "hueSpread", label: "Hue spread", kind: "range", min: 0, max: 360, step: 1, value: 120, unit: "°",
            when: (p) => p.colorMode === "hue spread" },
        { group: "Color", key: "saturation", label: "Saturation", kind: "range", min: 0, max: 1, step: 0.01, value: 0.7,
            when: (p) => p.colorMode === "hue spread" },
        { group: "Color", key: "exhaleColor", label: "Exhale", kind: "color", value: "#3d6bff", when: (p) => p.colorMode === "breath" },
        { group: "Color", key: "inhaleColor", label: "Inhale", kind: "color", value: "#ffae5c", when: (p) => p.colorMode === "breath" },
        { group: "Color", key: "cycleWheel", label: "Cycle", kind: "wheel", cycle: "light", when: (p) => p.colorMode === "cycle",
            hint: "The five colors in order around the wheel. The dot shows where the first light is now." },
        ...["#ffedff", "#ff4f9a", "#8a3cff", "#2f5bff", "#3fe0c8"].map((value, k) => (
            { group: "Color", key: CYCLE_KEYS[k], label: `Color ${k + 1}`, kind: "color", value, when: (p) => p.colorMode === "cycle" })),
        { group: "Color", key: "cycleSeconds", label: "Per color", kind: "range", min: 2, max: 90, step: 1, value: 20, unit: "s",
            when: (p) => p.colorMode === "cycle", hint: "How long each step of the cycle takes, hold and blend together." },
        { group: "Color", key: "cycleHold", label: "Hold", kind: "range", min: 0, max: 0.95, step: 0.01, value: 0.25,
            when: (p) => p.colorMode === "cycle", hint: "Share of each step that rests on its color before blending into the next." },
        { group: "Color", key: "cycleOffset", label: "Light offset", kind: "range", min: 0, max: 1, step: 0.01, value: 0,
            when: (p) => p.colorMode === "cycle", hint: "0 moves every light through the cycle together. 1 spreads them evenly around it." },
        { group: "Color", key: "hueDrift", label: "Hue drift", kind: "range", min: 0, max: 60, step: 1, value: 0, unit: "°/s" },
        { group: "Color", key: "syncWarm", label: "Sync warms", kind: "range", min: 0, max: 1, step: 0.05, value: 1,
            hint: "How far Room sync pulls every light toward amber." },

        { group: "Size & glow", key: "lamp", label: "Brightness", kind: "range", min: 0, max: 3, step: 0.01, value: 0.96 },
        { group: "Size & glow", key: "dim", label: "Exhaled", kind: "range", min: 0, max: 1.5, step: 0.01, value: 0.2,
            hint: "Strength at the bottom of a breath." },
        { group: "Size & glow", key: "bright", label: "Inhaled", kind: "range", min: 0, max: 3, step: 0.01, value: 1.3,
            hint: "Strength at the top of a breath." },
        { group: "Size & glow", key: "core", label: "Core size", kind: "range", min: 0.001, max: 0.08, step: 0.001, value: 0.003 },
        { group: "Size & glow", key: "breathSize", label: "Breath swell", kind: "range", min: 0, max: 4, step: 0.05, value: 0,
            hint: "The core grows on the inhale." },
        { group: "Size & glow", key: "sizeSpread", label: "Size spread", kind: "range", min: 0, max: 1, step: 0.05, value: 0 },
        { group: "Size & glow", key: "falloff", label: "Falloff", kind: "range", min: 0, max: 6, step: 0.05, value: 1.5,
            hint: "Higher keeps the glow tight around each light." },
        { group: "Size & glow", key: "halo", label: "Halo", kind: "range", min: 0, max: 1.5, step: 0.01, value: 0 },
        { group: "Size & glow", key: "haloSize", label: "Halo size", kind: "range", min: 0.02, max: 0.5, step: 0.01, value: 0.12,
            when: (p) => p.halo > 0 },
        { group: "Size & glow", key: "flicker", label: "Flicker", kind: "range", min: 0, max: 1, step: 0.01, value: 0 },
        { group: "Size & glow", key: "airGlow", label: "Air glow", kind: "range", min: 0, max: 0.5, step: 0.01, value: 0.12,
            hint: "How much the air itself scatters light." },
        { group: "Size & glow", key: "exposure", label: "Exposure", kind: "range", min: 0.2, max: 3, step: 0.05, value: 1 },

        { group: "Outer smoke", key: "smoke", label: "Amount", kind: "range", min: 0, max: 2, step: 0.01, value: 0,
            hint: "0 turns the oval's smoke off." },
        { group: "Outer smoke", key: "smokeColorMode", label: "Color from", kind: "select", options: SMOKE_MODES, value: "custom" },
        { group: "Outer smoke", key: "smokeColor", label: "Color", kind: "color", value: "#9b6bff", when: (p) => p.smokeColorMode === "custom" },
        { group: "Outer smoke", key: "smokeCycleWheel", label: "Cycle", kind: "wheel", cycle: "smoke", when: (p) => p.smokeColorMode === "cycle",
            hint: "The five smoke colors in order around the wheel. The dot shows where the smoke is now." },
        ...["#ff0000", "#ff2fa0", "#7a2cff", "#2242ff", "#ff6a1a"].map((value, k) => (
            { group: "Outer smoke", key: SMOKE_CYCLE_KEYS[k], label: `Color ${k + 1}`, kind: "color", value, when: (p) => p.smokeColorMode === "cycle" })),
        { group: "Outer smoke", key: "smokeCycleSeconds", label: "Per color", kind: "range", min: 2, max: 90, step: 1, value: 20, unit: "s",
            when: (p) => p.smokeColorMode === "cycle", hint: "How long each step of the smoke's cycle takes, hold and blend together." },
        { group: "Outer smoke", key: "smokeCycleHold", label: "Hold", kind: "range", min: 0, max: 0.95, step: 0.01, value: 0.25,
            when: (p) => p.smokeColorMode === "cycle", hint: "Share of each step that rests on its color before blending into the next." },
        { group: "Outer smoke", key: "rainbowSpeed", label: "Hue cycle", kind: "range", min: 0, max: 0.5, step: 0.01, value: 0.08,
            when: (p) => p.smokeColorMode === "rainbow" },
        { group: "Outer smoke", key: "smokeOffset", label: "Offset", kind: "range", min: 0, max: 0.5, step: 0.01, value: 0,
            hint: "How far out from the black oval's surface this smoke sits. The middle and inner smokes fill the gap." },
        { group: "Outer smoke", key: "smokeDir", label: "Halo ↔ plume", kind: "range", min: 0, max: 1, step: 0.01, value: 1,
            hint: "0 streams out on all sides, 1 rises like incense." },
        { group: "Outer smoke", key: "reach", label: "Reach", kind: "range", min: 0.02, max: 0.6, step: 0.01, value: 0.18 },
        { group: "Outer smoke", key: "rise", label: "Flow speed", kind: "range", min: 0, max: 1, step: 0.01, value: 0.25 },
        { group: "Outer smoke", key: "turbulence", label: "Turbulence", kind: "range", min: 0, max: 4, step: 0.05, value: 1.4 },
        { group: "Outer smoke", key: "smokeScale", label: "Grain", kind: "range", min: 1, max: 12, step: 0.1, value: 4,
            hint: "Small wisps at high values, broad billows at low." },
        { group: "Outer smoke", key: "wisp", label: "Wispiness", kind: "range", min: 0, max: 0.8, step: 0.01, value: 0.35,
            hint: "Higher leaves only the densest threads." },
        { group: "Outer smoke", key: "smokeGlow", label: "Own glow", kind: "range", min: 0, max: 3, step: 0.01, value: 0.6 },
        { group: "Outer smoke", key: "smokeCatch", label: "Catches light", kind: "range", min: 0, max: 4, step: 0.01, value: 1 },
        { group: "Outer smoke", key: "smokePulse", label: "Breath pulse", kind: "range", min: 0, max: 2, step: 0.01, value: 0.6,
            hint: "The oval puffs harder when everyone is inhaled." },

        { group: "Middle smoke", key: "middle", label: "Amount", kind: "range", min: 0, max: 2.5, step: 0.01, value: 0,
            hint: "A ring just inside the outer smoke, on its own color cycle. 0 turns it off." },
        { group: "Middle smoke", key: "middleCycleWheel", label: "Cycle", kind: "wheel", cycle: "middle", when: (p) => p.middle > 0,
            hint: "The middle ring's five colors in order. The dot shows where it is now." },
        ...["#ffd23f", "#ff8a1a", "#ffedff", "#3fe0c8", "#8a3cff"].map((value, k) => (
            { group: "Middle smoke", key: MIDDLE_CYCLE_KEYS[k], label: `Color ${k + 1}`, kind: "color", value, when: (p) => p.middle > 0 })),
        { group: "Middle smoke", key: "middleCycleSeconds", label: "Per color", kind: "range", min: 2, max: 90, step: 1, value: 30, unit: "s",
            when: (p) => p.middle > 0 },
        { group: "Middle smoke", key: "middleCycleHold", label: "Hold", kind: "range", min: 0, max: 0.95, step: 0.01, value: 0.25,
            when: (p) => p.middle > 0 },
        { group: "Middle smoke", key: "middleWidth", label: "Width", kind: "range", min: 0.01, max: 0.3, step: 0.01, value: 0.05,
            when: (p) => p.middle > 0, hint: "How wide the ring is. It ends at the outer smoke's offset, and the inner smoke stops where it begins." },
        { group: "Middle smoke", key: "middleScale", label: "Grain", kind: "range", min: 1, max: 12, step: 0.1, value: 4,
            when: (p) => p.middle > 0 },
        { group: "Middle smoke", key: "middleWisp", label: "Wispiness", kind: "range", min: 0, max: 0.8, step: 0.01, value: 0.3,
            when: (p) => p.middle > 0 },
        { group: "Middle smoke", key: "middleGlow", label: "Glow inhaled", kind: "range", min: 0, max: 4, step: 0.01, value: 4,
            when: (p) => p.middle > 0, hint: "Its own glow at the top of the room's breath in. It slides to Glow exhaled as the room breathes out." },
        { group: "Middle smoke", key: "middleGlowExhaled", label: "Glow exhaled", kind: "range", min: 0, max: 4, step: 0.01, value: 1,
            when: (p) => p.middle > 0, hint: "Its own glow at the end of the room's breath out." },
        { group: "Inner smoke", key: "inner", label: "Amount", kind: "range", min: 0, max: 2.5, step: 0.01, value: 0,
            hint: "A second smoke between the black oval and the outer smoke, on its own color cycle. 0 turns it off." },
        { group: "Inner smoke", key: "innerCycleWheel", label: "Cycle", kind: "wheel", cycle: "inner", when: (p) => p.inner > 0,
            hint: "The inner smoke's five colors in order. The dot shows where it is now." },
        ...["#2242ff", "#00c8ff", "#ffedff", "#ff2fa0", "#7a2cff"].map((value, k) => (
            { group: "Inner smoke", key: INNER_CYCLE_KEYS[k], label: `Color ${k + 1}`, kind: "color", value, when: (p) => p.inner > 0 })),
        { group: "Inner smoke", key: "innerCycleSeconds", label: "Per color", kind: "range", min: 2, max: 90, step: 1, value: 25, unit: "s",
            when: (p) => p.inner > 0 },
        { group: "Inner smoke", key: "innerCycleHold", label: "Hold", kind: "range", min: 0, max: 0.95, step: 0.01, value: 0.25,
            when: (p) => p.inner > 0 },
        { group: "Inner smoke", key: "innerReach", label: "Reach", kind: "range", min: 0.01, max: 0.5, step: 0.01, value: 0.12,
            when: (p) => p.inner > 0, hint: "How far it drifts out from the oval. It stops where the middle ring begins, or at the outer smoke." },
        { group: "Inner smoke", key: "innerScale", label: "Grain", kind: "range", min: 1, max: 12, step: 0.1, value: 3,
            when: (p) => p.inner > 0 },
        { group: "Inner smoke", key: "innerWisp", label: "Wispiness", kind: "range", min: 0, max: 0.8, step: 0.01, value: 0.25,
            when: (p) => p.inner > 0 },
        { group: "Inner smoke", key: "innerGlow", label: "Own glow", kind: "range", min: 0, max: 4, step: 0.01, value: 1.8,
            when: (p) => p.inner > 0 },
        { group: "Sync stages", key: "stages", label: "Stage smoke", kind: "toggle", value: false,
            hint: "The oval starts bare. Once the room breathes together, the inner smoke fades in, then the middle, then the outer." },
        { group: "Sync stages", key: "stageSeconds", label: "Each fade", kind: "range", min: 1, max: 30, step: 1, value: 10, unit: "s",
            when: (p) => p.stages, hint: "How long each ring takes to fade in. The next starts once it is full." },
        { group: "Sync stages", key: "stageInner", label: "Inner to", kind: "range", min: 0, max: 2.5, step: 0.01, value: 2.5,
            when: (p) => p.stages, hint: "The inner smoke's amount once staged in. The middle and outer rings fade to their own Amount." },
        { group: "Sync stages", key: "stageFall", label: "Fade out", kind: "range", min: 0.25, max: 6, step: 0.25, value: 2, unit: "×",
            when: (p) => p.stages, hint: "How much faster the rings clear, outer first, once the room falls out of step." },
        { group: "Sync stages", key: "heldFor", labOnly: true, label: "Preview: synced", kind: "range", min: 0, max: 40, step: 0.5, value: 40, unit: "s",
            when: (p) => p.stages, hint: "Lab only. How long the room has breathed together, to preview the stages." },
        { group: "Room", key: "haze", label: "Room smoke", kind: "range", min: 0, max: 1.5, step: 0.01, value: 0.4425 },
        { group: "Room", key: "grain", label: "Film grain", kind: "range", min: 0, max: 6, step: 0.01, value: 2.16 },
    ];
    const DEFAULTS = Object.fromEntries(PARAMS.filter((d) => d.kind !== "wheel").map((d) => [d.key, d.value]));
    const withDefaults = (values) => ({ ...DEFAULTS, ...values });

    // ---------------------------------------------------------------------------------------------
    // The scene as a pure function of time: where each light is, how bright, what color.
    // ---------------------------------------------------------------------------------------------
    const rand = (i, k) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };
    const signed = (i, k) => rand(i, k) * 2 - 1;

    // The lab's simulated people: each breathes at its own steady pace around Breaths/min.
    const simulatedBpm = (p, i) => p.bpm * (1 + p.bpmSpread * signed(i, 5) * 0.35);
    function breathLevel(p, i, t) {
        return 0.5 - 0.5 * Math.cos(TAU * (t * simulatedBpm(p, i) / 60 + p.phaseSpread * rand(i, 6)));
    }

    // How fast a light orbits for someone breathing at bpm, as a multiple of Speed: bpm / Speed's
    // pace, raised to Breath sets speed, so 1 is in proportion and 0 ignores the rate. Until a
    // phone has counted two breaths it has no rate, and orbits at Speed.
    function rateFactor(p, bpm) {
        if (!(bpm > 0) || !p.rateSpeed) return 1;
        const ratio = Math.min(Math.max(bpm / p.rateRef, 0.25), 3);
        return ratio ** p.rateSpeed;
    }
    // Each simulated light's orbit time when its pace never changes: the clock, scaled by its rate.
    const simulatedTravel = (p, t, n) => Array.from({ length: n }, (_, i) => t * rateFactor(p, simulatedBpm(p, i)));

    // Position in the shader's room units: the oval is 0.12 x 0.18, y is up, z toward the viewer.
    // travel is this light's orbit time: the clock, run faster or slower by its breathing rate
    // (rateFactor). The orbit follows it; wobble and flicker keep the room's clock t.
    function orbitPosition(p, i, n, t, level, travel = t) {
        const phase = (TAU * i) / n;
        const dir = p.alternate && i % 2 ? -1 : 1;
        const speed = p.speed * (1 + p.speedSpread * signed(i, 1) * 0.6);
        const ringStep = n > 1 ? (i / (n - 1)) * 2 - 1 : 0;
        let scale = p.orbit === "nested rings" ? 1 + p.radiusSpread * ringStep * 0.55 : 1 + p.radiusSpread * signed(i, 2) * 0.4;
        let x, y, z = 0;

        if (p.orbit === "3d ellipse") {
            // A flat ring seen from just above: one fixed ellipse per light. The lower half is the near
            // side, so the light crosses in front of the oval on the way down and behind it on the way up.
            const th = dir * speed * travel + phase;
            const ex = Math.cos(th) * p.radiusX * scale;
            const ey = Math.sin(th) * p.radiusY * scale;
            const turn = ((p.ringAngle + p.ringSpread * (n > 1 ? i / (n - 1) - 0.5 : 0)) * Math.PI) / 180;
            x = ex * Math.cos(turn) - ey * Math.sin(turn);
            y = ex * Math.sin(turn) + ey * Math.cos(turn);
            z = -Math.sin(th) * 0.35;
        } else if (p.orbit === "comets") {
            const e = p.ecc;
            const a = (p.radiusX * scale) / (1 - e);
            const mean = dir * speed * Math.pow(0.32 / a, 1.5) * travel + phase;
            let E = mean;
            for (let k = 0; k < 8; k++) E -= (E - e * Math.sin(E) - mean) / (1 - e * Math.cos(E));
            const ox = a * (Math.cos(E) - e);
            const oy = a * Math.sqrt(1 - e * e) * Math.sin(E) * (p.radiusY / p.radiusX);
            const w = phase + 0.6; // each comet's closest approach comes from a different side
            x = ox * Math.cos(w) - oy * Math.sin(w);
            y = ox * Math.sin(w) + oy * Math.cos(w);
        } else if (p.orbit === "spirograph") {
            const th = dir * speed * travel + phase;
            const k = p.lobes + 1;
            const r2 = p.lobeSize * 0.5;
            x = (Math.cos(th) + r2 * Math.cos(k * th)) * p.radiusX * scale;
            y = (Math.sin(th) + r2 * Math.sin(k * th)) * p.radiusY * scale;
        } else if (p.orbit === "weave") {
            const th = dir * speed * travel + phase;
            x = Math.sin(th) * p.radiusX * scale;
            y = Math.sin(p.lobes * th + phase) * p.radiusY * scale;
            z = Math.cos(th) * 0.3; // depth, for perspective and behind-dim
        } else {
            const ringSpeed = p.orbit === "nested rings" ? Math.pow(scale, -1.5) : 1;
            const th = dir * speed * ringSpeed * travel + phase;
            x = Math.cos(th) * p.radiusX * scale;
            y = Math.sin(th) * p.radiusY * scale;
        }

        if (p.wobble > 0) {
            const wob = 1 + p.wobble * (Math.sin(t * 0.7 + i * 1.3) * 0.5 + Math.sin(t * 1.31 + i * 2.1) * 0.3 + Math.sin(t * 0.23 + i) * 0.4);
            x *= wob;
            y *= 1 + p.wobble * (Math.sin(t * 0.53 + i * 3.7) * 0.6 + Math.sin(t * 1.7 + i) * 0.3);
        }
        const push = 1 + p.breathRadius * (level - 0.5) * 2;
        x *= push; y *= push; z *= push;

        // Tip the orbit back by `tilt` about an axis in the screen plane, a different axis per light.
        if (p.tilt > 0) {
            const node = (Math.PI * i) / n + 0.3;
            const inc = (p.tilt * Math.PI) / 180;
            const c = Math.cos(-node), s = Math.sin(-node);
            const rx = x * c - y * s, ry = x * s + y * c, rz = z;
            const ty = ry * Math.cos(inc) - rz * Math.sin(inc);
            const tz = ry * Math.sin(inc) + rz * Math.cos(inc);
            const c2 = Math.cos(node), s2 = Math.sin(node);
            x = rx * c2 - ty * s2;
            y = rx * s2 + ty * c2;
            z = tz;
        }
        return [x, y, z];
    }

    const hexToRgb = (hex) => [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16) / 255);
    function hsl(h, s, l) {
        h = ((h % 360) + 360) % 360;
        const f = (n) => {
            const k = (n + h / 30) % 12;
            return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
        };
        return [f(0), f(8), f(4)];
    }
    function rotateHue([r, g, b], deg) {
        if (!deg) return [r, g, b];
        const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
        if (d === 0) return [r, g, b];
        const s = d / (1 - Math.abs(2 * l - 1));
        let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
        return hsl(h * 60 + deg, s, l);
    }
    const lerp3 = (a, b, k) => a.map((v, j) => v + (b[j] - v) * k);

    // Where a five-color cycle is: a step index and how far it has blended toward the next color.
    // Each step rests on its color for the cycle's hold share of its time, then eases into the next.
    // share (0..1) places a light further along by the cycle's offset, if it has one.
    function cyclePosition(p, cycle, t, share = 0) {
        const k = cycle.keys.length;
        const hold = p[cycle.hold];
        const u = t / p[cycle.seconds] + (cycle.offset ? p[cycle.offset] * share * k : 0);
        const step = ((Math.floor(u) % k) + k) % k;
        const f = u - Math.floor(u);
        const x = Math.min(Math.max((f - hold) / (1 - hold || 1), 0), 1);
        return { step, blend: x * x * (3 - 2 * x), u };
    }
    function cycleColor(p, cycle, t, share) {
        const { step, blend } = cyclePosition(p, cycle, t, share);
        const from = hexToRgb(p[cycle.keys[step]]);
        const to = hexToRgb(p[cycle.keys[(step + 1) % cycle.keys.length]]);
        return lerp3(from, to, blend);
    }

    function lightColor(p, i, n, t, level) {
        let c;
        if (p.colorMode === "hue spread") c = hsl(p.hue + (p.hueSpread * i) / n, p.saturation, 0.62);
        else if (p.colorMode === "palette") { const pal = PALETTES[p.palette]; c = hexToRgb(pal[i % pal.length]); }
        else if (p.colorMode === "breath") c = lerp3(hexToRgb(p.exhaleColor), hexToRgb(p.inhaleColor), level);
        else if (p.colorMode === "cycle") c = cycleColor(p, CYCLES.light, t, n ? i / n : 0);
        else c = hexToRgb(p.color);
        return rotateHue(c, p.hueDrift * t);
    }

    // levels holds each light's breath, 0 (exhaled) to 1 (inhaled): simulated in the lab, from phones in the room.
    // travel holds each light's orbit time (see orbitPosition); without it, every light keeps the clock.
    function scene(p, t, levels, travel = []) {
        const n = Math.min(levels.length, MAX_LIGHTS);
        const lights = [];
        let sum = 0;
        for (let i = 0; i < n; i++) {
            const level = levels[i];
            sum += level;
            let [x, y, z] = orbitPosition(p, i, n, t, level, travel[i] ?? t);
            const depth = Math.max(-1, Math.min(1, z / 0.35));
            const near = 1 + p.perspective * depth * 0.5;
            x *= 1 + p.perspective * depth * 0.15;
            y *= 1 + p.perspective * depth * 0.15;
            const flick = p.flicker > 0
                ? 1 - p.flicker * 0.6 * (0.5 + 0.5 * Math.sin(t * 11.3 + i * 4.1) * Math.sin(t * 7.7 + i * 9.3) + 0.25 * Math.sin(t * 23.1 + i))
                : 1;
            const behind = depth < 0 ? 1 - p.behindDim * -depth : 1;
            const power = p.lamp * (p.dim + (p.bright - p.dim) * level) * flick * behind * near;
            const core = p.core * (1 + p.breathSize * level) * (1 + p.sizeSpread * signed(i, 3) * 0.8) * near;
            lights.push({ pos: [x, y, z], color: lightColor(p, i, n, t, level), power: Math.max(power, 0), core });
        }
        return { lights, breath: n ? sum / n : 0.5 };
    }
    const simulatedLevels = (p, t) => Array.from({ length: Math.min(Math.round(p.count), MAX_LIGHTS) }, (_, i) => breathLevel(p, i, t));

    // How far each ring has faded in after the room has breathed together for held seconds, 0..1:
    // [inner, middle, outer]. Each takes stageSeconds and starts once the one before is full. The
    // room's sound (sound.js) raises its carrier with these, whether or not the smoke is staged.
    const stageProgress = (p, held) =>
        [0, 1, 2].map((k) => Math.min(Math.max((held - k * p.stageSeconds) / p.stageSeconds, 0), 1));

    // How much of each smoke shows after the room has breathed together for held seconds. With
    // staging off, every smoke shows its own Amount.
    function stageAmounts(p, held) {
        if (!p.stages) return { inner: p.inner, middle: p.middle, smoke: p.smoke };
        const [inner, middle, outer] = stageProgress(p, held);
        return { inner: p.stageInner * inner, middle: p.middle * middle, smoke: p.smoke * outer };
    }
    // Seconds of held sync it takes for every ring to be full.
    const stageEnd = (p) => p.stageSeconds * 3;

    // ---------------------------------------------------------------------------------------------
    // Shader.
    // ---------------------------------------------------------------------------------------------
    const FRAGMENT = `#version 300 es
precision highp float;
#define MAX ${MAX_LIGHTS}
uniform vec2 uRes;
uniform vec2 uOrigin;
uniform float uTime;
uniform int uCount;
uniform vec3 uPos[MAX];
uniform vec3 uCol[MAX];
uniform float uPow[MAX];
uniform float uCore[MAX];
uniform float uFrontPass;
uniform float uSync, uSyncWarm, uFalloff, uHalo, uHaloSize, uAirGlow, uExposure, uHaze, uGrain;
uniform float uSmoke, uSmokeDir, uReach, uRise, uTurb, uSmokeScale, uWisp, uSmokeGlow, uSmokeCatch, uRainbow, uSmokeOffset;
uniform float uInner, uInnerReach, uInnerWisp, uInnerGlow, uInnerScale, uInnerLimit;
uniform float uMiddle, uMiddleWidth, uMiddleWisp, uMiddleGlow, uMiddleScale;
uniform vec3 uMiddleCol;
uniform vec3 uInnerCol;
uniform int uSmokeMode;
uniform vec3 uSmokeCol;
out vec4 outColor;

const vec2 OVAL = vec2(${OVAL[0]}, ${OVAL[1]});

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  mat2 r = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 5; i++) { v += a * noise(p); p = r * p * 2.02; a *= 0.5; }
  return v;
}
float ovalDistance(vec2 p, vec2 radii) {
  return (length(p / radii) - 1.0) * min(radii.x, radii.y);
}
// The room swells in time with the 4-7-8 guide (guide.js): in for 4 s, hold for 7, out for 8.
float breathCurve(float time) {
  float x = mod(time, 19.0);
  if (x < 4.0) return smoothstep(0.0, 4.0, x);
  if (x < 11.0) return 1.0;
  return 1.0 - smoothstep(11.0, 19.0, x);
}
vec3 hue(float h) {
  return clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
}
float light(vec2 q, int i) {
  float d = distance(q, uPos[i].xy);
  float c = uCore[i];
  float v = 0.045 / sqrt(d * d + c * c) * exp(-d * uFalloff);
  v += uHalo * exp(-d * d / (uHaloSize * uHaloSize));
  return uPow[i] * v;
}
// Smoke carried along dir. Two copies a half-period apart cross-fade, so the offset stays bounded
// and the pattern never smears however long the page runs.
float smokeLayer(vec2 q, vec2 dir, float travel, vec2 seed, float scale) {
  vec2 s = q * scale - dir * travel * uRise * scale + seed;
  vec2 w = vec2(fbm(s + uTime * 0.07), fbm(s + vec2(5.2, 1.3) - uTime * 0.05));
  return fbm(s + uTurb * w);
}

vec3 finish(vec3 col, vec2 p) {
  col *= uExposure;
  col = 1.0 - exp(-col);
  col *= 1.0 - 0.55 * dot(p, p);
  return pow(col, vec3(1.0 / 2.2));
}

void main() {
  vec2 fc = gl_FragCoord.xy - uOrigin;
  vec2 p = (fc - 0.5 * uRes) / uRes.y;
  float t = uTime * 1.09;
  float b = breathCurve(uTime);

  vec2 h = vec2(noise(p * 4.0 + vec2(0.0, -t * 0.8)), noise(p * 4.0 + vec2(5.0, -t * 0.9))) - 0.5;
  vec2 q = p * (1.0 - 0.06 * b * dot(p, p)) + h * 0.25 * 0.03;

  vec2 s = q * vec2(2.2, 1.6) - vec2(0.0, t * 0.12);
  vec2 w = vec2(fbm(s + t * 0.05), fbm(s + vec2(4.1, 1.7)));
  float dens = smoothstep(0.4, 0.9, fbm(s + 1.4 * w)) * uHaze;

  float sync = 1.0 - (1.0 - uSync) * (1.0 - uSync);
  vec3 amber = vec3(1.0, 0.6, 0.36);
  vec3 tint = mix(vec3(0.55, 0.68, 0.95), amber, sync);
  vec3 lit = vec3(0.0), near = vec3(0.0);
  float total = 0.0;
  for (int i = 0; i < MAX; i++) {
    if (i >= uCount) break;
    float l = light(q, i);
    vec3 c = mix(uCol[i], amber, sync * uSyncWarm) * l;
    lit += c;
    if (uPos[i].z > 0.0) near += c;
    total += l;
  }
  float scatter = uAirGlow * (1.0 + sync) + dens * 1.8;
  vec3 col = lit * scatter;
  col += mix(vec3(0.002, 0.004, 0.007), vec3(0.010, 0.005, 0.002), sync) * (1.0 + dens * 4.0);

  float od = ovalDistance(q, OVAL);
  vec3 smoke = vec3(0.0);
  vec2 dir = normalize(mix(normalize(q + 1e-5), vec2(0.0, 1.0), uSmokeDir) + 1e-5);
  float period = 4.0;
  float ph = fract(uTime / period);
  float fade = 1.0 - abs(2.0 * ph - 1.0);

  // Each smoke works out where it can show before it runs its noise, and skips the noise where it
  // cannot: the noise is nearly all of the shader's cost, and the rings cover a small part of the
  // screen. Nothing shows inside the black oval either. Where a smoke's shape times its brightest
  // color is below SKIP, it would add under 1/255, even after the gamma in finish() lifts the
  // near-black background.
  const float SKIP = 0.0002;
  bool outside = od > 0.0;
  float catchLit = max(lit.r, max(lit.g, lit.b)) * uSmokeCatch * 0.6; // the most light any smoke here can pick up

  // The outer smoke, centred on an oval uSmokeOffset larger than the black one.
  vec2 radii = OVAL + uSmokeOffset;
  float d = ovalDistance(q, radii);
  float radial = exp(-(d / uReach) * (d / uReach));
  float above = q.y - radii.y * 0.4;
  float width = 0.07 + uSmokeOffset * 0.6 + max(above, 0.0) * 0.5;
  float plume = exp(-q.x * q.x / (width * width)) * smoothstep(-0.3, 0.05, above) * exp(-max(above, 0.0) / (uReach * 3.5));
  plume = max(plume, radial * 0.35);
  float outerShape = mix(radial, plume, uSmokeDir) * uSmoke;
  if (outside && outerShape * (uSmokeGlow * 0.5 + catchLit) > SKIP) {
    float n0 = smokeLayer(q, dir, ph * period, vec2(0.0), uSmokeScale);
    float n1 = smokeLayer(q, dir, fract(ph + 0.5) * period, vec2(17.3, 9.1), uSmokeScale);
    float n = mix(n1, n0, fade);
    float sd = smoothstep(uWisp, uWisp + 0.3, n) * outerShape;

    vec3 sc = uSmokeCol;
    if (uSmokeMode == 1) sc = total > 1e-4 ? lit / total : tint;
    else if (uSmokeMode == 2) sc = tint;
    else if (uSmokeMode == 3) sc = hue(fract(uTime * uRainbow + q.y * 0.9 + atan(q.y, q.x) / 6.2832));
    smoke += sd * (sc * uSmokeGlow * 0.5 + lit * uSmokeCatch * 0.6);
  }

  // The middle smoke: a ring uMiddleWidth wide, ending where the outer smoke is centred.
  float ringIn = max(uSmokeOffset - uMiddleWidth, 0.0), ringOut = uSmokeOffset;
  float feather = uMiddleWidth * 0.3;
  // Between two outlines: the black oval grown by ringIn, and by ringOut, the outer smoke's own outline.
  float ring = smoothstep(-feather, feather, ovalDistance(q, OVAL + ringIn))
             * (1.0 - smoothstep(-feather, feather, ovalDistance(q, OVAL + ringOut)));
  if (outside && uSmokeOffset > 0.0 && ring * uMiddle * (uMiddleGlow * 0.5 + catchLit) > SKIP) {
    float n0 = smokeLayer(q, dir, ph * period, vec2(63.1, 12.9), uMiddleScale);
    float n1 = smokeLayer(q, dir, fract(ph + 0.5) * period, vec2(29.4, 51.6), uMiddleScale);
    float n = mix(n1, n0, fade);
    float sd = smoothstep(uMiddleWisp, uMiddleWisp + 0.3, n) * ring * uMiddle;
    smoke += sd * (uMiddleCol * uMiddleGlow * 0.5 + lit * uSmokeCatch * 0.6);
  }

  // The inner smoke, rising off the black oval's surface and filling the gap out to the outer smoke.
  float odp = max(od, 0.0);
  float band = exp(-(odp / uInnerReach) * (odp / uInnerReach));
  if (uInnerLimit > 0.0) band *= 1.0 - smoothstep(-uInnerLimit * 0.4, 0.0, ovalDistance(q, OVAL + uInnerLimit));
  if (outside && band * uInner * (uInnerGlow * 0.5 + catchLit) > SKIP) {
    float n0 = smokeLayer(q, dir, ph * period, vec2(41.7, 3.3), uInnerScale);
    float n1 = smokeLayer(q, dir, fract(ph + 0.5) * period, vec2(8.9, 27.1), uInnerScale);
    float n = mix(n1, n0, fade);
    float sd = smoothstep(uInnerWisp, uInnerWisp + 0.3, n) * band * uInner;
    smoke += sd * (uInnerCol * uInnerGlow * 0.5 + lit * uSmokeCatch * 0.6);
  }

  col += smoke;

  col = finish(col, p);
  col += (hash(gl_FragCoord.xy + fract(uTime) * 91.0) - 0.5) * uGrain / 255.0;
  // The oval is a hole: nothing lights it, and no smoke or grain crosses it. Lights pass behind it,
  // unless Pass in front is on: then a light on the near half of its orbit is drawn over it.
  vec3 front = finish(near * scatter * uFrontPass, p);
  col = mix(front, col, smoothstep(0.0, 0.002, od));
  outColor = vec4(max(col, 0.0), 1.0);
}`;

    const VERTEX = `#version 300 es
void main() {
    vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
    gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

    // Compiles the shader into gl and returns draw(), which renders one frame of settings p at time t
    // into the given part of the canvas. held is how long the room has breathed together, for staging.
    function createRenderer(gl) {
        function compile(type, source) {
            const shader = gl.createShader(type);
            gl.shaderSource(shader, source);
            gl.compileShader(shader);
            if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
            return shader;
        }
        const program = gl.createProgram();
        gl.attachShader(program, compile(gl.VERTEX_SHADER, VERTEX));
        gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAGMENT));
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
        gl.useProgram(program);
        const U = {};
        for (const name of ["uRes", "uOrigin", "uTime", "uCount", "uPos", "uCol", "uPow", "uCore", "uSync", "uSyncWarm", "uFalloff",
            "uHalo", "uHaloSize", "uAirGlow", "uExposure", "uHaze", "uGrain", "uSmoke", "uSmokeDir", "uReach", "uRise", "uTurb",
            "uSmokeScale", "uWisp", "uSmokeGlow", "uSmokeCatch", "uRainbow", "uSmokeMode", "uSmokeCol", "uFrontPass", "uSmokeOffset",
            "uInner", "uInnerReach", "uInnerWisp", "uInnerGlow", "uInnerScale", "uInnerCol", "uInnerLimit",
            "uMiddle", "uMiddleWidth", "uMiddleWisp", "uMiddleGlow", "uMiddleScale", "uMiddleCol"]) {
            U[name] = gl.getUniformLocation(program, name);
        }

        const posBuf = new Float32Array(MAX_LIGHTS * 3);
        const colBuf = new Float32Array(MAX_LIGHTS * 3);
        const powBuf = new Float32Array(MAX_LIGHTS);
        const coreBuf = new Float32Array(MAX_LIGHTS);

        function draw(p, t, { x = 0, y = 0, w, h, levels, travel, sync = 0, held = Infinity }) {
            const { lights, breath } = scene(p, t, levels, travel);
            const amount = stageAmounts(p, held);
            posBuf.fill(0); colBuf.fill(0); powBuf.fill(0); coreBuf.fill(0.01);
            lights.forEach((l, i) => {
                posBuf.set(l.pos, i * 3);
                colBuf.set(l.color, i * 3);
                powBuf[i] = l.power;
                coreBuf[i] = l.core;
            });
            gl.viewport(x, y, w, h);
            gl.uniform2f(U.uRes, w, h);
            gl.uniform2f(U.uOrigin, x, y);
            gl.uniform1f(U.uTime, t);
            gl.uniform1i(U.uCount, lights.length);
            gl.uniform3fv(U.uPos, posBuf);
            gl.uniform3fv(U.uCol, colBuf);
            gl.uniform1fv(U.uPow, powBuf);
            gl.uniform1fv(U.uCore, coreBuf);
            gl.uniform1f(U.uSync, sync);
            gl.uniform1f(U.uSyncWarm, p.syncWarm);
            gl.uniform1f(U.uFalloff, p.falloff);
            gl.uniform1f(U.uHalo, p.halo);
            gl.uniform1f(U.uHaloSize, p.haloSize);
            gl.uniform1f(U.uAirGlow, p.airGlow);
            gl.uniform1f(U.uExposure, p.exposure);
            gl.uniform1f(U.uHaze, p.haze);
            gl.uniform1f(U.uGrain, p.grain);
            const pulse = Math.max(0, 1 + p.smokePulse * (breath - 0.5) * 1.6);
            gl.uniform1f(U.uSmoke, amount.smoke * pulse);
            gl.uniform1f(U.uSmokeOffset, p.smokeOffset);
            gl.uniform1f(U.uInner, amount.inner * pulse);
            gl.uniform1f(U.uInnerReach, p.innerReach);
            gl.uniform1f(U.uInnerWisp, p.innerWisp);
            gl.uniform1f(U.uInnerGlow, p.innerGlow);
            gl.uniform1f(U.uInnerScale, p.innerScale);
            gl.uniform3fv(U.uInnerCol, cycleColor(p, CYCLES.inner, t));
            const middleOn = p.middle > 0 && p.smokeOffset > 0;
            gl.uniform1f(U.uInnerLimit, middleOn ? Math.max(p.smokeOffset - p.middleWidth, 0.01) : p.smokeOffset);
            gl.uniform1f(U.uMiddle, amount.middle * pulse);
            gl.uniform1f(U.uMiddleWidth, p.middleWidth);
            gl.uniform1f(U.uMiddleWisp, p.middleWisp);
            // The middle ring's glow follows the room's breath: Glow exhaled at the bottom, Glow inhaled at the top.
            gl.uniform1f(U.uMiddleGlow, p.middleGlowExhaled + (p.middleGlow - p.middleGlowExhaled) * breath);
            gl.uniform1f(U.uMiddleScale, p.middleScale);
            gl.uniform3fv(U.uMiddleCol, cycleColor(p, CYCLES.middle, t));
            gl.uniform1f(U.uSmokeDir, p.smokeDir);
            gl.uniform1f(U.uReach, p.reach);
            gl.uniform1f(U.uRise, p.rise);
            gl.uniform1f(U.uTurb, p.turbulence);
            gl.uniform1f(U.uSmokeScale, p.smokeScale);
            gl.uniform1f(U.uWisp, p.wisp);
            gl.uniform1f(U.uSmokeGlow, p.smokeGlow);
            gl.uniform1f(U.uSmokeCatch, p.smokeCatch);
            gl.uniform1f(U.uRainbow, p.rainbowSpeed);
            gl.uniform1f(U.uFrontPass, p.frontPass ? 1 : 0);
            gl.uniform1i(U.uSmokeMode, SMOKE_MODES.indexOf(p.smokeColorMode));
            gl.uniform3fv(U.uSmokeCol, CYCLES.smoke.on(p) ? cycleColor(p, CYCLES.smoke, t) : hexToRgb(p.smokeColor));
            gl.drawArrays(gl.TRIANGLES, 0, 3);
        }
        return draw;
    }

    return { MAX_LIGHTS, OVAL, TAU, PARAMS, DEFAULTS, CYCLES, withDefaults, breathLevel, simulatedLevels, scene,
        rateFactor, simulatedTravel, cyclePosition, stageProgress, stageAmounts, stageEnd, createRenderer };
})();
