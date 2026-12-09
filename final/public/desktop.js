import { io } from "/socket.io/socket.io.esm.min.js";
import { createDetector } from "/breath.js";
import { loadParams, renderControls, resetParams } from "/params.js";
import { TICK_MS, createSyncTimer, inStep, measure, trailLength } from "/sync.js";
import { bindSoundButton, createAudio } from "/audio.js";

const $ = (id) => document.getElementById(id);
const socket = io();
const params = loadParams();
// The room's sound follows the room:* events this file sends. Browsers only allow audio after a
// click or key press, so the button under the QR code starts it.
const audio = createAudio(params);
bindSoundButton($("sound"), audio, { off: "Turn on sound", on: "Sound on · turn off" });

// Connection status: no phone, paired but not streaming, or receiving samples.
const STATUS = {
    waiting: { text: "waiting for phone", live: false, pair: true },
    paired: { text: "phone paired, press Start on it", live: false, pair: true },
    live: { text: "live", live: true, pair: false },
};
const STALE_MS = 2000;

let status = "waiting";
const syncTimer = createSyncTimer();
let sync = { togetherMs: null, slipping: false, held: false, amount: 0 };
let syncMeasure = { breathing: 0, apart: 0, match: 0 };
let lastTick = performance.now();
// One entry per phone, keyed by socket id, in the order the phones joined. Every phone has its own
// detector and drives its own light. The Tune panel's readout shows the first phone.
let phones = new Map();
let rate = { count: 0, since: performance.now(), hz: 0 };

// trail holds the phone's light level once per sync tick while it streams, for sync.js to compare.
const newPhone = () => ({ detector: createDetector(), reading: null, lastSampleAt: 0, level: 0, trail: [] });
const firstPhone = () => phones.values().next().value;

function forget(phone) {
    phone.detector.reset();
    phone.reading = null;
    phone.trail = [];
}

function setStatus(next) {
    if (next === status) return;
    status = next;
    const s = STATUS[next];
    $("status").textContent = s.text;
    $("status").classList.toggle("live", s.live);
    $("pair").hidden = !s.pair;
    if (next !== "live") for (const phone of phones.values()) forget(phone);
}

async function showPairing(code) {
    $("code").textContent = code;
    const info = await fetch(`/pair/${code}`).then((r) => r.json());
    $("qr").innerHTML = info.svg;
    $("pair-url").textContent = info.url;
    $("pair-warning").hidden = !info.warning;
    $("pair-warning").textContent = info.warning ?? "";
}

// The room code lives in the address bar, so reloading keeps the room, and opening the same link
// in another tab or on another computer shows the same room with the same lights.
socket.on("connect", () => {
    const requested = new URLSearchParams(location.search).get("room");
    socket.emit("desktop:hello", requested, ({ code, peerConnected, elapsed }) => {
        history.replaceState(null, "", `?room=${code}`);
        dispatchEvent(new CustomEvent("room:clock", { detail: elapsed }));
        showPairing(code);
        setStatus(peerConnected ? "paired" : "waiting");
    });
});

// Phones that stay keep their detector and light.
socket.on("phones", (ids) => {
    phones = new Map(ids.map((id) => [id, phones.get(id) ?? newPhone()]));
    if (ids.length === 0) setStatus("waiting");
    else if (status === "waiting") setStatus("paired");
});

socket.on("samples", ({ from, samples }) => {
    const phone = phones.get(from);
    if (!phone) return;
    phone.lastSampleAt = performance.now();
    setStatus("live");
    for (const sample of samples) phone.reading = phone.detector.push(sample, params);
    rate.count += samples.length;
});

renderControls($("controls"), params);
$("settings-toggle").onclick = () => { $("panel").hidden = !$("panel").hidden; };
$("reset").onclick = () => { resetParams(params); renderControls($("controls"), params); };
$("show-pair").onclick = () => { $("pair").hidden = !$("pair").hidden; };

// Each light's brightness follows its own phone's breath: 0 at the bottom of an exhale, 1 at the
// top of an inhale. A phone that has not started, or has stopped, rests at 0, which is dim, not off.
function updateLights(now) {
    for (const phone of phones.values()) {
        if (phone.reading && now - phone.lastSampleAt > STALE_MS) forget(phone);
        const target = phone.reading ? (phone.reading.value + 1) / 2 : 0;
        phone.level += (target - phone.level) * params.lightEase;
    }
    dispatchEvent(new CustomEvent("room:lights", { detail: Array.from(phones.values(), (p) => p.level) }));
}

// Runs on a fixed clock, not per frame, so every phone's trail lines up tick for tick. The timer in
// sync.js decides when the room starts changing, how it rides out short slips, and when it settles back.
function updateSync(now) {
    if (now - lastTick > 1000) lastTick = now - TICK_MS; // the tab was hidden, so skip the gap
    while (now - lastTick >= TICK_MS) {
        lastTick += TICK_MS;
        const keep = trailLength(params);
        for (const phone of phones.values()) {
            if (!phone.reading) continue;
            phone.trail.push(phone.level);
            if (phone.trail.length > keep) phone.trail.splice(0, phone.trail.length - keep);
        }
        syncMeasure = measure(Array.from(phones.values(), (p) => p.trail), params);
        sync = syncTimer.tick(inStep(syncMeasure, params), params);
    }
    dispatchEvent(new CustomEvent("room:sync", { detail: sync.amount }));
    dispatchEvent(new CustomEvent("room:held", { detail: sync.held }));
}

function frame(now) {
    updateLights(now);
    updateSync(now);
    if (status === "live" && ![...phones.values()].some((p) => p.reading)) setStatus("paired");
    if (now - rate.since >= 1000) {
        rate = { count: 0, since: now, hz: (rate.count * 1000) / (now - rate.since) };
    }
    if (!$("panel").hidden) drawReadout(firstPhone()?.reading);
    requestAnimationFrame(frame);
}

// How the room is drawing on this computer: its resolution, the share of full resolution it settled
// on, and the average time between frames (16.7 ms is a smooth 60 fps). See room.js.
function renderLine() {
    const s = window.roomStats;
    return s ? `render    ${s.width}x${s.height} (${Math.round(s.scale * 100)}%) ${s.frameMs.toFixed(1)} ms` : "render    --";
}

// What the headphones hear: on or off, and the filter and binaural beat sound.js asked for.
function soundLine() {
    const { available, running, targets: t } = audio.state;
    if (!available) return "sound     Tone.js did not load";
    return `sound     ${running ? "on " : "off"} cutoff ${t.cutoff.toFixed(0)}  carrier ${t.carrier.toFixed(0)}  beat ${t.beatHz.toFixed(2)} Hz`;
}

function drawReadout(r) {
    $("readout").textContent = r
        ? [
            renderLine(),
            soundLine(),
            `phones    ${phones.size}`,
            `samples   ${rate.hz.toFixed(0)} Hz`,
            `axis      ${r.axis}`,
            `amplitude ${r.amplitude.toFixed(4)} m/s²`,
            `motion    ${r.motion.toFixed(3)} m/s²`,
            `value     ${r.value.toFixed(3)}`,
            `slope     ${r.slope.toFixed(3)} /s`,
            `phase     ${r.phase}`,
            `bpm       ${r.bpm ? r.bpm.toFixed(1) : "--"}`,
            `breaths   ${r.breaths ?? 0}`,
            `together  ${sync.togetherMs === null ? "no" : `${(sync.togetherMs / 1000).toFixed(1)} s${sync.slipping ? " (slipping)" : ""}`}`,
            `room      ${(sync.amount * 100).toFixed(0)}% changed`,
            `breathing ${syncMeasure.breathing} of ${phones.size} phones`,
            `apart     ${syncMeasure.breathing < 2 ? "--" : `${syncMeasure.apart.toFixed(2)} (max ${params.syncApart})`}`,
            `match     ${syncMeasure.breathing < 2 ? "--" : `${syncMeasure.match.toFixed(2)} (max ${params.syncMatch})`}`,
        ].join("\n")
        : `${renderLine()}\n${soundLine()}\nno samples yet`;
}

requestAnimationFrame(frame);
