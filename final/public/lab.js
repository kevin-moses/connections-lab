// Breathe lab: a sandbox for trying new looks for the room without phones. Each light breathes on a
// synthetic sine, so every frame is a pure function of time and the settings. The gallery draws
// every preset side by side; the single view draws one, with the Tune panel driving it live.
// The settings, scene and shader are scene.js's, the same ones the room draws with, and "Copy for
// room" writes out look.js, so what the lab shows is what the room shows.
(() => {
    const { OVAL, TAU, withDefaults, simulatedLevels, simulatedTravel, scene, stageProgress, stageEnd, createRenderer } = window.Breathe;
    const { LookControls } = window;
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

        { name: "Room now", tag: "mine", blurb: "Exactly what the room shows: the settings in look.js.", values: window.BREATHE_LOOK ?? {} },
        { name: "Turrell cycle", tag: "color", blurb: "The room, with the lights and three smoke bands around the oval, inner, middle and outer, each on its own five-color cycle.",
            values: { count: 5, bpm: 5.5, phaseSpread: 0.5, orbit: "3d ellipse", speed: 0.35, speedSpread: 0.3, radiusX: 0.52, radiusY: 0.31,
                perspective: 0.4, behindDim: 0.3, alternate: true, color: "#ffedff", dim: 0.08, bright: 1.81, falloff: 4.2, airGlow: 0.02,
                exposure: 0.75, smoke: 1.98, smokeColor: "#ff0000", smokeDir: 0.05, reach: 0.03, rise: 0.08, turbulence: 1, smokeScale: 1,
                wisp: 0.18, smokeGlow: 2.53, smokeCatch: 0.67, smokePulse: 0.25, haze: 0.28, grain: 0.81, colorMode: "cycle", cycleSeconds: 20, cycleHold: 0.25, cycleOffset: 0, syncWarm: 0.5, smokeColorMode: "cycle", smokeOffset: 0.1, middle: 1, middleWidth: 0.05, inner: 1, innerReach: 0.05, innerWisp: 0.36, innerGlow: 1.3, innerScale: 3.5 } },
        { name: "Your pick, 3D orbit", tag: "mine", blurb: "Your pick's look on fixed rings: each light crosses in front of the oval, then behind it.",
            values: { bpm: 8, phaseSpread: 0.45, orbit: "3d ellipse", speed: 0.35, speedSpread: 0.3, radiusX: 0.42, radiusY: 0.1,
                ringAngle: -12, ringSpread: 90, frontPass: true, perspective: 0.4, behindDim: 0.3, alternate: true,
                color: "#ffedff", smoke: 1.44, smokeColor: "#ff0000", smokeDir: 0, reach: 0.04, rise: 0.06, turbulence: 1.8,
                smokeScale: 3.4, wisp: 0.18, smokeGlow: 1.59, smokeCatch: 0, smokePulse: 0, haze: 0.32, grain: 2.31, paths: true } },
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
    const presetParams = (preset) => withDefaults(preset.values);

    const $ = (id) => document.getElementById(id);
    const canvas = $("room");
    const gl = canvas.getContext("webgl2");
    if (!gl) { document.body.append("WebGL2 is not available in this browser."); return; }
    const render = createRenderer(gl);
    // One frame of settings p: simulated people, and the Room sync and staging sliders standing in for the room's.
    // Each simulated person orbits at the speed their own pace sets (Breath sets speed).
    const people = (p, t) => {
        const levels = simulatedLevels(p, t);
        return { levels, travel: simulatedTravel(p, t, levels.length) };
    };
    const draw = (p, t, x, y, w, h) => render(p, t, { x, y, w, h, ...people(p, t), sync: p.warmth, held: p.heldFor });
    const labScene = (p, t) => { const { levels, travel } = people(p, t); return scene(p, t, levels, travel); };

    // Orbit paths for the next 40 s, drawn on a 2D canvas over the room. Ignores the haze ripple.
    const pathCanvas = $("paths");
    const ctx = pathCanvas.getContext("2d");
    function drawPaths(p, t, w, h) {
        const dpr = devicePixelRatio;
        if (pathCanvas.width !== w || pathCanvas.height !== h) Object.assign(pathCanvas, { width: w, height: h });
        ctx.clearRect(0, 0, w, h);
        if (!p.paths || state.view !== "single") return;
        const frames = Array.from({ length: 401 }, (_, k) => labScene(p, t + k * 0.1).lights);
        ctx.lineWidth = dpr;
        // Two passes: the near half of each path (when lights pass in front) over everything, then
        // the rest with the oval cut out, so the lines hide behind it just as the lights do.
        for (const near of p.frontPass ? [true, false] : [false]) {
            ctx.save();
            if (!near) {
                ctx.beginPath();
                ctx.rect(0, 0, w, h);
                ctx.ellipse(w / 2, h / 2, OVAL[0] * h, OVAL[1] * h, 0, 0, TAU);
                ctx.clip("evenodd");
            }
            frames[0].forEach((now, i) => {
                ctx.strokeStyle = `rgba(${now.color.map((c) => Math.round(c * 255)).join(",")}, 0.35)`;
                ctx.beginPath();
                let drawing = false;
                frames.forEach((lights, k) => {
                    const [x, y, z] = lights[i].pos;
                    const inPass = !p.frontPass || (z > 0) === near;
                    if (!inPass) { drawing = false; return; }
                    const sx = w / 2 + x * h, sy = h / 2 - y * h;
                    drawing ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy);
                    drawing = true;
                });
                ctx.stroke();
            });
            ctx.restore();
        }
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
    const renderControls = () => LookControls.render($("lab-controls"), state.params, {
        lab: true, onChange: () => { save(); stopTour(); },
    });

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
    const flash = (id, text, back) => { $(id).textContent = text; setTimeout(() => { $(id).textContent = back; }, 1200); };
    $("copy").onclick = async () => {
        await navigator.clipboard.writeText(JSON.stringify(LookControls.allSettings(state.params), null, 2));
        flash("copy", "Copied", "Copy settings");
    };
    $("copy-room").onclick = async () => {
        await navigator.clipboard.writeText(LookControls.lookFile(state.params));
        flash("copy-room", "Copied look.js", "Copy for room");
    };
    $("paste").onclick = async () => {
        try {
            state.params = withDefaults(LookControls.parseSettings(await navigator.clipboard.readText()));
            renderControls();
            save();
        } catch {
            flash("paste", "Not settings", "Paste");
        }
    };
    addEventListener("keydown", (e) => {
        if (e.target.matches("input, select") && e.key !== "Escape") return;
        if (e.key === "g") $("view").click();
        else if (e.key === "h") $("panel-toggle").click();
        else if (e.key === "s") $("sound")?.click();
        else if (e.key === " ") { e.preventDefault(); $("tour").click(); }
        else if (e.key === "ArrowRight") { stopTour(); loadPreset(state.preset + 1); }
        else if (e.key === "ArrowLeft") { stopTour(); loadPreset(state.preset - 1); }
    });

    buildGallery();
    syncUi();
    renderControls();

    // The lab's sound (lab-sound.js) hears the simulated people the way the room's hears phones:
    // through the same room:* events desktop.js and room.js send. Room sync stands in for the sync
    // amount, and the room counts as together while it is above 0. While it does, the rings stage in
    // over time and run back down once it drops to 0, by the same rules as room.js, so the sound's
    // carrier climbs and falls as it will in the room. Preview: synced still sets only what is drawn.
    // The single view's settings play, even in the gallery.
    let soundStaged = 0; // seconds of staging built up
    let soundLast = performance.now();
    function tellSound(p, t, now) {
        const held = p.warmth > 0;
        const dt = Math.min((now - soundLast) / 1000, 0.25);
        soundLast = now;
        soundStaged = Math.min(Math.max(soundStaged + (held ? dt : -dt * p.stageFall), 0), stageEnd(p));
        dispatchEvent(new CustomEvent("room:lights", { detail: simulatedLevels(p, t) }));
        dispatchEvent(new CustomEvent("room:sync", { detail: p.warmth }));
        dispatchEvent(new CustomEvent("room:held", { detail: held }));
        dispatchEvent(new CustomEvent("room:stages", { detail: stageProgress(p, soundStaged) }));
    }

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
        tellSound(state.params, t, now);
        LookControls.updateWheels($("lab-panel"), state.params, t);
        requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
})();
