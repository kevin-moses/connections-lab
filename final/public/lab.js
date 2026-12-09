// Breathe lab: a sandbox for trying new looks for the room without phones. Each light breathes on a
// synthetic sine, so every frame is a pure function of time and the settings. The gallery draws
// every preset side by side; the single view draws one, with the Tune panel driving it live.
// The shader is a fork of room.js's SKETCH. Once a look is chosen, port its pieces back there.
(() => {
    const MAX_LIGHTS = 15;
    const TAU = Math.PI * 2;
    const OVAL = [0.12, 0.18];

    // ---------------------------------------------------------------------------------------------
    // Settings. Each row becomes a control. `when` hides rows that the current mode ignores.
    // The defaults reproduce the room as shipped.
    // ---------------------------------------------------------------------------------------------
    const ORBITS = ["shared ellipse", "nested rings", "comets", "spirograph", "weave"];
    const COLOR_MODES = ["mono", "hue spread", "palette", "breath"];
    const SMOKE_MODES = ["custom", "light colors", "room tint", "rainbow"];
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

    const PARAMS = [
        { group: "People (simulated)", key: "count", label: "Lights", kind: "range", min: 1, max: MAX_LIGHTS, step: 1, value: 4 },
        { group: "People (simulated)", key: "bpm", label: "Breaths/min", kind: "range", min: 3, max: 20, step: 0.5, value: 6 },
        { group: "People (simulated)", key: "bpmSpread", label: "Pace spread", kind: "range", min: 0, max: 1, step: 0.05, value: 0.3,
            hint: "How different each person's pace is." },
        { group: "People (simulated)", key: "phaseSpread", label: "Out of step", kind: "range", min: 0, max: 1, step: 0.05, value: 1,
            hint: "0 puts everyone's breath in step." },
        { group: "People (simulated)", key: "warmth", label: "Room sync", kind: "range", min: 0, max: 1, step: 0.01, value: 0,
            hint: "Stands in for the sync amount: cool blue at 0, warm amber at 1." },

        { group: "Orbit", key: "orbit", label: "Path", kind: "select", options: ORBITS, value: "shared ellipse" },
        { group: "Orbit", key: "speed", label: "Speed", kind: "range", min: 0, max: 1.5, step: 0.01, value: 0.314, unit: "rad/s" },
        { group: "Orbit", key: "speedSpread", label: "Speed spread", kind: "range", min: 0, max: 1, step: 0.05, value: 0 },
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
        { group: "Orbit", key: "tilt", label: "Tilt", kind: "range", min: 0, max: 89, step: 1, value: 0, unit: "°",
            hint: "Tips each orbit back into depth, each about a different axis. Lights crossing the oval pass behind it." },
        { group: "Orbit", key: "perspective", label: "Perspective", kind: "range", min: 0, max: 1, step: 0.05, value: 0.5,
            hint: "Near lights grow, far ones shrink." },
        { group: "Orbit", key: "behindDim", label: "Behind dim", kind: "range", min: 0, max: 1, step: 0.05, value: 0.4 },
        { group: "Orbit", key: "wobble", label: "Wander", kind: "range", min: 0, max: 0.4, step: 0.01, value: 0 },
        { group: "Orbit", key: "breathRadius", label: "Breath push", kind: "range", min: 0, max: 0.6, step: 0.01, value: 0,
            hint: "Inhale pushes a light outward, exhale draws it in." },
        { group: "Orbit", key: "alternate", label: "Counter-rotate", kind: "toggle", value: false, hint: "Every other light goes the other way." },
        { group: "Orbit", key: "paths", label: "Show paths", kind: "toggle", value: false },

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

        { group: "Oval smoke", key: "smoke", label: "Amount", kind: "range", min: 0, max: 2, step: 0.01, value: 0,
            hint: "0 turns the oval's smoke off." },
        { group: "Oval smoke", key: "smokeColorMode", label: "Color from", kind: "select", options: SMOKE_MODES, value: "custom" },
        { group: "Oval smoke", key: "smokeColor", label: "Color", kind: "color", value: "#9b6bff", when: (p) => p.smokeColorMode === "custom" },
        { group: "Oval smoke", key: "rainbowSpeed", label: "Hue cycle", kind: "range", min: 0, max: 0.5, step: 0.01, value: 0.08,
            when: (p) => p.smokeColorMode === "rainbow" },
        { group: "Oval smoke", key: "smokeDir", label: "Halo ↔ plume", kind: "range", min: 0, max: 1, step: 0.01, value: 1,
            hint: "0 streams out on all sides, 1 rises like incense." },
        { group: "Oval smoke", key: "reach", label: "Reach", kind: "range", min: 0.02, max: 0.6, step: 0.01, value: 0.18 },
        { group: "Oval smoke", key: "rise", label: "Flow speed", kind: "range", min: 0, max: 1, step: 0.01, value: 0.25 },
        { group: "Oval smoke", key: "turbulence", label: "Turbulence", kind: "range", min: 0, max: 4, step: 0.05, value: 1.4 },
        { group: "Oval smoke", key: "smokeScale", label: "Grain", kind: "range", min: 1, max: 12, step: 0.1, value: 4,
            hint: "Small wisps at high values, broad billows at low." },
        { group: "Oval smoke", key: "wisp", label: "Wispiness", kind: "range", min: 0, max: 0.8, step: 0.01, value: 0.35,
            hint: "Higher leaves only the densest threads." },
        { group: "Oval smoke", key: "smokeGlow", label: "Own glow", kind: "range", min: 0, max: 3, step: 0.01, value: 0.6 },
        { group: "Oval smoke", key: "smokeCatch", label: "Catches light", kind: "range", min: 0, max: 4, step: 0.01, value: 1 },
        { group: "Oval smoke", key: "smokePulse", label: "Breath pulse", kind: "range", min: 0, max: 2, step: 0.01, value: 0.6,
            hint: "The oval puffs harder when everyone is inhaled." },

        { group: "Room", key: "haze", label: "Room smoke", kind: "range", min: 0, max: 1.5, step: 0.01, value: 0.4425 },
        { group: "Room", key: "grain", label: "Film grain", kind: "range", min: 0, max: 6, step: 0.01, value: 2.16 },
    ];
    const DEFAULTS = Object.fromEntries(PARAMS.map((d) => [d.key, d.value]));

    // ---------------------------------------------------------------------------------------------
    // Presets: the versions shown in the gallery. Each only lists what it changes from the defaults.
    // ---------------------------------------------------------------------------------------------
    const PRESETS = [
        { name: "As shipped", tag: "base", blurb: "The final room: one shared ellipse, cool blue lights.", values: {} },
        { name: "Your pick", tag: "mine", blurb: "Tilted near-circular orbits that breathe in and out, pale lights, a red smoke rim on the oval.",
            values: { bpm: 8, phaseSpread: 0.45, orbit: "comets", speed: 0.49, speedSpread: 0.65, radiusX: 0.34, radiusY: 0.3,
                radiusSpread: 0.1, ecc: 0.1, tilt: 46, perspective: 0, behindDim: 1, breathRadius: 0.6, alternate: true,
                color: "#ffedff", smoke: 1.44, smokeColor: "#ff0000", smokeDir: 0, reach: 0.04, rise: 0.06, turbulence: 1.8,
                smokeScale: 3.4, wisp: 0.18, smokeGlow: 1.59, smokeCatch: 0, smokePulse: 0, haze: 0.32, grain: 2.31 } },

        { name: "Nested rings", tag: "orbit", blurb: "Each light on its own ring. Inner rings run faster, like planets.",
            values: { orbit: "nested rings", count: 5, radiusSpread: 0.8, colorMode: "hue spread", hue: 190, hueSpread: 90 } },
        { name: "Atom", tag: "orbit", blurb: "Orbits tilted into depth, each about its own axis. Lights dip behind the oval.",
            values: { tilt: 74, count: 5, speed: 0.5, speedSpread: 0.3, radiusX: 0.38, radiusY: 0.38, alternate: true, perspective: 0.7 } },
        { name: "Comets", tag: "orbit", blurb: "Near-parabolic orbits with the oval at the focus: a quick bright swing past, a slow drift out.",
            values: { orbit: "comets", ecc: 0.6, radiusX: 0.2, radiusY: 0.26, speed: 0.6, count: 5, speedSpread: 0.3, tilt: 25, colorMode: "palette", palette: "ember", halo: 0.15, haloSize: 0.05, core: 0.002 } },
        { name: "Spirograph", tag: "orbit", blurb: "An epicycle on the ellipse traces looping petals.",
            values: { orbit: "spirograph", count: 3, lobes: 4, lobeSize: 0.3, speed: 0.22, colorMode: "palette", palette: "candy", paths: true } },
        { name: "Weave", tag: "orbit", blurb: "Figure-eights that cross behind the oval.",
            values: { orbit: "weave", count: 3, lobes: 2, radiusX: 0.48, radiusY: 0.3, speed: 0.35, perspective: 0.6, colorMode: "palette", palette: "ocean" } },

        { name: "Aurora", tag: "color", blurb: "A green-to-violet palette, with soft smoke that takes on the lights' colors.",
            values: { colorMode: "palette", palette: "aurora", count: 6, syncWarm: 0.3, smoke: 0.5, smokeColorMode: "light colors", smokeDir: 0.2, reach: 0.3, smokeGlow: 0.2, smokeCatch: 1.6 } },
        { name: "Breath shift", tag: "color", blurb: "Each light turns from cool blue on the exhale to amber on the inhale.",
            values: { colorMode: "breath", count: 4, bright: 1.6 } },
        { name: "Rainbow drift", tag: "color", blurb: "Hues spread around the wheel and slowly turn.",
            values: { colorMode: "hue spread", hueSpread: 360, hueDrift: 15, saturation: 0.8, count: 7, syncWarm: 0.5 } },

        { name: "Fireflies", tag: "size", blurb: "Many tiny, tight lights that flicker and wander off their orbits.",
            values: { count: 12, core: 0.0015, falloff: 3.2, flicker: 0.7, wobble: 0.14, speedSpread: 0.6, radiusSpread: 0.6, bright: 2, dim: 0.05, colorMode: "mono", color: "#d8ff8a", haze: 0.25, tilt: 30 } },
        { name: "Lanterns", tag: "size", blurb: "Big, soft paper-lantern glows that swell as each person inhales.",
            values: { count: 4, core: 0.03, falloff: 0.7, halo: 0.3, haloSize: 0.14, lamp: 0.55, breathSize: 1.2, colorMode: "palette", palette: "sunset", syncWarm: 0.4 } },
        { name: "Pulse stars", tag: "size", blurb: "Pinpoints with a halo that blooms on the inhale and nearly vanishes on the exhale.",
            values: { count: 6, core: 0.002, breathSize: 3, halo: 0.5, haloSize: 0.04, bright: 2.2, dim: 0.03, falloff: 2.5, colorMode: "palette", palette: "moonlight" } },

        { name: "Incense", tag: "smoke", blurb: "A violet plume rising from the oval, puffing on the inhale.",
            values: { smoke: 1.1, smokeColorMode: "custom", smokeColor: "#b48cff", smokeDir: 1, reach: 0.2, rise: 0.25, wisp: 0.28, smokeGlow: 1.8, smokeCatch: 0.25, smokePulse: 1, haze: 0.12 } },
        { name: "Nebula", tag: "smoke", blurb: "Smoke streaming out on every side, colored by the lights moving through it.",
            values: { smoke: 1.2, smokeColorMode: "light colors", smokeDir: 0, reach: 0.22, turbulence: 2, smokeScale: 3, smokeGlow: 0.35, smokeCatch: 2.2, colorMode: "palette", palette: "candy", count: 5, haze: 0.2 } },
        { name: "Black flame", tag: "smoke", blurb: "A fast rainbow plume licking up off the oval.",
            values: { smoke: 1.4, smokeColorMode: "rainbow", rainbowSpeed: 0.08, smokeDir: 1, rise: 0.6, reach: 0.11, turbulence: 2.6, wisp: 0.38, smokeScale: 5, smokeGlow: 1.6, smokeCatch: 0.4, haze: 0.1 } },
        { name: "Breathing fog", tag: "smoke", blurb: "A broad fog in the room's tint that swells and thins with the group's breath.",
            values: { smoke: 0.55, smokeColorMode: "room tint", smokeDir: 0.45, reach: 0.4, rise: 0.1, wisp: 0.3, smokeScale: 2, smokePulse: 2, smokeGlow: 0.35, smokeCatch: 0.5, haze: 0.15, phaseSpread: 0.1, bpmSpread: 0.05, warmth: 0.5 } },
    ];
    const presetParams = (preset) => ({ ...DEFAULTS, ...preset.values });

    // ---------------------------------------------------------------------------------------------
    // The scene as a pure function of time: where each light is, how bright, what color.
    // ---------------------------------------------------------------------------------------------
    const rand = (i, k) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };
    const signed = (i, k) => rand(i, k) * 2 - 1;

    function breathLevel(p, i, t) {
        const bpm = p.bpm * (1 + p.bpmSpread * signed(i, 5) * 0.35);
        return 0.5 - 0.5 * Math.cos(TAU * (t * bpm / 60 + p.phaseSpread * rand(i, 6)));
    }

    // Position in the shader's room units: the oval is 0.12 x 0.18, y is up, z toward the viewer.
    function orbitPosition(p, i, n, t, level) {
        const phase = (TAU * i) / n;
        const dir = p.alternate && i % 2 ? -1 : 1;
        const speed = p.speed * (1 + p.speedSpread * signed(i, 1) * 0.6);
        const ringStep = n > 1 ? (i / (n - 1)) * 2 - 1 : 0;
        let scale = p.orbit === "nested rings" ? 1 + p.radiusSpread * ringStep * 0.55 : 1 + p.radiusSpread * signed(i, 2) * 0.4;
        let x, y, z = 0;

        if (p.orbit === "comets") {
            const e = p.ecc;
            const a = (p.radiusX * scale) / (1 - e);
            const mean = dir * speed * Math.pow(0.32 / a, 1.5) * t + phase;
            let E = mean;
            for (let k = 0; k < 8; k++) E -= (E - e * Math.sin(E) - mean) / (1 - e * Math.cos(E));
            const ox = a * (Math.cos(E) - e);
            const oy = a * Math.sqrt(1 - e * e) * Math.sin(E) * (p.radiusY / p.radiusX);
            const w = phase + 0.6; // each comet's closest approach comes from a different side
            x = ox * Math.cos(w) - oy * Math.sin(w);
            y = ox * Math.sin(w) + oy * Math.cos(w);
        } else if (p.orbit === "spirograph") {
            const th = dir * speed * t + phase;
            const k = p.lobes + 1;
            const r2 = p.lobeSize * 0.5;
            x = (Math.cos(th) + r2 * Math.cos(k * th)) * p.radiusX * scale;
            y = (Math.sin(th) + r2 * Math.sin(k * th)) * p.radiusY * scale;
        } else if (p.orbit === "weave") {
            const th = dir * speed * t + phase;
            x = Math.sin(th) * p.radiusX * scale;
            y = Math.sin(p.lobes * th + phase) * p.radiusY * scale;
            z = Math.cos(th) * 0.3; // depth, for perspective and behind-dim
        } else {
            const ringSpeed = p.orbit === "nested rings" ? Math.pow(scale, -1.5) : 1;
            const th = dir * speed * ringSpeed * t + phase;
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

    function lightColor(p, i, n, t, level) {
        let c;
        if (p.colorMode === "hue spread") c = hsl(p.hue + (p.hueSpread * i) / n, p.saturation, 0.62);
        else if (p.colorMode === "palette") { const pal = PALETTES[p.palette]; c = hexToRgb(pal[i % pal.length]); }
        else if (p.colorMode === "breath") c = lerp3(hexToRgb(p.exhaleColor), hexToRgb(p.inhaleColor), level);
        else c = hexToRgb(p.color);
        return rotateHue(c, p.hueDrift * t);
    }

    function scene(p, t) {
        const n = Math.min(Math.round(p.count), MAX_LIGHTS);
        const lights = [];
        let sum = 0;
        for (let i = 0; i < n; i++) {
            const level = breathLevel(p, i, t);
            sum += level;
            let [x, y, z] = orbitPosition(p, i, n, t, level);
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
        return { lights, breath: n ? sum / n : 0 };
    }

    // ---------------------------------------------------------------------------------------------
    // Shader. The room smoke, haze and finish are room.js's; lights, colors and the oval smoke are new.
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
uniform float uSync, uSyncWarm, uFalloff, uHalo, uHaloSize, uAirGlow, uExposure, uHaze, uGrain;
uniform float uSmoke, uSmokeDir, uReach, uRise, uTurb, uSmokeScale, uWisp, uSmokeGlow, uSmokeCatch, uRainbow;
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
float breathCurve(float time) {
  float x = mod(time, 10.0);
  return x < 5.0 ? smoothstep(0.0, 5.0, x) : 1.0 - smoothstep(5.0, 10.0, x);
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
float smokeLayer(vec2 q, vec2 dir, float travel, vec2 seed) {
  vec2 s = q * uSmokeScale - dir * travel * uRise * uSmokeScale + seed;
  vec2 w = vec2(fbm(s + uTime * 0.07), fbm(s + vec2(5.2, 1.3) - uTime * 0.05));
  return fbm(s + uTurb * w);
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
  vec3 lit = vec3(0.0);
  float total = 0.0;
  for (int i = 0; i < MAX; i++) {
    if (i >= uCount) break;
    float l = light(q, i);
    vec3 c = mix(uCol[i], amber, sync * uSyncWarm) * l;
    lit += c;
    total += l;
  }
  float scatter = uAirGlow * (1.0 + sync) + dens * 1.8;
  vec3 col = lit * scatter;
  col += mix(vec3(0.002, 0.004, 0.007), vec3(0.010, 0.005, 0.002), sync) * (1.0 + dens * 4.0);

  float od = ovalDistance(q, OVAL);
  vec3 smoke = vec3(0.0);
  if (uSmoke > 0.0) {
    float odp = max(od, 0.0);
    vec2 dir = normalize(mix(normalize(q + 1e-5), vec2(0.0, 1.0), uSmokeDir) + 1e-5);
    float period = 4.0;
    float ph = fract(uTime / period);
    float n0 = smokeLayer(q, dir, ph * period, vec2(0.0));
    float n1 = smokeLayer(q, dir, fract(ph + 0.5) * period, vec2(17.3, 9.1));
    float n = mix(n1, n0, 1.0 - abs(2.0 * ph - 1.0));

    float radial = exp(-(odp / uReach) * (odp / uReach));
    float above = q.y - OVAL.y * 0.4;
    float width = 0.07 + max(above, 0.0) * 0.5;
    float plume = exp(-q.x * q.x / (width * width)) * smoothstep(-0.3, 0.05, above) * exp(-max(above, 0.0) / (uReach * 3.5));
    plume = max(plume, radial * 0.35);
    float sd = smoothstep(uWisp, uWisp + 0.3, n) * mix(radial, plume, uSmokeDir) * uSmoke;

    vec3 sc = uSmokeCol;
    if (uSmokeMode == 1) sc = total > 1e-4 ? lit / total : tint;
    else if (uSmokeMode == 2) sc = tint;
    else if (uSmokeMode == 3) sc = hue(fract(uTime * uRainbow + q.y * 0.9 + atan(q.y, q.x) / 6.2832));
    smoke = sd * (sc * uSmokeGlow * 0.5 + lit * uSmokeCatch * 0.6);
  }

  col += smoke;

  col *= uExposure;
  col = 1.0 - exp(-col);
  col *= 1.0 - 0.55 * dot(p, p);
  col = pow(col, vec3(1.0 / 2.2));
  col += (hash(gl_FragCoord.xy + fract(uTime) * 91.0) - 0.5) * uGrain / 255.0;
  // The oval is a hole: nothing lights it, no smoke or grain crosses it, and lights pass behind it.
  col *= smoothstep(0.0, 0.002, od);
  outColor = vec4(max(col, 0.0), 1.0);
}`;

    const VERTEX = `#version 300 es
void main() {
    vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
    gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

    const $ = (id) => document.getElementById(id);
    const canvas = $("room");
    const gl = canvas.getContext("webgl2");
    if (!gl) { document.body.append("WebGL2 is not available in this browser."); return; }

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
        "uSmokeScale", "uWisp", "uSmokeGlow", "uSmokeCatch", "uRainbow", "uSmokeMode", "uSmokeCol"]) {
        U[name] = gl.getUniformLocation(program, name);
    }

    const posBuf = new Float32Array(MAX_LIGHTS * 3);
    const colBuf = new Float32Array(MAX_LIGHTS * 3);
    const powBuf = new Float32Array(MAX_LIGHTS);
    const coreBuf = new Float32Array(MAX_LIGHTS);

    function draw(p, t, x, y, w, h) {
        const { lights, breath } = scene(p, t);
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
        gl.uniform1f(U.uSync, p.warmth);
        gl.uniform1f(U.uSyncWarm, p.syncWarm);
        gl.uniform1f(U.uFalloff, p.falloff);
        gl.uniform1f(U.uHalo, p.halo);
        gl.uniform1f(U.uHaloSize, p.haloSize);
        gl.uniform1f(U.uAirGlow, p.airGlow);
        gl.uniform1f(U.uExposure, p.exposure);
        gl.uniform1f(U.uHaze, p.haze);
        gl.uniform1f(U.uGrain, p.grain);
        gl.uniform1f(U.uSmoke, p.smoke * Math.max(0, 1 + p.smokePulse * (breath - 0.5) * 1.6));
        gl.uniform1f(U.uSmokeDir, p.smokeDir);
        gl.uniform1f(U.uReach, p.reach);
        gl.uniform1f(U.uRise, p.rise);
        gl.uniform1f(U.uTurb, p.turbulence);
        gl.uniform1f(U.uSmokeScale, p.smokeScale);
        gl.uniform1f(U.uWisp, p.wisp);
        gl.uniform1f(U.uSmokeGlow, p.smokeGlow);
        gl.uniform1f(U.uSmokeCatch, p.smokeCatch);
        gl.uniform1f(U.uRainbow, p.rainbowSpeed);
        gl.uniform1i(U.uSmokeMode, SMOKE_MODES.indexOf(p.smokeColorMode));
        gl.uniform3fv(U.uSmokeCol, hexToRgb(p.smokeColor));
        gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    // Orbit paths for the next 40 s, drawn on a 2D canvas over the room. Ignores the haze ripple.
    const pathCanvas = $("paths");
    const ctx = pathCanvas.getContext("2d");
    function drawPaths(p, t, w, h) {
        const dpr = devicePixelRatio;
        if (pathCanvas.width !== w || pathCanvas.height !== h) Object.assign(pathCanvas, { width: w, height: h });
        ctx.clearRect(0, 0, w, h);
        if (!p.paths || state.view !== "single") return;
        const frames = Array.from({ length: 401 }, (_, k) => scene(p, t + k * 0.1).lights);
        ctx.lineWidth = dpr;
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, w, h);
        ctx.ellipse(w / 2, h / 2, OVAL[0] * h, OVAL[1] * h, 0, 0, TAU);
        ctx.clip("evenodd");
        frames[0].forEach((now, i) => {
            ctx.strokeStyle = `rgba(${now.color.map((c) => Math.round(c * 255)).join(",")}, 0.35)`;
            ctx.beginPath();
            frames.forEach((lights, k) => {
                const [x, y] = lights[i].pos;
                k ? ctx.lineTo(w / 2 + x * h, h / 2 - y * h) : ctx.moveTo(w / 2 + x * h, h / 2 - y * h);
            });
            ctx.stroke();
        });
        ctx.restore();
    }

    // ---------------------------------------------------------------------------------------------
    // State, controls and views.
    // ---------------------------------------------------------------------------------------------
    const STORAGE_KEY = "breathe.lab.v1";
    const saved = (() => { try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}"); } catch { return {}; } })();
    const state = {
        view: saved.view === "gallery" ? "gallery" : "single",
        preset: Math.min(Math.max(saved.preset ?? 0, 0), PRESETS.length - 1),
        params: { ...presetParams(PRESETS[saved.preset ?? 0] ?? PRESETS[0]), ...(saved.params ?? {}) },
        panel: saved.panel ?? true,
        tour: false,
        tourAt: 0,
    };
    const save = () => localStorage.setItem(STORAGE_KEY, JSON.stringify({
        view: state.view, preset: state.preset, params: state.params, panel: state.panel,
    }));

    const el = (tag, props = {}) => Object.assign(document.createElement(tag), props);
    const rows = [];

    function renderControls() {
        const root = $("lab-controls");
        const open = new Set([...root.querySelectorAll("details[open]")].map((d) => d.dataset.group));
        const firstTime = root.childElementCount === 0;
        root.replaceChildren();
        rows.length = 0;
        let section = null;
        for (const def of PARAMS) {
            if (!section || section.dataset.group !== def.group) {
                section = el("details", { open: firstTime || open.has(def.group) });
                section.dataset.group = def.group;
                section.append(el("summary", { textContent: def.group }));
                root.append(section);
            }
            const row = el("label", { className: `row ${def.kind}`, title: def.hint ?? "" });
            row.append(el("span", { textContent: def.label }), ...control(def));
            rows.push({ def, row });
            section.append(row);
        }
        refreshVisibility();
    }

    function control(def) {
        const p = state.params;
        const changed = () => { save(); refreshVisibility(); stopTour(); };
        if (def.kind === "range") {
            const input = el("input", { type: "range", min: def.min, max: def.max, step: def.step, value: p[def.key] });
            const out = el("output");
            const show = () => { out.textContent = `${+Number(p[def.key]).toFixed(4)}${def.unit ? " " + def.unit : ""}`; };
            input.addEventListener("input", () => { p[def.key] = Number(input.value); show(); changed(); });
            show();
            return [input, out];
        }
        if (def.kind === "select") {
            const select = el("select");
            for (const o of def.options) select.append(el("option", { value: o, textContent: o }));
            select.value = p[def.key];
            select.addEventListener("change", () => { p[def.key] = select.value; changed(); });
            return [select];
        }
        if (def.kind === "color") {
            const input = el("input", { type: "color", value: p[def.key] });
            const out = el("output", { textContent: p[def.key] });
            input.addEventListener("input", () => { p[def.key] = input.value; out.textContent = input.value; changed(); });
            return [input, out];
        }
        const box = el("input", { type: "checkbox", checked: p[def.key] });
        box.addEventListener("change", () => { p[def.key] = box.checked; changed(); });
        return [box];
    }

    function refreshVisibility() {
        for (const { def, row } of rows) row.hidden = def.when ? !def.when(state.params) : false;
    }

    function loadPreset(index, { keepView = false } = {}) {
        state.preset = (index + PRESETS.length) % PRESETS.length;
        state.params = presetParams(PRESETS[state.preset]);
        if (!keepView) state.view = "single";
        syncUi();
        renderControls();
        save();
    }

    function syncUi() {
        $("preset").value = String(state.preset);
        $("blurb").textContent = PRESETS[state.preset].blurb;
        $("view").textContent = state.view === "gallery" ? "Single" : "Gallery";
        $("gallery").hidden = state.view !== "gallery";
        $("lab-panel").hidden = !state.panel || state.view === "gallery";
        $("panel-toggle").classList.toggle("on", state.panel);
        $("tour").classList.toggle("on", state.tour);
    }

    function stopTour() { if (state.tour) { state.tour = false; syncUi(); } }

    // Gallery cells are laid out by the same grid the shader draws into.
    function galleryGrid(w, h) {
        const n = PRESETS.length;
        const cols = Math.ceil(Math.sqrt(n * (w / h) / 1.6));
        return { cols, rows: Math.ceil(n / cols) };
    }
    function buildGallery() {
        const g = $("gallery");
        g.replaceChildren();
        PRESETS.forEach((preset, i) => {
            const cell = el("button", { type: "button" });
            cell.append(el("span", { className: "tag", textContent: preset.tag }));
            const label = el("span", { className: "label", textContent: preset.name });
            label.append(el("small", { textContent: preset.blurb }));
            cell.append(label);
            cell.onclick = () => loadPreset(i);
            g.append(cell);
        });
    }

    PRESETS.forEach((preset, i) => $("preset").append(el("option", { value: String(i), textContent: `${preset.tag} · ${preset.name}` })));
    $("preset").onchange = () => { stopTour(); loadPreset(Number($("preset").value), { keepView: state.view === "gallery" }); };
    $("view").onclick = () => { state.view = state.view === "gallery" ? "single" : "gallery"; stopTour(); syncUi(); save(); };
    $("panel-toggle").onclick = () => { state.panel = !state.panel; syncUi(); save(); };
    $("tour").onclick = () => { state.tour = !state.tour; state.tourAt = performance.now(); if (state.tour) loadPreset(state.preset); syncUi(); };
    $("lab-reset").onclick = () => loadPreset(state.preset);
    $("copy").onclick = async () => {
        const diff = Object.fromEntries(Object.entries(state.params).filter(([k, v]) => DEFAULTS[k] !== v));
        await navigator.clipboard.writeText(JSON.stringify(diff, null, 2));
        $("copy").textContent = "Copied";
        setTimeout(() => { $("copy").textContent = "Copy settings"; }, 1200);
    };
    $("paste").onclick = async () => {
        try {
            const values = JSON.parse(await navigator.clipboard.readText());
            state.params = { ...DEFAULTS, ...values };
            renderControls();
            save();
        } catch {
            $("paste").textContent = "Not settings";
            setTimeout(() => { $("paste").textContent = "Paste"; }, 1200);
        }
    };
    addEventListener("keydown", (e) => {
        if (e.target.matches("input, select") && e.key !== "Escape") return;
        if (e.key === "g") $("view").click();
        else if (e.key === "h") $("panel-toggle").click();
        else if (e.key === " ") { e.preventDefault(); $("tour").click(); }
        else if (e.key === "ArrowRight") { stopTour(); loadPreset(state.preset + 1); }
        else if (e.key === "ArrowLeft") { stopTour(); loadPreset(state.preset - 1); }
    });

    buildGallery();
    syncUi();
    renderControls();

    const TOUR_MS = 9000;
    const start = performance.now();
    function frame(now) {
        const dpr = devicePixelRatio;
        const w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
        if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
        const t = (now - start) / 1000;

        if (state.tour && now - state.tourAt > TOUR_MS) {
            state.tourAt = now;
            loadPreset(state.preset + 1);
        }

        if (state.view === "gallery") {
            const { cols, rows: rowCount } = galleryGrid(w, h);
            const g = $("gallery");
            g.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
            g.style.gridTemplateRows = `repeat(${rowCount}, 1fr)`;
            gl.clearColor(0, 0, 0, 1);
            gl.clear(gl.COLOR_BUFFER_BIT);
            PRESETS.forEach((preset, i) => {
                const cx = i % cols, cy = Math.floor(i / cols);
                const x0 = Math.round((cx * w) / cols), x1 = Math.round(((cx + 1) * w) / cols);
                const y1 = h - Math.round((cy * h) / rowCount), y0 = h - Math.round(((cy + 1) * h) / rowCount);
                draw(presetParams(preset), t, x0, y0, x1 - x0, y1 - y0);
            });
        } else {
            draw(state.params, t, 0, 0, w, h);
        }
        drawPaths(state.params, t, w, h);
        requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
})();
