// The pairing QR code drawn as an oval, the room's shape: a white oval as tall as the room's black
// one is wide (2:3), the real code in its middle, and the rest of the oval filled with random
// modules in the same ink, so the whole oval reads as one code. Scanners find the real code by its
// three corner squares and its one-module clear margin, and ignore the rest. In tests with the
// browser's QR reader, tilted, squashed and blurred, this read as often as a faint-dot fill.
import QRCode from "qrcode";

const QUIET = 1; // clear modules between the code and the random fill
const TALL = 1.5; // the oval's height over its width, like the room's 0.12 x 0.18 oval
const FILL = 0.45; // share of the spare cells that get a module, about a real code's density
const INK = "#0f1216";

// A small seeded random, so a room's oval looks the same every time it is shown.
function random(seed) {
    let h = 2166136261;
    for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0) / 2 ** 32;
}

export function ovalQr(text, seed = text) {
    const { modules } = QRCode.create(text, { errorCorrectionLevel: "M" });
    const n = modules.size;
    const half = n / 2 + QUIET; // half the side of the code plus its margin, in modules
    // The smallest 2:3 oval whose edge clears the margin's corners, plus a module of padding.
    const rx = half * Math.sqrt(1 + 1 / (TALL * TALL)) + 1;
    const ry = rx * TALL;
    const rand = random(seed);

    // Cells are counted from the code's top-left module, so the code's modules land on whole cells
    // whatever its size; dx, dy are a cell centre's offset from the oval's centre.
    const parts = [];
    for (let r = Math.floor(n / 2 - ry); r < Math.ceil(n / 2 + ry); r++) {
        for (let c = Math.floor(n / 2 - rx); c < Math.ceil(n / 2 + rx); c++) {
            const x = c - n / 2, y = r - n / 2;
            if (r >= 0 && r < n && c >= 0 && c < n) {
                if (modules.get(r, c)) parts.push(`<rect x="${x}" y="${y}" width="1.02" height="1.02" fill="${INK}"/>`);
                continue;
            }
            const dx = x + 0.5, dy = y + 0.5;
            const inMargin = Math.abs(dx) < half && Math.abs(dy) < half;
            const inOval = (dx / (rx - 0.8)) ** 2 + (dy / (ry - 0.8)) ** 2 <= 1;
            if (!inMargin && inOval && rand() < FILL) parts.push(`<rect x="${x}" y="${y}" width="1.02" height="1.02" fill="${INK}"/>`);
        }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-rx} ${-ry} ${rx * 2} ${ry * 2}" shape-rendering="crispEdges">`
        + `<ellipse cx="0" cy="0" rx="${rx}" ry="${ry}" fill="#fff"/>${parts.join("")}</svg>`;
}
