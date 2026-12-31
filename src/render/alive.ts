import * as THREE from 'three'
import type { Piece } from './assets.ts'
import { burn, eye, PLACE, time } from './fire.ts'
import { patch } from './shaders.ts'

/**
 * Fire and cloth. A model made of the material `flame` burns, and one made of `cloth` or `flag` moves in the wind, wherever it
 * is drawn. The graphics card does all of it: nothing here runs for each frame but one clock, and a world without them has
 * nothing to pay. What the models must be like is in docs/adding-a-landmark.md, under "Fire and cloth".
 */
export function live(now: number) {
  time.value = now
}
/** Says how many times farther than in the open the eye is opened. */
export function dazzle(opened: number) {
  eye.value = opened ** -0.8
}

/** Whether a material hangs in the wind. `cloth-spring` is cloth with the finish `spring`, for pieces. */
export const isCloth = (material: string) => /^(cloth|flag)(-|$)/.test(material)

const _p = new THREE.Vector3(),
  _box = new THREE.Box3()
/** Sorts points into things: those that hang together, or whose bounds come within `apart` of each other. */
export function things(geometry: THREE.BufferGeometry, apart: number) {
  const { position } = geometry.attributes,
    n = position.count,
    up = Int32Array.from({ length: n }, (_, i) => i),
    root = (i: number) => {
      while (up[i] !== i) i = up[i] = up[up[i]]
      return i
    },
    same = new Map<string, number>(),
    index = geometry.index
  for (let i = 0; i < n; i++) {
    const key = [position.getX(i), position.getY(i), position.getZ(i)].map(v => Math.round(v * 1000)).join()
    const first = same.get(key)
    if (first === undefined) same.set(key, i)
    else up[root(i)] = root(first)
  }
  for (let i = 0; i < (index?.count ?? n); i += 3) {
    const a = root(index ? index.getX(i) : i)
    for (const k of [1, 2]) up[root(index ? index.getX(i + k) : i + k)] = a
  }
  const found = new Map<number, { box: THREE.Box3; points: number[] }>()
  for (let i = 0; i < n; i++) {
    const r = root(i),
      t = found.get(r) ?? { box: new THREE.Box3(), points: [] }
    t.box.expandByPoint(_p.fromBufferAttribute(position, i))
    t.points.push(i)
    found.set(r, t)
  }
  let left = [...found.values()]
  for (let changed = true; changed;) {
    changed = false
    const out: typeof left = []
    for (const t of left) {
      const by = out.find(o => o.box.intersectsBox(_box.copy(t.box).expandByScalar(apart)))
      if (by) {
        by.box.union(t.box)
        for (const p of t.points) by.points.push(p)
        changed = true
      } else out.push(t)
    }
    left = out
  }
  return left
}

/** The most that cloth moves, in meters: 1 in the fourth channel of a point's color. */
const MOST = 0.25
/** Writes how far each point may move into the fourth channel of its color: nothing where it is held. */
function hang(all: Piece[], mine: Piece[]) {
  // Trims lie on the cloth and must go with it, so all that is cloth in a model is looked at together.
  const joined = new THREE.BufferGeometry(),
    count = mine.reduce((n, p) => n + p.geometry.attributes.position.count, 0),
    at = new Float32Array(count * 3),
    faces: number[] = []
  let from = 0
  const starts = mine.map(({ geometry: { attributes, index } }) => {
    const start = from,
      n = attributes.position.count
    for (let i = 0; i < n; i++) _p.fromBufferAttribute(attributes.position, i).toArray(at, (start + i) * 3)
    for (let i = 0; i < (index?.count ?? n); i++) faces.push(start + (index ? index.getX(i) : i))
    from += n
    return start
  })
  joined.setAttribute('position', new THREE.BufferAttribute(at, 3))
  joined.setIndex(faces)
  const free = new Float32Array(count),
    flies = mine.some(p => p.material.startsWith('flag'))
  // A flag is held by its pole, which is whatever else the model has.
  const pole = new THREE.Vector3()
  let others = 0
  for (const { geometry } of flies ? all.filter(p => !isCloth(p.material)) : [])
    for (let i = 0; i < geometry.attributes.position.count; i++, others++)
      pole.add(_p.fromBufferAttribute(geometry.attributes.position, i))
  pole.divideScalar(Math.max(1, others))
  // Which way the longest flag flies from its pole. All the flags of one model are taken to fly the same way.
  const flown = new THREE.Vector3()
  let longest = 0
  for (const { box, points } of things(joined, 0.02)) {
    const { min, max } = box,
      axis = max.x - min.x > max.z - min.z ? 'x' : 'z',
      [a, b] =
        Math.abs(min[axis] - pole[axis]) < Math.abs(max[axis] - pole[axis])
          ? [min[axis], max[axis]]
          : [max[axis], min[axis]],
      long = flies ? Math.abs(b - a) : max.y - min.y,
      most = Math.min(MOST, long * 0.075)
    if (flies && long > longest) {
      longest = long
      flown.set(0, 0, 0)[axis] = Math.sign(b - a)
    }
    for (const i of points) {
      const f = flies ? (at[i * 3 + (axis === 'x' ? 0 : 2)] - a) / (b - a) : (max.y - at[i * 3 + 1]) / long
      free[i] = (most / MOST) * THREE.MathUtils.clamp(f, 0, 1) ** 1.4
    }
  }
  mine.forEach(({ geometry }, k) => {
    if (flies) geometry.userData.flies = flown
    const old = geometry.attributes.color,
      n = geometry.attributes.position.count,
      color = new Uint8Array(n * 4)
    for (let i = 0; i < n; i++) {
      for (let c = 0; c < 3; c++) color[i * 4 + c] = Math.round((old ? old.getComponent(i, c) : 1) * 255)
      color[i * 4 + 3] = Math.round(free[starts[k] + i] * 255)
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(color, 4, true))
  })
}

const SPARKS = 11
/** Readies the fire and cloth of a model as it is loaded. `far` leaves out what is too small to see from afar. */
export function enliven(pieces: Piece[], far: boolean) {
  const cloth = pieces.filter(p => isCloth(p.material))
  if (cloth.length) hang(pieces, cloth)
  for (const p of pieces)
    if (p.material === 'flame' || p.material === 'flame-deep') {
      p.geometry = burn(
        things(p.geometry, 0.06).map(t => t.box),
        far ? 0 : SPARKS,
        p.material === 'flame-deep',
      )
      // From here on it is a fire like any other.
      p.material = 'flame'
    }
}

/** Which way the wind blows, east and south. */
export const WIND = [0.83, 0.56] as const
/** A slow swell along it. */
const sway = (rides: boolean) => /* glsl */ `
  const vec3 WIND = vec3(${WIND[0]}, 0.0, ${WIND[1]});
  vec3 acrossCloth(mat3 turn) { return WIND * turn; }
  /** How far a point is moved, in the model's own meters, and how steeply that changes from place to place. */
  vec3 blown(vec3 p, mat4 stands, float free, out vec3 slope) {
    mat3 turn = mat3(stands);
    vec3 at = ${rides ? 'turn * p' : '(stands * vec4(p, 1.0)).xyz'};
    float k = dot(at, WIND), a = uTime * 1.05 - k * 1.2 + at.y * 0.9, b = uTime * 1.9 - k * 2.9 + at.y * 2.0 + 0.7,
      most = free * ${MOST} * (0.7 + 0.3 * sin(uTime * 0.21 + k * 0.1)) / dot(turn[1], turn[1]);
    slope = most * (0.55 * cos(a) * (vec3(0.0, 0.9, 0.0) - 1.2 * WIND) + 0.2 * cos(b) * (vec3(0.0, 2.0, 0.0) - 2.9 * WIND)) * turn;
    return WIND * most * (0.25 + 0.55 * sin(a) + 0.2 * sin(b)) * turn;
  }`
/** The waves of a flag, in the model's own directions. They run outwards from the pole, a little apart on each pole. */
const flag = (out: THREE.Vector3) => /* glsl */ `
  const vec3 OUT = vec3(${out
    .toArray()
    .map(v => v.toFixed(1))
    .join()}), ACROSS = vec3(OUT.z, 0.0, -OUT.x);
  vec3 acrossCloth(mat3 turn) { return ACROSS; }
  vec3 blown(vec3 p, mat4 stands, float free, out vec3 slope) {
    float u = dot(p, OUT), own = dot(stands[3].xyz, vec3(0.71, 0.13, 0.37)),
      a = uTime * 3.6 - u * 2.0 + own + p.y * 0.5, b = uTime * 6.1 - u * 3.7 + own * 1.7 + p.y * 1.3,
      most = free * ${(MOST * 1.8).toFixed(3)} * (0.75 + 0.25 * sin(uTime * 0.43 + own));
    slope = -most * (1.4 * cos(a) + 1.1 * cos(b)) * OUT;
    return most * (ACROSS * (0.7 * sin(a) + 0.3 * sin(b)) + vec3(0.0, 0.5 * sin(a - 0.8) + 0.16 * sin(b), 0.0));
  }`

/**
 * Lets a finish hang in the wind: a slow swell that goes through all the cloth of a place the same way. `rides` is for what
 * may be on something that moves: its own shape and not the world then says where the swell is, or it would flutter at speed.
 * With `flies`, the way it flies from its pole, it waves as a flag does: across and up and down, outwards from the pole.
 */
export function inWind(m: THREE.Material, rides: boolean, flies?: THREE.Vector3) {
  const edit = m.userData.edit as (s: THREE.WebGLProgramParametersWithUniforms) => void,
    // A shadow has no normals.
    lit = !(m instanceof THREE.MeshDepthMaterial),
    moves = `#include <begin_vertex>
        transformed += blown(position, stands, color.a, slope);`
  return patch(m, `wind-${rides ? 1 : 0}-${flies?.toArray().join() ?? ''}-${m.customProgramCacheKey()}`, s => {
    edit(s)
    s.uniforms.uTime = time
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        ${flies ? flag(flies) : sway(rides)}`,
      )
      .replace(
        lit ? '#include <beginnormal_vertex>' : '#include <begin_vertex>',
        here => `${lit ? here : ''}
        ${PLACE}
        vec3 slope;
        ${lit ? 'blown(position, stands, color.a, slope); objectNormal = normalize(objectNormal - slope * dot(objectNormal, acrossCloth(mat3(stands))));' : moves}`,
      )
    if (lit) s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', moves)
  })
}
/** The shadow of cloth, which has to move as it does. */
export function blownShadow(flies?: THREE.Vector3) {
  const m = new THREE.MeshDepthMaterial({ vertexColors: true })
  inWind(
    patch(m, 'shadow', () => {}),
    false,
    flies,
  )
  m.onBeforeCompile = m.userData.edit as typeof m.onBeforeCompile
  return m
}
