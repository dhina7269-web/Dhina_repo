"use client";

import * as React from "react";
import { useEffect, useRef, useState } from "react";
import type * as ThreeTypes from "three";
import gsap from "gsap";
import { cn } from "@/lib/utils";

// three.js (~750 KB minified) is loaded on demand: only the desktop WebGL
// modes use it, so phones, reduced motion and every other page never fetch
// it, and the home page paints before it is parsed. `THREE` is assigned
// before any WebGL code runs (each effect awaits loadThree() first).
let THREE: typeof ThreeTypes;
let threePromise: Promise<typeof ThreeTypes> | null = null;
function loadThree() {
  threePromise ??= import("three").then((mod) => (THREE = mod));
  return threePromise;
}

/**
 * Interactive Particles
 *
 * Built on VengeanceUI's Three.js + GLSL simplex-noise + TouchTexture
 * architecture. Supports two modes:
 * - `"image"`: original VengeanceUI image-sampling particle field with upload & cursor trail.
 * - `"lab-morph"` (or `"dna-morph"`): volumetric 3D laboratory glassware + molecular
 *   network that smoothly morphs under scroll into a dense "Welcome to OPRL" composition.
 */

const SIMPLEX_2D = /* glsl */ `
vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec2 mod289(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec3 permute(vec3 x) { return mod289(((x * 34.0) + 1.0) * x); }
float snoise(vec2 v) {
  const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);
  vec2 i  = floor(v + dot(v, C.yy));
  vec2 x0 = v - i + dot(i, C.xx);
  vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  vec4 x12 = x0.xyxy + C.xxzz;
  x12.xy -= i1;
  i = mod289(i);
  vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
  vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
  m = m * m; m = m * m;
  vec3 x = 2.0 * fract(p * C.www) - 1.0;
  vec3 h = abs(x) - 0.5;
  vec3 ox = floor(x + 0.5);
  vec3 a0 = x - ox;
  m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
  vec3 g;
  g.x  = a0.x  * x0.x  + h.x  * x0.y;
  g.yz = a0.yz * x12.xz + h.yz * x12.yw;
  return 130.0 * dot(m, g);
}
`;

const VERT_IMAGE = /* glsl */ `
precision highp float;

attribute float pindex;
attribute vec3 position;
attribute vec3 offset;
attribute vec2 uv;
attribute float angle;

uniform mat4 modelViewMatrix;
uniform mat4 projectionMatrix;

uniform float uTime;
uniform float uRandom;
uniform float uDepth;
uniform float uSize;
uniform vec2 uTextureSize;
uniform sampler2D uTexture;
uniform sampler2D uTouch;

varying vec2 vPUv;
varying vec2 vUv;

${SIMPLEX_2D}

float random(float n) {
  return fract(sin(n) * 43758.5453123);
}

void main() {
  vUv = uv;

  vec2 puv = offset.xy / uTextureSize;
  vPUv = puv;

  vec4 colA = texture2D(uTexture, puv);
  float grey = colA.r * 0.21 + colA.g * 0.71 + colA.b * 0.07;

  vec3 displaced = offset;
  displaced.xy += vec2(random(pindex) - 0.5, random(offset.x + pindex) - 0.5) * uRandom;
  float rndz = (random(pindex) + snoise(vec2(pindex * 0.1, uTime * 0.1)));
  displaced.z += rndz * (random(pindex) * 2.0 * uDepth);
  displaced.xy -= uTextureSize * 0.5;

  float t = texture2D(uTouch, puv).r;
  displaced.z += t * 20.0 * rndz;
  displaced.x += cos(angle) * t * 20.0 * rndz;
  displaced.y += sin(angle) * t * 20.0 * rndz;

  float psize = (snoise(vec2(uTime, pindex) * 0.5) + 2.0);
  psize *= max(grey, 0.2);
  psize *= uSize;

  vec4 mvPosition = modelViewMatrix * vec4(displaced, 1.0);
  mvPosition.xyz += position * psize;
  vec4 finalPosition = projectionMatrix * mvPosition;

  gl_Position = finalPosition;
}
`;

const FRAG_IMAGE = /* glsl */ `
precision highp float;

uniform sampler2D uTexture;
uniform vec3 uColor;

varying vec2 vPUv;
varying vec2 vUv;

void main() {
  vec2 uv = vUv;
  vec2 puv = vPUv;

  vec4 colA = texture2D(uTexture, puv);
  float grey = colA.r * 0.21 + colA.g * 0.71 + colA.b * 0.07;

  float radius = 0.5;
  float border = 0.45;
  float dist = radius - distance(uv, vec2(0.5));
  float t = smoothstep(0.0, border, dist);

  vec3 rgb = vec3(grey) * uColor;
  float alpha = t * (0.35 + 0.65 * grey);

  gl_FragColor = vec4(rgb, alpha);
}
`;

const VERT_MORPH = /* glsl */ `
precision highp float;

attribute vec3 position;
attribute vec2 uv;
attribute float pindex;
attribute float angle;
attribute vec3 aLabPos;
attribute vec3 aLabColor;
attribute vec3 aTextPos;
attribute vec3 aTextColor;
attribute vec4 aMeta; // x = labSize, y = textSize, z = seed, w = ambientWeight
attribute float aSide; // -1 = "Welcome", +1 = "to OPRL", 0.5 = OP logo, 0 = dust

uniform mat4 modelViewMatrix;
uniform mat4 projectionMatrix;

uniform float uTime;
uniform float uProgress; // 0..1 = fall from Hero into right-side OP logo, 1..2 = center OP logo + Welcome to OPRL
uniform float uSize;
uniform float uLabScale;
uniform vec2 uLabOffset;
uniform float uFocusY; // world-space shift of the logo/text focus area (used when the canvas extends above the stage)
uniform float uTextScaleX;
uniform float uTextScaleY;
uniform vec2 uFullHalfSize; // whole canvas: permanent ambient dust
uniform vec2 uFloatHalfSize; // floaters that form the text, and the scatter (canvas without the pinned fill)
uniform vec2 uFloatCenter;
uniform float uVisHeight;
uniform float uShimmer;
uniform sampler2D uTouch;
// Welcome split: how far "Welcome" moves left and "to OPRL" moves right
// (world units), and how much the OP logo has faded while the video grows.
uniform float uShiftL;
uniform float uShiftR;
uniform float uLogoFade;
// Welcome split, 0..1 while the film grows: the logo and words drift apart
// into fine, small ambient particles around the video.
uniform float uSplitScatter;

varying vec2 vUv;
varying vec3 vColor;
varying float vAlpha;
varying float vShimmer;
varying float vGlint;
varying float vRot;

${SIMPLEX_2D}

float easeOutCubic(float t) {
  float inv = 1.0 - t;
  return 1.0 - inv * inv * inv;
}

float easeInOutCubic(float t) {
  return t < 0.5 ? 4.0 * t * t * t : 1.0 - pow(-2.0 * t + 2.0, 3.0) * 0.5;
}

void main() {
  vUv = uv;
  float seed = aMeta.z;
  float ambientW = aMeta.w;

  float phase1 = clamp(uProgress, 0.0, 1.0);
  float phase2 = clamp(uProgress - 1.0, 0.0, 1.0);
  float phase3 = clamp(uProgress - 2.0, 0.0, 1.0);

  // Stage 1: no entrance effect. The OP logo and the ambient dust are already
  // in place when the section scrolls in; the particle effect is kept for the
  // logo -> "Welcome to OPRL" transition (Stage 2) only.
  // Split particles by role (0.0 = OP emblem, 0.5 = Stage-1 full-section floaters -> Welcome text, 1.0 = permanent ambient dust)
  float isStage1Float = step(0.25, ambientW) * step(ambientW, 0.75);
  float isPermAmbient = step(0.75, ambientW);
  float stage1Ambient = max(isStage1Float, isPermAmbient);

  vec2 spreadHalf = isPermAmbient > 0.5 ? uFullHalfSize : uFloatHalfSize;
  vec2 spreadCenter = isPermAmbient > 0.5 ? vec2(0.0) : uFloatCenter;

  vec3 rightOpWorld = stage1Ambient > 0.5
    ? vec3(aLabPos.x * spreadHalf.x + spreadCenter.x, aLabPos.y * spreadHalf.y + spreadCenter.y, aLabPos.z * 90.0)
    : vec3(
        aLabPos.x * uTextScaleX + uLabOffset.x,
        aLabPos.y * uTextScaleY + uLabOffset.y,
        aLabPos.z * min(uTextScaleX, uTextScaleY) * 0.16
      );
  vec3 stage1Pos = rightOpWorld;

  // Stage 2: centered OP logo + "Welcome to OPRL" underneath (Depth Bloom transition)
  float morphStagger = clamp(abs(aTextPos.x), 0.0, 1.0) * 0.18 + seed * 0.04;
  float localP = clamp((phase2 - morphStagger) / (1.0 - 0.22), 0.0, 1.0);
  float m = easeInOutCubic(localP);

  vec3 centerTargetWorld = isPermAmbient > 0.5
    ? vec3(aTextPos.x * uFullHalfSize.x, aTextPos.y * uFullHalfSize.y, aTextPos.z * 90.0)
    : vec3(
        aTextPos.x * uTextScaleX,
        aTextPos.y * uTextScaleY + uFocusY,
        aTextPos.z * min(uTextScaleX, uTextScaleY) * 0.16
      );

  vec3 pos = mix(stage1Pos, centerTargetWorld, m);

  // Mid-transition Depth Bloom during Stage 2 (peaks smoothly at localP=0.5, exact 0 at ends)
  float swirlArc = sin(localP * 3.14159265);
  if (swirlArc > 0.001) {
    vec2 rel = vec2(pos.x, pos.y - uFocusY);
    float radialBloom = 1.0 + swirlArc * (0.12 + 0.10 * seed);
    pos.xy = rel * radialBloom + vec2(0.0, uFocusY);
    pos.z += swirlArc * ((seed - 0.34) * 145.0);
  }

  // Welcome split: "Welcome" slides left and "to OPRL" right, opening the
  // gap the video shows through, then clearing the way as it fills the screen.
  float isLeftWord = step(aSide, -0.5);
  float isRightWord = step(0.75, aSide);
  float isLogoPart = step(0.25, aSide) * step(aSide, 0.75);
  pos.x += (isRightWord * uShiftR - isLeftWord * uShiftL) * m;

  // Stage 3: as the Video card rises and centers, scatter particles softly into background field
  float scatterLocal = clamp((max(phase3, uSplitScatter) - seed * 0.22) / 0.78, 0.0, 1.0);
  float sEase = easeInOutCubic(scatterLocal);
  if (sEase > 0.001) {
    // Welcome split scatter: over the whole canvas (the full screen while
    // pinned), so the margins around the film fill evenly, top included.
    float splitWide = smoothstep(0.0, 0.05, uSplitScatter);
    vec2 scHalf = mix(spreadHalf, uFullHalfSize * 0.98, splitWide);
    vec2 scCenter = mix(spreadCenter, vec2(0.0), splitWide);
    float sx = (fract(seed * 13.7 + pindex * 0.00017) - 0.5) * mix(2.35, 2.0, splitWide) * scHalf.x + scCenter.x;
    float sy = (fract(seed * 19.3 + pindex * 0.00029) - 0.5) * mix(2.30, 2.0, splitWide) * scHalf.y + scCenter.y;
    float sz = (seed - 0.5) * 140.0 + sin(angle) * 45.0;
    float radialPush = sin(scatterLocal * 3.14159265) * (28.0 + 36.0 * seed);
    pos = mix(pos, vec3(sx + cos(angle) * radialPush, sy + sin(angle) * radialPush * 0.7, sz), sEase);
  }

  // Coherent laminar wave currents for floating shards (replaces random per-particle buzzing);
  // keeps crisp hold on OP emblem & Welcome text while surrounding shards glide smoothly together.
  float activeAmbientFloat = isPermAmbient + isStage1Float * (1.0 - smoothstep(0.0, 0.6, m));
  float driftScale = 0.04 + (activeAmbientFloat + sEase * (1.0 - isPermAmbient)) * 1.35;
  vec2 flowCoord = pos.xy * 0.0085;
  float flowTime = uTime * 0.048;
  float dx = snoise(vec2(flowCoord.x + flowTime, flowCoord.y - flowTime * 0.65)) * 2.1 * driftScale;
  float dy = (snoise(vec2(flowCoord.y * 0.9 - flowTime * 0.55, flowCoord.x + seed * 0.35 + 11.0)) * 1.4
           + sin(flowCoord.x * 2.4 + flowTime * 2.2) * 0.35) * driftScale;
  float dz = snoise(vec2(flowCoord.x * 0.7 + flowTime * 0.4, seed * 0.6 + 41.0)) * 1.6 * driftScale;
  pos += vec3(dx, dy, dz);

  // Cursor interaction via projected UV lookup into VengeanceUI TouchTexture (smooth fluid ripple)
  vec4 clipProbe = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  vec2 screenUv = clamp(clipProbe.xy / max(abs(clipProbe.w), 0.0001) * 0.5 + 0.5, 0.0, 1.0);
  float touchForce = texture2D(uTouch, screenUv).r;
  if (touchForce > 0.002) {
    float fluidAng = flowCoord.x * 2.2 + flowCoord.y * 1.8 + seed * 0.65;
    float push = touchForce * (15.0 + 11.0 * seed);
    pos.x += cos(fluidAng) * push;
    pos.y += sin(fluidAng) * push;
    pos.z += touchForce * 18.0 * (0.5 + seed * 0.5);
  }

  // Calm crystal shimmer & slow tumble (no rapid wing-flutter flicker)
  float twinkle = 0.5 + 0.5 * sin(uTime * (0.75 + seed * 0.85) + pindex * 0.13);
  float glitterWave = sin(uTime * (1.1 + seed * 1.3) + pindex * 0.613) * cos(uTime * (0.65 + fract(seed * 7.13) * 0.9) + pindex * 0.271);
  float glint = pow(clamp(glitterWave, 0.0, 1.0), 6.0) * uShimmer;
  glint = clamp(glint + touchForce * 0.65 + swirlArc * 0.20, 0.0, 1.25);
  vGlint = glint;
  // Each crystal shard glides gently, rotating slightly as it blooms through Stage 2.
  float dirSpin = fract(seed * 7.31) > 0.5 ? 1.0 : -1.0;
  vRot = angle + uTime * (0.08 + seed * 0.14) * dirSpin + swirlArc * 0.65 * dirSpin;
  vShimmer = mix(0.86, 1.24, twinkle * uShimmer);

  // Color & alpha
  vColor = mix(aLabColor, aTextColor, m);
  vColor = clamp(vColor * (0.96 + 0.18 * twinkle * uShimmer) + vec3(0.18, 0.24, 0.30) * glint * 0.45, 0.0, 1.0);

  float fallAlpha = mix(1.0, 0.85, stage1Ambient);
  float ambientAlpha = mix(1.0, mix(0.42, 1.0, m), isStage1Float) * mix(1.0, 0.74, isPermAmbient);
  float scatterAlpha = mix(1.0, 0.56, sEase * (1.0 - isPermAmbient));
  float logoAlpha = 1.0 - isLogoPart * uLogoFade * m;
  vAlpha = clamp(fallAlpha * mix(0.92, 0.98, m) * ambientAlpha * scatterAlpha * logoAlpha * (1.0 + glint * 0.22), 0.0, 1.0);

  float videoField = max(uSplitScatter, sEase);
  float baseSize = mix(mix(aMeta.x, aMeta.y, m), 0.56, sEase * (1.0 - isPermAmbient));
  float psize = baseSize * uSize * (0.90 + 0.22 * twinkle) * (1.0 + touchForce * 0.35 + glint * 0.36);
  psize *= (1.0 + swirlArc * 0.18 * (0.5 + seed)) * mix(1.12, 0.58, videoField);

  float warpStretch = 1.0 + swirlArc * 0.16;
  vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
  mvPosition.x += position.x * psize * (1.0 + swirlArc * 0.10);
  mvPosition.y += position.y * psize * warpStretch;
  mvPosition.z += position.z * psize;
  gl_Position = projectionMatrix * mvPosition;
}
`;

const FRAG_MORPH = /* glsl */ `
precision highp float;

varying vec2 vUv;
varying vec3 vColor;
varying float vAlpha;
varying float vShimmer;
varying float vGlint;
varying float vRot;

// Signed distance to an equilateral triangle of circumradius-ish r.
float sdTri(vec2 p, float r) {
  const float k = 1.7320508;
  p.x = abs(p.x) - r;
  p.y = p.y + r / k;
  if (p.x + k * p.y > 0.0) p = vec2(p.x - k * p.y, -k * p.x - p.y) / 2.0;
  p.x -= clamp(p.x, -2.0 * r, 0.0);
  return -length(p) * sign(p.y);
}

void main() {
  // Tetrahedron shards with directional 3D cast drop shadow & subtle bloom glow.
  float c = cos(vRot);
  float s = sin(vRot);
  vec2 raw = vUv - 0.5;
  vec2 p = vec2(c * raw.x - s * raw.y, s * raw.x + c * raw.y);

  // Screen-space lower-right drop shadow behind the crystal shard
  vec2 rawShadow = raw - vec2(0.075, 0.085);
  vec2 pShadow = vec2(c * rawShadow.x - s * rawShadow.y, s * rawShadow.x + c * rawShadow.y);
  float dShadow = sdTri(pShadow, 0.31);
  float dropShadow = smoothstep(0.09, -0.02, dShadow);

  float d = sdTri(p, 0.32);
  float glow = exp(-max(d, 0.0) * 16.0) * 0.32;
  float body = 1.0 - smoothstep(-0.012, 0.012, d);
  if (body < 0.01 && glow < 0.02 && dropShadow < 0.02) discard;

  float face = floor((atan(p.y, p.x) + 3.14159265) / 2.0943951);
  float facet = face < 0.5 ? 1.05 : (face < 1.5 ? 0.78 : 0.56);
  float edge = smoothstep(-0.05, -0.004, d) * body;

  vec3 shard = vColor * facet * mix(0.92, 1.12, vShimmer - 0.86);
  shard = mix(shard, vec3(0.96, 0.98, 1.0), edge * 0.28);

  vec2 dUv = abs(vUv - vec2(0.5));
  float starCross = exp(-dUv.x * 24.0) * exp(-dUv.y * 4.5) + exp(-dUv.y * 24.0) * exp(-dUv.x * 4.5);
  float flash = vGlint * (body * 0.5 + starCross * 0.85);

  vec3 shadowCol = vec3(0.012, 0.055, 0.125);
  vec3 outerTint = mix(vColor, shadowCol, clamp(dropShadow * 0.92, 0.0, 1.0));
  vec3 col = mix(mix(outerTint, shard, body), vec3(1.0), clamp(flash * 0.8, 0.0, 1.0));
  float outerAlpha = max(glow * (1.0 - dropShadow * 0.45), dropShadow * 0.56);
  float alpha = clamp((body * 0.96 + (1.0 - body) * outerAlpha + flash * 0.25) * vAlpha, 0.0, 1.0);
  gl_FragColor = vec4(col, alpha);
}
`;

/**
 * Off-screen canvas that records the cursor trail and encodes it as a
 * radial-gradient texture the vertex shader reads to push particles.
 */
class TouchTexture {
  size = 64;
  maxAge = 120;
  radius: number;
  trail: { x: number; y: number; age: number; force: number }[] = [];
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  texture: ThreeTypes.Texture;

  constructor(radius: number) {
    this.radius = radius;
    this.canvas = document.createElement("canvas");
    this.canvas.width = this.canvas.height = this.size;
    this.ctx = this.canvas.getContext("2d")!;
    this.ctx.fillStyle = "black";
    this.ctx.fillRect(0, 0, this.size, this.size);
    this.texture = new THREE.Texture(this.canvas);
  }

  private easeOutSine(t: number, b: number, c: number, d: number) {
    return c * Math.sin((t / d) * (Math.PI / 2)) + b;
  }

  addTouch(x: number, y: number) {
    let force = 0;
    const last = this.trail[this.trail.length - 1];
    if (last) {
      const dx = last.x - x;
      const dy = last.y - y;
      force = Math.min((dx * dx + dy * dy) * 10000, 1);
    }
    this.trail.push({ x, y, age: 0, force: Math.max(force, 0.18) });
  }

  /** True once the canvas has been cleared with no trail left to draw. */
  private idle = false;

  update() {
    // Nothing to draw and already cleared: skip the redraw and, above all,
    // the texture re-upload to the GPU (most frames, when the cursor is away).
    if (this.trail.length === 0) {
      if (this.idle) return;
      this.idle = true;
    } else {
      this.idle = false;
    }
    this.ctx.fillStyle = "black";
    this.ctx.fillRect(0, 0, this.size, this.size);

    for (let i = this.trail.length - 1; i >= 0; i--) {
      this.trail[i].age++;
      if (this.trail[i].age > this.maxAge) this.trail.splice(i, 1);
    }
    for (const point of this.trail) this.drawTouch(point);

    this.texture.needsUpdate = true;
  }

  private drawTouch(point: { x: number; y: number; age: number; force: number }) {
    const pos = { x: point.x * this.size, y: (1 - point.y) * this.size };
    let intensity: number;
    if (point.age < this.maxAge * 0.3) {
      intensity = this.easeOutSine(point.age / (this.maxAge * 0.3), 0, 1, 1);
    } else {
      intensity = this.easeOutSine(1 - (point.age - this.maxAge * 0.3) / (this.maxAge * 0.7), 0, 1, 1);
    }
    intensity *= point.force;

    const radius = this.size * this.radius * intensity;
    const grd = this.ctx.createRadialGradient(pos.x, pos.y, radius * 0.25, pos.x, pos.y, Math.max(radius, 0.5));
    grd.addColorStop(0, "rgba(255, 255, 255, 0.26)");
    grd.addColorStop(1, "rgba(0, 0, 0, 0.0)");
    this.ctx.beginPath();
    this.ctx.fillStyle = grd;
    this.ctx.arc(pos.x, pos.y, radius, 0, Math.PI * 2);
    this.ctx.fill();
  }
}

// ── Deterministic PRNG & Volumetric 3D Lab Glassware + Text Sampler ─────────

function createRng(seed = 201204) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Corner offsets of the mobile shards (same angles as before: 2.0944, 4.1888 rad).
const COS_120 = Math.cos(2.0944), SIN_120 = Math.sin(2.0944);
const COS_240 = Math.cos(4.1888), SIN_240 = Math.sin(4.1888);

function clamp(v: number, min: number, max: number) {
  return v < min ? min : v > max ? max : v;
}

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

/**
 * Maps surface lighting & Fresnel glass edge intensity onto the refined
 * sky-blue / pearl-white / deep-cobalt palette from the reference video.
 */
function shadeGlassParticle(
  nx: number,
  ny: number,
  nz: number,
  isLiquid: boolean,
  isHighlightBump: number,
  rand: () => number,
): [number, number, number] {
  // Key light upper-left front, cool rim fill from right-back
  const len = Math.hypot(nx, ny, nz) || 1;
  const x = nx / len;
  const y = ny / len;
  const z = nz / len;
  const keyDot = Math.max(0, x * -0.55 + y * 0.68 + z * 0.50);
  const fillDot = Math.max(0, x * 0.52 + y * 0.15 + z * 0.35) * 0.22;
  const fresnel = Math.pow(1 - Math.abs(z), 1.65);

  let tone = clamp(0.08 + keyDot * 0.58 + fillDot + fresnel * 0.42 + isHighlightBump + (rand() - 0.5) * 0.10, 0, 1);

  if (isLiquid) {
    // Rich translucent aqua/sky-blue reagent inside glass
    const r = lerp(0.06, 0.78, tone * tone);
    const g = lerp(0.32, 0.93, tone);
    const b = lerp(0.58, 1.0, Math.sqrt(tone));
    return [r, g, b];
  }

  // High-contrast volumetric glass & precision white/sky-blue particles (matches video depth)
  if (tone < 0.42) {
    const t = tone / 0.42;
    return [lerp(0.03, 0.20, t), lerp(0.18, 0.64, t), lerp(0.38, 0.95, t)];
  }
  const t = (tone - 0.42) / 0.58;
  return [lerp(0.20, 0.97, t), lerp(0.64, 0.99, t), lerp(0.95, 1.0, t)];
}

function rotatePoint3D(
  x: number,
  y: number,
  z: number,
  rx: number,
  ry: number,
  rz: number,
): [number, number, number] {
  // Rotate X
  const cx = Math.cos(rx), sx = Math.sin(rx);
  const y1 = y * cx - z * sx;
  const z1 = y * sx + z * cx;
  // Rotate Y
  const cy = Math.cos(ry), sy = Math.sin(ry);
  const x2 = x * cy + z1 * sy;
  const z2 = -x * sy + z1 * cy;
  // Rotate Z
  const cz = Math.cos(rz), sz = Math.sin(rz);
  return [x2 * cz - y1 * sz, x2 * sz + y1 * cz, z2];
}

interface LabDataset {
  labPos: Float32Array;
  labColor: Float32Array;
  labSize: Float32Array;
  seeds: Float32Array;
  ambientWeight: Float32Array;
}

/**
 * Extracts ONLY the intertwined "OP" emblem from the top rows (y = 2..40) of
 * `/images/oprl-logo.png`, excluding the lowercase `oprl` and `BIOSCIENCES` text below it.
 */
function sampleCroppedOpPixels(
  canvasW: number,
  canvasH: number,
  drawWidth: number,
  centerX: number,
  centerY: number,
  logoImg: HTMLImageElement | null,
): number[] {
  // Same inputs give the same points (callers only read them); the datasets
  // ask for the same crops more than once while building.
  const key = `${canvasW}|${canvasH}|${drawWidth}|${centerX}|${centerY}|${logoImg ? logoImg.src : ""}`;
  const cached = opPixelCache.get(key);
  if (cached) return cached;
  const c = document.createElement("canvas");
  c.width = canvasW;
  c.height = canvasH;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.clearRect(0, 0, canvasW, canvasH);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  // Only the drawn mark can hold pixels: read and scan just its box (plus a
  // margin for smoothing) instead of the whole canvas. Same points, same order.
  let halfH = drawWidth * 0.25;
  if (logoImg) {
    // Source PNG is 120x72; rows 2..40 contain strictly the intertwined OP mark
    const srcW = logoImg.naturalWidth || 120;
    const srcH = Math.round((logoImg.naturalHeight || 72) * (38 / 72));
    const drawH = drawWidth * (srcH / srcW);
    halfH = Math.max(halfH, drawH * 0.5);
    ctx.drawImage(
      logoImg,
      0,
      2,
      srcW,
      srcH,
      centerX - drawWidth * 0.5,
      centerY - drawH * 0.5,
      drawWidth,
      drawH,
    );
  } else {
    // Instant lightweight 2-ring placeholder while image completes load (~2ms)
    ctx.strokeStyle = "#0d4779";
    ctx.lineWidth = drawWidth * 0.14;
    ctx.beginPath();
    ctx.arc(centerX - drawWidth * 0.12, centerY, drawWidth * 0.18, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(centerX + drawWidth * 0.12, centerY, drawWidth * 0.18, 0, Math.PI * 2);
    ctx.stroke();
  }

  const x0 = Math.max(2, Math.floor(centerX - drawWidth * 0.5) - 4);
  const x1 = Math.min(canvasW - 2, Math.ceil(centerX + drawWidth * 0.5) + 4);
  const y0 = Math.max(2, Math.floor(centerY - halfH) - 4);
  const y1 = Math.min(canvasH - 2, Math.ceil(centerY + halfH) + 4);
  const pts: number[] = [];
  if (x1 <= x0 || y1 <= y0) {
    opPixelCache.set(key, pts);
    return pts;
  }
  const boxW = x1 - x0;
  const data = ctx.getImageData(x0, y0, boxW, y1 - y0).data;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const idx = ((y - y0) * boxW + (x - x0)) * 4;
      const a = data[idx + 3];
      if (a < 30) continue;
      const lum = 0.2126 * data[idx] + 0.7152 * data[idx + 1] + 0.0722 * data[idx + 2];
      const darkness = clamp((232 - lum) / 160, 0, 1);
      const weight = Math.round((a / 255) * darkness * 255);
      if (weight > 120) {
        pts.push(x, y, weight);
      }
    }
  }
  opPixelCache.set(key, pts);
  return pts;
}
const opPixelCache = new Map<string, number[]>();

/**
 * 1st-version OPRL particle palette: ice-white (#ecf7ff), sky-blue (#7dc8f5),
 * and restrained copper-orange (#e28345 / #f08c4b) accents.
 */
function pickOriginalPaletteColor(
  nx: number,
  ny: number,
  shade: number,
  copperBias: number,
  rand: () => number,
): [number, number, number] {
  const accentRoll = rand();
  if (accentRoll < copperBias) {
    // Copper-orange highlights (#e28345 -> #f08c4b)
    return [
      lerp(0.86, 0.96, shade),
      lerp(0.49, 0.58, shade),
      lerp(0.25, 0.32, shade),
    ];
  }
  // Ice-white (#ecf7ff) blending smoothly into sky-blue (#7dc8f5)
  const iceMix = clamp(shade * 0.88 + (ny * 0.12 - nx * 0.08) + (rand() - 0.5) * 0.18, 0, 1);
  return [
    lerp(0.490, 0.925, iceMix),
    lerp(0.784, 0.969, iceMix),
    lerp(0.961, 1.0, iceMix),
  ];
}

/**
 * Samples volumetric 3D particles forming ONLY the intertwined "OP" logo emblem
 * in place of the flask, matching the EXACT particle count, world scale,
 * colors, and crisp silhouette of the Welcome state's OP emblem.
 */
function buildRightOpGeometryData(
  count: number,
  stacked: boolean,
  logoImg: HTMLImageElement | null,
): LabDataset {
  const rand = createRng(782914);
  const labPos = new Float32Array(count * 3);
  const labColor = new Float32Array(count * 3);
  const labSize = new Float32Array(count);
  const seeds = new Float32Array(count);
  const ambientWeight = new Float32Array(count);

  const w = stacked ? 920 : 1440;
  const h = stacked ? 760 : 680;
  const opPixels = sampleCroppedOpPixels(
    w,
    h,
    stacked ? 520 : 660,
    w * 0.5,
    h * 0.5,
    logoImg,
  );
  const total = opPixels.length / 3;
  const ambientBudget = Math.round(count * 0.12);
  const coreCount = count - ambientBudget;
  const logoBudget = total > 0 ? Math.round(coreCount * 0.34) : 0;

  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    const s = rand();
    seeds[i] = s;

    if (i < logoBudget && total > 0) {
      // Exact 1:1 particle count, normalized scale, size & color with Welcome's OP emblem
      ambientWeight[i] = 0.0;
      const stride = total / Math.max(1, logoBudget);
      const pIdx = Math.floor((i * stride + rand() * Math.max(1, stride * 0.78)) % total);
      const px = opPixels[pIdx * 3] + (rand() - 0.5) * 0.4;
      const py = opPixels[pIdx * 3 + 1] + (rand() - 0.5) * 0.4;
      const alpha = opPixels[pIdx * 3 + 2] / 255;

      const nx = (px / w) * 2 - 1;
      const ny = 1 - (py / h) * 2;
      const nz = (rand() - 0.5) * 0.12 + alpha * 0.08;

      labPos[i3] = nx;
      labPos[i3 + 1] = ny;
      labPos[i3 + 2] = nz;

      const shade = clamp(0.32 + alpha * 0.44 + (ny + 0.44) * 0.16 + (rand() - 0.5) * 0.22, 0, 1);
      const copperBias = nx > 0.02 ? 0.20 : 0.10;
      const col = pickOriginalPaletteColor(nx, ny, shade, copperBias, rand);
      labColor[i3] = col[0];
      labColor[i3 + 1] = col[1];
      labColor[i3 + 2] = col[2];
      labSize[i] = (stacked ? 1.44 : 1.54) * (0.84 + rand() * 0.30);
    } else if (i < coreCount) {
      // Stage-1 gentle floating background dust across full WHY OPRL (condenses into "Welcome to OPRL" on scroll)
      ambientWeight[i] = 0.5;
      labPos[i3] = (rand() - 0.5) * 2.08;
      labPos[i3 + 1] = (rand() - 0.5) * 2.08;
      labPos[i3 + 2] = (rand() - 0.5) * 1.0;
      const col = pickOriginalPaletteColor(0, 0, rand(), 0.12, rand);
      labColor[i3] = col[0];
      labColor[i3 + 1] = col[1];
      labColor[i3 + 2] = col[2];
      labSize[i] = 1.02 * (0.65 + rand() * 0.55);
    } else {
      // Permanent ambient floating particles across full section
      ambientWeight[i] = 1.0;
      labPos[i3] = (rand() - 0.5) * 2.08;
      labPos[i3 + 1] = (rand() - 0.5) * 2.08;
      labPos[i3 + 2] = (rand() - 0.5) * 1.0;
      const col = pickOriginalPaletteColor(0, 0, rand(), 0.12, rand);
      labColor[i3] = col[0];
      labColor[i3 + 1] = col[1];
      labColor[i3 + 2] = col[2];
      labSize[i] = 1.32 * (0.65 + rand() * 0.65);
    }
  }

  return { labPos, labColor, labSize, seeds, ambientWeight };
}

interface TextDataset {
  textPos: Float32Array;
  textColor: Float32Array;
  textSize: Float32Array;
  /** Per particle: -1 = "Welcome", +1 = "to OPRL", 0.5 = OP logo, 0 = floating dust. */
  textSide: Float32Array;
  canvasAspect: number;
  /** The space between "Welcome" and "to", in the same -1..1 units as textPos. */
  gap: { nx: number; halfNx: number; ny: number; halfNy: number };
}

/**
 * Samples ONLY the cropped intertwined "OP" logo emblem in the upper center
 * and crisp "Welcome to OPRL" lettering directly beneath it (without `oprl` or `BIOSCIENCES`).
 */
// Same family and weight as the film's "Curious" title, so the line reads
// as one design while the film sits in the gap.
const WELCOME_FONT = (px: number) =>
  `600 ${px}px "Inter", "SF Pro Display", system-ui, -apple-system, sans-serif`;

function buildWelcomeTargetData(
  count: number,
  stacked: boolean,
  logoImg: HTMLImageElement | null,
): TextDataset {
  const rand = createRng(782914);
  const w = stacked ? 920 : 1440;
  const h = stacked ? 760 : 680;
  const canvasAspect = w / h;

  const textPos = new Float32Array(count * 3);
  const textColor = new Float32Array(count * 3);
  const textSize = new Float32Array(count);
  const textSide = new Float32Array(count);

  const logoPixels = sampleCroppedOpPixels(
    w,
    h,
    stacked ? 520 : 660,
    w * 0.5,
    stacked ? h * 0.25 : h * 0.28,
    logoImg,
  );

  const cText = document.createElement("canvas");
  cText.width = w;
  cText.height = h;
  const ctx = cText.getContext("2d")!;
  ctx.clearRect(0, 0, w, h);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#ffffff";
  ctx.strokeStyle = "#ffffff";
  ctx.lineJoin = "round";
  // Where the space between "Welcome" and "to" sits (canvas px), so the text
  // can split there and the video can open in the gap. Pixels left of it
  // belong to "Welcome"; the rest (and the "OPRL" line when stacked) to
  // "to OPRL".
  let gapX = w * 0.5;
  let gapHalfW = 10;
  let lineY = h * 0.67;
  let lineHalfH = 50;
  let line1Bottom = h;
  const measureGap = (line: string, cy: number) => {
    const full = ctx.measureText(line);
    const left = w * 0.5 - full.width / 2;
    const welcomeW = ctx.measureText("Welcome").width;
    const spaceW = ctx.measureText("Welcome t").width - welcomeW - ctx.measureText("t").width;
    gapX = left + welcomeW + spaceW / 2;
    gapHalfW = Math.max(4, spaceW / 2);
    const asc = full.actualBoundingBoxAscent || 0;
    const desc = full.actualBoundingBoxDescent || 0;
    lineHalfH = Math.max(20, (asc + desc) / 2);
    lineY = cy - asc + lineHalfH;
  };
  if (stacked) {
    ctx.font = WELCOME_FONT(112);
    ctx.lineWidth = 1;
    ctx.strokeText("Welcome to", w * 0.5, h * 0.56);
    ctx.fillText("Welcome to", w * 0.5, h * 0.56);
    measureGap("Welcome to", h * 0.56);
    line1Bottom = h * 0.665;
    ctx.font = WELCOME_FONT(144);
    ctx.lineWidth = 1;
    ctx.strokeText("OPRL", w * 0.5, h * 0.77);
    ctx.fillText("OPRL", w * 0.5, h * 0.77);
  } else {
    ctx.font = WELCOME_FONT(144);
    ctx.lineWidth = 1;
    ctx.strokeText("Welcome to OPRL", w * 0.5, h * 0.67);
    ctx.fillText("Welcome to OPRL", w * 0.5, h * 0.67);
    measureGap("Welcome to OPRL", h * 0.67);
  }
  // Vertical extent of each text line (canvas px), for the silver gradient.
  const lines: Array<[number, number]> = [];
  const addLine = (text: string, cy: number) => {
    const m = ctx.measureText(text);
    lines.push([cy - (m.actualBoundingBoxAscent || 50), cy + (m.actualBoundingBoxDescent || 10)]);
  };
  if (stacked) {
    ctx.font = WELCOME_FONT(112);
    addLine("Welcome to", h * 0.56);
    ctx.font = WELCOME_FONT(144);
    addLine("OPRL", h * 0.77);
  } else {
    addLine("Welcome to OPRL", h * 0.67);
  }
  const silverOf = (py: number, rnd: () => number): [number, number, number] => {
    const line = lines.find(([a, b]) => py >= a - 4 && py <= b + 4) ?? lines[0];
    const t = clamp((py - line[0]) / Math.max(1, line[1] - line[0]), 0, 1);
    const k = clamp(t * 0.9 + (rnd() - 0.5) * 0.16, 0, 1);
    // #f4f7fb at the top -> #a7b6c8 at the bottom
    return [lerp(0.957, 0.655, k), lerp(0.969, 0.714, k), lerp(0.984, 0.784, k)];
  };
  const sideOf = (px: number, py: number) => (py < line1Bottom && px < gapX ? -1 : 1);

  const textImgData = ctx.getImageData(0, 0, w, h).data;
  const textPixels: number[] = [];
  for (let y = 2; y < h - 2; y += 2) {
    for (let x = 2; x < w - 2; x += 2) {
      const a = textImgData[(y * w + x) * 4 + 3];
      if (a > 96) {
        textPixels.push(x, y, a);
      }
    }
  }

  const logoCount = logoPixels.length / 3;
  const textCount = textPixels.length / 3;

  const ambientBudget = Math.round(count * 0.12);
  const coreCount = count - ambientBudget;
  const logoBudget = logoCount > 0 ? Math.round(coreCount * 0.34) : 0;
  const textBudget = coreCount - logoBudget;

  const writeSample = (
    particleIdx: number,
    srcPixels: number[],
    srcTotal: number,
    localIdx: number,
    localBudget: number,
    isLogoPart: boolean,
  ) => {
    const i3 = particleIdx * 3;
    if (srcTotal === 0) return;
    const stride = srcTotal / Math.max(1, localBudget);
    const pIdx = Math.floor((localIdx * stride + rand() * Math.max(1, stride * 0.78)) % srcTotal);
    const px = srcPixels[pIdx * 3] + (rand() - 0.5) * 0.4;
    const py = srcPixels[pIdx * 3 + 1] + (rand() - 0.5) * 0.4;
    const alpha = srcPixels[pIdx * 3 + 2] / 255;

    const nx = (px / w) * 2 - 1;
    const ny = 1 - (py / h) * 2;
    const nz = (rand() - 0.5) * 0.12 + alpha * 0.08;

    textPos[i3] = nx;
    textPos[i3 + 1] = ny;
    textPos[i3 + 2] = nz;
    textSide[particleIdx] = isLogoPart ? 0.5 : sideOf(px, py);

    const shade = clamp(0.32 + alpha * 0.44 + ny * 0.16 + (rand() - 0.5) * 0.22, 0, 1);
    if (isLogoPart) {
      const copperBias = nx > 0.02 ? 0.20 : 0.10;
      const col = pickOriginalPaletteColor(nx, ny, shade, copperBias, rand);
      textColor[i3] = col[0];
      textColor[i3 + 1] = col[1];
      textColor[i3 + 2] = col[2];
      textSize[particleIdx] = (stacked ? 1.44 : 1.54) * (0.84 + rand() * 0.30);
    } else {
      // Silver-white like the film's "Curious" title: bright at the top of
      // each line, cooler grey-blue toward the bottom, no copper.
      const col = silverOf(py, rand);
      textColor[i3] = col[0];
      textColor[i3 + 1] = col[1];
      textColor[i3 + 2] = col[2];
      textSize[particleIdx] = (stacked ? 1.36 : 1.42) * (0.88 + rand() * 0.24);
    }
  };

  for (let i = 0; i < logoBudget; i++) {
    writeSample(i, logoPixels, logoCount, i, logoBudget, true);
  }
  for (let i = 0; i < textBudget; i++) {
    writeSample(logoBudget + i, textPixels, textCount, i, textBudget, false);
  }
  // Floating particles drifting across the full section around OP & "Welcome to OPRL"
  for (let i = coreCount; i < count; i++) {
    const i3 = i * 3;
    textPos[i3] = (rand() - 0.5) * 2.08;
    textPos[i3 + 1] = (rand() - 0.5) * 2.08;
    textPos[i3 + 2] = (rand() - 0.5) * 1.0;
    const col = pickOriginalPaletteColor(0, 0, rand(), 0.12, rand);
    textColor[i3] = col[0];
    textColor[i3 + 1] = col[1];
    textColor[i3 + 2] = col[2];
    textSize[i] = 1.34 * (0.65 + rand() * 0.72);
  }

  return {
    textPos,
    textColor,
    textSize,
    textSide,
    canvasAspect,
    gap: {
      nx: (gapX / w) * 2 - 1,
      halfNx: (gapHalfW / w) * 2,
      ny: 1 - (lineY / h) * 2,
      halfNy: (lineHalfH / h) * 2,
    },
  };
}

export interface InteractiveParticlesProps {
  /** Render mode: `"image"` (default VengeanceUI mode) or `"lab-morph"` (scroll-driven OPRL lab glassware -> Welcome to OPRL). */
  mode?: "image" | "lab-morph" | "dna-morph";
  /** External scroll progress ref (`0..1`) driving the glassware -> text morph. */
  progressRef?: React.MutableRefObject<number>;
  /** Total GPU particle count in morph mode. Defaults to 18000. */
  particleCount?: number;
  /** Render a static accessible fallback without an active loop when reduced motion is preferred. */
  reducedMotion?: boolean;
  /** Initial image URL to sample particles from. Bright pixels become particles. Optional if uploads are allowed. */
  src?: string;
  /** Show an "Upload image" control so the user can supply their own image. Defaults to true in image mode. */
  allowUpload?: boolean;
  /** Label for the upload control. Defaults to "Upload image". */
  uploadLabel?: string;
  /** Fired with the uploaded File whenever the user picks an image. */
  onUpload?: (file: File) => void;
  /** Longest edge the source is downscaled to before sampling (caps the particle count). Defaults to 320. */
  maxDimension?: number;
  /** Extra classes for the wrapper element. */
  className?: string;
  /** Wrapper background color. Defaults to black (use "transparent" for overlays). */
  background?: string;
  /** Particle tint. Defaults to white (keeps the image's greyscale tones). */
  color?: string;
  /** Steady-state particle size multiplier. Defaults to 1.2. */
  size?: number;
  /** Steady-state random spread. Defaults to 1.8. */
  randomness?: number;
  /** Steady-state depth (z displacement). Defaults to 3. */
  depth?: number;
  /** Cursor touch radius (0–1). Defaults to 0.15. */
  touchRadius?: number;
  /** Brightness threshold (0–255) below which pixels are discarded. Defaults to 34. */
  threshold?: number;
  /**
   * Morph mode, wider than 640px: scroll progress (`0..1`) of the Welcome
   * split. 0..0.25 opens a gap between "Welcome" and "to" with the video in
   * it, 0.25..0.45 holds, 0.45..1 moves the words out and grows the video to
   * fill the screen. At 1 the video plays.
   */
  splitProgressRef?: React.MutableRefObject<number>;
  /** Video shown in the Welcome split (paused on its first frame until it fills the screen). */
  splitVideoSrc?: string;
  /** Accessible label for the split video. */
  splitVideoLabel?: string;
}

// Welcome split phases, as fractions of splitProgressRef.
// open 0.40 + hold 0.18 + zoom 0.45 screens (useHomeScrollEffects).
const SPLIT_OPEN_END = 0.388;
const SPLIT_ZOOM_START = 0.563;
// Margin around the film once it has grown (same on all four sides).
const splitFrameMargin = () =>
  Math.round(clamp(Math.min(document.documentElement.clientWidth, window.innerHeight) * 0.07, 24, 72));
// The film's first frame is blank navy; "Curious" is fully in by 0.5 s, so
// the paused video waits there.
const SPLIT_HOLD_TIME = 0.5;

export function InteractiveParticles({
  mode = "image",
  progressRef,
  particleCount = 22000,
  reducedMotion = false,
  src,
  allowUpload,
  uploadLabel = "Upload image",
  onUpload,
  maxDimension = 320,
  className,
  background = "#000000",
  color = "#ffffff",
  size = 1.2,
  randomness = 1.8,
  depth = 3.0,
  touchRadius = 0.15,
  threshold = 34,
  splitProgressRef,
  splitVideoSrc,
  splitVideoLabel,
}: InteractiveParticlesProps) {
  const isMorphMode = mode === "lab-morph" || mode === "dna-morph";
  const showUpload = allowUpload ?? !isMorphMode;

  const containerRef = useRef<HTMLDivElement>(null);
  const splitVideoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const objectUrlRef = useRef<string | null>(null);

  const [isMobileView, setIsMobileView] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.matchMedia("(max-width: 640px)").matches : false,
  );
  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(max-width: 640px)");
    const onChange = () => setIsMobileView(mq.matches);
    setIsMobileView(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const [uploadedSrc, setUploadedSrc] = useState<string | null>(null);
  const effectiveSrc = uploadedSrc ?? src ?? null;

  const handleFile = (file: File | undefined) => {
    if (!file || !file.type.startsWith("image/")) return;
    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    const url = URL.createObjectURL(file);
    objectUrlRef.current = url;
    setUploadedSrc(url);
    onUpload?.(file);
  };

  useEffect(() => {
    return () => {
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    };
  }, []);

  // ── Mode A-Mobile (<= 640px): Falling orange/cyan DNA-gel lanes into OP logo + "Welcome to OPRL" ──
  useEffect(() => {
    if (!isMorphMode || !isMobileView) return;
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    let disposed = false;
    let rafId = 0;
    let isInViewport = true;
    let ease = 0.36;
    let smoothS = reducedMotion ? 1 : clamp(progressRef ? progressRef.current : 0, 0, 1);

    interface MobileBar {
      tx: number;
      ty: number;
      y0: number;
      dl: number;
      c: string;
      phase: number;
      spd: number;
      /** Shard radius (px): smaller on the finer grid of the words. */
      r: number;
    }

    let bars: MobileBar[] = [];
    let g = 4;
    let W = 360;
    let H = 580;
    let loadedImg: HTMLImageElement | null = null;

    const buildMobileBars = () => {
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const cs = window.getComputedStyle(container);
      const extendTop = Math.max(0, parseFloat(cs.getPropertyValue("--particle-extend-top")) || 0);
      const baseH = container.clientHeight || 300;
      W = container.clientWidth || 360;
      H = baseH + extendTop;

      if (extendTop > 0) {
        canvas.style.position = "absolute";
        canvas.style.top = `${-extendTop}px`;
        canvas.style.left = "0px";
        canvas.style.height = `${H}px`;
      } else {
        canvas.style.position = "";
        canvas.style.top = "";
        canvas.style.left = "";
        canvas.style.height = "";
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Build binary mask canvas combining ONLY cropped OP logo + "Welcome to OPRL" below it
      const mask = document.createElement("canvas");
      mask.width = W;
      mask.height = H;
      const mctx = mask.getContext("2d")!;
      mctx.clearRect(0, 0, W, H);

      // 1. Cropped OP mark (upper section inside the 300px card; 120x38 source has horizontal margin so draw wide)
      const logoW = Math.min(W * 0.72, 268);
      if (loadedImg) {
        const srcW = loadedImg.naturalWidth || 120;
        const srcH = Math.round((loadedImg.naturalHeight || 72) * (38 / 72));
        const logoH = logoW * (srcH / srcW);
        const tmp = document.createElement("canvas");
        tmp.width = W;
        tmp.height = H;
        const tctx = tmp.getContext("2d")!;
        tctx.imageSmoothingEnabled = true;
        tctx.imageSmoothingQuality = "high";
        tctx.drawImage(
          loadedImg,
          0,
          2,
          srcW,
          srcH,
          (W - logoW) * 0.5,
          extendTop + baseH * 0.24 - logoH * 0.5,
          logoW,
          logoH,
        );
        const id = tctx.getImageData(0, 0, W, H);
        const md = mctx.getImageData(0, 0, W, H);
        for (let i = 0; i < id.data.length; i += 4) {
          const a = id.data[i + 3];
          if (a < 30) continue;
          const lum = 0.2126 * id.data[i] + 0.7152 * id.data[i + 1] + 0.0722 * id.data[i + 2];
          const darkness = clamp((232 - lum) / 160, 0, 1);
          const alphaOut = Math.round((a / 255) * darkness * 255);
          if (alphaOut > 105) {
            md.data[i] = 255;
            md.data[i + 1] = 255;
            md.data[i + 2] = 255;
            md.data[i + 3] = 255;
          }
        }
        mctx.putImageData(md, 0, 0);
      }

      // 2. "Welcome to OPRL" directly beneath the OP logo (no separate standalone logo step)
      // Same lettering as wider screens (the film's "Curious" style).
      const subFs = clamp(Math.round(W * 0.096), 30, 38);
      const brandFs = clamp(Math.round(W * 0.14), 42, 56);
      mctx.textAlign = "center";
      mctx.textBaseline = "middle";
      mctx.fillStyle = "#ffffff";
      mctx.font = WELCOME_FONT(subFs);
      mctx.fillText("Welcome to", W * 0.5, extendTop + baseH * 0.56);
      mctx.font = WELCOME_FONT(brandFs);
      mctx.fillText("OPRL", W * 0.5, extendTop + baseH * 0.78);
      const textTop = extendTop + baseH * 0.44;

      const data = mctx.getImageData(0, 0, W, H).data;
      // The logo is sampled on a coarse grid (cell) and the thin lettering on
      // a fine one (textCell), so the words stay readable with few particles.
      const textCell = 3;
      const sampleGrid = (cell: number) => {
        const rng = createRng(20120419);
        const out: MobileBar[] = [];
        for (let yy = extendTop; yy < H;) {
          const inText = yy >= textTop;
          const step = inText ? textCell : cell;
          for (let xx = 0; xx < W; xx += step) {
            if (data[(yy * W + xx) * 4 + 3] > 128) {
              out.push({
                tx: xx,
                ty: yy,
                y0: extendTop - rng() * (extendTop + baseH * 0.9) - 20,
                dl: rng() * 0.55 + (xx / Math.max(1, W)) * 0.15,
                // Logo keeps its orange/cyan; the words are silver-white.
                c:
                  yy >= textTop
                    ? rng() > 0.45
                      ? "#eef3f9"
                      : "#aebccd"
                    : rng() > 0.4
                      ? "#F28C28"
                      : "#5fe0ff",
                phase: rng() * Math.PI * 2,
                spd: 1.9 + rng() * 2.9,
                r: inText ? textCell * 0.6 : cell * 0.62,
              });
            }
          }
          yy += step;
        }
        return out;
      };

      // Fewer, clearer particles on phones (was up to 3800): less crowding
      // around the logo and "Welcome", and less drawing per frame.
      g = Math.max(4, Math.round(brandFs / 13));
      do {
        bars = sampleGrid(g);
        g++;
      } while (bars.length > 1900 && g < 24);
      g--;
    };

    const drawMobileFrame = () => {
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const targetS = reducedMotion ? 1 : clamp(progressRef ? progressRef.current : 1, 0, 1);
      smoothS += (targetS - smoothS) * (reducedMotion ? 1 : ease);
      if (Math.abs(targetS - smoothS) < 0.004) smoothS = targetS;

      ctx.clearRect(0, 0, W, H);
      if (smoothS <= 0.004) return;

      const visFade = clamp(smoothS / 0.08, 0, 1);
      const tSec = reducedMotion ? 0 : performance.now() * 0.001;
      const bandW = g * 0.8;
      const bandH = g * 0.46;

      // Batched drawing (one path per colour and opacity step, instead of a
      // separate fill per particle): far fewer canvas calls on phones.
      const ALPHA_STEPS = 6;
      const shadows = new Path2D();
      const shards = new Map<string, Path2D>();
      const faces = new Map<number, Path2D>();
      const tails = new Map<string, Path2D>();
      const pathFor = <K,>(m: Map<K, Path2D>, key: K) => {
        let p = m.get(key);
        if (!p) {
          p = new Path2D();
          m.set(key, p);
        }
        return p;
      };
      const glints: Array<[number, number, number]> = [];

      for (const p of bars) {
        const l = clamp((smoothS - p.dl) / Math.max(0.01, 1 - p.dl), 0, 1);
        const e = 1 - Math.pow(1 - l, 3);
        const warpSin = Math.sin(l * Math.PI);
        const y = p.y0 + (p.ty - p.y0) * e;
        if (y < -8) continue; // still waiting above the canvas
        const x = p.tx + Math.cos(p.phase) * p.r * 2.2 * warpSin;
        const step = Math.round((0.3 + 0.7 * l) * ALPHA_STEPS);

        // Tumbling tetrahedron shard with a brief warp spin while in flight
        const rot = p.phase + tSec * (p.spd * 0.18) * (p.phase > Math.PI ? 1 : -1) + warpSin * 2.6;
        const r0 = p.r;
        // The other two corners are the first one turned by 120deg and
        // 240deg: rotate (cos, sin) instead of four more trig calls.
        const cr = Math.cos(rot) * r0, sr = Math.sin(rot) * r0;
        const ax = x + cr, ay = y + sr;
        const bx = x + cr * COS_120 - sr * SIN_120, by = y + sr * COS_120 + cr * SIN_120;
        const cx2 = x + cr * COS_240 - sr * SIN_240, cy2 = y + sr * COS_240 + cr * SIN_240;
        shadows.moveTo(ax + 1.8, ay + 2.2);
        shadows.lineTo(bx + 1.8, by + 2.2);
        shadows.lineTo(cx2 + 1.8, cy2 + 2.2);
        shadows.closePath();
        const sp = pathFor(shards, `${p.c}|${step}`);
        sp.moveTo(ax, ay);
        sp.lineTo(bx, by);
        sp.lineTo(cx2, cy2);
        sp.closePath();
        if (l > 0.15) {
          const fp = pathFor(faces, step);
          fp.moveTo(x, y);
          fp.lineTo(ax, ay);
          fp.lineTo(bx, by);
          fp.closePath();
        }

        // Travelling falling tail
        if (l > 0 && l < 1) {
          pathFor(tails, p.c).rect(x - g * 0.1, y - g * 4, g * 0.2, g * 4);
        }

        // Crystal glitter sparkle bursts
        if (!reducedMotion && l > 0.25) {
          const gWave = Math.sin(tSec * p.spd + p.phase) * Math.cos(tSec * (p.spd * 0.61) + p.phase * 1.7);
          if (gWave > 0.78) glints.push([x, y, Math.pow((gWave - 0.78) / 0.22, 1.7)]);
        }
      }

      ctx.fillStyle = "rgba(2, 10, 24, 0.52)";
      ctx.globalAlpha = visFade;
      ctx.fill(shadows);

      shards.forEach((path, key) => {
        const [c, step] = key.split("|");
        ctx.fillStyle = c;
        ctx.globalAlpha = (Number(step) / ALPHA_STEPS) * visFade;
        ctx.fill(path);
      });
      ctx.fillStyle = "#ffffff";
      faces.forEach((path, step) => {
        ctx.globalAlpha = (step / ALPHA_STEPS) * visFade * 0.3;
        ctx.fill(path);
      });
      ctx.globalAlpha = 0.16 * visFade;
      tails.forEach((path, c) => {
        ctx.fillStyle = c;
        ctx.fill(path);
      });
      ctx.fillStyle = "#ffffff";
      for (const [x, y, glint] of glints) {
        ctx.globalAlpha = clamp(0.88 * glint * visFade, 0, 1);
        ctx.fillRect(x - bandW * 0.55, y - bandH * 0.55, bandW * 1.1, bandH * 1.1);
        const flare = g * (0.9 + 0.9 * glint);
        ctx.globalAlpha = clamp(0.75 * glint * visFade, 0, 1);
        ctx.fillRect(x - flare, y - 0.6, flare * 2, 1.2);
        ctx.fillRect(x - 0.6, y - flare, 1.2, flare * 2);
      }
      ctx.globalAlpha = 1;
    };

    // Once the letters have formed only the slow tumble and glints move, so
    // about 20 drawings a second are enough then (less work while the page
    // scrolls). In flight it is capped near 40, whatever the screen's refresh
    // rate: 90-120 Hz phones would otherwise draw two or three times as much.
    let lastDraw = 0;
    const tick = (now: number) => {
      rafId = 0;
      if (disposed || !isInViewport || document.hidden) return;
      const target = reducedMotion ? 1 : clamp(progressRef ? progressRef.current : 1, 0, 1);
      if (now - lastDraw >= (target === smoothS ? 48 : 23)) {
        // Same easing speed at any drawing rate (0.36 per 1/60 s).
        ease = 1 - Math.pow(0.64, Math.min(100, now - lastDraw) / 16.7);
        lastDraw = now;
        drawMobileFrame();
      }
      rafId = requestAnimationFrame(tick);
    };

    const startOrStop = () => {
      if (reducedMotion) {
        drawMobileFrame();
        return;
      }
      if (!disposed && isInViewport && !document.hidden) {
        if (!rafId) rafId = requestAnimationFrame(tick);
      } else if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      if (disposed) return;
      loadedImg = img;
      buildMobileBars();
      drawMobileFrame();
    };
    img.src = "/images/oprl-logo.png";

    buildMobileBars();
    drawMobileFrame();
    if (document.fonts?.load) {
      void document.fonts
        .load(WELCOME_FONT(40))
        .then(() => {
          if (disposed) return;
          buildMobileBars();
          drawMobileFrame();
        })
        .catch(() => { });
    }

    const ro = new ResizeObserver(() => {
      buildMobileBars();
      drawMobileFrame();
    });
    ro.observe(container);

    const io = new IntersectionObserver(
      ([entry]) => {
        isInViewport = entry.isIntersecting;
        startOrStop();
      },
      { rootMargin: "280px" },
    );
    io.observe(container);
    const onVis = () => startOrStop();
    document.addEventListener("visibilitychange", onVis);
    startOrStop();

    return () => {
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      ro.disconnect();
    };
  }, [isMorphMode, isMobileView, reducedMotion, progressRef]);

  // ── Mode A-Desktop (> 640px): Scroll-Driven WebGL OP Emblem -> "Welcome to OPRL" ──
  useEffect(() => {
    if (!isMorphMode || isMobileView) return;
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    let disposed = false;
    // Optional room around the stage for the particles (set from CSS on the
    // stage): --particle-extend-top (px) lets the canvas reach above it,
    // --particle-bleed-x: 1 widens it to the page edges (the stage is centred),
    // and --particle-fill-pinned: 1 grows it just enough to cover the whole
    // screen while its sticky section is pinned (no empty bands above or
    // below). The particle count stays the same, and the OP logo and "Welcome
    // to OPRL" stay framed in the stage itself; only the falling and floating
    // particles use the extra room.
    let extendTop = 0;
    // extendTop before the pinned fill: the text-forming floaters and the
    // scatter keep to this area, so the logo and "Welcome to OPRL" form
    // exactly as before; only the permanent dust spreads into the fill.
    let baseExtendTop = 0;
    let extendBottom = 0;
    let hideAboveEl: HTMLElement | null = null;
    let clipTop = -1;
    // Clips the canvas at the bottom edge of hideAboveEl (checked each frame,
    // since both move while scrolling).
    // Optional element (--particle-hide-below) whose bottom edge the
    // particles must never draw below: Browse by category, so the canvas
    // (which reaches the bottom of the screen) does not poke out under it
    // over the next section once the Welcome card scrolls away.
    let hideBelowEl: HTMLElement | null = null;
    let clipBottom = -1;
    const updateHideAboveClip = () => {
      if (!hideAboveEl && !hideBelowEl) {
        if (clipTop !== -1 || clipBottom !== -1) {
          canvas.style.clipPath = "";
          clipTop = -1;
          clipBottom = -1;
        }
        return;
      }
      const cr = canvas.getBoundingClientRect();
      let cut = 0;
      if (hideAboveEl) {
        // Scaled by the element's own opacity (set inline by the scroll
        // engine): once it has faded out, e.g. the hero while the Welcome
        // split film grows, the particles may fill the space above it again.
        const inlineOp = parseFloat(hideAboveEl.style.opacity);
        const visible = Number.isFinite(inlineOp) ? clamp(inlineOp, 0, 1) : 1;
        cut = Math.max(0, Math.ceil((hideAboveEl.getBoundingClientRect().bottom - cr.top) * visible));
      }
      const cutB = hideBelowEl
        ? Math.max(0, Math.ceil(cr.bottom - hideBelowEl.getBoundingClientRect().bottom))
        : 0;
      if (cut !== clipTop || cutB !== clipBottom) {
        clipTop = cut;
        clipBottom = cutB;
        canvas.style.clipPath = cut > 0 || cutB > 0 ? `inset(${cut}px 0 ${cutB}px 0)` : "";
      }
    };
    let extendX = 0;
    // Where the stage sits on screen while its nearest sticky ancestor is
    // pinned (offsets inside that ancestor do not depend on the scroll).
    const pinnedStageBox = () => {
      let sticky: HTMLElement | null = null;
      for (let el = container.parentElement; el && el !== document.body; el = el.parentElement) {
        if (window.getComputedStyle(el).position === "sticky") {
          sticky = el;
          break;
        }
      }
      if (!sticky) return null;
      const stickyTop = parseFloat(window.getComputedStyle(sticky).top);
      if (!Number.isFinite(stickyTop)) return null;
      const top = stickyTop + (container.getBoundingClientRect().top - sticky.getBoundingClientRect().top);
      return { top, bottom: top + container.clientHeight };
    };
    const readExtension = () => {
      const cs = window.getComputedStyle(container);
      extendTop = Math.max(0, parseFloat(cs.getPropertyValue("--particle-extend-top")) || 0);
      baseExtendTop = extendTop;
      extendBottom = 0;
      if (parseFloat(cs.getPropertyValue("--particle-fill-pinned")) > 0) {
        const box = pinnedStageBox();
        if (box) {
          const margin = 24;
          extendTop = Math.max(extendTop, Math.ceil(box.top + margin));
          extendBottom = Math.max(0, Math.ceil(window.innerHeight - box.bottom + margin));
        }
      }
      // Optional element (CSS selector) whose bottom edge the particles must
      // never draw above, e.g. a hero that fades and would let them show
      // through.
      const hideAboveSel = cs.getPropertyValue("--particle-hide-above").trim().replace(/^["']|["']$/g, "");
      hideAboveEl = null;
      if (hideAboveSel) {
        try {
          hideAboveEl = document.querySelector<HTMLElement>(hideAboveSel);
        } catch {
          hideAboveEl = null;
        }
      }
      const hideBelowSel = cs.getPropertyValue("--particle-hide-below").trim().replace(/^["']|["']$/g, "");
      hideBelowEl = null;
      if (hideBelowSel) {
        try {
          hideBelowEl = document.querySelector<HTMLElement>(hideBelowSel);
        } catch {
          hideBelowEl = null;
        }
      }
      const bleed = parseFloat(cs.getPropertyValue("--particle-bleed-x")) > 0;
      extendX = bleed
        ? Math.max(0, Math.floor((document.documentElement.clientWidth - container.clientWidth) / 2))
        : 0;
      if (extendTop > 0 || extendBottom > 0 || extendX > 0) {
        canvas.style.position = "absolute";
        canvas.style.top = `${-extendTop}px`;
        canvas.style.left = `${-extendX}px`;
      } else {
        canvas.style.position = "";
        canvas.style.top = "";
        canvas.style.left = "";
      }
    };
    const getSize = () => {
      readExtension();
      return {
        width: (container.clientWidth || 1) + extendX * 2,
        height: (container.clientHeight || 1) + extendTop + extendBottom,
      };
    };
    let view = getSize();
    // Width of the stage itself (without the extra room at the sides).
    const focusWidth = () => view.width - extendX * 2;
    const isNarrow = () => focusWidth() < 720;

    // 2D crisp static volumetric render for reduced-motion accessibility
    if (reducedMotion) {
      const ctx = canvas.getContext("2d");
      if (ctx) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.round(view.width * dpr);
        canvas.height = Math.round(view.height * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, view.width, view.height);

        const lab = buildRightOpGeometryData(Math.min(particleCount, 7000), false, null);
        const labScalePx = Math.min(view.width * 0.34, view.height * 0.44);
        const cx = view.width < 900 ? view.width * 0.5 : view.width * 0.72;
        const cy = view.height * 0.46;
        const count = lab.labSize.length;

        for (let i = 0; i < count; i++) {
          const x = cx + lab.labPos[i * 3] * labScalePx;
          const y = cy - lab.labPos[i * 3 + 1] * labScalePx;
          const r = Math.round(lab.labColor[i * 3] * 255);
          const g = Math.round(lab.labColor[i * 3 + 1] * 255);
          const b = Math.round(lab.labColor[i * 3 + 2] * 255);
          const rad = Math.max(0.75, lab.labSize[i] * 0.62);
          ctx.fillStyle = `rgba(${r},${g},${b},0.85)`;
          ctx.beginPath();
          ctx.arc(x, y, rad, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      return;
    }

    // Give the canvas its final CSS size now (renderer.setSize() sets the same
    // later): it used to change size when the renderer was created, which
    // showed up as a layout shift.
    canvas.style.width = `${view.width}px`;
    canvas.style.height = `${view.height}px`;

    // Load three.js, the logo and the lettering font together, then build the
    // particle datasets once (they used to be built three times: with a
    // placeholder, again when the logo arrived, again when the font did).
    // The stage sits below the fold, so the short wait is never seen.
    let preloadedLogo: HTMLImageElement | null = null;
    let fontReady = false;
    const logoReady = new Promise<void>((resolve) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        preloadedLogo = img;
        resolve();
      };
      img.onerror = () => resolve();
      img.src = "/images/oprl-logo.png";
    });
    const fontLoad = document.fonts?.load
      ? document.fonts.load(WELCOME_FONT(144)).then(() => { fontReady = true; }, () => { })
      : Promise.resolve();
    const assetsOrTimeout = Promise.race([
      Promise.all([logoReady, fontLoad]),
      new Promise((resolve) => window.setTimeout(resolve, 2500)),
    ]);
    let teardown: (() => void) | null = null;
    void Promise.all([loadThree(), assetsOrTimeout]).then(() => {
      if (!disposed) teardown = startWebGL(container, canvas);
    });
    return () => {
      disposed = true;
      teardown?.();
    };

    // Hoisted (runs after the await above); parameters keep the narrowed types.
    function startWebGL(container: HTMLDivElement, canvas: HTMLCanvasElement): () => void {
    const scene = new THREE.Scene();
    const BASE_FOV = 42;
    const camera = new THREE.PerspectiveCamera(BASE_FOV, view.width / view.height, 1, 3000);
    camera.position.z = 420;

    // Phones: lighter on the GPU (the canvas is redrawn every frame): no MSAA
    // (the particles are soft dots anyway), a lower pixel-ratio cap (particle
    // size is in scene units, so they look the same), and idle drift drawn at
    // half rate (see renderFrame).
    const lowPower = focusWidth() < 640;
    const maxPixelRatio = lowPower ? 1.5 : 2;
    // No MSAA: every shard is antialiased in the fragment shader (smoothstep
    // on its SDF) and each quad's edge is fully transparent, so MSAA only
    // multiplied the fill cost of a near full-screen transparent canvas.
    // The drawing buffer is also held to a pixel budget: on large or
    // high-DPI screens a 2x buffer of the bled canvas reached 10+ million
    // pixels redrawn every frame; the soft, sub-4px shards look the same.
    const PIXEL_BUDGET = 4_500_000;
    const pixelRatioFor = (v: { width: number; height: number }) =>
      Math.min(window.devicePixelRatio || 1, maxPixelRatio, Math.max(1, Math.sqrt(PIXEL_BUDGET / Math.max(1, v.width * v.height))));
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(pixelRatioFor(view));
    renderer.setSize(view.width, view.height);
    renderer.setClearColor(0x000000, 0);

    // Fewer particles on smaller stages so the logo and "Welcome" stay clear:
    // full count from 1280px wide, down to half at 640px.
    const activeCount = Math.round(particleCount * clamp(focusWidth() / 1280, 0.5, 1));
    let stackedMode = isNarrow();
    let loadedLogoImg: HTMLImageElement | null = preloadedLogo;
    let labData = buildRightOpGeometryData(activeCount, stackedMode, loadedLogoImg);
    let textData = buildWelcomeTargetData(activeCount, stackedMode, loadedLogoImg);

    const geometry = new THREE.InstancedBufferGeometry();
    const positions = new THREE.BufferAttribute(new Float32Array(4 * 3), 3);
    positions.setXYZ(0, -0.5, 0.5, 0.0);
    positions.setXYZ(1, 0.5, 0.5, 0.0);
    positions.setXYZ(2, -0.5, -0.5, 0.0);
    positions.setXYZ(3, 0.5, -0.5, 0.0);
    geometry.setAttribute("position", positions);

    const uvs = new THREE.BufferAttribute(new Float32Array(4 * 2), 2);
    uvs.setXY(0, 0.0, 0.0);
    uvs.setXY(1, 1.0, 0.0);
    uvs.setXY(2, 0.0, 1.0);
    uvs.setXY(3, 1.0, 1.0);
    geometry.setAttribute("uv", uvs);
    geometry.setIndex(new THREE.BufferAttribute(new Uint16Array([0, 2, 1, 2, 3, 1]), 1));

    const pindices = new Float32Array(activeCount);
    const angles = new Float32Array(activeCount);
    const meta = new Float32Array(activeCount * 4);
    for (let i = 0; i < activeCount; i++) {
      pindices[i] = i;
      angles[i] = ((labData.seeds[i] * 7.13 + (i % 97) * 0.031) % 1) * Math.PI * 2;
      meta[i * 4] = labData.labSize[i];
      meta[i * 4 + 1] = textData.textSize[i];
      meta[i * 4 + 2] = labData.seeds[i];
      meta[i * 4 + 3] = labData.ambientWeight[i];
    }

    geometry.setAttribute("pindex", new THREE.InstancedBufferAttribute(pindices, 1));
    geometry.setAttribute("angle", new THREE.InstancedBufferAttribute(angles, 1));
    const labPosAttr = new THREE.InstancedBufferAttribute(labData.labPos, 3);
    const labColAttr = new THREE.InstancedBufferAttribute(labData.labColor, 3);
    geometry.setAttribute("aLabPos", labPosAttr);
    geometry.setAttribute("aLabColor", labColAttr);

    const textPosAttr = new THREE.InstancedBufferAttribute(textData.textPos, 3);
    const textColAttr = new THREE.InstancedBufferAttribute(textData.textColor, 3);
    const metaAttr = new THREE.InstancedBufferAttribute(meta, 4);
    geometry.setAttribute("aTextPos", textPosAttr);
    geometry.setAttribute("aTextColor", textColAttr);
    geometry.setAttribute("aMeta", metaAttr);
    const sideAttr = new THREE.InstancedBufferAttribute(textData.textSide, 1);
    geometry.setAttribute("aSide", sideAttr);
    geometry.instanceCount = activeCount;

    const touch = new TouchTexture(touchRadius);

    const uniforms: Record<string, ThreeTypes.IUniform> = {
      uTime: { value: 0 },
      uProgress: { value: progressRef ? progressRef.current : 0 },
      uSize: { value: size },
      uLabScale: { value: 120 },
      uLabOffset: { value: new THREE.Vector2(80, 10) },
      uFocusY: { value: 0 },
      uTextScaleX: { value: 240 },
      uTextScaleY: { value: 70 },
      uFullHalfSize: { value: new THREE.Vector2(300, 165) },
      uFloatHalfSize: { value: new THREE.Vector2(300, 165) },
      uFloatCenter: { value: new THREE.Vector2(0, 0) },
      uVisHeight: { value: 320 },
      uShimmer: { value: 1.0 },
      uTouch: { value: touch.texture },
      uShiftL: { value: 0 },
      uShiftR: { value: 0 },
      uLogoFade: { value: 0 },
      uSplitScatter: { value: 0 },
    };

    const material = new THREE.RawShaderMaterial({
      uniforms,
      vertexShader: VERT_MORPH,
      fragmentShader: FRAG_MORPH,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });

    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    scene.add(mesh);

    const applyTargetDataset = (nextData: TextDataset) => {
      textData = nextData;
      textPosAttr.set(textData.textPos);
      textPosAttr.needsUpdate = true;
      textColAttr.set(textData.textColor);
      textColAttr.needsUpdate = true;
      sideAttr.set(textData.textSide);
      sideAttr.needsUpdate = true;
      for (let i = 0; i < activeCount; i++) {
        meta[i * 4 + 1] = textData.textSize[i];
      }
      metaAttr.needsUpdate = true;
    };

    const applyRightOpDataset = (nextLab: LabDataset) => {
      labData = nextLab;
      labPosAttr.set(labData.labPos);
      labPosAttr.needsUpdate = true;
      labColAttr.set(labData.labColor);
      labColAttr.needsUpdate = true;
      for (let i = 0; i < activeCount; i++) {
        meta[i * 4] = labData.labSize[i];
        meta[i * 4 + 3] = labData.ambientWeight[i];
      }
      metaAttr.needsUpdate = true;
    };

    // Only if the logo or the font was still loading when the wait timed out:
    // rebuild once it arrives (the first build used a placeholder / fallback).
    if (!loadedLogoImg) {
      void logoReady.then(() => {
        if (disposed || !preloadedLogo) return;
        loadedLogoImg = preloadedLogo;
        applyRightOpDataset(buildRightOpGeometryData(activeCount, stackedMode, loadedLogoImg));
        applyTargetDataset(buildWelcomeTargetData(activeCount, stackedMode, loadedLogoImg));
        updateStageMetrics();
      });
    }
    if (!fontReady) {
      void fontLoad.then(() => {
        if (disposed || !fontReady) return;
        applyTargetDataset(buildWelcomeTargetData(activeCount, stackedMode, loadedLogoImg));
        updateStageMetrics();
      });
    }

    let worldPerPxNow = 1;
    // Stage top on screen while its sticky card is pinned (see applySplit).
    let pinnedStageTop: number | null = null;
    const updateStageMetrics = () => {
      view = getSize();
      camera.aspect = view.width / view.height;
      // The pinned fill makes the canvas taller than the stage + its CSS
      // extension; widen the view to match so particles keep the same size on
      // screen (sizes are in world units).
      const basePxH = view.height - extendBottom - (extendTop - baseExtendTop);
      const fillRatio = view.height / Math.max(1, basePxH);
      camera.fov = THREE.MathUtils.radToDeg(
        2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(BASE_FOV) * 0.5) * fillRatio),
      );
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(pixelRatioFor(view));
      renderer.setSize(view.width, view.height);

      const fullVisH = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) * 0.5) * camera.position.z;
      const fullVisW = fullVisH * camera.aspect;
      // Focus area = the stage box (canvas minus the extra room above and at
      // the sides); the logo and text are sized and placed in it.
      const visH = fullVisH * ((view.height - extendTop - extendBottom) / view.height);
      const visW = fullVisW * (focusWidth() / view.width);
      // The stage's centre sits (extendTop - extendBottom) / 2 px below the
      // canvas centre.
      const focusY = -((extendTop - extendBottom) * 0.5 * fullVisH) / view.height;
      uniforms.uFocusY.value = focusY;
      uniforms.uVisHeight.value = visH;
      // Permanent floating dust uses the whole canvas; the floaters that form
      // the text and the scatter use the stage plus its CSS extension only.
      (uniforms.uFullHalfSize.value as ThreeTypes.Vector2).set(fullVisW * 0.50, fullVisH * 0.52);
      const worldPerPx = fullVisH / view.height;
      worldPerPxNow = worldPerPx;
      pinnedStageTop = pinnedStageBox()?.top ?? null;
      const floatPxH = view.height - extendBottom - (extendTop - baseExtendTop);
      const floatCenterPx = extendTop - baseExtendTop + floatPxH / 2;
      (uniforms.uFloatHalfSize.value as ThreeTypes.Vector2).set(fullVisW * 0.50, floatPxH * worldPerPx * 0.52);
      (uniforms.uFloatCenter.value as ThreeTypes.Vector2).set(0, -(floatCenterPx - view.height / 2) * worldPerPx);

      const wantStacked = isNarrow();
      if (wantStacked !== stackedMode) {
        stackedMode = wantStacked;
        applyRightOpDataset(buildRightOpGeometryData(activeCount, stackedMode, loadedLogoImg));
        applyTargetDataset(buildWelcomeTargetData(activeCount, stackedMode, loadedLogoImg));
      }

      if (focusWidth() < 900) {
        uniforms.uLabScale.value = Math.min(visW * 0.40, visH * 0.44);
        (uniforms.uLabOffset.value as ThreeTypes.Vector2).set(0, focusY);
      } else {
        uniforms.uLabScale.value = Math.min(visW * 0.23, visH * 0.42);
        (uniforms.uLabOffset.value as ThreeTypes.Vector2).set(visW * 0.21, visH * 0.14 + focusY);
      }

      const halfY = Math.min(visH * 0.44, (visW * 0.44) / textData.canvasAspect);
      uniforms.uTextScaleY.value = halfY;
      uniforms.uTextScaleX.value = halfY * textData.canvasAspect;
      // Particle size is in world units but the text shrinks with a narrow
      // stage, so shrink the particles with it (down to 70%).
      const textFit = clamp(halfY / Math.max(1, visH * 0.44), 0, 1);
      uniforms.uSize.value = size * (0.7 + 0.3 * textFit);
    };

    updateStageMetrics();

    const resizeObserver = new ResizeObserver(updateStageMetrics);
    resizeObserver.observe(container);
    window.addEventListener("resize", updateStageMetrics);

    // Track pointer globally so links & cards beneath stay clickable while particles react.
    // Moves are only recorded here and applied once per drawn frame (see
    // applyPointer): reading the canvas box on every event (up to 1000/s with
    // some mice) forced extra layouts mid-scroll.
    let pointerX = 0;
    let pointerY = 0;
    let pointerPending = false;
    const onPointerMove = (e: PointerEvent) => {
      pointerX = e.clientX;
      pointerY = e.clientY;
      pointerPending = true;
    };
    const applyPointer = () => {
      if (!pointerPending) return;
      pointerPending = false;
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      if (
        pointerX >= rect.left &&
        pointerX <= rect.right &&
        pointerY >= rect.top &&
        pointerY <= rect.bottom
      ) {
        const uvx = (pointerX - rect.left) / rect.width;
        const uvy = 1 - (pointerY - rect.top) / rect.height;
        touch.addTouch(uvx, uvy);
      }
    };
    window.addEventListener("pointermove", onPointerMove, { passive: true });

    const clock = new THREE.Clock(true);
    let smoothProgress = progressRef ? progressRef.current : 0;
    let isInViewport = true;

    // Welcome split: the video opens in the gap between "Welcome" and "to",
    // holds on its first frame, then grows to fill the screen while the
    // words move out to the sides; it plays once it fills the screen.
    const splitVideo = splitVideoRef.current;
    let smoothSplit = splitProgressRef ? splitProgressRef.current : 0;
    let splitShown = false;
    let splitW = 0;
    let splitH = 0;
    let splitScatter = 0;
    let videoPrimed = false;
    const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    const applySplit = (delta: number) => {
      if (!splitVideo || !splitProgressRef) return;
      // Start buffering the video once the text has formed.
      if (!videoPrimed && smoothProgress > 1.4) {
        videoPrimed = true;
        splitVideo.preload = "auto";
      }
      const target = splitProgressRef.current;
      // Frame-rate independent easing toward the scroll position (Lenis
      // already smooths the scroll; this only removes the last steps).
      smoothSplit += (target - smoothSplit) * (1 - Math.exp(-delta * 7));
      if (Math.abs(target - smoothSplit) < 0.0005) smoothSplit = target;
      const s = smoothSplit;

      if (s <= 0.001) {
        if (splitShown) {
          splitShown = false;
          splitVideo.style.visibility = "hidden";
          uniforms.uShiftL.value = 0;
          uniforms.uShiftR.value = 0;
          uniforms.uLogoFade.value = 0;
          uniforms.uSplitScatter.value = 0;
          splitScatter = 0;
        }
        if (!splitVideo.paused) splitVideo.pause();
        holdOnCurious();
        return;
      }

      const openE = ease(clamp(s / SPLIT_OPEN_END, 0, 1));
      const zoomE = ease(clamp((s - SPLIT_ZOOM_START) / (1 - SPLIT_ZOOM_START), 0, 1));
      const wpp = worldPerPxNow;
      const sx = uniforms.uTextScaleX.value as number;
      const sy = uniforms.uTextScaleY.value as number;
      const g = textData.gap;
      const gx = g.nx * sx;
      const gy = g.ny * sy + (uniforms.uFocusY.value as number);
      const lineHalf = g.halfNy * sy;
      const spaceHalf = g.halfNx * sx;
      const toLocalX = (xw: number) => view.width / 2 + xw / wpp - extendX;
      const toLocalY = (yw: number) => view.height / 2 - yw / wpp - extendTop;

      // The window in the gap: as tall as the letters, opening sideways.
      const winHalfH = lineHalf * 1.18;
      const winHalfW = lineHalf * 1.75 * openE;
      const x0 = toLocalX(gx - winHalfW);
      const y0 = toLocalY(gy + winHalfH);
      const w0 = (winHalfW * 2) / wpp;
      const h0 = (winHalfH * 2) / wpp;
      // Final frame: centred on the screen with the same margin on all four
      // sides, in the stage's own coordinates (it is pinned).
      const box = container.getBoundingClientRect();
      const fm = splitFrameMargin();
      const x1 = -box.left + fm;
      // From where the stage sits while it is pinned, not where it is now:
      // once the card scrolls away after Browse by category, the film must
      // go with it (re-centring on the live position kept it on screen,
      // over the next section).
      const y1 = -(pinnedStageTop ?? box.top) + fm;
      const w1 = document.documentElement.clientWidth - fm * 2;
      const h1 = window.innerHeight - fm * 2;
      const left = lerp(x0, x1, zoomE);
      const top = lerp(y0, y1, zoomE);
      const width = lerp(w0, w1, zoomE);
      const height = lerp(h0, h1, zoomE);

      splitShown = true;
      // Smooth on the GPU: the video always has the screen's size and is
      // scaled down with a transform, then cropped to the window with a
      // clip-path (the same crop object-fit: cover would give). No layout
      // work per frame, so no stepping or jitter while it grows.
      const vs = splitVideo.style;
      if (w1 !== splitW || h1 !== splitH) {
        splitW = w1;
        splitH = h1;
        vs.width = `${w1}px`;
        vs.height = `${h1}px`;
      }
      // While small, crop in closer (x1.5) so the film's "Curious" is about
      // the size of the particle words; back to a plain cover at full screen.
      const focus = 1 + 0.5 * (1 - zoomE);
      const k = Math.max(width / w1, height / h1, 0.0001) * focus;
      const tx = left + width / 2 - (w1 * k) / 2;
      const ty = top + height / 2 - (h1 * k) / 2;
      const insetX = Math.max(0, (w1 * k - width) / 2 / k);
      const insetY = Math.max(0, (h1 * k - height) / 2 / k);
      const radius = lerp(14, 22, zoomE) / k;
      vs.visibility = width > 1 ? "visible" : "hidden";
      vs.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) scale(${k.toFixed(5)})`;
      vs.clipPath =
        `inset(${insetY.toFixed(2)}px ${insetX.toFixed(2)}px round ${radius.toFixed(2)}px)`;
      vs.opacity = String(Math.min(1, openE * 3).toFixed(3));

      // Keep each word just outside the window's edge.
      const margin = 18 * wpp * openE;
      const edgeL = (left + extendX - view.width / 2) * wpp;
      const edgeR = (left + width + extendX - view.width / 2) * wpp;
      uniforms.uShiftL.value = Math.max(0, gx - spaceHalf - (edgeL - margin));
      uniforms.uShiftR.value = Math.max(0, edgeR + margin - (gx + spaceHalf));
      uniforms.uLogoFade.value = 0;
      // Eased toward the zoom at its own slow pace, so the particles drift
      // apart gently rather than jumping with each scroll step.
      splitScatter += (zoomE - splitScatter) * (1 - Math.exp(-delta * 2.2));
      if (Math.abs(zoomE - splitScatter) < 0.001) splitScatter = zoomE;
      uniforms.uSplitScatter.value = splitScatter;

      // Paused on the "Curious" frame until it fills the screen; then it
      // plays from there. Scrolling back rewinds it to that frame.
      if (s >= 0.995) {
        // Stop it once the card has scrolled off the screen.
        const offScreen = top + box.top + height < 0 || top + box.top > window.innerHeight;
        if (offScreen) {
          if (!splitVideo.paused) splitVideo.pause();
        } else if (splitVideo.paused) {
          void splitVideo.play().catch(() => { });
        }
      } else {
        if (!splitVideo.paused) splitVideo.pause();
        if (s < 0.98) holdOnCurious();
      }
    };
    function holdOnCurious() {
      if (!splitVideo || splitVideo.readyState < 1 || splitVideo.seeking) return;
      if (Math.abs(splitVideo.currentTime - SPLIT_HOLD_TIME) > 0.04) {
        splitVideo.currentTime = SPLIT_HOLD_TIME;
      }
    }
    // Show the "Curious" frame as soon as the video knows its length.
    splitVideo?.addEventListener("loadedmetadata", holdOnCurious, { once: true });

    let skipThisFrame = false;
    const renderFrame = () => {
      if (disposed) return;
      if (lowPower) {
        // While the scroll isn't changing the shape, only the slow drift and
        // twinkle move: drawing every other frame is enough for that.
        const settled = Math.abs((progressRef ? progressRef.current : 0) - smoothProgress) < 0.002;
        skipThisFrame = settled && !skipThisFrame;
        if (skipThisFrame) return;
      }
      const delta = Math.min(clock.getDelta(), 0.05);
      uniforms.uTime.value += delta;

      const targetP = progressRef ? progressRef.current : 0;
      smoothProgress += (targetP - smoothProgress) * Math.min(1, delta * 8.5 + 0.08);
      if (Math.abs(targetP - smoothProgress) < 0.0005) smoothProgress = targetP;
      uniforms.uProgress.value = smoothProgress;
      applySplit(delta);

      applyPointer();
      touch.update();
      updateHideAboveClip();
      renderer.render(scene, camera);
    };

    const updateLoop = () => {
      renderer.setAnimationLoop(
        !disposed && isInViewport && !document.hidden ? renderFrame : null,
      );
    };

    const visibilityObserver = new IntersectionObserver(
      ([entry]) => {
        isInViewport = entry.isIntersecting;
        updateLoop();
      },
      { rootMargin: "200px" },
    );
    const onVisibilityChange = () => updateLoop();
    visibilityObserver.observe(container);
    document.addEventListener("visibilitychange", onVisibilityChange);
    updateLoop();

    return () => {
      disposed = true;
      renderer.setAnimationLoop(null);
      visibilityObserver.disconnect();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("resize", updateStageMetrics);
      resizeObserver.disconnect();
      geometry.dispose();
      material.dispose();
      touch.texture.dispose();
      renderer.dispose();
    };
    }
  }, [isMorphMode, isMobileView, particleCount, reducedMotion, size, touchRadius, progressRef, splitProgressRef, splitVideoSrc]);

  // ── Mode B: Original VengeanceUI Image Particle Field ─────────────────────
  useEffect(() => {
    if (isMorphMode) return;
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas || !effectiveSrc) return;

    let disposed = false;
    const getSize = () => ({
      width: container.clientWidth || 1,
      height: container.clientHeight || 1,
    });
    let view = getSize();

    let teardown: (() => void) | null = null;
    void loadThree().then(() => {
      if (!disposed) teardown = startImageField(container, canvas, effectiveSrc);
    });
    return () => {
      disposed = true;
      teardown?.();
    };

    function startImageField(container: HTMLDivElement, canvas: HTMLCanvasElement, effectiveSrc: string): () => void {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(50, view.width / view.height, 1, 10000);
    camera.position.z = 300;

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(1);
    renderer.setSize(view.width, view.height);
    renderer.setClearColor(0x000000, 0);

    let fovHeight = 2 * Math.tan((camera.fov * Math.PI) / 180 / 2) * camera.position.z;

    const clock = new THREE.Clock(true);
    const container3D = new THREE.Object3D();
    scene.add(container3D);

    const raycaster = new THREE.Raycaster();
    const mouseNDC = new THREE.Vector2();
    let rect = canvas.getBoundingClientRect();

    let object3D: ThreeTypes.Mesh | null = null;
    let hitArea: ThreeTypes.Mesh | null = null;
    let touch: TouchTexture | null = null;
    let uniforms: Record<string, ThreeTypes.IUniform> | null = null;
    let imgWidth = 0;
    let imgHeight = 0;

    const onPointerMove = (e: PointerEvent) => {
      if (!hitArea || !touch) return;
      mouseNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      mouseNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(mouseNDC, camera);
      const hits = raycaster.intersectObject(hitArea);
      if (hits.length > 0 && hits[0].uv) touch.addTouch(hits[0].uv.x, hits[0].uv.y);
    };
    canvas.addEventListener("pointermove", onPointerMove);

    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin("anonymous");
    loader.load(effectiveSrc, (texture) => {
      if (disposed) {
        texture.dispose();
        return;
      }
      texture.minFilter = THREE.LinearFilter;
      texture.magFilter = THREE.LinearFilter;

      const image = texture.image as HTMLImageElement;

      const longest = Math.max(image.width, image.height);
      const scaleDown = longest > maxDimension ? maxDimension / longest : 1;
      imgWidth = Math.max(1, Math.round(image.width * scaleDown));
      imgHeight = Math.max(1, Math.round(image.height * scaleDown));
      const numPoints = imgWidth * imgHeight;

      const readCanvas = document.createElement("canvas");
      readCanvas.width = imgWidth;
      readCanvas.height = imgHeight;
      const rctx = readCanvas.getContext("2d")!;
      rctx.scale(1, -1);
      rctx.drawImage(image, 0, 0, imgWidth, imgHeight * -1);
      const colors = Float32Array.from(rctx.getImageData(0, 0, imgWidth, imgHeight).data);

      let numVisible = 0;
      for (let i = 0; i < numPoints; i++) {
        if (colors[i * 4] > threshold) numVisible++;
      }

      uniforms = {
        uTime: { value: 0 },
        uRandom: { value: 1.0 },
        uDepth: { value: 2.0 },
        uSize: { value: 0.0 },
        uTextureSize: { value: new THREE.Vector2(imgWidth, imgHeight) },
        uTexture: { value: texture },
        uTouch: { value: null },
        uColor: { value: new THREE.Color(color) },
      };

      const material = new THREE.RawShaderMaterial({
        uniforms,
        vertexShader: VERT_IMAGE,
        fragmentShader: FRAG_IMAGE,
        depthTest: false,
        transparent: true,
      });

      const geometry = new THREE.InstancedBufferGeometry();

      const positions = new THREE.BufferAttribute(new Float32Array(4 * 3), 3);
      positions.setXYZ(0, -0.5, 0.5, 0.0);
      positions.setXYZ(1, 0.5, 0.5, 0.0);
      positions.setXYZ(2, -0.5, -0.5, 0.0);
      positions.setXYZ(3, 0.5, -0.5, 0.0);
      geometry.setAttribute("position", positions);

      const uvs = new THREE.BufferAttribute(new Float32Array(4 * 2), 2);
      uvs.setXY(0, 0.0, 0.0);
      uvs.setXY(1, 1.0, 0.0);
      uvs.setXY(2, 0.0, 1.0);
      uvs.setXY(3, 1.0, 1.0);
      geometry.setAttribute("uv", uvs);

      geometry.setIndex(new THREE.BufferAttribute(new Uint16Array([0, 2, 1, 2, 3, 1]), 1));

      const indices = new Uint16Array(numVisible);
      const offsets = new Float32Array(numVisible * 3);
      const angles = new Float32Array(numVisible);
      for (let i = 0, j = 0; i < numPoints; i++) {
        if (colors[i * 4] <= threshold) continue;
        offsets[j * 3 + 0] = i % imgWidth;
        offsets[j * 3 + 1] = Math.floor(i / imgWidth);
        indices[j] = i;
        angles[j] = Math.random() * Math.PI;
        j++;
      }
      geometry.setAttribute("pindex", new THREE.InstancedBufferAttribute(indices, 1, false));
      geometry.setAttribute("offset", new THREE.InstancedBufferAttribute(offsets, 3, false));
      geometry.setAttribute("angle", new THREE.InstancedBufferAttribute(angles, 1, false));

      object3D = new THREE.Mesh(geometry, material);
      container3D.add(object3D);

      const hitGeo = new THREE.PlaneGeometry(imgWidth, imgHeight, 1, 1);
      const hitMat = new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true, depthTest: false });
      hitMat.visible = false;
      hitArea = new THREE.Mesh(hitGeo, hitMat);
      container3D.add(hitArea);

      touch = new TouchTexture(touchRadius);
      uniforms.uTouch.value = touch.texture;

      applyScale();

      gsap.fromTo(uniforms.uSize, { value: 0.5 }, { value: size, duration: 1.0 });
      gsap.to(uniforms.uRandom, { value: randomness, duration: 1.0 });
      gsap.fromTo(uniforms.uDepth, { value: 40.0 }, { value: depth, duration: 1.5 });
    });

    const applyScale = () => {
      if (!object3D || !hitArea || !imgHeight) return;
      const scale = fovHeight / imgHeight;
      object3D.scale.set(scale, scale, 1);
      hitArea.scale.set(scale, scale, 1);
    };

    const applySize = () => {
      view = getSize();
      camera.aspect = view.width / view.height;
      camera.updateProjectionMatrix();
      fovHeight = 2 * Math.tan((camera.fov * Math.PI) / 180 / 2) * camera.position.z;
      renderer.setSize(view.width, view.height);
      rect = canvas.getBoundingClientRect();
      applyScale();
    };
    const resizeObserver = new ResizeObserver(applySize);
    resizeObserver.observe(container);
    window.addEventListener("resize", applySize);

    let isInViewport = true;
    let lastRender = 0;
    const frameInterval = 1000 / 30;
    const renderFrame = (timestamp: number) => {
      if (timestamp - lastRender < frameInterval) return;
      lastRender = timestamp;
      const delta = Math.min(clock.getDelta(), 0.05);
      if (touch) touch.update();
      if (uniforms) uniforms.uTime.value += delta;
      renderer.render(scene, camera);
    };

    const updateAnimationLoop = () => {
      renderer.setAnimationLoop(
        !disposed && isInViewport && !document.hidden ? renderFrame : null,
      );
    };
    const visibilityObserver = new IntersectionObserver(
      ([entry]) => {
        isInViewport = entry.isIntersecting;
        updateAnimationLoop();
      },
      { rootMargin: "160px" },
    );
    const onVisibilityChange = () => updateAnimationLoop();
    visibilityObserver.observe(container);
    document.addEventListener("visibilitychange", onVisibilityChange);
    updateAnimationLoop();

    return () => {
      disposed = true;
      renderer.setAnimationLoop(null);
      visibilityObserver.disconnect();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      canvas.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("resize", applySize);
      resizeObserver.disconnect();
      if (uniforms) gsap.killTweensOf([uniforms.uSize, uniforms.uRandom, uniforms.uDepth]);
      if (object3D) {
        object3D.geometry.dispose();
        (object3D.material as ThreeTypes.Material).dispose();
      }
      if (hitArea) {
        hitArea.geometry.dispose();
        (hitArea.material as ThreeTypes.Material).dispose();
      }
      if (touch) touch.texture.dispose();
      renderer.dispose();
    };
    }
  }, [isMorphMode, effectiveSrc, color, size, randomness, depth, touchRadius, threshold, maxDimension]);

  return (
    <div
      ref={containerRef}
      className={cn(
        "relative h-full w-full",
        isMorphMode ? "overflow-visible" : "overflow-hidden",
        className,
      )}
      style={{ background }}
    >
      {isMorphMode && <div className="m-stack-dim" aria-hidden="true" />}
      <canvas
        key={isMorphMode && isMobileView ? "mobile-lanes" : "webgl"}
        ref={canvasRef}
        className={cn("block h-full w-full", isMorphMode && "why-particle-canvas")}
      />

      {isMorphMode && splitVideoSrc && !isMobileView && !reducedMotion && (
        <video
          ref={splitVideoRef}
          className="why-split-video"
          src={splitVideoSrc}
          muted
          loop
          playsInline
          preload="metadata"
          aria-label={splitVideoLabel}
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            width: 0,
            height: 0,
            // global.css caps videos at 100% of their container; this one
            // has to grow past the stage to fill the whole screen.
            maxWidth: "none",
            maxHeight: "none",
            transformOrigin: "0 0",
            willChange: "transform, clip-path",
            zIndex: 2,
            objectFit: "cover",
            visibility: "hidden",
            pointerEvents: "none",
          }}
        />
      )}

      {isMorphMode && reducedMotion && (
        <div className="why-particle-reduced-caption" aria-hidden="true">
          <strong>Welcome to OPRL</strong>
        </div>
      )}

      {showUpload && (
        <>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              handleFile(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="group absolute right-4 top-4 z-10 inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-[11px] font-medium text-white/60 backdrop-blur-sm transition-all duration-200 hover:border-white/20 hover:bg-white/10 hover:text-white/90"
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="17 8 12 3 7 8" />
              <line x1="12" y1="3" x2="12" y2="15" />
            </svg>
            {uploadLabel}
          </button>
        </>
      )}
    </div>
  );
}

export default InteractiveParticles;
