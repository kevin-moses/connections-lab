import express from "express";
import { Server } from "socket.io";
import { createServer as createHttp } from "node:http";
import { createServer as createHttps } from "node:https";
import { createServer as createNet, isIP } from "node:net";
import { X509Certificate } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { networkInterfaces } from "node:os";
import { ovalQr } from "./oval-qr.js";
import { WORDS } from "./words.js";

const PORT = Number(process.env.PORT) || 3000;
const CERT = { key: "certs/key.pem", cert: "certs/cert.pem" };
const useHttps = existsSync(CERT.key) && existsSync(CERT.cert);

const app = express();
app.set("trust proxy", true);
const tls = useHttps ? { key: readFileSync(CERT.key), cert: readFileSync(CERT.cert) } : null;
const server = tls ? createHttps(tls, app) : createHttp(app);
const cert = tls && new X509Certificate(tls.cert);
const io = new Server(server);

app.use(express.static("public"));
// Tone.js for the room's sound (public/audio.js). Its single-file build sets window.Tone; the ESM
// build imports packages by bare name, which a browser cannot resolve without a bundler.
app.use("/vendor/tone", express.static("node_modules/tone/build"));

// Room codes are four-letter words (words.js). Any four letters parse, so links to rooms opened
// before the switch from random letters still work.
const CODE = /^[A-Z]{4}$/;
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ"; // for random codes, only once every word is in use
const MAX_BATCH = 200;

const parseCode = (raw) => {
    const code = String(raw ?? "").trim().toUpperCase();
    return CODE.test(code) ? code : null;
};

const parseSamples = (raw) =>
    Array.isArray(raw) && raw.length > 0 && raw.length <= MAX_BATCH &&
    raw.every((s) => Array.isArray(s) && s.length === 4 && s.every(Number.isFinite))
        ? raw
        : null;

function lanAddress() {
    for (const list of Object.values(networkInterfaces())) {
        for (const iface of list ?? []) {
            if (iface.family === "IPv4" && !iface.internal) return iface.address;
        }
    }
    return null;
}

// The QR code must point somewhere the phone can reach, so localhost becomes the LAN address.
function publicOrigin(req) {
    if (process.env.PUBLIC_URL) return process.env.PUBLIC_URL.replace(/\/$/, "");
    const url = new URL(`${req.protocol}://${req.get("host")}`);
    const lan = lanAddress();
    if (lan && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) url.hostname = lan;
    return url.origin;
}

// Why a phone could not open the pairing link, or null if it can. The self-signed cert names the
// LAN address it was made for, so when the Wi-Fi hands this computer a new address, phones refuse it.
function pairWarning(url) {
    const { protocol, hostname } = new URL(url);
    if (protocol !== "https:") {
        return "This link is plain HTTP, so the phone cannot read its motion sensor. Run `npm run cert` and restart, or open through an HTTPS tunnel.";
    }
    if (!cert || process.env.PUBLIC_URL) return null;
    const covered = isIP(hostname) ? cert.checkIP(hostname) : cert.checkHost(hostname);
    return covered ? null : `The HTTPS certificate does not cover ${hostname}, so the phone will refuse the page. This computer's address has probably changed. Run \`npm run cert\` and restart.`;
}

// The QR code opens /join/CODE, which sends the phone on to /phone/?room=CODE. Being outside
// /phone/, it is never answered by the service worker older phones still have there (see
// public/phone/sw.js), so the browser always reaches the server itself and can show its
// certificate warning, instead of the worker quietly serving a stale page that cannot connect.
app.get("/join/:code", (req, res) => {
    const code = parseCode(req.params.code);
    res.redirect(code ? `/phone/?room=${code}` : "/phone/");
});

app.get("/pair/:code", async (req, res) => {
    const code = parseCode(req.params.code);
    if (!code) return res.status(400).json({ error: "bad code" });
    const url = `${publicOrigin(req)}/join/${code}`;
    const svg = ovalQr(url, code);
    res.json({ url, svg, warning: pairWarning(url) });
});

// code -> { screens: Set<socketId>, phones: Set<socketId>, createdAt: ms }. Every screen in a room
// gets every phone's samples, so they all draw the same lights.
const rooms = new Map();

function newCode() {
    const free = WORDS.filter((w) => !rooms.has(w));
    if (free.length) return free[Math.floor(Math.random() * free.length)];
    let code;
    do {
        code = Array.from({ length: 4 }, () => ALPHABET[Math.floor(Math.random() * ALPHABET.length)]).join("");
    } while (rooms.has(code));
    return code;
}


// Tells everyone in a room who else is there: each screen learns which phones are in it, in the
// order they joined, and each phone learns whether any screen is showing.
function announce(code) {
    const room = rooms.get(code);
    if (!room) return;
    for (const id of room.screens) io.to(id).emit("phones", [...room.phones]);
    for (const id of room.phones) io.to(id).emit("peer", { connected: room.screens.size > 0 });
}

function seatDesktop(socket, code) {
    const room = rooms.get(code) ?? { screens: new Set(), phones: new Set(), createdAt: Date.now() };
    room.screens.add(socket.id);
    rooms.set(code, room);
    socket.data = { role: "desktop", code };
    socket.join(code);
    announce(code);
    return room;
}

function seatPhone(socket, code) {
    const room = rooms.get(code);
    room.phones.add(socket.id);
    socket.data = { role: "phone", code };
    socket.join(code);
    announce(code);
    return room.screens.size > 0;
}

io.on("connection", (socket) => {
    // A screen opened with ?room=CODE joins that room, alongside any screens already showing it.
    // Without a code it starts a new room. elapsed is the room's age, so every screen in it runs
    // the shader on the same clock and the lights sit at the same place in their orbit.
    socket.on("desktop:hello", (requested, ack) => {
        const code = parseCode(requested) ?? newCode();
        const room = seatDesktop(socket, code);
        ack?.({ code, peerConnected: room.phones.size > 0, elapsed: Date.now() - room.createdAt });
    });

    socket.on("phone:join", (requested, ack) => {
        const code = parseCode(requested);
        if (!code || !rooms.has(code)) return ack?.({ ok: false, error: "No screen is showing that code." });
        const peerConnected = seatPhone(socket, code);
        ack?.({ ok: true, code, peerConnected });
    });

    socket.on("samples", (raw) => {
        const samples = parseSamples(raw);
        if (socket.data.role !== "phone" || !samples) return;
        const screens = rooms.get(socket.data.code)?.screens;
        if (screens?.size) io.to([...screens]).volatile.emit("samples", { from: socket.id, samples });
    });

    socket.on("disconnect", () => {
        const { role, code } = socket.data;
        const room = rooms.get(code);
        if (!room) return;
        (role === "desktop" ? room.screens : room.phones).delete(socket.id);
        if (room.screens.size === 0 && room.phones.size === 0) rooms.delete(code);
        else announce(code);
    });
});

// One port for both schemes. A TLS handshake starts with byte 0x16. Anything else is plain HTTP
// and gets redirected, so typing http://localhost:3000 still works.
const TLS_HANDSHAKE = 0x16;
const redirect = createHttp((req, res) => {
    res.writeHead(301, { Location: `https://${req.headers.host}${req.url}` });
    res.end();
});
const front = useHttps
    ? createNet((socket) => {
        socket.once("data", (chunk) => {
            socket.pause();
            socket.unshift(chunk);
            (chunk[0] === TLS_HANDSHAKE ? server : redirect).emit("connection", socket);
            process.nextTick(() => socket.resume());
        });
    })
    : server;

front.listen(PORT, () => {
    const hosted = process.env.RAILWAY_PUBLIC_DOMAIN;
    if (hosted) return console.log(`listening on ${PORT}, public at https://${hosted}`);
    const scheme = useHttps ? "https" : "http";
    const lan = lanAddress();
    console.log(`desktop: ${scheme}://localhost:${PORT}`);
    if (lan) console.log(`phone:   ${scheme}://${lan}:${PORT}/phone/`);
    if (!useHttps) console.log("phones need HTTPS for motion sensors. Run `npm run cert` and restart, or set PUBLIC_URL to a tunnel.");
    else if (lan && !process.env.PUBLIC_URL) {
        const warning = pairWarning(`https://${lan}`);
        if (warning) console.log(warning);
    }
});
