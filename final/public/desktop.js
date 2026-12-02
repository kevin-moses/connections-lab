import { io } from "/socket.io/socket.io.esm.min.js";
import { createDetector } from "/breath.js";
import { loadParams, renderControls, resetParams } from "/params.js";

const $ = (id) => document.getElementById(id);
const socket = io();
const params = loadParams();

const PHASE_COLOR = {
    calibrating: "--hold", hold: "--hold", moving: "--hold",
    inhale: "--inhale", exhale: "--exhale",
};
const PHASE_LABEL = {
    calibrating: "settling…", hold: "hold", moving: "moving, hold still",
    inhale: "inhale", exhale: "exhale",
};

// Connection status: no phone, paired but not streaming, or receiving samples.
const STATUS = {
    waiting: { text: "waiting for phone", live: false, pair: true },
    paired: { text: "phone paired, press Start on it", live: false, pair: true },
    live: { text: "live", live: true, pair: false },
};
const STALE_MS = 2000;

let status = "waiting";
// One entry per phone, keyed by socket id, in the order the phones joined. Every phone has its own
// detector and drives its own light. The first phone also drives the orb, the stats and the graph.
let phones = new Map();
let orbSize = params.orbMin;
let history = [];
let rate = { count: 0, since: performance.now(), hz: 0 };

const newPhone = () => ({ detector: createDetector(), reading: null, lastSampleAt: 0, level: 0 });
const firstPhone = () => phones.values().next().value;

function forget(phone) {
    phone.detector.reset();
    phone.reading = null;
    if (phone === firstPhone()) history = [];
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

// Phones that stay keep their detector and light. When the first phone leaves, the next one takes
// over the orb and the graph, so the old graph is cleared.
socket.on("phones", (ids) => {
    const before = firstPhone();
    phones = new Map(ids.map((id) => [id, phones.get(id) ?? newPhone()]));
    if (firstPhone() !== before) history = [];
    if (ids.length === 0) setStatus("waiting");
    else if (status === "waiting") setStatus("paired");
});

socket.on("samples", ({ from, samples }) => {
    const phone = phones.get(from);
    if (!phone) return;
    phone.lastSampleAt = performance.now();
    setStatus("live");
    for (const sample of samples) {
        phone.reading = phone.detector.push(sample, params);
        if (phone === firstPhone()) history.push(phone.reading);
    }
    rate.count += samples.length;
});

// Each light's brightness follows its own phone's breath: 0 at the bottom of an exhale, 1 at the
// top of an inhale. A phone that has not started, or has stopped, rests at 0, which is dim, not off.
function updateLights(now) {
    for (const phone of phones.values()) {
        if (phone.reading && now - phone.lastSampleAt > STALE_MS) forget(phone);
        const target = phone.reading ? (phone.reading.value + 1) / 2 : 0;
        phone.level += (target - phone.level) * params.orbEase;
    }
    dispatchEvent(new CustomEvent("room:lights", { detail: Array.from(phones.values(), (p) => p.level) }));
}

renderControls($("controls"), params);
$("settings-toggle").onclick = () => { $("panel").hidden = !$("panel").hidden; };
$("reset").onclick = () => { resetParams(params); renderControls($("controls"), params); };
$("show-pair").onclick = () => { $("pair").hidden = !$("pair").hidden; };

function frame(now) {
    updateLights(now);
    if (status === "live" && ![...phones.values()].some((p) => p.reading)) setStatus("paired");
    if (now - rate.since >= 1000) {
        rate = { count: 0, since: now, hz: (rate.count * 1000) / (now - rate.since) };
    }

    const reading = firstPhone()?.reading ?? null;
    const value = reading?.value ?? -1;
    const target = params.orbMin + ((value + 1) / 2) * (params.orbMax - params.orbMin);
    orbSize += (target - orbSize) * params.orbEase;
    const phase = reading?.phase ?? "hold";
    $("orb").style.setProperty("--size", orbSize.toFixed(4));
    $("orb").style.setProperty("--c", `var(${PHASE_COLOR[phase]})`);
    $("phase").textContent = reading ? PHASE_LABEL[phase] : " ";
    $("bpm").textContent = reading?.bpm ? `${reading.bpm.toFixed(1)} bpm` : "-- bpm";
    $("count").textContent = `${reading?.breaths ?? 0} breaths`;

    trimHistory();
    drawGraph();
    if (!$("panel").hidden) drawReadout(reading);
    requestAnimationFrame(frame);
}

function trimHistory() {
    const newest = history.at(-1)?.t ?? 0;
    const cutoff = newest - params.graphWindow * 1000;
    const first = history.findIndex((r) => r.t >= cutoff);
    if (first > 0) history = history.slice(first);
}

function drawGraph() {
    const canvas = $("graph");
    const dpr = devicePixelRatio;
    const w = canvas.clientWidth * dpr;
    const h = canvas.clientHeight * dpr;
    if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, w, h);
    if (history.length < 2) return;

    const css = getComputedStyle(document.documentElement);
    const newest = history.at(-1).t;
    const span = params.graphWindow * 1000;
    const x = (t) => w - ((newest - t) / span) * w;
    const y = (v) => h / 2 - v * (h / 2 - 8 * dpr);

    ctx.lineWidth = 2 * dpr;
    for (let i = 1; i < history.length; i++) {
        const a = history[i - 1];
        const b = history[i];
        ctx.strokeStyle = css.getPropertyValue(PHASE_COLOR[b.phase]);
        ctx.beginPath();
        ctx.moveTo(x(a.t), y(a.value));
        ctx.lineTo(x(b.t), y(b.value));
        ctx.stroke();
    }
}

function drawReadout(r) {
    $("readout").textContent = r
        ? [
            `samples   ${rate.hz.toFixed(0)} Hz`,
            `axis      ${r.axis}`,
            `amplitude ${r.amplitude.toFixed(4)} m/s²`,
            `motion    ${r.motion.toFixed(3)} m/s²`,
            `value     ${r.value.toFixed(3)}`,
            `slope     ${r.slope.toFixed(3)} /s`,
            `phase     ${r.phase}`,
        ].join("\n")
        : "no samples yet";
}

requestAnimationFrame(frame);
