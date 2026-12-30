/**
 * "Soffit" — an animated WebGL2 light gradient (one fullscreen triangle, one
 * fragment shader). Used inside the blue circles behind the home page steps
 * and Featured products (SourceBackdrop.tsx).
 *
 * The CPU work per frame is a pointer follow, two uniforms and one draw; all
 * the look is in the shader. The palette and settings are CONFIG only.
 */

const CONFIG = {
  bgColor: "#062334",
  colorA: "#2b7be8",
  colorB: "#2bc8e8",
  colorC: "#4fe0d8",
  colorD: "#7fe8a0",
  scale: 1,
  speed: 0.33,
  tilt: 1.87,
  rock: 0.12,
  horizon: 0.36,
  breathe: 0.29,
  spread: 0.41,
  curve: 3.32,
  direct: 0.97,
  bounce: 0.38,
  bounceCurve: 4.25,
  spillCentre: 0.3,
  spillWidth: 2.18,
  spillFloor: 0.26,
  amount: 0.2,
  warp: 2.58,
  warpScale: 0.78,
  flow: 0.475,
  roughness: 0.29,
  lacunarity: 1.99,
  motes: 0.074,
  moteScale: 7,
  ambient: 0.24,
  contrast: 2.45,
  midpoint: 0.57,
  sink: 0.24,
  glow: 0.38,
  grain: 0,
  grainAnim: 0,
  dither: 0.58,
  vignette: 0.21,
  steer: -0.13,
  lift: 0.11,
  sweep: 0.5,
  cursor: 1,
  parallax: 0.0137,
  maxDpr: 1,
};

const VERT = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const FRAG = `#version 300 es
precision highp float;
out vec4 fragColor;

uniform vec2  iResolution;
uniform float iTime;
uniform vec2  iMouse;
uniform float uScale;

uniform vec3  uBg, uColorA, uColorB, uColorC, uColorD;
uniform float uSpeed, uTilt, uRock, uHorizon, uBreathe, uSpread, uCurve, uDirect;
uniform float uBounce, uBounceCurve;
uniform float uSpillCentre, uSpillWidth, uSpillFloor;
uniform float uAmount, uWarp, uWarpScale, uFlow, uRoughness, uLacunarity, uMotes, uMoteScale;
uniform float uAmbient, uContrast, uMidpoint, uSink, uGlow;
uniform float uGrain, uDither, uVignette;
uniform float uSteer, uLift, uSweep, uParallax;

#define OCTAVES 4

vec2 hash2(vec2 p) {
  p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
  return -1.0 + 2.0 * fract(sin(p) * 43758.5453123);
}

float snoise(vec2 p) {
  const float K1 = 0.366025404, K2 = 0.211324865;
  vec2 i = floor(p + (p.x + p.y) * K1);
  vec2 a = p - i + (i.x + i.y) * K2;
  float m = step(a.y, a.x);
  vec2 o = vec2(m, 1.0 - m);
  vec2 b = a - o + K2;
  vec2 c = a - 1.0 + 2.0 * K2;
  vec3 h = max(0.5 - vec3(dot(a, a), dot(b, b), dot(c, c)), 0.0);
  vec3 n = h * h * h * h * vec3(dot(a, hash2(i)), dot(b, hash2(i + o)), dot(c, hash2(i + 1.0)));
  return dot(n, vec3(70.0));
}

float fbm(vec2 p) {
  float v = 0.0, amp = 0.5;
  for (int i = 0; i < OCTAVES; i++) {
    v += amp * snoise(p);
    p *= uLacunarity;
    amp *= uRoughness;
  }
  return v;
}

vec3 ramp4(float t) {
  vec3 c = mix(uColorA, uColorB, smoothstep(0.00, 0.36, t));
  c = mix(c, uColorC, smoothstep(0.32, 0.70, t));
  c = mix(c, uColorD, smoothstep(0.66, 1.00, t));
  return c;
}

float triDither(vec2 fc) {
  float a = fract(sin(dot(fc, vec2(12.9898, 78.233))) * 43758.5453);
  float b = fract(sin(dot(fc + 17.0, vec2(12.9898, 78.233))) * 43758.5453);
  return (a + b - 1.0) / 255.0;
}

uniform float uGrainAnim;
float houseGrain(vec2 fc) {
  uvec2 q = uvec2(fc) * uvec2(1597334677u, 3812015801u)
          + uint(floor(iTime * 24.0 * uGrainAnim)) * 2654435769u;
  uint n = q.x ^ q.y; n = n * 1664525u + 1013904223u; n ^= n >> 16u; n *= 2246822519u; n ^= n >> 13u;
  float a = float(n & 0xffffu) / 65535.0;
  n *= 3266489917u; n ^= n >> 16u;
  float b = float(n & 0xffffu) / 65535.0;
  return a + b - 1.0;
}
void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * iResolution) / iResolution.y;
  uv *= uScale;
  vec2 iM = iMouse * uScale;
  float t = iTime * uSpeed;

  vec2 p = uv - iM * uParallax;

  float tilt = uTilt + sin(t * 0.13) * uRock + iM.x * uSteer;
  vec2 dir = vec2(cos(tilt), sin(tilt));
  float axis = dot(p, dir);
  float across = dot(p, vec2(-dir.y, dir.x));

  vec2 q = vec2(fbm(p * uWarpScale + vec2(0.0, t * uFlow)),
                fbm(p * uWarpScale + vec2(5.2, 1.3) - t * uFlow * 0.7));
  float air = fbm(p + uWarp * q + vec2(t * 0.12, -t * 0.09)) * 0.5 + 0.5;

  float horizon = uHorizon + sin(t * 0.09 + 2.1) * uBreathe - iM.y * uLift;
  float alt = clamp(0.5 + (axis - horizon) * uSpread + (air - 0.5) * uAmount, 0.0, 1.0);

  float ac = (across - uSpillCentre - iM.x * uSweep) / max(0.05, uSpillWidth);
  float spill = mix(uSpillFloor, 1.0, exp(-ac * ac));

  float direct = pow(alt, max(0.05, uCurve)) * uDirect * spill;
  float bounce = uBounce * pow(1.0 - alt, max(0.05, uBounceCurve));

  float f = uAmbient + direct + bounce;
  f += uMotes * snoise(p * uMoteScale + vec2(-t * 0.5, t * 0.35)) * 0.5 * alt;

  f = clamp((f - uMidpoint) * uContrast + 0.5, 0.0, 1.0);

  vec3 col = ramp4(f);
  col += uColorD * uGlow * pow(f, 4.0);
  col = mix(uBg, col, smoothstep(0.0, max(0.01, uSink), f) * 0.90 + 0.10);

  col *= 1.0 - uVignette * dot(uv, uv);
  { float hgL = clamp(dot(col, vec3(0.299, 0.587, 0.114)), 0.0, 1.0);
    col += houseGrain(gl_FragCoord.xy) * uGrain * mix(1.0, 4.0 * hgL * (1.0 - hgL), 0.6); }
  col += triDither(gl_FragCoord.xy) * uDither;

  fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

function hexToVec3(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

/** Shortest time between two drawings: a little under 1/30 s, so 60 Hz
 * screens draw on every second refresh. */
const FRAME_MS = 30;

/** The light keeps still until this time (performance.now()). */
let heldUntil = 0;
/** Pause the drifting light briefly, so the graphics chip is free for a
 * movement the visitor is making (phones). */
export const holdSoffit = (ms: number) => {
  heldUntil = Math.max(heldUntil, performance.now() + ms);
};

export type SoffitHandle = {
  /** Run the animation only while the gradient can be seen. */
  setActive: (on: boolean) => void;
  stop: () => void;
};

/**
 * Starts the gradient on `canvas`, framed to the canvas box itself (so the
 * whole picture shows in it). The field is smooth, so the drawing buffer is
 * capped at `maxSide` pixels and scaled up by the browser: a circle wider
 * than the screen costs no more than a small one. Returns null when WebGL2
 * is not available (the caller keeps its plain fallback). With `still`, one
 * frame is drawn (and redrawn on resize) and nothing animates.
 */
export function startSoffit(canvas: HTMLCanvasElement, still: boolean, maxSide = 400): SoffitHandle | null {
  const gl = canvas.getContext("webgl2", {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: "high-performance",
  });
  if (!gl) return null;

  const compile = (type: number, src: string) => {
    const sh = gl.createShader(type)!;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) || "shader");
    return sh;
  };
  const program = gl.createProgram()!;
  try {
    gl.attachShader(program, compile(gl.VERTEX_SHADER, VERT));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) || "link");
  } catch {
    return null;
  }
  gl.useProgram(program);
  gl.bindVertexArray(gl.createVertexArray());

  const LOC: Record<string, WebGLUniformLocation | null> = {};
  const loc = (n: string) => (n in LOC ? LOC[n] : (LOC[n] = gl.getUniformLocation(program, n)));
  const u1f = (n: string, v: number) => gl.uniform1f(loc(n), v);
  const u2f = (n: string, x: number, y: number) => gl.uniform2f(loc(n), x, y);
  const u3c = (n: string, hex: string) => {
    const c = hexToVec3(hex);
    gl.uniform3f(loc(n), c[0], c[1], c[2]);
  };

  u3c("uBg", CONFIG.bgColor);
  u3c("uColorA", CONFIG.colorA);
  u3c("uColorB", CONFIG.colorB);
  u3c("uColorC", CONFIG.colorC);
  u3c("uColorD", CONFIG.colorD);
  const scalars: [string, number][] = [
    ["uScale", CONFIG.scale], ["uSpeed", CONFIG.speed], ["uTilt", CONFIG.tilt], ["uRock", CONFIG.rock],
    ["uHorizon", CONFIG.horizon], ["uBreathe", CONFIG.breathe], ["uSpread", CONFIG.spread],
    ["uCurve", CONFIG.curve], ["uDirect", CONFIG.direct], ["uBounce", CONFIG.bounce],
    ["uBounceCurve", CONFIG.bounceCurve], ["uSpillCentre", CONFIG.spillCentre],
    ["uSpillWidth", CONFIG.spillWidth], ["uSpillFloor", CONFIG.spillFloor], ["uAmount", CONFIG.amount],
    ["uWarp", CONFIG.warp], ["uWarpScale", CONFIG.warpScale], ["uFlow", CONFIG.flow],
    ["uRoughness", CONFIG.roughness], ["uLacunarity", CONFIG.lacunarity], ["uMotes", CONFIG.motes],
    ["uMoteScale", CONFIG.moteScale], ["uAmbient", CONFIG.ambient], ["uContrast", CONFIG.contrast],
    ["uMidpoint", CONFIG.midpoint], ["uSink", CONFIG.sink], ["uGlow", CONFIG.glow],
    ["uGrain", CONFIG.grain], ["uGrainAnim", CONFIG.grainAnim], ["uDither", CONFIG.dither],
    ["uVignette", CONFIG.vignette], ["uSteer", CONFIG.steer], ["uLift", CONFIG.lift],
    ["uSweep", CONFIG.sweep], ["uParallax", CONFIG.parallax],
  ];
  scalars.forEach(([n, v]) => u1f(n, v));

  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, CONFIG.maxDpr);
    const cw = canvas.clientWidth || 1;
    const ch = canvas.clientHeight || 1;
    const k = Math.min(dpr, maxSide / Math.max(cw, ch));
    const w = Math.max(1, Math.round(cw * k));
    const h = Math.max(1, Math.round(ch * k));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    gl.viewport(0, 0, w, h);
    u2f("iResolution", w, h);
  };

  // Pointer: a quick lead chased by a slower body, so the light trails the hand.
  const mouse = { x: 0, y: 0, ax: 0, ay: 0, tx: 0, ty: 0 };
  // Measured against the canvas box, in the same units as the shader uv.
  const aim = (e: PointerEvent) => {
    if (!CONFIG.cursor) return;
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    mouse.tx = (e.clientX - (r.left + r.width / 2)) / r.height;
    mouse.ty = ((r.top + r.height / 2) - e.clientY) / r.height;
  };

  let clock = 0;
  const draw = () => {
    u1f("iTime", clock);
    u2f("iMouse", mouse.x, mouse.y);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  let raf = 0;
  let active = false;
  let prevT = 0;
  const frame = (now: number) => {
    raf = 0;
    if (!active || document.hidden) return;
    raf = requestAnimationFrame(frame);
    // The light drifts slowly: about 30 drawings a second look the same as
    // one per screen refresh and leave the graphics chip free for scrolling.
    if (now < heldUntil || (prevT && now - prevT < FRAME_MS)) return;
    const raw = prevT ? now - prevT : 16.7;
    prevT = now;
    // Clamped clock: a dropped frame or background tab costs a pause, never a jump.
    const ms = raw > 66 ? 66 : raw < 4.167 ? 4.167 : raw;
    const s = ms * 0.06;
    clock += ms * 0.001;
    const kLead = 0.105 * s;
    const kBody = 0.043 * s;
    mouse.ax += (mouse.tx - mouse.ax) * kLead;
    mouse.ay += (mouse.ty - mouse.ay) * kLead;
    mouse.x += (mouse.ax - mouse.x) * kBody;
    mouse.y += (mouse.ay - mouse.y) * kBody;
    draw();
  };
  const run = () => {
    if (still || !active || document.hidden || raf) return;
    prevT = 0;
    raf = requestAnimationFrame(frame);
  };

  let resizeQueued = 0;
  const onResize = () => {
    if (resizeQueued) return;
    resizeQueued = requestAnimationFrame(() => {
      resizeQueued = 0;
      resize();
      if (still) draw();
    });
  };
  const onVisibility = () => run();

  resize();
  draw(); // one frame up front, so the circles never show a blank canvas
  const ro = new ResizeObserver(onResize);
  ro.observe(canvas);
  document.addEventListener("visibilitychange", onVisibility);
  if (!still) {
    window.addEventListener("pointermove", aim, { passive: true });
    window.addEventListener("pointerdown", aim, { passive: true });
  }

  return {
    setActive(on) {
      if (on === active) return;
      active = on;
      if (on) run();
      else if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    },
    stop() {
      active = false;
      if (raf) cancelAnimationFrame(raf);
      if (resizeQueued) cancelAnimationFrame(resizeQueued);
      ro.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pointermove", aim);
      window.removeEventListener("pointerdown", aim);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
