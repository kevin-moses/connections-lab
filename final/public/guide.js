// The 4-7-8 breathing guide along the bottom of the screen: breathe in for 4 s, hold for 7, breathe
// out for 8. The dots below count each step's seconds right on time; the word comes in a second
// late, giving people a beat to switch. It runs on the room's clock, like room.js, so every screen
// in a room shows the same step, and the room's swell rises and falls with it. It stays hidden while the pairing card shows
// (see style.css). A classic script, so it runs from disk too.
(() => {
    // Keep in step with breathCurve in scene.js, which swells the room to the same timing.
    const STEPS = [
        { word: "breathe in", seconds: 4 },
        { word: "hold", seconds: 7 },
        { word: "breathe out", seconds: 8 },
    ];
    const WORD_DELAY_S = 1; // the word stays blank for this long at the start of each step
    const CYCLE = STEPS.reduce((sum, s) => sum + s.seconds, 0);

    const word = document.getElementById("guide-word");
    const count = document.getElementById("guide-count");
    if (!word || !count) return;

    let start = performance.now();
    window.addEventListener("room:clock", (e) => { start = performance.now() - (Number(e.detail) || 0); });

    // The word fades out as its step ends and the next fades in WORD_DELAY_S into the next step. One
    // dot fades in at the start of each second of the step, and the row fades away as the step
    // ends. Every dot for the step is laid out, unseen, when the step starts, so the row is centred
    // once and the dots never shift as they appear. Fades out start FADE_MS early, so the next row
    // arrives right on its second.
    const FADE_MS = 300;
    const at = (ms) => {
        let x = ((ms / 1000) % CYCLE + CYCLE) % CYCLE;
        let step = 0;
        while (x >= STEPS[step].seconds) x -= STEPS[step++].seconds;
        return { step, word: x >= WORD_DELAY_S ? STEPS[step].word : "", dots: Math.floor(x) + 1 };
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
        count.replaceChildren(...Array.from({ length: STEPS[step].seconds }, dot));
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
