// Draws the meditation room full screen behind the page. A classic script, not a module, so it
// still runs when index.html is opened straight from disk.
//
// scene.js draws the look in look.js using one light per phone, the room's sync level, and its clock.
// To keep changes from the Look section of the Tune panel, press "Copy for room" and paste over look.js.
(() => {
    const { MAX_LIGHTS, withDefaults, rateFactor, stageProgress, stageEnd, createRenderer } = window.Breathe;
    const { LookControls } = window;

    // Tune panel edits are kept in this browser across reloads, but only while look.js still says
    // what it said when they were made: a new look.js wins over older local edits.
    const STORAGE_KEY = "breathe.room.look.v1";
    const fromFile = () => withDefaults(window.BREATHE_LOOK ?? {});
    const base = JSON.stringify(LookControls.allSettings(fromFile()));
    const look = (() => {
        try {
            const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
            // Compare only current settings so older saves can still match look.js.
            if (saved && JSON.stringify(LookControls.allSettings(JSON.parse(saved.base))) === base) {
                return LookControls.allSettings(withDefaults(saved.params));
            }
        } catch {
            // Use the file settings if browser storage is unavailable or unreadable.
        }
        return fromFile();
    })();
    const save = () => localStorage.setItem(STORAGE_KEY, JSON.stringify({ base, params: look }));

    const panel = document.getElementById("panel");
    const lookControls = document.getElementById("look-controls");
    const renderControls = () => lookControls && LookControls.render(lookControls, look, { open: "none", onChange: save });
    renderControls();
    document.getElementById("copy-room")?.addEventListener("click", async (e) => {
        await navigator.clipboard.writeText(LookControls.lookFile(look));
        e.target.textContent = "Copied look.js";
        setTimeout(() => { e.target.textContent = "Copy for room"; }, 1200);
    });
    document.getElementById("look-reset")?.addEventListener("click", () => {
        Object.assign(look, fromFile());
        localStorage.removeItem(STORAGE_KEY);
        renderControls();
    });

    const canvas = document.getElementById("room");
    const gl = canvas.getContext("webgl2");
    if (!gl) return;
    const draw = createRenderer(gl);

    // desktop.js sends one brightness per phone, 0 (exhaled) to 1 (inhaled), every frame. Anything
    // past MAX_LIGHTS or outside 0..1 is cut off, since each light costs work on every pixel.
    let levels = [];
    window.addEventListener("room:lights", (e) => {
        const sent = Array.isArray(e.detail) ? e.detail : [];
        levels = sent.slice(0, MAX_LIGHTS).map((v) => Math.max(Math.min(Number(v) || 0, 1), 0));
    });

    // Each phone's breaths per minute, in the same order as the lights, null until it has counted
    // two breaths. Each light orbits at the speed its own rate sets (rateFactor in scene.js). A rate
    // changes once per breath, so each light eases to its new speed over a few seconds instead of
    // lurching, and keeps its own orbit time (travel) that the speed runs forward. A new light
    // starts on the room clock, where it would have been at Speed.
    const RATE_EASE_S = 3;
    let rates = [];
    let travel = [];
    let speeds = [];
    window.addEventListener("room:rates", (e) => { rates = Array.isArray(e.detail) ? e.detail : []; });
    function moveLights(t, dt) {
        const n = levels.length;
        travel.length = Math.min(travel.length, n);
        speeds.length = Math.min(speeds.length, n);
        const ease = 1 - Math.exp(-dt / RATE_EASE_S);
        for (let i = 0; i < n; i++) {
            const target = rateFactor(look, Number(rates[i]) || null);
            if (travel[i] === undefined) { travel[i] = t; speeds[i] = target; }
            speeds[i] += (target - speeds[i]) * ease;
            travel[i] += dt * speeds[i];
        }
    }

    // How far the room has changed because everyone is breathing together, 0..1, from desktop.js.
    let sync = 0;
    window.addEventListener("room:sync", (e) => { sync = Math.max(Math.min(Number(e.detail) || 0, 1), 0); });

    // Whether the room counts as breathing together right now, from desktop.js. While it does, the
    // oval's smoke stages in: inner, then middle, then outer (see stageAmounts in scene.js). Once it
    // stops, the stages run back down, outer first, look.stageFall times as fast.
    let held = false;
    let staged = 0; // seconds of staging built up
    window.addEventListener("room:held", (e) => { held = Boolean(e.detail); });

    // The room's clock counts from when the room opened, sent by desktop.js, so every screen in a
    // room shows the lights at the same point in their orbit. Until then it counts from page load.
    let start = 0;
    window.addEventListener("room:clock", (e) => {
        start = performance.now() - (Number(e.detail) || 0);
        travel = []; // lights start over from the room clock
    });

    // If this computer's GPU cannot keep up, frames run long and the browser shows them half drawn,
    // filling from the bottom up. When most recent frames take over SLOW_MS, the room draws at a
    // lower resolution and the browser stretches it to fill the screen; the soft smoke barely
    // changes. It steps down to MIN_SCALE at most, and does not step back up until a reload.
    // The Tune readout's render line shows where it settled (desktop.js reads window.roomStats).
    // A screen that refreshes at 30 Hz spaces even perfect frames 33 ms apart, so slow is measured
    // against the screen's own pace too: half again its fastest run of frames. That pace is capped at
    // 34 ms, so a GPU that is slow from the very first frame still counts as slow.
    const SLOW_MS = 25;
    const MIN_SCALE = 0.5;
    const stats = (window.roomStats = { scale: 1, frameMs: 0, width: 0, height: 0 });
    let slowShare = 0; // recent share of slow frames, averaged over about a second
    let screenMs = 34; // the screen's pace: the fastest average over a run of 30 frames
    let run = { ms: 0, frames: 0 };

    let last = performance.now();
    function frame(now) {
        const frameMs = now - last;
        stats.frameMs += (frameMs - stats.frameMs) * 0.05;
        if (frameMs < 250) { // skip a hidden tab's gap
            run = { ms: run.ms + frameMs, frames: run.frames + 1 };
            if (run.frames === 30) { screenMs = Math.min(screenMs, run.ms / 30); run = { ms: 0, frames: 0 }; }
            const slow = frameMs > Math.max(SLOW_MS, screenMs * 1.5);
            slowShare += ((slow ? 1 : 0) - slowShare) / 60;
        }
        if (slowShare > 0.5 && stats.scale > MIN_SCALE) {
            stats.scale = Math.max(MIN_SCALE, stats.scale * 0.8);
            slowShare = 0;
            console.info(`room: frames slow, drawing at ${Math.round(stats.scale * 100)}% resolution`);
        }
        const w = Math.round(canvas.clientWidth * stats.scale);
        const h = Math.round(canvas.clientHeight * stats.scale);
        if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
        Object.assign(stats, { width: w, height: h });
        const dt = Math.min(frameMs / 1000, 0.25); // a hidden tab does not jump the stages
        last = now;
        staged = Math.min(Math.max(staged + (held ? dt : -dt * look.stageFall), 0), stageEnd(look));
        // How far each smoke ring has come in, for the sound (audio.js), which steps its carrier up a ring at a time.
        dispatchEvent(new CustomEvent("room:stages", { detail: stageProgress(look, staged) }));
        const t = (now - start) / 1000;
        moveLights(t, dt);
        draw(look, t, { w, h, levels, travel, sync, held: staged });
        if (lookControls && !panel.hidden) LookControls.updateWheels(lookControls, look, t);
        requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
})();
