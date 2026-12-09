# Breathe

A desktop page shows a dark room with a black oval at its centre. Each phone paired by QR code adds a light that orbits the oval and streams its accelerometer over Socket.IO, and the light brightens as that person inhales and dims as they exhale. It orbits at a speed set by how fast that person breathes: at 12 breaths a minute it moves at the look's Speed, and slower breathing slows it in proportion. The person sits upright with the phone flat against their chest, screen facing in, top pointing up. Each breath tilts the chest slightly, and that tilt swings gravity between the phone's y and z axes.

## Calibration room

A screen opens on the calibration room: black, the QR code in the middle, the setup steps fading in one line at a time on the right. Each person scans the code on their own screen, so the phone that scans it is that screen's phone. Once it streams and settles (about 9 s), **Take a sample breath** prompts a breath in for 4 s and out for 5 s. If the signal went down on the breath in, the phone is being read backwards, as one held upside down would be, so the screen flips it, and the server tells every screen in the room to read that phone the same way. A small oval then swells with the person's breath to show it worked, and **Join the room** fades the calibration room out and shows the room. **Join without a phone** skips it, and **Calibration room** in the Tune panel goes back.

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

## Sound

Wear headphones. Each screen plays the room's sound through Tone.js: a pad through a low-pass filter that opens as the room breathes in and closes as it breathes out, and a binaural beat, one sine in each ear a few hertz apart. As the room comes into step, the beat slows from 4 Hz into the delta range at 1 Hz and gets louder. The carrier, the tone the beat rides on, starts at 80 Hz and climbs 50 Hz as each smoke ring stages in: 130 with the inner, 180 with the middle, 230 with the outer. It slides back down as the rings clear. Every screen in a room gets the same phone samples, so everyone hears the same sound state. Browsers only play audio after a click or key press, so press **Turn on sound** under the QR code; press it again to fade out. The Tune panel's Sound section sets every limit, and the readout's sound line shows the live cutoff and beat. To hear it alone, use the lab's **Sound** button (or S).

## Test without a phone

Open `/phone/?sim&room=CODE` in another browser window, optionally with `&bpm=15&tilt=0.8`. It streams a synthetic breathing signal through the same socket path, from a phone held screen facing in; a negative `tilt` breathes backwards, like a phone held upside down. To pair it as a screen's own phone, for its calibration room, open the link under the QR code and add `&sim` to the address it lands on. Keep that window visible, because browsers throttle timers in background tabs and the detector resets on long gaps.

`npm run check` runs the detector against synthetic signals: 12 and 20 bpm, noise only, and inverted. It also runs the sync check against breaths in step, within the offset, too far apart, opposite, and at different paces, the sound check against the cutoff, beat and level mappings, and the calibration check against sample breaths.

## Lab

`/lab.html` is a sandbox for trying new looks without phones. Each light breathes on a synthetic sine wave. **Gallery** shows every preset side by side, and clicking one opens it with the Tune panel. The panel covers orbit paths (fixed 3D rings, shared ellipse, nested rings, near-parabolic comets, spirograph, weave, plus tilt into depth), per-light color, size and glow, and colored smoke rising off the oval. Color mode **cycle** moves the lights slowly through five colors, shown as a wheel. The oval's smoke has its own five-color cycle under Outer smoke, Color from **cycle**. Its **Offset** pushes it out from the black oval. **Middle smoke** is a ring just inside it, and **Inner smoke** fills the rest of the gap, each on its own five-color cycle. **Sync stages** starts the oval bare and fades the smokes in one at a time while the room breathes together. **Preview: synced** shows how far along they are after a given number of seconds. **Room now** is exactly what the room shows, read from `look.js`. To put a look in the room, press **Copy for room** and paste over `public/look.js`. **Copy settings** copies every setting as JSON, cycle colors included, and **Paste** takes either form. **Sound** (or S) plays the room's sound from the simulated people: their average breath moves the filter, so set **Out of step** to 0 to hear it swing, and **Room sync** slows the binaural beat and brings it up. While Room sync is above 0 the rings stage in for the sound by the room's rules, so the carrier climbs a ring at a time; set it back to 0 and it falls. **Preview: synced** still only changes what is drawn. The panel's Sound section holds the same settings as the room's Tune panel, shared through this browser's storage. `npm run lab` serves it at `localhost:8124/lab.html`. The page needs no server, so `python3 -m http.server 8123 --directory public` also works, with Tone.js loaded from jsDelivr for the sound.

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

- `index.js` serves the pages, makes QR codes at `/pair/:code`, and seats any number of screens and phones per room. Each screen's QR code carries its id, so the server knows which screen each phone belongs to, and it keeps the direction each phone's calibration found. Each room is named by a four-letter word from `words.js`, such as MOON or TIDE, and falls back to random letters only if every word is in use. Every screen gets every phone's samples. Each phone becomes a light orbiting the oval.
- `oval-qr.js` draws the pairing QR code as a 2:3 oval, like the room's: the real code in the middle with a one-module clear margin, and random modules in the same ink filling the rest, so the oval reads as one code.
- `public/breath.js` is the pure detector. It turns `[t, x, y, z]` samples into a value in -1..1 and a phase.
- `public/sync.js` decides whether everyone breathing is in step. It compares the last 6 s of each person's light and allows their breaths to be up to the Tune panel's Sync offset apart, but never more than about a third of a breath, so one person breathing in while another breathes out never counts. After a second in step, the room turns from cool blue to warm amber over about 6 s. Slips shorter than 4 s, like the turn at the end of a breath or a hold, do not reset it. A longer slip lets the room settle back. Every one of these limits is in the Tune panel's Sync section, and the readout's apart and match lines show the live values they are held against.
- `public/sound.js` maps the room to sound: every phone's breath to the filter cutoff, how in step the room is to the binaural beat's rate and level, and no phones to a quiet idle drone. It is pure, so `scripts/check-sound.js` tests it.
- `public/audio.js` plays what `sound.js` asks for with Tone.js, gliding each change so nothing clicks. The binaural pair skips the filter, which would otherwise swallow the beat on every exhale. A limiter keeps peaks under -3 dB. The server serves Tone.js from `node_modules` at `/vendor/tone`.
- `public/params.js` is the table of tunable parameters. The Tune panel is generated from it and saved to localStorage.
- `public/desktop.js` runs one breath detector per phone. Each phone's breath sets its own light's brightness, and its breathing rate sets its orbit speed. The Tune panel's readout shows the first phone.
- `public/calibrate.js` runs the calibration room: which step this screen's phone is on, the sample breath, and how it is judged. The judging is pure, and `scripts/check-calibrate.js` tests it with simulated people held both ways round, breathing fast or slow, and starting at any point in a breath.
- `public/look.js` holds the room's look: every setting, as the lab's **Copy for room** writes it.
- `public/scene.js` is the look's code, shared by the room and the lab: the settings and their defaults, the light orbits and colors, the smoke stages, and the shader.
- `public/look-controls.js` builds the look's controls for both the lab's panel and the Look section of the room's Tune panel, and writes `look.js`.
- `public/room.js` draws `look.js` full screen behind the page, one light per phone. The oval starts bare. Once the room breathes together, the inner smoke fades in to 2.5 over 10 s. The middle smoke then fades in over the next 10 s, then the outer smoke, each to its own amount. When the room falls out of step, they clear twice as fast, outer first. If the computer's GPU can't keep up, it draws at a lower resolution, down to half; the Tune readout's render line shows the resolution and frame time. The Look section of the Tune panel changes any of it live. Changes are kept in that browser until `look.js` changes or **Reset look** is pressed, and **Copy for room** copies them as a new `look.js`.
- `public/guide.js` shows the 4-7-8 breathing guide at the bottom of the screen: breathe in for 4 s, hold for 7, breathe out for 8. A dot appears for each second of the step, right on time, and the step's word fades in a second later, giving people a beat to switch. It stays hidden while the pairing card is up. It runs on the room clock, so every screen in a room shows the same step, and the room's swell follows it.
- `public/phone/` is the installable PWA that reads the sensor. It keeps no offline copy: an old one hid connection problems behind a page that could never connect, so `sw.js` now only removes itself from phones that still have it. The QR code opens `/join/CODE?s=SCREEN`, which redirects to `/phone/?room=CODE&screen=SCREEN` from outside the old worker's reach. If the phone can't reach the server, it says so and offers Try again.
- `public/lab.html`, `lab.js` and `lab.css` are the look sandbox. They draw with `scene.js`, as the room does. `lab-sound.js` plays `audio.js` from the simulated people.
