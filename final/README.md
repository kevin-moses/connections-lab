# breathe with me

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

## Test without a phone

Open `/phone/?sim&room=CODE` in another browser window, optionally with `&bpm=15&tilt=0.8`. It streams a synthetic breathing signal through the same socket path, from a phone held screen facing in; a negative `tilt` breathes backwards, like a phone held upside down. To pair it as a screen's own phone, for its calibration room, open the link under the QR code and add `&sim` to the address it lands on. Keep that window visible, because browsers throttle timers in background tabs and the detector resets on long gaps.

`npm run check` runs the detector against synthetic signals: 12 and 20 bpm, noise only, and inverted. It also runs the sync check against breaths in step, within the offset, too far apart, opposite, and at different paces, the sound check against the cutoff, beat and level mappings, and the calibration check against sample breaths.
