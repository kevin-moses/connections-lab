// Draws the meditation room sketch full screen behind the page. A classic script, not a module,
// so it still runs when index.html is opened straight from disk.
(() => {
    // The most phone lights the shader draws. It sizes the uniform array, so it is baked in at compile time.
    const MAX_LIGHTS = 15;

    // Pasted verbatim from the Shadertoy export. Paste a new export over it to change the room.
    const SKETCH = `
#define uTime iTime
#define uRes iResolution.xy
#define uTouch (iMouse.z > 0.0 ? iMouse.xy / iResolution.xy : vec2(0.5, 0.4))
float breathCurve() {
 float a = 5.0, h1 = 0.0, o = 5.0, h2 = 0.0;
 float x = mod(iTime, a + h1 + o + h2);
 if (x < a) return smoothstep(0.0, a, x);
 if (x < a + h1) return 1.0;
 if (x < a + h1 + o) return 1.0 - smoothstep(a + h1, a + h1 + o, x);
 return 0.0;
}
#define uBreath breathCurve()
vec4 stColor; vec4 stCoord;
float hash(vec2 p) {
 p = fract(p * vec2(123.34, 456.21));
 p += dot(p, p + 45.32);
 return fract(p.x * p.y);
}
float noise(vec2 p) {
 vec2 i = floor(p), f = fract(p);
 vec2 u = f * f * (3.0 - 2.0 * f);
 return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
 mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
 float v = 0.0, a = 0.5;
 mat2 r = mat2(0.8, 0.6, -0.6, 0.8);
 for (int i = 0; i < 5; i++) { v += a * noise(p); p = r * p * 2.02; a *= 0.5; }
 return v;
}
vec3 palette(float t, vec3 a, vec3 b, vec3 c, vec3 d) {
 return a + b * cos(6.28318 * (c * t + d));
}

float ovalDistance(vec2 p, vec2 radii) {
  vec2 stretched = vec2(p.x/radii.x, p.y/radii.y);
  float d = length(stretched) - 1.0;
  return d * min(radii.x, radii.y);
}

/**
function pointLight(q: vec2, lightPos: vec2, strength: float) -> float
    d = distance from q to lightPos
    return strength * 0.045 / max(d, 0.003) * exp(-d * 1.5)
**/
float pointLight(vec2 q, vec2 lightPos, float strength) {
  float d = distance(q, lightPos);
  return strength * 0.045 / max(d, 0.003) * exp(-d * 1.5);
}
const float uSmoke = 0.4425;
const float uLamp = 0.9600;
const float uHaze = 0.2500;
const float uWarmth = 0.0000;
const float uGrain = 2.1600;
const float uDrift = 1.0900;
const float uLightDim = 0.2000;    // a light's strength at the bottom of its phone's exhale
const float uLightBright = 1.3000; // and at the top of the inhale

void stMain() {
 vec2 p = (stCoord.xy - 0.5 * uRes) / uRes.y;
 float t = uTime * uDrift;
 float b = uBreath;

 // 1. distortion first: haze, plus a swell on the inhale
 vec2 h = vec2(noise(p * 4.0 + vec2(0.0, -t * 0.8)),
 noise(p * 4.0 + vec2(5.0, -t * 0.9))) - 0.5;
 vec2 q = p * (1.0 - 0.06 * b * dot(p, p)) + h * uHaze * 0.03;

 // 2. smoke: rising, domain-warped fbm
 vec2 s = q * vec2(2.2, 1.6) - vec2(0.0, t * 0.12);
 vec2 w = vec2(fbm(s + t * 0.05), fbm(s + vec2(4.1, 1.7)));
 float dens = smoothstep(0.4, 0.9, fbm(s + 1.4 * w)) * uSmoke;

 // 3. light: one per phone, orbiting the oval, brighter as that phone's person inhales
 float offset =  6.28 / float(uLightCount);
 float lamp = 0.0;
 for (int i = 0; i < uLightCount; i++) {
   float angle = uTime * 0.314 + float(i) * offset;
   vec2 lp = vec2(cos(angle),  sin(angle)) * vec2(0.32, 0.4);
   lamp+= pointLight(q, lp, uLamp * mix(uLightDim, uLightBright, uLightLevel[i]));
 }
 // while everyone breathes together, the cool blue room slowly turns warm amber and the smoke glows
 float sync = 1.0 - (1.0 - uSync) * (1.0 - uSync); // eases out, so the change shows from its first moment
 vec3 tint = mix(vec3(0.55, 0.68, 0.95), vec3(1.0, 0.6, 0.36), max(uWarmth, sync));
 vec3 col = tint * lamp * (0.12 + 0.12 * sync + dens * 1.8); // smoke catches light
 col += mix(vec3(0.002, 0.004, 0.007), vec3(0.010, 0.005, 0.002), sync) * (1.0 + dens * 4.0);

 // 4. finish: tone map, vignette, gamma, grain
 float oval = ovalDistance(q, vec2(0.12,0.18));
  col *= smoothstep(0.0, 0.002, oval);
 col = 1.0 - exp(-col);
 col *= 1.0 - 0.55 * dot(p, p);
 col = pow(col, vec3(1.0 / 2.2));
 col += (hash(stCoord.xy + fract(uTime) * 91.0) - 0.5) * uGrain / 255.0;
 stColor = vec4(col, 1.0);
}
void mainImage(out vec4 fragColor, in vec2 fragCoord) {
 stCoord = vec4(fragCoord, 0.0, 1.0);
 stMain();
 fragColor = stColor;
}
`;

    const VERTEX = `#version 300 es
void main() {
    vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
    gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

    const FRAGMENT = `#version 300 es
precision highp float;
uniform vec3 iResolution;
uniform float iTime;
uniform vec4 iMouse;
uniform int uLightCount;
uniform float uLightLevel[${MAX_LIGHTS}];
uniform float uSync;
out vec4 outColor;
${SKETCH}
void main() { mainImage(outColor, gl_FragCoord.xy); }`;

    const canvas = document.getElementById("room");
    const gl = canvas.getContext("webgl2");
    if (!gl) return;

    function compile(type, source) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
        return shader;
    }

    const program = gl.createProgram();
    gl.attachShader(program, compile(gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAGMENT));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const loc = {
        resolution: gl.getUniformLocation(program, "iResolution"),
        time: gl.getUniformLocation(program, "iTime"),
        mouse: gl.getUniformLocation(program, "iMouse"),
        lightCount: gl.getUniformLocation(program, "uLightCount"),
        lightLevel: gl.getUniformLocation(program, "uLightLevel"),
        sync: gl.getUniformLocation(program, "uSync"),
    };

    // Shadertoy's iMouse: pixel position with y up, and z > 0 while a button is held.
    const mouse = [0, 0, 0, 0];
    const track = (e) => { mouse[0] = e.clientX; mouse[1] = canvas.clientHeight - e.clientY; };
    canvas.addEventListener("pointerdown", (e) => { canvas.setPointerCapture(e.pointerId); mouse[2] = 1; track(e); });
    canvas.addEventListener("pointermove", (e) => { if (mouse[2]) track(e); });
    for (const type of ["pointerup", "pointercancel"]) canvas.addEventListener(type, () => { mouse[2] = 0; });

    // desktop.js sends one brightness per phone, 0 (exhaled) to 1 (inhaled), every frame. Anything
    // past MAX_LIGHTS or outside 0..1 is cut off, since each light costs work on every pixel.
    let lightCount = 0;
    const lightLevels = new Float32Array(MAX_LIGHTS);
    window.addEventListener("room:lights", (e) => {
        const levels = Array.isArray(e.detail) ? e.detail : [];
        lightCount = Math.min(levels.length, MAX_LIGHTS);
        lightLevels.fill(0);
        for (let i = 0; i < lightCount; i++) lightLevels[i] = Math.max(Math.min(Number(levels[i]) || 0, 1), 0);
    });

    // How far the room has changed because everyone is breathing together, 0..1, from desktop.js.
    let sync = 0;
    window.addEventListener("room:sync", (e) => { sync = Math.max(Math.min(Number(e.detail) || 0, 1), 0); });

    // The shader's clock counts from when the room opened, sent by desktop.js, so every screen in a
    // room shows the lights at the same point in their orbit. Until then it counts from page load.
    let start = 0;
    window.addEventListener("room:clock", (e) => { start = performance.now() - (Number(e.detail) || 0); });

    function frame(now) {
        const w = canvas.clientWidth;
        const h = canvas.clientHeight;
        if (canvas.width !== w || canvas.height !== h) {
            Object.assign(canvas, { width: w, height: h });
            gl.viewport(0, 0, w, h);
        }
        gl.uniform3f(loc.resolution, w, h, 1);
        gl.uniform1f(loc.time, (now - start) / 1000);
        gl.uniform4fv(loc.mouse, mouse);
        gl.uniform1i(loc.lightCount, lightCount);
        gl.uniform1fv(loc.lightLevel, lightLevels);
        gl.uniform1f(loc.sync, sync);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
})();
