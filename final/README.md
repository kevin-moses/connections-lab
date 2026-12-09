# Breathe

A desktop page shows a dark room with a black oval at its centre. Each phone paired by QR code adds a light that orbits the oval and streams its accelerometer over Socket.IO, and the light brightens as that person inhales and dims as they exhale. The person sits upright with the phone flat against their chest, screen out, top pointing up. Each breath tilts the chest slightly, and that tilt swings gravity between the phone's y and z axes.

## Run

```sh
npm install
npm run cert   # self-signed HTTPS cert for your LAN IP
npm run dev
```

Open `https://localhost:3000` on the computer and scan the QR code with the phone. The phone browser will warn about the self-signed cert. Accept it to continue.

The cert names the computer's LAN address. When the Wi-Fi hands out a new one, phones refuse the page, and the pairing card says so. Run `npm run cert` again and restart.

Opening `public/index.html` straight from disk shows the room and the command to start the server. Browsers refuse ES modules from `file://` with a CORS error, and pairing needs the server anyway.

Phones only expose motion sensors over HTTPS. Without `certs/`, the server runs plain HTTP and the pairing card shows a warning. A tunnel or a deploy also works. Set `PUBLIC_URL` to its origin so the QR code points there.

## Test without a phone

Open `/phone/?sim&room=CODE` in another browser window, optionally with `&bpm=15&tilt=0.8`. It streams a synthetic breathing signal through the same socket path. Keep that window visible, because browsers throttle timers in background tabs.

`npm run check` runs the detector against synthetic signals: 12 and 20 bpm, noise only, and inverted. It also runs the sync check against breaths in step, within the offset, too far apart, opposite, and at different paces.

## Lab

`/lab.html` is a sandbox for trying new looks without phones. Each light breathes on a synthetic sine wave. **Gallery** shows every preset side by side, and clicking one opens it with the Tune panel. The panel covers orbit paths (shared ellipse, nested rings, near-parabolic comets, spirograph, weave, plus tilt into depth), per-light color, size and glow, and colored smoke rising off the oval. **Copy settings** puts the changed values on the clipboard as JSON. The page needs no server, so `python3 -m http.server 8123 --directory public` also works.

## Deploy on Railway

Railway terminates HTTPS and forwards plain HTTP to `$PORT`, so no cert is needed there. `certs/` is gitignored and never ships. The server trusts the proxy's `X-Forwarded-Proto`, so the QR code points at the public `https://` domain on its own.

1. Push this folder to GitHub.
2. In Railway, create a project from the `connections-lab` repo.
3. In the service's Settings, set **Root Directory** to `final`.
4. In Settings, under Networking, click **Generate Domain**.
5. Open the domain on the computer and scan the QR code with the phone.

Everyone in one room scans the same QR code, and each phone adds a light. The screen's address ends in `?room=CODE`. Open that exact link in another tab or on another computer to show the same room, with the same lights at the same point in their orbit. Opening the bare domain starts a new room.

Keep the service at one replica. Rooms live in server memory, so a desktop and a phone on different replicas would never meet.

## Files

- `index.js` serves the pages, makes QR codes at `/pair/:code`, and seats any number of screens and phones per 4-letter room. Every screen gets every phone's samples. Each phone becomes a light orbiting the oval.
- `public/breath.js` is the pure detector. It turns `[t, x, y, z]` samples into a value in -1..1 and a phase.
- `public/sync.js` decides whether everyone breathing is in step, allowing their breaths to be up to the Tune panel's Sync offset apart. After a second in step, the room turns from cool blue to warm amber over about 6 s. Slips shorter than 2 s, like the turn at the end of a breath, do not reset it. A longer slip lets the room settle back.
- `public/params.js` is the table of tunable parameters. The Tune panel is generated from it and saved to localStorage.
- `public/desktop.js` runs one breath detector per phone. Each phone's breath sets its own light's brightness. The Tune panel's readout shows the first phone.
- `public/room.js` draws the meditation room sketch full screen behind the page. Paste a new Shadertoy export into its `SKETCH` string to change it.
- `public/phone/` is the installable PWA that reads the sensor.
- `public/lab.html`, `lab.js` and `lab.css` are the look sandbox. Its shader is a fork of `room.js`.
