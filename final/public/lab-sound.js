// The lab's sound: the room's sound (audio.js), played from the lab's simulated people so one person
// can hear what a synced room sounds like. lab.js sends room:lights, room:sync and room:held each
// frame, as desktop.js does in the room. The settings are the room's (params.js, Sound group), so
// what you tune here is what the room plays in this browser.
import { bindSoundButton, createAudio } from "/audio.js";
import { loadParams, renderControls } from "/params.js";

const $ = (id) => document.getElementById(id);
const params = loadParams();
const audio = createAudio(params);

bindSoundButton($("sound"), audio, { off: "Sound", on: "Sound on" });
renderControls($("lab-sound-controls"), params, null, { groups: ["Sound"] });

// What sound.js asks for, a few times a second while the Sound section is open.
setInterval(() => {
    if (!$("lab-sound").open) return;
    const { available, running, targets: t } = audio.state;
    $("lab-sound-readout").textContent = available
        ? [
            `sound     ${running ? "on" : "off (press Sound or S)"}`,
            `breath    ${t.breath.toFixed(2)}`,
            `cutoff    ${t.cutoff.toFixed(0)} Hz  q ${t.q}`,
            `rings     ${t.rings.toFixed(2)} of 3 staged in`,
            `carrier   ${t.carrier.toFixed(0)} Hz`,
            `beat      ${t.beatHz.toFixed(2)} Hz`,
            `binaural  ${t.binauralGain.toFixed(2)}`,
        ].join("\n")
        : "Tone.js did not load, so there is no sound.";
}, 200);
