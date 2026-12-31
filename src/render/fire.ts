import * as THREE from 'three'
import { CLEAR_ORDER, patch } from './shaders.ts'

/**
 * Fire. Whatever a model makes of the material `flame` says only where a fire stands, how wide it is and how tall. The fire itself
 * is worked out for each point of the picture: a look through a small block of rising, whirling gas, a few steps deep. So it has no
 * outline, looks right from every side, from above too, and is never twice the same.
 */
export const time = { value: 0 },
  /** How much less a fire has to shine when the eye is used to the dark. */
  eye = { value: 1 }

/**
 * When a fire is drawn. It leaves no depth, so whatever is drawn later behind it paints it out: it comes after the sea (2), the wake
 * and the foam (3 and 4), and before the smoke that rises from it (5). Every mesh with the material `flame` needs it.
 */
export const FIRE_ORDER = 4.5
/** When a mesh of a finish is drawn. Whatever can be seen through leaves no depth, and has to wait for the sea. */
export const orderOf = (m: THREE.Material) => (m.transparent ? (m.name === 'flame' ? FIRE_ORDER : CLEAR_ORDER) : 0)

/** Where a point stands, for whichever way the mesh is drawn. */
export const PLACE = /* glsl */ `
  mat4 stands = modelMatrix;
  #ifdef USE_BATCHING
    stands = stands * batchingMatrix;
  #elif defined( USE_INSTANCING )
    stands = stands * instanceMatrix;
  #endif`

/** How a fire grows and shrinks, and with it the light that it throws: a few parts in a hundred, slowly, each place its own way. */
export const BREATH = /* glsl */ `
  float breath(vec3 p, float t) {
    float a = sin(t * 1.7 + p.x * 0.55 + 1.4 * sin(t * 0.61 + p.z * 0.45)),
      b = sin(t * 2.9 + p.z * 0.7 - p.x * 0.3 + 1.1 * sin(t * 0.97));
    return 0.07 * a + 0.045 * b + 0.02 * a * sin(t * 5.3 + p.z);
  }`

const SIZE = 64
/** Noise that joins up with itself on all sides. Red: clouds. Green and blue: which way it is blown. Alpha: thin bright threads. */
function whirls() {
  const n = SIZE,
    total = n * n * n,
    data = new Uint8Array(total * 4),
    i0 = new Int32Array(n),
    i1 = new Int32Array(n),
    fr = new Float64Array(n),
    acc = new Float64Array(total)
  let state = 7
  const random = () => (state = (state * 48271) % 2147483647) / 2147483647
  const addLayer = (cells: number, much: number) => {
    const c2 = cells * cells,
      at = new Float32Array(cells * c2)
    for (let i = 0; i < at.length; i++) at[i] = random() * 2 - 1
    for (let i = 0; i < n; i++) {
      const p = (i / n) * cells,
        f = p % 1,
        lo = Math.floor(p)
      i0[i] = lo
      i1[i] = (lo + 1) % cells
      fr[i] = f * f * f * (f * (f * 6 - 15) + 10)
    }
    let o = 0
    for (let z = 0; z < n; z++) {
      const z0 = i0[z] * c2,
        z1 = i1[z] * c2,
        fz = fr[z]
      for (let y = 0; y < n; y++) {
        const y0 = i0[y] * cells,
          y1 = i1[y] * cells,
          fy = fr[y],
          r00 = z0 + y0,
          r10 = z0 + y1,
          r01 = z1 + y0,
          r11 = z1 + y1
        for (let x = 0; x < n; x++) {
          const x0 = i0[x],
            x1 = i1[x],
            fx = fr[x]
          const a0 = at[r00 + x0] + (at[r00 + x1] - at[r00 + x0]) * fx,
            a1 = at[r10 + x0] + (at[r10 + x1] - at[r10 + x0]) * fx,
            b0 = at[r01 + x0] + (at[r01 + x1] - at[r01 + x0]) * fx,
            b1 = at[r11 + x0] + (at[r11 + x1] - at[r11 + x0]) * fx,
            a = a0 + (a1 - a0) * fy,
            b = b0 + (b1 - b0) * fy
          acc[o++] += Math.fround(a + (b - a) * fz) * much
        }
      }
    }
  }
  const channel = (parts: readonly [number, number][], offset: number, scale: number, abs: boolean) => {
    acc.fill(0)
    for (const [cells, much] of parts) addLayer(cells, much)
    for (let i = 0; i < total; i++) {
      const v = abs ? 1 - Math.min(1, Math.abs(acc[i]) * scale) : 0.5 + scale * acc[i]
      data[i * 4 + offset] = Math.round(255 * (v < 0 ? 0 : v > 1 ? 1 : v))
    }
  }
  channel(
    [
      [4, 0.62],
      [8, 0.34],
      [16, 0.2],
      [32, 0.09],
    ],
    0,
    0.62,
    false,
  )
  channel(
    [
      [4, 0.75],
      [8, 0.4],
    ],
    1,
    0.6,
    false,
  )
  channel(
    [
      [4, 0.75],
      [8, 0.4],
    ],
    2,
    0.6,
    false,
  )
  channel(
    [
      [6, 0.75],
      [12, 0.35],
      [24, 0.12],
    ],
    3,
    2.6,
    true,
  )
  const t = new THREE.Data3DTexture(data, n, n, n)
  t.format = THREE.RGBAFormat
  t.minFilter = t.magFilter = THREE.LinearFilter
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping
  t.needsUpdate = true
  return t
}
let made: THREE.Data3DTexture | undefined

/** What a square of a fire's mesh is. */
const FIRE = 0,
  HALO = 1,
  /** The same two for a fire that stands down in a pipe: see `burn`. */
  STACK = 0.25,
  RIM = 1.25,
  SPARK = 2
const CORNERS = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
]
/**
 * A window for each fire to be seen in, a halo and some sparks: squares that the shader turns to the camera. `flame` says how wide
 * a fire is to each side, how tall, its seed and what the square is. The corners span the block that was modeled, for whoever asks
 * how big the mesh is. A `deep` fire stands down in a pipe and burns out of its mouth. Only its upper part lights the air: a halo as
 * low as the fire would come out through the wall.
 */
export function burn(fires: THREE.Box3[], sparks: number, deep = false) {
  const at: number[] = [],
    corner: number[] = [],
    flame: number[] = [],
    index: number[] = []
  for (const [f, { min, max }] of fires.entries()) {
    const tall = max.y - min.y,
      wide = Math.max(max.x - min.x, max.z - min.z) / 2,
      [x, z] = [(min.x + max.x) / 2, (min.z + max.z) / 2]
    // The halo first, then the fire before it, and the sparks last.
    for (let k = 0; k < 2 + sparks; k++) {
      for (const [u, v] of CORNERS) {
        at.push(x + u * wide, min.y + (v * 0.5 + 0.5) * tall, z + u * wide)
        corner.push(u, v, 0)
        flame.push(
          wide,
          tall,
          ((k + f * 0.37) * 0.618034) % 1,
          k ? (k === 1 ? (deep ? STACK : FIRE) : SPARK) : deep ? RIM : HALO,
        )
      }
      const n = at.length / 3
      index.push(n - 4, n - 3, n - 2, n - 4, n - 2, n - 1)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(corner, 3))
  g.setAttribute('flame', new THREE.Float32BufferAttribute(flame, 4))
  g.setIndex(index)
  return g
}

/** How far a fire reaches beyond what was modeled: to each side, and up. */
const OUT = 1.5,
  UP = 1.6

const HEAT = /* glsl */ `
  /** How hot the gas is at a point: across in half widths, and up in heights. */
  float heat(vec3 q) {
    float y = q.y / (1.0 + 1.5 * vAlive.y), t = vAlive.x, wild = vAlive.z, up = max(y, 0.0);
    // What rises goes faster the higher it is, and is drawn out long.
    vec3 p = vec3(q.x + t * 0.05, 2.5 * sqrt(up + 0.06) - t, q.z - t * 0.037) + vFire.z;
    vec3 blown = texture(uWhirls, p * vec3(0.23, 0.17, 0.23)).gbr - 0.5;
    // It is drawn in at the foot, and the higher it is the more it is thrown about.
    vec2 at = q.xz + blown.xy * wild * (0.1 + 1.25 * up);
    at += wild * up * up * 0.14 * vec2(sin(t * 0.43 + vFire.z), cos(t * 0.37 + vFire.z * 2.0));
    vec4 n = texture(uWhirls, vec3(at.x, p.y, at.y) * vec3(0.46, 0.24, 0.46) + blown.zxy * 0.1 + vFire.z * 0.13);
    // Every lick ends at a height of its own, in a point.
    float top = y * (1.0 + wild * (1.5 * blown.z + 0.7 * (n.g - 0.5))) + wild * up * 0.5 * dot(q.xz, q.xz);
    float full = 0.98 * pow(max(0.0, 1.0 - top / 1.38), 0.85) * (0.8 + 0.2 * smoothstep(0.0, 0.18, y)),
      deep = 1.0 - length(at) / max(full, 0.02);
    float f = deep + (n.r - 0.5) * wild * (0.9 + 3.3 * up) - 0.22 * up * wild;
    f = smoothstep(0.02, 0.42, f) * (0.4 + 1.2 * n.a * n.a);
    return f * smoothstep(-0.02, 0.1, q.y) * smoothstep(${UP.toFixed(2)}, 1.15, q.y) * smoothstep(${OUT.toFixed(2)}, 1.15, length(q.xz));
  }`

export function flameMaterial() {
  const m = new THREE.ShaderMaterial({
    name: 'flame',
    uniforms: { uTime: time, uEye: eye, uWhirls: { value: (made ??= whirls()) } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    // Each part says for itself how much it hides of what is behind it, and how much light it adds.
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */ `
      #include <common>
      #include <batching_pars_vertex>
      attribute vec4 flame;
      uniform float uTime;
      varying vec2 vCorner; varying vec3 vTo;
      varying vec3 vFrom; varying vec4 vFire; varying vec4 vAlive;
      ${BREATH}
      /** Where a spark is, that is \`life\` of its way up. */
      vec3 wander(float life, float seed, float wide, float tall) {
        float a = seed * 40.0, r = wide * (0.6 * fract(seed * 7.3) + 0.4 * life);
        return vec3(cos(a + 2.2 * sin(life * 4.0 + a)) * r + wide * 0.5 * sin(life * 9.0 + a * 1.7) * life,
          tall * (0.15 + life * (1.3 + 1.1 * fract(seed * 13.7))),
          sin(a + 1.9 * sin(life * 3.4 + a * 1.3)) * r + wide * 0.5 * cos(life * 8.0 + a) * life);
      }
      void main() {
        #include <batching_vertex>
        ${PLACE}
        float wide = flame.x, tall = flame.y, kind = flame.w, size = length(stands[1].xyz);
        bool deep = abs(kind - ${RIM.toFixed(2)}) < 0.1;
        vCorner = normal.xy;
        vec3 foot = position - vec3(normal.x * wide, (normal.y * 0.5 + 0.5) * tall, normal.x * wide);
        vec3 there = (stands * vec4(foot, 1.0)).xyz;
        float seed = fract(flame.z + dot(there.xz, vec2(0.137, 0.271)));
        // A big fire rolls slowly and a small one is quick. The smallest hardly stir: they are candles.
        float big = tall * size, t = uTime * min(3.6, 2.7 / sqrt(big)), alive = breath(there, uTime);
        // A piece under way is fed more air and burns taller, and the wind lays its fire over: see stoke(). Its pace stays, or every
        // change would throw the fire about.
        vec2 lean = vec2(0.0);
        #ifdef USE_BATCHING_COLOR
          vec3 fed = getBatchingColor(getIndirectIndex(gl_DrawID)).rgb;
          tall *= fed.r; lean = fed.gb - 1.0;
        #endif
        float high = tall * size;
        vFire = vec4(wide, tall, seed * 17.0, kind);
        vAlive = vec4(t, alive, smoothstep(0.08, 0.7, big), 1.0);
        vFrom = vec3(0.0); vTo = vec3(0.0);
        vec4 v;
        if (kind > 1.5) {
          float turn = uTime * (0.22 + 0.16 * seed) * min(1.6, 1.0 / sqrt(big)) + seed * 7.0, life = fract(turn), own = fract(seed + floor(turn) * 0.381966);
          vec3 here = wander(life, own, wide, tall), next = wander(life + 0.012, own, wide, tall);
          here.xz += lean * here.y; next.xz += lean * next.y;
          vec4 a = viewMatrix * stands * vec4(foot + here, 1.0), b = viewMatrix * stands * vec4(foot + next, 1.0);
          vec2 way = b.xy - a.xy; float fast = length(way);
          way = fast > 1e-5 ? way / fast : vec2(0.0, 1.0);
          float far = -a.z, thick = 0.0055 * min(1.0, sqrt(big)) * smoothstep(17.0, 9.0, far);
          v = a;
          v.xy += way * normal.y * (thick * 1.5 + min(fast, thick * 7.0)) + vec2(-way.y, way.x) * normal.x * thick;
          vAlive.w = smoothstep(0.0, 0.1, life) * pow(1.0 - life, 1.5);
        } else {
          float reach = kind < 0.5 ? ${UP.toFixed(2)} : 1.0;
          float mid = tall * (kind < 0.5 ? reach * 0.5 - 0.03 : deep ? 0.7 : 0.42);
          vec3 middle = (stands * vec4(foot + vec3(lean.x * mid, mid, lean.y * mid), 1.0)).xyz,
            up = stands[1].xyz / size, to = isOrthographic ? vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]) : cameraPosition - middle;
          float far = length(to);
          to /= far;
          vec3 side = cross(up, to);
          side = length(side) > 0.02 ? normalize(side) : vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
          vec3 rise = cross(to, side);
          float r = wide * size * ${OUT.toFixed(2)}, h = high * reach * 0.5, near = 1.0 + 0.6 * r / max(far, r);
          vec3 p = middle;
          r += h * length(lean);
          if (kind < 0.5) p += (side * normal.x * r + rise * normal.y * (h * abs(dot(rise, up)) + r * abs(dot(to, up)))) * near;
          else p += (side * normal.x + rise * normal.y) * high * (deep ? 1.1 : 1.6);
          v = viewMatrix * vec4(p, 1.0);
          // Who stands in a fire does not have it in their eyes.
          vAlive.w = isOrthographic ? 1.0 : smoothstep(0.9, 2.4, far / (wide * size + 0.05));
          mat4 back = inverse(stands);
          vec3 unit = vec3(wide, tall, wide);
          vTo = ((back * vec4(p, 1.0)).xyz - foot) / unit;
          vFrom = ((back * vec4(isOrthographic ? middle + to * 50.0 : cameraPosition, 1.0)).xyz - foot) / unit;
          // A leaning fire is an upright one, looked at askew.
          vTo.xz -= lean * vTo.y * tall / wide; vFrom.xz -= lean * vFrom.y * tall / wide;
          // From above, the glow of a fire in a pipe would lie on all that is round the pipe.
          if (deep) vAlive.w *= 0.7 * (1.0 - 0.85 * smoothstep(0.35, 0.9, abs(dot(to, up))));
          // It hangs a little before its fire, or it would end at an edge where it meets what burns.
          if (!isOrthographic) v.xyz *= 1.0 - min(0.6, (kind < 0.5 || deep ? wide * 0.75 : tall * 0.6) * size / max(far, 0.1));
        }
        gl_Position = projectionMatrix * v;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uEye;
      uniform highp sampler3D uWhirls;
      varying vec2 vCorner; varying vec3 vTo;
      varying vec3 vFrom; varying vec4 vFire; varying vec4 vAlive;
      ${HEAT}
      void main() {
        vec3 light = vec3(0.0);
        float hides = 0.0;
        if (vFire.w < 0.5) {
          vec3 way = vTo - vFrom, turn = 1.0 / way,
            a = (vec3(-${OUT.toFixed(2)}, -0.02, -${OUT.toFixed(2)}) - vFrom) * turn, b = (vec3(${OUT.toFixed(2)}, ${UP.toFixed(2)}, ${OUT.toFixed(2)}) - vFrom) * turn,
            c = min(a, b), d = max(a, b);
          float from = max(max(c.x, c.y), max(c.z, 0.0)), to = min(d.x, min(d.y, d.z));
          if (to <= from || vAlive.w <= 0.0) discard;
          // Fewer steps where it is small in the picture.
          float across = length(fwidth(vTo)), steps = floor(mix(26.0, 9.0, smoothstep(0.02, 0.12, across))), part = (to - from) / steps,
            // Grain hides the steps where they are few.
            rough = (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) * mix(0.6, 0.25, smoothstep(9.0, 20.0, steps));
          float deepness = length(way * vec3(1.0, vFire.y / vFire.x, 1.0)) * part, h = 0.0;
          for (float i = 0.0; i < steps; i++) h += heat(vFrom + way * (from + part * (i + 0.5 + rough)));
          h *= deepness * 1.5 * vAlive.w;
          // Thin gas is deep red, more of it orange, and the heart nearly white.
          light = vec3(h, 0.36 * pow(h, 1.75), 0.055 * pow(h, 2.9)) * 2.0;
          light = light / (1.0 + 0.16 * light.r) * (1.0 + 2.0 * vAlive.y);
          // One in the open has bright sky and sea behind it, and would be lost if they shone through.
          hides = vFire.w > 0.1 ? 0.95 * (1.0 - exp(-h * 2.6)) : 0.85 * (1.0 - exp(-h * 1.4));
        } else {
          float r = length(vCorner);
          if (vFire.w < 1.5) light = vec3(1.0, 0.36, 0.09) * 0.26 * pow(max(0.0, 1.0 - r), 2.4) * (1.0 + 4.0 * vAlive.y) * vAlive.w * (vFire.w > 1.1 ? smoothstep(0.2, 0.6, vTo.y) : 1.0);
          else light = vec3(1.0, 0.27, 0.04) * 7.0 * smoothstep(1.0, 0.1, r) * vAlive.w;
        }
        gl_FragColor = vec4(light * uEye, hides);
        #include <colorspace_fragment>
      }`,
  })
  // Pictures of pieces ask every finish for its changes.
  return patch(m, 'flame', () => {})
}
