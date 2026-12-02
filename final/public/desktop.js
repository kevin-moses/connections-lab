import { io } from "/socket.io/socket.io.esm.min.js";
import { createDetector } from "/breath.js";
import { loadParams, renderControls, resetParams } from "/params.js";
import { TICK_MS, together, trailLength } from "/sync.js";

const $ = (id) => document.getElementById(id);
const socket = io();
const params = loadParams();

// Connection status: no phone, paired but not streaming, or receiving samples.
const STATUS = {
    waiting: { text: "waiting for phone", live: false, pair: true },
    paired: { text: "phone paired, press Start on it", live: false, pair: true },
    live: { text: "live", live: true, pair: false },
};
const STALE_MS = 2000;
const SYNC_AFTER_MS = 1000; // breaths stay together this long before the room starts to change
const SYNC_RISE_MS = 20000; // then the room takes this long to change all the way
const SYNC_FALL_MS = 8000; // and this long to settle back once the breaths drift apart

let status = "waiting";
let syncSince = null; // when the breaths last fell into step, or null while they are apart
let syncAmount = 0; // how far the room has changed, 0..1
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

socket.on("connect", () => {
    socket.emit("desktop:hello", sessionStorage.getItem("breath.code"), ({ code, peerConnected }) => {
        sessionStorage.setItem("breath.code", code);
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

// Runs on a fixed clock, not per frame, so every phone's trail lines up tick for tick. Once the
// breaths have stayed together for SYNC_AFTER_MS the room starts to change, and keeps changing for
// as long as they stay together. When they drift apart it settles back.
function updateSync(now) {
    if (now - lastTick > 1000) lastTick = now - TICK_MS; // the tab was hidden, so skip the gap
    while (now - lastTick >= TICK_MS) {
        lastTick += TICK_MS;
        const keep = trailLength(params.syncOffset);
        for (const phone of phones.values()) {
            if (!phone.reading) continue;
            phone.trail.push(phone.level);
            if (phone.trail.length > keep) phone.trail.splice(0, phone.trail.length - keep);
        }
        const inStep = together(Array.from(phones.values(), (p) => p.trail), params.syncOffset);
        syncSince = inStep ? (syncSince ?? lastTick) : null;
        const held = syncSince !== null && lastTick - syncSince >= SYNC_AFTER_MS;
        const step = held ? TICK_MS / SYNC_RISE_MS : -TICK_MS / SYNC_FALL_MS;
        syncAmount = Math.min(Math.max(syncAmount + step, 0), 1);
    }
    dispatchEvent(new CustomEvent("room:sync", { detail: syncAmount }));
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

function drawReadout(r) {
    $("readout").textContent = r
        ? [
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
            `together  ${syncSince === null ? "no" : `${((lastTick - syncSince) / 1000).toFixed(1)} s`}`,
            `room      ${(syncAmount * 100).toFixed(0)}% changed`,
        ].join("\n")
        : "no samples yet";
}

requestAnimationFrame(frame);
