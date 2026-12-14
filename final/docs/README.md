# Breathe: walkthrough and build history

Breathe is a shared breathing room. Each person holds their phone flat against their chest. The phone's accelerometer picks up the small tilt of each breath and streams it to the server, and every screen in the room draws that person as a light orbiting a black oval. When everyone breathes together, the room warms and three rings of colored smoke fade in around the oval, one after another. Headphones carry a binaural drone that opens and closes with the room's breath and rises in pitch as each ring arrives.

This page has two parts. **Walkthrough** describes the piece from phone pairing through the live room. **Build history** goes stage by stage through the requests, the code each one produced, and the bugs found along the way.

### Terms used below

- **Room:** one shared session, named by a four-letter code such as MUSE. Any number of screens and phones can join the same room.
- **Screen:** a computer showing the room. Each person has their own screen, and every screen in a room draws every person's light.
- **Phone:** held flat against the chest, **screen facing in** (toward the body), top pointing up. It streams its accelerometer to the server.
- **Detector:** the code on each screen that turns a phone's accelerometer samples into a breath value from −1 (exhaled) to 1 (inhaled). It needs about 9 seconds of samples to warm up.
- **In step / together:** every breathing phone's breath matches the others' within a set offset.
- **Smoke rings, staging in:** the three rings of colored smoke around the oval (inner, middle, outer) that fade in one at a time while the room stays in step.
- **Look:** every visual setting of the room. The room's chosen look lives in `public/look.js`.
- **Tune:** a settings panel on each page, for playtesting.

### Running it

```sh
npm install
npm run cert   # self-signed HTTPS cert for your LAN address; phones only allow motion sensors over HTTPS
npm run dev
```

Open `https://localhost:3000` on the computer and scan the QR code with a phone.

---

## Walkthrough

### 1. The calibration room

A screen opens on black, with the room's QR code in the middle. The setup steps fade in one line at a time. The room itself stays hidden until the person joins.

### 2. Pairing a phone

Scanning the code opens the phone page in that room, linked to that screen. The phone asks the person to press Start and hold it screen facing in. The screen shows "Press Start on your phone" until it does.

Once the phone streams, the detector warms up for about 9 seconds. The phone shows "Breathe normally", and the screen offers the sample breath.

### 3. The sample breath

**Take a sample breath** prompts a breath in for 4 seconds and out for 5. The small oval swells with the person's breath. From that one breath the screen works out whether the phone reads forwards or backwards, which is what a phone held upside down does, and corrects it. Then **Join the room** fades the calibration room out.

### 4. The room out of step

Four people breathing at their own paces (6, 7.5, 9 and 12 breaths a minute). Each light brightens on its person's inhale and dims on the exhale. It also orbits at a speed set by that person's breathing rate, so a slow breather's light drifts slowly. The breathing guide at the bottom runs a 4-7-8 count (in 4, hold 7, out 8). It never shows during calibration.

### 5. Breathing together

The same four people, breathing in step from the start. After about 9 seconds of detector warm-up the room counts them as together. The tint turns from cool blue to warm amber, and the smoke rings stage in, 16 seconds each: inner, then middle, then outer.

With all three rings in, the smoke puffs with the room's breath, and the middle ring's own glow (a brightness multiplier in the shader) swings from 1 on the exhale to 4 on the inhale.

### 6. The Tune panel

**Tune** opens every detector, sync and look setting on the live room, for playtesting. The **Calibration room** button in the panel goes back to calibration.

---

## Build history

Dates are commit dates. Each stage lists what was asked, what was built, and the code that carries it.

### Stage 1: breath signal from a phone (Nov 24)

**Commits:** `46b6273`, `47b16a6`

The first version paired one phone with one screen by QR code over Socket.IO. The phone streams `accelerationIncludingGravity` samples. Breathing tilts the chest a fraction of a degree, which moves gravity a little between the phone's y and z axes. The screen showed an orb, a waveform, the breath phase and breaths per minute, and every setting was a slider generated from `public/params.js`.

The detector in `breath.js` smooths each axis, removes slow drift with a second, slower average, and scales the result by its own recent spread, so a shallow breather and a deep one both reach −1…1:

```js
for (let i = 0; i < 3; i++) {
    s.lp[i] += (v[i] - s.lp[i]) * aSmooth;      // smooth out jitter
    s.base[i] += (s.lp[i] - s.base[i]) * aBase; // the slow drift underneath
    d[i] = s.lp[i] - s.base[i];                 // what's left is the breath
    s.variance[i] += (d[i] * d[i] - s.variance[i]) * aEnv;
}
const amplitude = Math.sqrt(s.variance[s.axis]);
const signal = d[s.axis] * (p.invert ? -1 : 1);
const value = clamp((signal * p.gain) / (1.5 * Math.max(amplitude, p.noiseFloor)), -1, 1);
```

A session with a real iPhone replaced the first guesses with tuned defaults: the z axis, inverted, slower smoothing, a higher noise floor, and a 2.7 s minimum breath phase. `npm run check` started here, with `scripts/check-detector.js` running the detector on synthetic breathing and on noise.

### Stage 2: oval and orbiting lights (GLSL lesson, Dec 1–2)

**Commits:** `5b9f3d1`, `22e064e`, `7bcbf01`

> *"A black oval in the center. When someone signs in with their phone, they are assigned a point light … the point light orbits around the oval. For the GLSL, DO NOT MAKE THE CODE CHANGES! I will make the code changes … act as a socratic teacher."*

You wrote the shader yourself, one line at a time, working out each step before writing it. The main decisions:

- **Distance to an oval.** You squashed space so the oval becomes a unit circle, then scaled back:

  ```glsl
  float ovalDistance(vec2 p, vec2 radii) {
    vec2 stretched = vec2(p.x/radii.x, p.y/radii.y);
    float d = length(stretched) - 1.0;
    return d * min(radii.x, radii.y);
  }
  ```

  It is still the same function today, written as `(length(p / radii) - 1.0) * min(radii.x, radii.y)`.

- **How a light falls off.** `1/d` alone made the room far too bright with ten lights. Working out the values at d = 0.01, 0.1 and 0.9 showed that multiplying by `exp(-1.5 * d)` keeps the bright core but darkens the room around it.
- **Spacing N lights around the orbit.** You worked out that one lap is 2π, so 0.314 rad/s gives a 20-second lap, about one slow breath. You also found that the light count had to be an int uniform for the loop to work:

  ```glsl
  float offset = 6.28 / float(uLightCount);
  for (int i = 0; i < uLightCount; i++) {
    float angle = uTime * 0.314 + float(i) * offset;
    vec2 lp = vec2(cos(angle), sin(angle)) * vec2(0.32, 0.4);
    lamp += pointLight(q, lp, uLamp * mix(uLightDim, uLightBright, uLightLevel[i]));
  }
  ```

On the server side, a room went from one phone to any number. Each sample batch is tagged with its sender, and each screen runs one detector per phone. `phone.js` became a classic script, so a half-trusted self-signed certificate stopped showing up as a CORS error.

### Stage 3: per-light breath and sync detection (Dec 2)

**Commits:** `29e2730`, `cafb604`, `3e9151f`, then playtest tweaks `757d716`, `339f572`, `8fd82e2`, `0de16ff`

> *"Each breath drives the luminosity of the phone's respective light … the goal is to have each phone-breath in sync across different phones in the room."*

- The orb and graph were removed, so the shader became the whole view.
- `sync.js` samples every light on a shared 50 ms clock. The room counts as in step when every breathing phone matches the first, with each allowed to lead or trail by a tunable offset. Phones still warming up sit out instead of breaking the sync.
- The first playtest showed that the "together" check failed for a moment at the turn of every breath, which reset the timer. A 2-second grace period fixed it:

  ```js
  if (inStep) {
      since ??= clock;
      slipSince = null;
  } else if (since !== null) {
      slipSince ??= clock;
      if (clock - slipSince >= s.syncGrace * 1000) since = slipSince = null; // only a long slip resets
  }
  ```

- The room's warm tint starts one second into a sync. Rooms also became shareable on Railway, where the app is hosted, so several people opening the same link land in the same room.

`scripts/check-sync.js` covers breaths in step, within the offset, too far apart, opposite, and at different paces.

### Stage 4: light orbits, smoke rings and breathing guide (Dec 5–9)

**Commit:** `f28c7eb`, then `915f67e` and `87b4500` from a playtest

> *"Experiment with each light having a different parabolic path around the oval … different colored lights … size and luminosity … a colored smoke effect from the oval itself. Let me demo and parameterize."*

Your rounds of feedback shaped the final look:

1. **"Your pick":** comet orbits, pale lights and a red smoke rim. Two fixes followed: nothing may light the black oval, and lights crossing it pass behind.
2. **"I think you're overcomplicating the motion."** Each light now keeps a fixed ellipse and comes in front of the oval on every other crossing, as a 3D orbit would. This is the `3d ellipse` path.
3. **Smoke on a slow five-color cycle**, like the one the lights already had, pushed out from the oval's surface by an offset.
4. **A second, inner smoke** in the gap between the oval and the outer smoke, on its own cycle. Then a **middle ring** between them. The offset dropped from 0.3 to 0.1 and the ring widths to 0.05.
5. **Staged smoke.** Once the room breathes together, the inner ring fades in, then the middle, then the outer, and they clear outer first when the room falls apart. `stageProgress` in `scene.js` is the one source of that timing:

   ```js
   // How far each ring has faded in after `held` seconds together: [inner, middle, outer], 0..1.
   const stageProgress = (p, held) =>
       [0, 1, 2].map((k) => Math.min(Math.max((held - k * p.stageSeconds) / p.stageSeconds, 0), 1));
   ```

6. **The 4-7-8 breathing guide** at the bottom of the room. It hides during pairing, fades rather than flickers, and has an extra second between phases. The countdown number was replaced with one dot per second, laid out before the dots appear so they don't shift.

A multi-person playtest then showed one browser drawing the oval "from the bottom up". That wasn't the sockets. It was a GPU that couldn't finish the frame, and the cost grew as the rings came in, because each ring's noise was computed for every pixel. The shader now computes each ring only where it can show, which took the all-rings frame from 5.3 ms to 2.1 ms at 1080p on an M4 Pro. As a backstop, the room also drops to lower resolution when frames run long.

### Stage 5: sound (Dec 9)

**Commit:** `7f40b3b`

> *"Look up the best ways to add interactive audio … would something like Strudel be the best fit? … a small low pass filter with delta waves that grow/shrink depending on user actions, synced with sockets."*

Research came first, before any code:

- **Not Strudel.** Strudel is a live-coding music library built for patterns of notes and reads a parameter like the filter cutoff only when a note starts, so a held drone can't sweep smoothly with someone's breath. It also runs its own clock and is AGPL-licensed.
- **Tone.js instead.** It is a thin layer over Web Audio with `rampTo()` for click-free changes, and it is served from `node_modules` the same way socket.io is.
- **No new socket events.** Every screen already gets every phone's samples and sends `room:lights`, `room:sync` and `room:stages` as window events. `audio.js` listens to those, so each screen's sound stays in step on its own.
- **"Delta waves" became a binaural beat.** A different tone goes to each ear, which needs headphones. That suited the plan, since people join from different places.

`sound.js` is a pure mapping from room state to sound, tested by `scripts/check-sound.js`:

| Room | Sound |
|---|---|
| Average breath, 0 exhaled → 1 inhaled | Low-pass cutoff 200 → 2000 Hz (exponential) |
| Room counts as together | Filter resonance 1 → 4 |
| Sync amount 0 → 1 | Binaural beat 4 → 1 Hz, binaural level 0.15 → 0.5 |
| Each smoke ring fading in | Carrier +50 Hz: 80 → 130 → 180 → 230 Hz |

The carrier ladder was your spec: 80 Hz bare, plus 50 per ring, sliding back as the rings clear.

```js
carrier: Math.max(p.soundCarrierRest + p.soundCarrierStep * rings, 20),
cutoff: low * (high / low) ** breath,
```

A **turn on sound** button sits under the QR code, because browsers only allow audio after a click.

### Stage 6: calibration room with breath-paced orbits and middle-ring glow (Dec 9)

**Commit:** `d4e8513`

> *"Update the look and feel of the intro screen to be a calibration room … black screen, the current QR code centered … screen facing in, not out. Have them take a sample breath to calibrate, and when they're ready, have a button to join the room."*

**Each screen knows its own phone.** A screen makes a random 8-character id per browser session and puts it in its QR code (`/join/CODE?s=SCREEN`). The phone that scans it joins with that id. The server stores which screen each phone belongs to, and also which way round to read it:

```js
socket.on("phone:calibrate", (raw) => {
    if (socket.data.role !== "desktop") return;
    const phone = rooms.get(socket.data.code)?.phones.get(raw?.phone);
    if (!phone) return;
    phone.invert = Boolean(raw.invert); // every screen in the room now reads this phone the same way
    announce(socket.data.code);
});
```

**Judging the sample breath took four tries.** The question is simple: did the signal go up on the breath in and down on the breath out? A real person is the hard part, because they may press the button mid-breath, react late, or breathe slowly.

1. *Compare the signal at the ends of each half of the breath.* This failed when the person pressed **Again** to redo the breath, which often starts mid-breath.
2. *Correlate the signal against an ideal up-then-down shape.* This failed the simulated test of a person who reacts late.
3. *Count every step the signal takes as for or against the prompt.* This passed every test and worked live, but a sample taken right after warm-up failed about half the time. A person pressed at the bottom of a breath keeps breathing out for a moment, and that drift counted against them.
4. *Compare how full the person is at the end of the breath in with how empty they are at the end of the breath out.* It doesn't matter how they got there:

   ```js
   const FULL_S = [IN_S - 0.5, IN_S + 1.5]; // a slow breath is still filling as the prompt switches
   const EMPTY_S = [IN_S + OUT_S - 1, IN_S + OUT_S];
   const full = mean(...FULL_S);
   const empty = mean(...EMPTY_S);
   const swing = (full - empty) / 2;
   return Math.abs(swing) >= MIN_SWING ? swing : null; // > 0 forwards, < 0 backwards
   ```

   `scripts/check-calibrate.js` runs simulated people through it. They start at every half second of a breath, run 0, 0.4 and 1.2 s late, breathe fast and slow, hold the phone both ways up, and include a phone that never moves. Every real breath scores at least 0.56, a still phone at most 0.02, and the threshold is 0.25.

**A crash from a style pass.** After a restyle the screen stopped calibrating altogether. A step entry had been removed from `STEPS`, the code still asked for it on load, and the exception stopped the animation loop. The entry went back, with a comment saying every step the code uses has to stay.

**Your copy changes:** lowercase steps, no explanatory sub-lines, no title that repeats the button, and "you're calibrated".

**Orbit speed from breathing rate.** Each light orbits at the look's Speed scaled by its person's breaths per minute against a reference pace:

```js
function rateFactor(p, bpm) {
    if (!(bpm > 0) || !p.rateSpeed) return 1;
    const ratio = Math.min(Math.max(bpm / p.rateRef, 0.25), 3);
    return ratio ** p.rateSpeed;
}
```

`room.js` adds up each light's own orbit time, easing speed changes over 3 seconds so a light never lurches. Each screen does this on its own, so separate screens can drift slightly apart in where a light is on its orbit.

**The middle ring breathes.** Its own glow slides from **Glow exhaled** (1) to **Glow inhaled** (4) with the room's average breath:

```js
// middleGlow is the Glow inhaled slider; breath is the room's average, 0..1
gl.uniform1f(U.uMiddleGlow, p.middleGlowExhaled + (p.middleGlow - p.middleGlowExhaled) * breath);
```

---

## Testing

- **`npm run check`** runs four scripts with no browser: the detector, sync, sound mapping, and the calibration judge.
- **Simulated phones.** `/phone/?sim&room=CODE` streams a synthetic breath through the real socket path. For calibration, a stand-in phone ran inside the screen's own tab and followed the on-screen prompts. A phone in a background tab is slowed to about one sample a second, which keeps resetting the detector.
- **Plain-HTTP copy.** The in-app browser rejects the self-signed certificate, so browser checks ran against a temporary copy of the server on port 3001 without certificates.

## Where things live

| File | What it does |
|---|---|
| `index.js` | Express + Socket.IO server: rooms, QR codes, phone/screen pairing, calibration directions |
| `public/phone/` | The phone PWA that reads the accelerometer and streams samples |
| `public/breath.js` | The breath detector |
| `public/desktop.js` | One detector per phone, room events, calibration wiring |
| `public/calibrate.js` | The calibration room's steps and the sample-breath judge |
| `public/sync.js` | Whether the room is in step, and the grace-period timer |
| `public/scene.js` | Every look setting, the orbits, the stage timing, and the shader |
| `public/room.js` | Draws the room full screen and integrates each light's orbit |
| `public/look.js` | The room's chosen look |
| `public/sound.js`, `public/audio.js` | The sound mapping, and the Tone.js graph that plays it |
| `public/guide.js` | The 4-7-8 breathing guide |
| `scripts/check-*.js` | The tests behind `npm run check` |
