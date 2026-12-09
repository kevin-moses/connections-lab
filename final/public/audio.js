// The room's sound, played with Tone.js (window.Tone, loaded by index.html) through headphones.
// sound.js decides what the room should sound like; this file builds the graph and glides it there.
//
//   pad (detuned saws and/or pink noise) → low-pass filter ─┐
//   left sine (carrier)       → pan left  ┐                 ├→ master → fade → limiter → out
//   right sine (carrier+beat) → pan right ┴→ binaural gain ─┘
//
// The binaural pair skips the filter: on an exhale the cutoff drops to about the carrier, and the
// filter would swallow the beat.
//
// Browsers only start audio from a click or key press, so nothing is built until start() is called
// from one (bindSoundButton below wires a button to it). The lab (lab-sound.js) plays the same sound
// from its simulated people. Every screen in a room gets the same phone samples and computes the same room:lights
// and room:sync, so everyone listening hears the same sound state without any extra socket events.
import { soundTargets } from "/sound.js";

const UPDATE_MS = 100; // how often the sound follows the room; each change glides, so no clicks
const GLIDE_S = 0.2;
const PITCH_GLIDE_S = 0.5; // the beat speeds up and slows down smoothly
const Q_GLIDE_S = 2; // room:held flickers at the edges of a sync, so the resonance eases in and out
const FADE_IN_S = 3;
const FADE_OUT_S = 1.5;
const LIMIT_DB = -3; // nothing past this reaches the headphones
// Pad source levels for each Pad setting: [detuned saws, pink noise].
const PADS = { saws: [1, 0], noise: [0, 1], both: [0.7, 0.7] };

export function createAudio(params) {
    const Tone = window.Tone;
    const room = { levels: [], sync: 0, held: false, stages: [] };
    addEventListener("room:lights", (e) => { room.levels = Array.isArray(e.detail) ? e.detail : []; });
    addEventListener("room:sync", (e) => { room.sync = Number(e.detail) || 0; });
    addEventListener("room:held", (e) => { room.held = Boolean(e.detail); });
    addEventListener("room:stages", (e) => { room.stages = Array.isArray(e.detail) ? e.detail : []; });

    // available: Tone.js loaded. running: started and not stopped. targets: what sound.js asked for
    // last, kept current even while silent so the Tune readout shows the mapping.
    const state = { available: Boolean(Tone), running: false, targets: soundTargets(room, params) };
    let graph = null;
    let stopTimer = null;

    function build() {
        const t = state.targets;
        const carrier = t.carrier;
        const limiter = new Tone.Limiter(LIMIT_DB).toDestination();
        // fade is start() and stop(); master is sound.js's volume. Kept apart so the 10 Hz updates
        // never cut a fade short.
        const fade = new Tone.Gain(0).connect(limiter);
        const master = new Tone.Gain(t.masterGain).connect(fade);

        const filter = new Tone.Filter({ type: "lowpass", rolloff: -24, frequency: t.cutoff, Q: t.q }).connect(master);
        const saws = new Tone.Gain(0).connect(filter);
        const noise = new Tone.Gain(0).connect(filter);
        // An octave under the carrier, so the pad and the beat sit in one chord.
        const pad = new Tone.FatOscillator({ frequency: carrier / 2, type: "sawtooth", count: 3, spread: 30, volume: -14 }).connect(saws);
        const pink = new Tone.Noise({ type: "pink", volume: -10 }).connect(noise);

        const binaural = new Tone.Gain(t.binauralGain).connect(master);
        const left = new Tone.Oscillator(carrier, "sine").connect(new Tone.Panner(-1).connect(binaural));
        const right = new Tone.Oscillator(carrier + t.beatHz, "sine").connect(new Tone.Panner(1).connect(binaural));

        return { fade, master, filter, saws, noise, pad, binaural, left, right, sources: [pad, pink, left, right] };
    }

    function apply(glide) {
        const t = state.targets;
        const carrier = t.carrier;
        graph.filter.frequency.rampTo(t.cutoff, glide);
        graph.filter.Q.rampTo(t.q, Math.max(glide, Q_GLIDE_S));
        graph.binaural.gain.rampTo(t.binauralGain, glide);
        graph.master.gain.rampTo(t.masterGain, glide);
        graph.left.frequency.rampTo(carrier, PITCH_GLIDE_S);
        graph.right.frequency.rampTo(carrier + t.beatHz, PITCH_GLIDE_S);
        graph.pad.frequency.rampTo(carrier / 2, PITCH_GLIDE_S);
        const [saws, noise] = PADS[params.soundPad] ?? PADS.saws;
        graph.saws.gain.rampTo(saws, glide);
        graph.noise.gain.rampTo(noise, glide);
    }

    setInterval(() => {
        state.targets = soundTargets(room, params);
        if (state.running) apply(GLIDE_S);
    }, UPDATE_MS);

    return {
        state,
        // Call from a click or key press. Resolves false if Tone.js did not load.
        async start() {
            if (!Tone) return false;
            await Tone.start();
            clearTimeout(stopTimer);
            graph ??= build();
            const now = Tone.now();
            for (const source of graph.sources) if (source.state !== "started") source.start(now);
            state.running = true;
            state.targets = soundTargets(room, params);
            apply(0.05);
            graph.fade.gain.rampTo(1, FADE_IN_S);
            return true;
        },
        // Fades out, then stops the sources so the computer does no audio work while silent.
        stop() {
            if (!graph || !state.running) return;
            state.running = false;
            graph.fade.gain.rampTo(0, FADE_OUT_S);
            stopTimer = setTimeout(() => { for (const source of graph.sources) source.stop(); }, FADE_OUT_S * 1000 + 100);
        },
    };
}

// Turns the sound on and off from a button. Its click is the gesture browsers need before audio
// can play. labels: the button's text while off and while on. Marked .on while playing.
export function bindSoundButton(button, audio, labels) {
    const show = () => {
        const { available, running } = audio.state;
        button.disabled = !available;
        button.textContent = available ? (running ? labels.on : labels.off) : "Sound unavailable";
        button.classList.toggle("on", running);
        button.setAttribute("aria-pressed", String(running));
    };
    button.addEventListener("click", async () => {
        if (audio.state.running) audio.stop();
        else await audio.start();
        show();
    });
    show();
}
