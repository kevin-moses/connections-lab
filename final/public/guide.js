// The 4-7-8 breathing guide along the bottom of the screen: breathe in for 4 s, hold for 7, breathe
// out for 8, with a blank second after each step to give people time to switch. It runs on the room's clock, like room.js, so every screen in a room shows the same
// step, and the room's swell rises and falls with it. It stays hidden while the pairing card shows
// (see style.css). A classic script, so it runs from disk too.
(() => {
    // Keep in step with breathCurve in scene.js, which swells the room to the same timing.
    const PAUSE = { word: "", seconds: 1 };
    const STEPS = [
        { word: "breathe in", seconds: 4 }, PAUSE,
        { word: "hold", seconds: 7 }, PAUSE,
        { word: "breathe out", seconds: 8 }, PAUSE,
    ];
    const CYCLE = STEPS.reduce((sum, s) => sum + s.seconds, 0);

    const word = document.getElementById("guide-word");
    const count = document.getElementById("guide-count");
    if (!word || !count) return;

    let start = performance.now();
    window.addEventListener("room:clock", (e) => { start = performance.now() - (Number(e.detail) || 0); });

    // The word fades out, changes, and fades back in. Below it, one dot fades in for each second of
    // the step, and the row fades away as the step ends. Every dot for the step is laid out, unseen,
    // when the step starts, so the row is centred once and the dots never shift as they appear. Fades out start FADE_MS early, so the next
    // word arrives right on its second.
    const FADE_MS = 300;
    const at = (ms) => {
        let x = ((ms / 1000) % CYCLE + CYCLE) % CYCLE;
        let step = 0;
        while (x >= STEPS[step].seconds) x -= STEPS[step++].seconds;
        const { word } = STEPS[step];
        return { step, word, dots: word ? Math.floor(x) + 1 : 0 };
    };
    function fade(el, text) {
        if (el.dataset.next === text) return;
        el.dataset.next = text;
        el.classList.add("out");
        setTimeout(() => {
            el.textContent = el.dataset.next;
            el.classList.remove("out");
        }, FADE_MS);
    }

    const dot = () => Object.assign(document.createElement("span"), { className: "dot", textContent: "." });
    let dotStep = null; // the step the dots are counting, or null while the row fades away
    function layOut(step) {
        count.replaceChildren(...Array.from({ length: STEPS[step].word ? STEPS[step].seconds : 0 }, dot));
        dotStep = step;
    }
    function updateDots(t) {
        const next = at(t + FADE_MS);
        if (dotStep !== null && next.step !== dotStep) {
            dotStep = null;
            count.classList.add("out");
            setTimeout(() => {
                layOut(next.step);
                count.classList.remove("out");
            }, FADE_MS);
        }
        const now = at(t);
        if (now.step !== dotStep) return;
        [...count.children].forEach((d, k) => d.classList.toggle("on", k < now.dots));
    }

    const first = at(performance.now() - start);
    word.textContent = word.dataset.next = first.word;
    layOut(first.step);
    function frame(now) {
        fade(word, at(now - start + FADE_MS).word);
        updateDots(now - start);
        requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
})();
