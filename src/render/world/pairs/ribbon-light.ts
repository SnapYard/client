import * as THREE from 'three'
import { eye, falling } from './look.ts'

/** Ways that can shine at once: those that are linked, and those that have just been broken and are fading. */
export const SLOTS = 24
/** The light of a stone runs around its bezel, this far from its middle, in meters. */
const ROUND = 0.307

/** How far a strand is lit at a place along it, from 0 to 1. `head` is how far the front of the light has gone past there. */
const LIT = /* glsl */ `
  float litAt(vec4 strand, float s) {
    return smoothstep(0.0, 0.3, strand.x - s) * smoothstep(strand.w - 0.7, strand.w, abs(s - strand.z));
  }`

const VERTEX = /* glsl */ `
  attribute vec3 cell; attribute vec4 ways, run; attribute float layer;
  varying vec2 vAt; varying vec4 vWays; varying float vRun, vLayer; varying float vSlot;
  void main() {
    vAt = position.xy; vWays = ways; vRun = run.x; vLayer = layer; vSlot = run.z;
    // Up or down to the next cell, where what is built on it is thicker or thinner.
    vec2 edge = vec2(dot(position.xy, ways.xy), dot(position.xy, ways.zw)) * 2.0;
    float z = cell.z;
    z = max(z, mix(cell.z, run.w, smoothstep(0.75, 1.0, edge.x)));
    z = max(z, mix(cell.z, run.y, smoothstep(0.75, 1.0, edge.y)));
    gl_Position = projectionMatrix * modelViewMatrix * vec4(cell.xy + position.xy * CELL, z, 1.0);
  }`
const FRAGMENT = /* glsl */ `
  uniform vec3 uHue[${SLOTS}]; uniform vec4 uStrand[${SLOTS}]; uniform float uSurge, uFlow, uEye;
  varying vec2 vAt; varying vec4 vWays; varying float vRun, vLayer; varying float vSlot;
  const float HALF = CELL * 0.5, BEND = CELL * 0.2143, ROUND = ${ROUND};
  ${LIT}
  /** How far from the middle of the path this is, how far along the cell, and how much of the light is left there. */
  vec3 path(vec2 p) {
    vec2 a = vWays.xy, b = vWays.zw;
    bool in_ = dot(a, a) > 0.5, out_ = dot(b, b) > 0.5;
    if (!in_ || !out_) {
      // At a stone it parts, and runs around the bezel both ways until the two meet behind it.
      vec2 d = in_ ? a : b; float u = dot(p, d), r = length(p), round_ = abs(r - ROUND), line = u > ROUND ? length(p - d * u) : 1e3;
      float turn = acos(clamp(u / max(r, 1e-4), -1.0, 1.0)), deep = line < round_ ? HALF - u : HALF - ROUND + ROUND * turn;
      return vec3(min(line, round_), in_ ? deep : HALF - deep, line < round_ ? 1.0 : 1.0 - 0.72 * smoothstep(0.0, 1.0, turn / 3.1416));
    }
    if (dot(a, b) < -0.5) return vec3(abs(a.x * p.y - a.y * p.x), HALF - dot(p, a), 1.0);
    // A quarter turn between two straight pieces: whichever is nearest.
    float u = dot(p, a), v = dot(p, b), first = HALF - BEND, turn = 1.5708 * BEND;
    vec2 q = vec2(BEND - u, BEND - v);
    float in1 = length(vec2(max(q.x, 0.0), v)), out1 = length(vec2(max(q.y, 0.0), u));
    float bent = q.x > 0.0 && q.y > 0.0 ? abs(length(q) - BEND) : 1e3, d = min(bent, min(in1, out1));
    if (d == bent) return vec3(d, first + turn * clamp(atan(q.x, q.y) / 1.5708, 0.0, 1.0), 1.0);
    return in1 < out1 ? vec3(d, HALF - max(u, BEND), 1.0) : vec3(d, first + turn + max(v, BEND) - BEND, 1.0);
  }
  void main() {
    vec3 at = path(vAt * CELL);
    float d = at.x, s = vRun + at.y;
    int slot = int(vSlot + 0.5); vec4 strand = uStrand[slot]; vec3 hue = uHue[slot];
    float on = litAt(strand, s) * at.z;
    if (on <= 0.0) discard;
    float head = max(strand.x - s, 0.0), front = exp(-head / 0.4) * strand.y, wake = exp(-head / 1.6) * strand.y;
    // Slow pulses travel from the first stone to the second, each with a clear front and a long tail.
    float u = fract((s - uFlow) / 2.1 + float(slot) * 0.37), pulse = u * u * u * smoothstep(1.0, 0.8, u) * 1.75, swell = u * u * smoothstep(1.0, 0.55, u) * 1.9;
    bool stone = dot(vWays.xy, vWays.xy) < 0.5 || dot(vWays.zw, vWays.zw) < 0.5;
    if (vLayer > 0.5) {
      // What burns in the groove: a thin hot core, and its own color close around it.
      float soft = fwidth(d) * 0.5, thin = 0.0075 + 0.0065 * pulse + 0.007 * front;
      float core = exp(-pow(max(d - soft, 0.0) / thin, 2.0)), body = exp(-pow(d / (stone ? 0.014 : 0.034), 2.0));
      float power = (0.5 + 1.3 * pulse) * (1.0 + 0.5 * uSurge) + 2.4 * front + 0.5 * wake;
      vec3 hot = mix(hue, vec3(1.0, 0.93, 0.8), stone ? 0.12 : 0.4 + 0.2 * min(pulse + front, 1.0));
      // Round a stone it is only a line of its color, or the gold there would look like silver.
      if (stone && at.z < 1.0) power *= 0.42;
      gl_FragColor = vec4((hot * core * 1.5 + hue * body * 0.85) * power * on * uEye, 1.0);
      return;
    }
    if (stone) discard;
    // What falls on the tile beside it. A pale tile goes a little darker further out, or no light would show on it.
    float pale = smoothstep(0.25, 0.4, hue.b) * smoothstep(0.6, 0.75, hue.g) * step(0.9, hue.r);
    float near = exp(-d / 0.06) * smoothstep(HALF, HALF * 0.4, d), far = exp(-pow(d / 0.2, 2.0)) * smoothstep(HALF, HALF * 0.5, d);
    float power = 0.42 + 1.2 * swell + 1.5 * front + 0.6 * wake + 0.4 * uSurge;
    float lift = mix((near * 0.5 + far * 0.42) * power, (near * 0.3 + far * 0.3) * power - 0.24, pale);
    gl_FragColor = vec4(mix(hue * hue, hue, max(pale, 0.35)) * (near * 0.22 + far * 0.16) * power * on * uEye * (1.0 - 0.3 * pale), 1.0 + lift * on);
  }`

export const ribbonMaterial = (uniforms: Record<string, THREE.IUniform>, side: number) =>
  falling({
    name: 'ribbon',
    uniforms,
    defines: { CELL: side.toFixed(5) },
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
  })

/** Specks that rise slowly from a path that is lit, a few at a time. */
export const moteMaterial = (uniforms: Record<string, THREE.IUniform>) =>
  new THREE.ShaderMaterial({
    name: 'motes',
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { ...uniforms, uEye: eye },
    vertexShader: /* glsl */ `
      attribute vec4 seed; uniform vec3 uHue[${SLOTS}]; uniform vec4 uStrand[${SLOTS}]; uniform float uDrift, uTall; varying vec3 vHue;
      ${LIT}
      void main() {
        int slot = int(seed.x + 0.5);
        float life = fract(uDrift / (4.5 + 3.0 * seed.z) + seed.w), on = litAt(uStrand[slot], seed.y);
        vec3 at = position;
        at.y += 0.42 * life * (0.6 + 0.4 * seed.z);
        at.x += 0.045 * sin(life * 5.0 + seed.w * 40.0);
        at.z += 0.02 + 0.13 * life;
        vHue = mix(uHue[slot], vec3(1.0, 0.85, 0.55), 0.35) * on * smoothstep(0.0, 0.15, life) * pow(1.0 - life, 1.3);
        vec4 v = modelViewMatrix * vec4(at, 1.0);
        gl_Position = projectionMatrix * v;
        gl_PointSize = on > 0.0 ? uTall * projectionMatrix[1][1] * (0.022 + 0.02 * seed.z) / -v.z : 0.0;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uEye; varying vec3 vHue;
      void main() { float e = 1.0 - 2.0 * length(gl_PointCoord - 0.5); if (e <= 0.0) discard; gl_FragColor = vec4(vHue * uEye * (e * e * 0.8 + 1.6 * pow(e, 5.0)), 1.0); }`,
  })
