// The calibration room: the first thing a screen shows. A black screen with the pairing QR code in
// the middle and the setup steps on the right. Once this screen's own phone (the one that scanned
// its QR code) is streaming, the person takes one sample breath, in and then out. That breath
// shows which way the phone reads: held screen facing in, top up, the signal rises on a breath in,
// but a phone held the other way round reads backwards. The answer goes to the server, so every
// screen in the room reads that phone the same way. Then Join the room shows the room itself.
//
// desktop.js owns the phones and their detectors; this file only reads them, through mine(), and
// calls tick() once a frame.

const IN_S = 4; // the sample breath: breathe in for this long...
const OUT_S = 5; // ...then out for this long
// Where the person is full: the last half second of the breath in and the first 1.5 s of the breath
// out, since a slow breath is still filling as the prompt switches and the detector smooths. Where
// they are empty: the last second of the breath out.
const FULL_S = [IN_S - 0.5, IN_S + 1.5];
const EMPTY_S = [IN_S + OUT_S - 1, IN_S + OUT_S];
// Half the gap between full and empty, in the detector's -1..1, that counts as a breath. Simulated
// people score 0.56 at the least, a still phone 0.02 at the most (scripts/check-calibrate.js).
const MIN_SWING = 0.25;

// What the side panel says at each step. show lists which controls appear.
// Every step show() is asked for must be here, or the page stops: pair is the one before this
// screen's phone has scanned its QR code, and says nothing.
const STEPS = {
    pair: { title: "", show: [] },
    start: { title: "Press Start on your phone", show: [] },
    settle: { title: "Breathe normally", show: ["meter"] },
    ready: { title: "", show: ["meter", "sample"] },
    in: { title: "Breathe in…", show: ["meter"] },
    out: { title: "…and out", show: ["meter"] },
    retry: { title: "Didn't catch that", show: ["meter", "sample"] },
    done: { title: "you're calibrated", show: ["meter", "join", "redo"] },
};

// Did the signal follow the sample breath: up while breathing in, down while breathing out?
// values: [seconds since the sample began, the detector's value]. By the end of the breath in the
// person is full, and by the end of the breath out empty, however they got there: from the top or
// the bottom of a breath, quickly or slowly, a beat early or late. So it compares the signal at
// those two moments. Returns half their difference, -1..1: positive when the phone reads forwards,
// negative when it reads backwards, or null when there was no clear breath.
// Pure, for scripts/check-calibrate.js.
export function judgeSample(values) {
    const mean = (from, to) => {
        const inside = values.filter(([s]) => s >= from && s < to).map(([, v]) => v);
        return inside.length ? inside.reduce((a, b) => a + b, 0) / inside.length : null;
    };
    const full = mean(...FULL_S);
    const empty = mean(...EMPTY_S);
    if (full === null || empty === null) return null;
    const swing = (full - empty) / 2;
    return Math.abs(swing) >= MIN_SWING ? swing : null;
}
export const SAMPLE_S = { in: IN_S, out: OUT_S };

// mine(): this screen's phone, { id, reading, level }, or null. live: whether it is streaming.
// calibrated(phone, backwards): tell the room how that phone's sample breath read. onJoin: show the room.
export function createCalibration({ mine, live, calibrated, onJoin }) {
    const $ = (id) => document.getElementById(id);
    let step = null;
    let sample = null; // { phone, startedAt, values: [[seconds, value]] }
    let done = null; // the phone id last calibrated here

    function show(next) {
        if (next === step) return;
        step = next;
        const s = STEPS[next];
        $("cal-title").textContent = s.title;
        $("cal-meter").hidden = !s.show.includes("meter");
        $("cal-sample").hidden = !s.show.includes("sample");
        $("cal-join").hidden = !s.show.includes("join");
        $("cal-redo").hidden = !s.show.includes("redo");
        $("cal-skip").hidden = s.show.includes("join");
    }

    function runSample(phone, now) {
        const seconds = (now - sample.startedAt) / 1000;
        if (phone?.id !== sample.phone || !live()) {
            sample = null;
            return show("retry");
        }
        if (phone.reading) sample.values.push([seconds, phone.reading.value]);
        if (seconds < IN_S) return show("in");
        if (seconds < IN_S + OUT_S) return show("out");
        const swing = judgeSample(sample.values);
        sample = null;
        if (swing === null) return show("retry");
        calibrated(phone, swing < 0);
        done = phone.id;
        show("done");
    }

    function tick(now) {
        if (document.body.classList.contains("in-room")) return;
        const phone = mine();
        const level = phone?.level ?? 0;
        $("cal-meter").style.setProperty("--level", level.toFixed(3));
        if (sample) return runSample(phone, now);
        if (!phone) return show("pair");
        if (!live()) return show("start");
        if (done === phone.id) return show("done");
        if (!phone.reading || phone.reading.phase === "calibrating") return show("settle");
        if (step !== "retry") show("ready");
    }

    function startSample() {
        const phone = mine();
        if (!phone || !live()) return;
        sample = { phone: phone.id, startedAt: performance.now(), values: [] };
        show("in");
    }

    function join() {
        document.body.classList.add("in-room");
        onJoin?.();
    }

    $("cal-sample").onclick = startSample;
    $("cal-redo").onclick = () => { done = null; startSample(); };
    $("cal-join").onclick = join;
    $("cal-skip").onclick = join;
    show("pair");

    return {
        tick,
        // Back to the calibration room, from the Tune panel.
        reopen: () => document.body.classList.remove("in-room"),
    };
}
