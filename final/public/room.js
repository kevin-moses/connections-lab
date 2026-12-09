// Draws the meditation room full screen behind the page. A classic script, not a module, so it
// still runs when index.html is opened straight from disk.
//
// The look is look.js, drawn by scene.js, the same code the lab (lab.html) draws with. This file
// feeds the scene what the room knows: one light per phone, how in step everyone is, and the
// room's clock. The Look section of the Tune panel changes the look live; to keep a change, press
// "Copy for room" there (or in the lab) and paste over look.js.
(() => {
    const { MAX_LIGHTS, withDefaults, stageEnd, createRenderer } = window.Breathe;
    const { LookControls } = window;

    // Tune panel edits are kept in this browser across reloads, but only while look.js still says
    // what it said when they were made: a new look.js wins over older local edits.
    const STORAGE_KEY = "breathe.room.look.v1";
    const fromFile = () => withDefaults(window.BREATHE_LOOK ?? {});
    const base = JSON.stringify(LookControls.allSettings(fromFile()));
    const saved = (() => { try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || "null"); } catch { return null; } })();
    const look = saved?.base === base ? withDefaults(saved.params) : fromFile();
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
    window.addEventListener("room:clock", (e) => { start = performance.now() - (Number(e.detail) || 0); });

    let last = performance.now();
    function frame(now) {
        const w = canvas.clientWidth;
        const h = canvas.clientHeight;
        if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
        const dt = Math.min((now - last) / 1000, 0.25); // a hidden tab does not jump the stages
        last = now;
        staged = Math.min(Math.max(staged + (held ? dt : -dt * look.stageFall), 0), stageEnd(look));
        const t = (now - start) / 1000;
        draw(look, t, { w, h, levels, sync, held: staged });
        if (lookControls && !panel.hidden) LookControls.updateWheels(lookControls, look, t);
        requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
})();
