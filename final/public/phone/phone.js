const $ = (id) => document.getElementById(id);
// io comes from /socket.io/socket.io.js. If the phone could not reach the server, that script never
// loaded (the service worker may still have served this page from its cache), so there is no socket
// and the phone says what to check instead of stopping silently.
const socket = typeof io === "function" ? io() : null;
const CONNECT_WAIT_MS = 6000;
const query = new URLSearchParams(location.search);
const simulate = query.has("sim");

const SEND_EVERY_MS = 100;
const SIM_HZ = 60;
const LEVEL_RANGE = 0.2;

// One view per step of the phone's flow. render() is the only thing that touches the DOM layout.
const VIEWS = {
    code: { title: "Pair with the screen", message: "Type the four-letter word shown on the screen.", show: ["code-form"] },
    joining: { title: "Pairing…", message: "", show: [] },
    ready: { title: "Paired", message: "Press Start, then hold the phone flat against your chest, screen facing in, top pointing up. Follow the big screen from there.", show: ["start"] },
    streaming: { title: "Breathe normally", message: "Keep the phone still against your chest, screen facing in, and follow the big screen. This screen stays awake while it runs.", show: ["level", "stop"] },
    blocked: { title: "No motion sensor", message: "", show: ["start"] },
    unreachable: {
        title: "Can't reach the screen",
        message: `This phone can't reach the computer at ${location.host}. Check that the phone is on the same Wi-Fi as the computer and the server is running. If you opened this from the home screen, scan the QR code again in the browser instead and accept the certificate warning.`,
        show: ["retry"],
    },
};

let code = (query.get("room") || localStorage.getItem("breath.room") || "").toUpperCase();
// The screen whose QR code this phone scanned: that screen walks its person through calibration.
// Kept with the room, so a reload rejoins as the same screen's phone. A typed code has none.
let screen = query.has("room") ? query.get("screen") : localStorage.getItem("breath.screen");
let view = null;
let batch = [];
let stopSensor = null;
let wakeLock = null;
let levelMean = null;

function render(next, message) {
    view = next;
    const v = VIEWS[next];
    $("title").textContent = v.title;
    $("message").textContent = message ?? v.message;
    for (const id of ["code-form", "start", "level", "stop", "retry"]) $(id).hidden = !v.show.includes(id);
}

function join(candidate) {
    render("joining");
    socket.emit("phone:join", candidate, screen, (res) => {
        if (!res.ok) {
            $("code-input").value = candidate;
            return render("code", res.error);
        }
        code = res.code;
        localStorage.setItem("breath.room", code);
        if (screen) localStorage.setItem("breath.screen", screen);
        else localStorage.removeItem("breath.screen");
        setPeer(res.peerConnected);
        if (view !== "streaming") render(stopSensor ? "streaming" : "ready");
    });
}

function setPeer(connected) {
    $("peer").textContent = connected ? `Connected to screen ${code}` : `Screen ${code} is not open right now`;
}

if (socket) {
    socket.on("connect", () => (code ? join(code) : render("code")));
    socket.on("peer", ({ connected }) => setPeer(connected));
    // socket.io keeps retrying in the background; once it gets through, "connect" pairs as usual.
    setTimeout(() => { if (!socket.connected && !view) render("unreachable"); }, CONNECT_WAIT_MS);
} else {
    render("unreachable");
}
$("retry").onclick = () => location.reload();

$("code-form").onsubmit = (e) => {
    e.preventDefault();
    screen = null;
    join($("code-input").value.trim().toUpperCase());
};

$("start").onclick = async () => {
    try {
        stopSensor = simulate ? startSimulator() : await startMotion();
    } catch (err) {
        return render("blocked", err.message);
    }
    render("streaming");
    keepAwake();
};

$("stop").onclick = () => { stop(); render("ready"); };

function stop() {
    stopSensor?.();
    stopSensor = null;
    wakeLock?.release();
    wakeLock = null;
}

function record(t, x, y, z) {
    batch.push([t, x, y, z]);
    levelMean = levelMean === null ? z : levelMean + (z - levelMean) * 0.01;
    const pct = 50 + ((z - levelMean) / LEVEL_RANGE) * 50;
    $("level").firstElementChild.style.width = `${Math.min(100, Math.max(0, pct))}%`;
}

setInterval(() => {
    if (batch.length === 0 || !socket) return;
    socket.volatile.emit("samples", batch);
    batch = [];
}, SEND_EVERY_MS);

async function startMotion() {
    if (!window.isSecureContext) throw new Error("This page must be opened over HTTPS for the phone to share motion data.");
    if (typeof DeviceMotionEvent === "undefined") throw new Error("This browser does not expose the accelerometer.");
    if (typeof DeviceMotionEvent.requestPermission === "function") {
        const answer = await DeviceMotionEvent.requestPermission();
        if (answer !== "granted") throw new Error("Motion access was denied. Allow it in Safari settings and press Start again.");
    }
    const onMotion = (e) => {
        const a = e.accelerationIncludingGravity;
        if (a?.x == null) return;
        record(e.timeStamp, a.x, a.y, a.z);
    };
    window.addEventListener("devicemotion", onMotion);
    return () => window.removeEventListener("devicemotion", onMotion);
}

// Fake sensor for testing without a phone: open /phone/?sim&room=CODE in any browser, or the
// pairing link under the QR code with &sim added. It holds the phone screen facing in, as people
// are asked to; a negative tilt breathes the other way, as a phone held upside down would.
function startSimulator() {
    const bpm = Number(query.get("bpm")) || 12;
    const tilt = ((Number(query.get("tilt")) || 0.8) * Math.PI) / 180;
    const id = setInterval(() => {
        const t = performance.now();
        const angle = tilt * Math.sin((2 * Math.PI * bpm * t) / 60000);
        const noise = () => (Math.random() - 0.5) * 0.03;
        record(t, noise(), -9.81 * Math.cos(angle) + noise(), -9.81 * Math.sin(angle) + noise());
    }, 1000 / SIM_HZ);
    return () => clearInterval(id);
}

async function keepAwake() {
    try {
        wakeLock = await navigator.wakeLock?.request("screen");
    } catch {
        wakeLock = null;
    }
}

document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && stopSensor) keepAwake();
});

// No service worker: its offline copy of this page hid connection problems (see sw.js). Remove any
// a phone still has from before, with its saved files, so every visit loads from the server.
navigator.serviceWorker?.getRegistrations().then((all) => all.forEach((r) => r.unregister())).catch(() => {});
window.caches?.keys().then((keys) => keys.forEach((k) => caches.delete(k))).catch(() => {});
