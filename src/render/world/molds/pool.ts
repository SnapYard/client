import * as THREE from 'three'
import type { Progress } from '../../../core/solving.ts'
import { eye, watchEye } from '../pairs/look.ts'
import { lightOfMetal, meltOf } from './metal.ts'
import { FADE, flare, SPREAD } from './timing.ts'

const { ceil, exp, floor, hypot, max, min } = Math
type Middle = (cell: number) => [number, number]

/** How far inside the rim of its plates the metal ends, in meters. What is left of them stands around it as the wall of the mold. */
const INSET = 0.05,
  /** How far it stands above the plates when it is full: it bulges over its brim, as a full cup does. Whoever walks there sinks in no deeper than the sole of a boot. */
  FULL = 0.022,
  /** How far below their tops the panels of the plates lie, where it runs first. */
  PANEL = 0.036,
  /** Where it has sunk to when it is gone: into the sand that is under a plate that was taken out. */
  GONE = 0.15
/** How finely its surface is made, in meters, and where the points lie on the round of its brim. */
const STEP = 0.12,
  BRIM = [0, 0.006, 0.018, 0.038, 0.066, 0.1]

/** Where the points of a pool lie along one of its sides. */
function rows(length: number) {
  const from = BRIM.at(-1)!,
    n = ceil((length - 2 * from) / STEP)
  return [
    ...BRIM,
    ...Array.from({ length: n - 1 }, (_, i) => from + ((i + 1) / n) * (length - 2 * from)),
    ...BRIM.map(v => length - v).reverse(),
  ]
}

/** How many dots the clouds have to a side. */
const DOTS = 128
let clouds: THREE.DataTexture | undefined
/** Soft clouds that join up with themselves on all sides. The first number is how thick they are, the next two which way that slopes, the last is other clouds. */
function cloudy() {
  if (clouds) return clouds
  let state = 11
  const random = () => (state = (state * 48271) % 2147483647) / 2147483647,
    layer = () => {
      const all = new Float32Array(DOTS * DOTS)
      for (const [cells, much] of [
        [4, 0.62],
        [8, 0.29],
        [16, 0.09],
      ]) {
        const at = Float32Array.from({ length: cells * cells }, random)
        for (let j = 0; j < DOTS; j++)
          for (let i = 0; i < DOTS; i++) {
            const [x, y] = [(i / DOTS) * cells, (j / DOTS) * cells],
              [a, b] = [floor(x), floor(y)],
              [u, v] = [x - a, y - b].map(f => f * f * f * (f * (f * 6 - 15) + 10)),
              dot = (p: number, q: number) => at[(q % cells) * cells + (p % cells)],
              low = dot(a, b) + (dot(a + 1, b) - dot(a, b)) * u,
              high = dot(a, b + 1) + (dot(a + 1, b + 1) - dot(a, b + 1)) * u
            all[j * DOTS + i] += much * (low + (high - low) * v)
          }
      }
      return all
    },
    [one, two] = [layer(), layer()],
    data = new Uint16Array(DOTS * DOTS * 4),
    half = THREE.DataUtils.toHalfFloat,
    of = (i: number, j: number) => one[((j + DOTS) % DOTS) * DOTS + ((i + DOTS) % DOTS)]
  for (let j = 0; j < DOTS; j++)
    for (let i = 0; i < DOTS; i++)
      data.set(
        [
          of(i, j),
          ((of(i + 1, j) - of(i - 1, j)) * DOTS) / 2,
          ((of(i, j + 1) - of(i, j - 1)) * DOTS) / 2,
          two[j * DOTS + i],
        ].map(half),
        (j * DOTS + i) * 4,
      )
  clouds = new THREE.DataTexture(data, DOTS, DOTS, THREE.RGBAFormat, THREE.HalfFloatType)
  clouds.wrapS = clouds.wrapT = THREE.RepeatWrapping
  clouds.magFilter = THREE.LinearFilter
  clouds.minFilter = THREE.LinearMipmapLinearFilter
  // So that it stays sharp from low down.
  clouds.anisotropy = 4
  clouds.generateMipmaps = true
  clouds.needsUpdate = true
  return clouds
}

/** Where the surface of the metal is, for its points and for each dot of the picture. All in meters and seconds. */
const SURFACE = (n: number) => /* glsl */ `
  uniform sampler2D uClouds; uniform float uTime;
  /** Of each mold: how long ago it was poured, how far it has sunk away from 0 to 1, how high its plates stand, and how much it flares. */
  uniform vec4 uState[${n}];
  /** How far inside the brim a place is. The corners are round. */
  float inside(vec2 p, vec4 rect) {
    vec2 q = abs(p - rect.xy) - rect.zw + 0.13;
    return 0.13 - length(max(q, 0.0)) - min(max(q.x, q.y), 0.0);
  }
  /** How far the metal has to run to get to a place. It does not get everywhere at once: its edge has tongues. */
  float way(vec2 p, vec3 pot) {
    float r = distance(p, pot.xy);
    return max(0.0, r + min(0.5, r * 0.5) * (textureLod(uClouds, p * 0.31, 0.0).r - 0.5) * 1.1);
  }
  /** How far its edge has got beyond a place, and how long ago it came by. It sets off fast and slows as it spreads. */
  vec2 past(float far, float reach, float t) {
    return vec2(reach * pow(max(t, 0.0) / ${SPREAD.toFixed(3)}, 0.8) - far, t - ${SPREAD.toFixed(3)} * pow(far / reach, 1.25));
  }
  /** How high it stands against the tops of the plates: first in their panels, then over them, a little too high, and then level. */
  float level(vec2 past, float sunk) {
    float s = max(past.y, 0.0), full = 1.0 - exp(-4.6 * s) * cos(5.2 * s);
    return mix(mix(-${PANEL}, ${FULL}, full), -${GONE}, sunk * sunk * (3.0 - 2.0 * sunk));
  }`

const VERTEX = (n: number) => /* glsl */ `
  attribute vec4 rect; attribute vec3 pot, cool, body, hot; attribute float mold, more;
  varying vec3 vOn, vSeen, vCool, vBody, vHot; varying vec4 vRect, vState; varying vec3 vPot; varying float vMore;
  ${SURFACE(n)}
  void main() {
    vMore = more; vRect = rect; vPot = pot; vCool = cool; vBody = body; vHot = hot; vState = uState[int(mold + 0.5)];
    if (vState.x < 0.0) { gl_Position = vec4(9.0, 9.0, 9.0, 1.0); return; }
    vec2 p = position.xy, gone = past(way(p, pot), pot.z, vState.x);
    float high = level(gone, vState.y), d = clamp(inside(p, rect) / 0.1, 0.0, 1.0);
    // Over the plates it is round at its brim. Lower down they hold it, and it is flat.
    if (high > 0.0) high *= sqrt(d * (2.0 - d));
    // Its edge is round while it runs.
    float lead = clamp(gone.x / 0.16, 0.0, 1.0);
    high = mix(-${PANEL}, high, sqrt(lead * (2.0 - lead)));
    vOn = vec3(p, vState.z + high);
    vSeen = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(vOn, 1.0);
  }`

const FRAGMENT = (n: number) => /* glsl */ `
  uniform float uEye; uniform vec3 uPots[${n}], uHues[${n}];
  varying vec3 vOn, vSeen, vCool, vBody, vHot; varying vec4 vRect, vState; varying vec3 vPot; varying float vMore;
  ${SURFACE(n)}
  /**
   * The light that is over any floor, by the way it comes from alone: a warm glow overhead, and a paler one that lies
   * low all around, as walls or a sky give it, broken into four so that it slides over the metal as one walks by.
   */
  vec3 above(vec3 r) {
    vec2 u = r.xy / max(length(r.xy), 1e-3); float two = u.x * u.x - u.y * u.y, low = (r.z - 0.33) / 0.1;
    return vec3(0.04, 0.028, 0.02) + vec3(1.5, 1.05, 0.62) * exp(-low * low) * (0.65 + 0.35 * (2.0 * two * two - 1.0)) + vec3(0.6, 0.45, 0.28) * smoothstep(0.6, 1.0, r.z);
  }
  /** The crucibles that are mirrored there: the light of their slots, and how much of the rest they hide. */
  vec4 pots(vec3 at, vec3 r) {
    vec4 seen = vec4(0.0); float flat_ = max(dot(r.xy, r.xy), 1e-4);
    for (int k = 0; k < ${n}; k++) {
      vec2 off = at.xy - uPots[k].xy; float t = -dot(off, r.xy) / flat_, up = at.z - vState.z + r.z * t;
      if (t < 0.0 || up > 1.0) continue;
      float on = smoothstep(0.76, 0.5, length(off + r.xy * t)) * smoothstep(0.0, 0.05, t) * smoothstep(0.06, 0.16, up) * smoothstep(0.98, 0.88, up);
      if (on > seen.a) seen = vec4(uHues[k] * on * (1.3 * smoothstep(0.64, 0.7, up) * smoothstep(0.86, 0.8, up) + 0.12 * smoothstep(0.6, 0.1, up)), on);
    }
    return seen;
  }
  void main() {
    vec2 p = vOn.xy; float d = inside(p, vRect); if (d < 0.0) discard;
    vec2 gone = past(way(p, vPot), vPot.z, vState.x); if (gone.x < 0.0) discard;
    // It is never still: what is below comes up and is drawn out in long folds, one stirred by the other.
    vec2 stir = texture2D(uClouds, p * 0.09 + uTime * vec2(0.0032, -0.0024)).ra - 0.5, q = p * 0.15 + 0.62 * stir;
    vec4 slow = texture2D(uClouds, q + uTime * vec2(0.0045, 0.003));
    vec2 fold = q + 0.42 * (slow.ra - 0.5);
    vec4 deep = texture2D(uClouds, fold * 1.15 - uTime * vec2(0.004, -0.003) + 0.37), quick = texture2D(uClouds, p * 0.42 + 0.3 * stir + uTime * vec2(0.011, -0.008));
    // Which way the surface leans: over the brim, at the edge that runs, and with the slow swell on it.
    vec2 rim = vec2(inside(p + vec2(0.004, 0.0), vRect), inside(p + vec2(0.0, 0.004), vRect)) - d;
    float b = clamp(d / 0.1, 0.0, 1.0), over = smoothstep(-0.01, 0.012, level(gone, vState.y));
    vec2 lean = rim / 0.004 * over * 0.9 * (1.0 - b) / sqrt(max(b * (2.0 - b), 0.04));
    float lead = clamp(gone.x / 0.16, 0.0, 1.0);
    lean -= normalize(p - vPot.xy + 1e-4) * 0.8 * (1.0 - lead);
    lean += 0.035 * slow.gb + 0.022 * quick.gb;
    vec3 normal = normalize(vec3(-lean, 1.0)), look = normalize(vSeen - vOn);
    // How hot it is: most where it comes from and where it has only just come, least against the iron.
    float r = distance(p, vPot.xy), fresh = exp(-max(gone.y, 0.0) / 0.7);
    float heat = 0.5 + vMore + 2.4 * (deep.r - 0.5) + 0.5 * exp(-max(r - 0.55, 0.0) / 0.6) - 0.38 * exp(-d / 0.16) - 0.3 * exp(-d / 0.03);
    // A dark skin lies on what has been still longest, furthest from the crucible. It is torn: at its edge and across it the metal shows brightest.
    float skin = deep.a - 0.565 + 0.05 * smoothstep(0.7, 2.6, r), sharp = max(fwidth(skin) * 1.5, 0.02),
      on = smoothstep(0.0, sharp, skin) * (1.0 - fresh), tear = exp(-abs(quick.a - 0.5) / 0.018);
    heat += (1.0 - fresh) * 0.2 * exp(-abs(skin) / 0.016) * step(skin, 0.0) - on * (0.42 - 0.6 * tear);
    heat += 0.3 * fresh + 0.25 * (1.0 - lead) + 0.55 * vState.w;
    vec3 c = mix(vCool, vBody, smoothstep(0.0, 0.5, heat));
    c = mix(c, vHot, smoothstep(0.5, 1.25, heat));
    c *= 1.0 - 0.6 * vState.y;
    float graze = 1.0 - max(dot(normal, look), 0.0), mirror = 0.2 + 0.7 * graze * graze;
    // On the round of the brim a crucible would be drawn out into a thread, so none is mirrored there.
    vec3 back = reflect(-look, normal); vec4 stands = pots(vOn, back) * smoothstep(0.35, 0.9, b);
    // What it mirrors takes on a little of its own color, as it does in any metal but a white one.
    vec3 tint = mix(vec3(1.0), vBody / max(vBody.r, max(vBody.g, vBody.b)), 0.7);
    c = c * (1.0 - 0.4 * mirror) * (1.0 - 0.6 * stands.a) + (above(back) * tint * (1.0 - stands.a) + stands.rgb) * mirror;
    // The round of the brim catches the light from above.
    c += tint * vec3(1.0, 0.85, 0.62) * 0.9 * over * (1.0 - b) * pow(max(dot(normal, normalize(look + vec3(0.0, 0.0, 1.0))), 0.0), 40.0);
    gl_FragColor = vec4(c * uEye, 1.0);
  }`

/**
 * The metal in the molds that are poured. It runs out of the crucible into the panels of the plates, comes up over them
 * and stands there, brimful: one body for each mold, with the feet of its crucible in it and nothing of the plates to be
 * seen but the rim that holds it. So a mold that is right cannot be taken for one that is only laid. The molds never
 * move, so all of them are one mesh that is made once, and only what is poured of it is drawn.
 */
export class Pools {
  readonly mesh: THREE.Mesh
  /** Of each mold: its middle, and half its sides. */
  readonly rects: THREE.Vector4[]
  /** Of each mold: how much light it gives now, about 1 while it is full. */
  readonly shine: number[]
  /** How high the plates of each stand, in meters. */
  readonly tops: number[]
  private readonly wall: Progress
  private readonly state: THREE.Vector4[]
  private readonly clock = { value: 0 }

  constructor(wall: Progress, side: number, middle: Middle) {
    const point: number[] = [],
      index: number[] = [],
      more = { rect: [], pot: [], cool: [], body: [], hot: [], mold: [], more: [] } as Record<string, number[]>
    this.wall = wall
    this.state = wall.pairs.map(() => new THREE.Vector4(-1, 0, 0, 0))
    this.shine = wall.pairs.map(() => 0)
    this.tops = wall.pairs.map(() => 0)
    this.rects = wall.pairs.map((pair, k) => {
      const home = pair.home!,
        a = middle(home[0]),
        b = middle(home.at(-1)!),
        // The first cell is at the top left, the last at the bottom right.
        size = [b[0] - a[0], a[1] - b[1]].map(v => v + side - 2 * INSET),
        rect = new THREE.Vector4((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, size[0] / 2, size[1] / 2),
        [x, y] = middle(pair.ends[0]),
        reach = hypot(Math.abs(x - rect.x) + rect.z, Math.abs(y - rect.y) + rect.w),
        { cool, body, hot, more: warmer } = meltOf(pair.color),
        [xs, ys] = size.map(rows),
        from = point.length / 3
      for (const v of ys)
        for (const u of xs) {
          point.push(rect.x - rect.z + u, rect.y - rect.w + v, 0)
          more.rect.push(...rect.toArray())
          more.pot.push(x, y, reach)
          more.cool.push(...cool.toArray())
          more.body.push(...body.toArray())
          more.hot.push(...hot.toArray())
          more.mold.push(k)
          more.more.push(warmer)
        }
      for (let j = 1; j < ys.length; j++)
        for (let i = 1; i < xs.length; i++) {
          const n = from + j * xs.length + i,
            o = n - xs.length
          index.push(o - 1, o, n, o - 1, n, n - 1)
        }
      return rect
    })
    const g = new THREE.BufferGeometry(),
      n = wall.pairs.length
    g.setAttribute('position', new THREE.Float32BufferAttribute(point, 3))
    for (const [name, list] of Object.entries(more))
      g.setAttribute(name, new THREE.Float32BufferAttribute(list, list.length / (point.length / 3)))
    g.setIndex(index)
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        name: 'mold-metal',
        uniforms: {
          uEye: eye,
          uTime: this.clock,
          uClouds: { value: cloudy() },
          uState: { value: this.state },
          uPots: { value: wall.pairs.map(p => new THREE.Vector3(...middle(p.ends[0]), 0)) },
          uHues: { value: wall.pairs.map(p => lightOfMetal(p.color).clone()) },
        },
        vertexShader: VERTEX(n),
        fragmentShader: FRAGMENT(n),
      }),
    )
    this.mesh.frustumCulled = false
    this.mesh.onBeforeRender = watchEye
  }
  update(time: number) {
    const { wall, state, shine, tops } = this,
      solved = wall.solved ? time - wall.solvedAt : -1
    // After so long the clouds have drifted a whole number of times round, and nobody sees it begin again.
    this.clock.value = time % 10000
    let any = false
    for (let k = 0; k < state.length; k++) {
      const pair = wall.pairs[k],
        s = state[k],
        t = max(0, time - pair.since)
      if (pair.way) {
        let top = 0
        for (let i = 0; i < pair.way.length; i++) top = max(top, wall.proud[pair.way[i]])
        tops[k] = top
        s.set(min(t, 1e3), 0, top, flare(solved, k, state.length))
        shine[k] = min(1, t / SPREAD) * (1 + exp(-t / 0.7) + s.w)
      } else if (s.x >= 0) {
        // It was poured until now: it sinks from where it had got to.
        s.y = t / FADE
        shine[k] = max(0, 1 - s.y)
        if (s.y >= 1) s.x = -1
      }
      any ||= s.x >= 0
    }
    this.mesh.visible = any
  }
}
