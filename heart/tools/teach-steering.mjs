// Reproducible offline behavior cloning. No maps, prize positions or player
// saves are read here. Run with Node to regenerate sim/steering-weights.mjs.
import { writeFileSync } from 'node:fs'
import { readFan, activations, infer, layers, rayCount, sector, turns } from '../sim/rays.mjs'
let state = 20261229
function rand() {
  state = (Math.imul(state, 1664525) + 1013904223) >>> 0
  return state / 4294967296
}
const uniform = (lo, hi) => lo + rand() * (hi - lo)
const squash = t => Math.max(0, Math.min(1, t))
const maxAt = v => v.reduce((i, x, k) => (x > v[i] ? k : i), 0)
const n = layers.slice(1).reduce((acc, width, l) => acc + width * (layers[l] + 1), 0)
const w = new Float32Array(n),
  g = new Float64Array(n),
  mu = new Float64Array(n),
  sig = new Float64Array(n)
const x = activations(),
  grad = activations(),
  ref = new Float32Array(turns)
let start = 0
for (let i = 1; i < layers.length; i++) {
  const r = Math.sqrt(5 / layers[i - 1])
  for (let j = 0; j < layers[i]; j++) {
    w[start++] = 0
    for (let l = 0; l < layers[i - 1]; l++) w[start++] = uniform(-r, r)
  }
}
function sample(input) {
  const boxes = [],
    angle = uniform(0, Math.PI * 2),
    dx = Math.sin(angle),
    dz = -Math.cos(angle)
  const count = 1 + Math.floor(rand() * 7)
  const goal = rand() > 0.36 ? 1 : uniform(0.16, 1)
  const padding = uniform(0.025, 0.145)
  for (let n = 0; n < count; n++) {
    const length = n ? uniform(0.22, 1.25) : uniform(0.2, 1.02)
    const theta = angle + (n ? uniform(-1.9, 1.9) : uniform(-0.26, 0.26))
    const b = {
      x: length * Math.sin(theta),
      z: -length * Math.cos(theta),
      u: padding + uniform(0.015, 0.22),
      v: padding + uniform(0.015, 0.22),
    }
    if (n === 0 && rand() < 0.55) {
      b.x += uniform(-0.06, 0.06)
      b.z += uniform(-0.06, 0.06)
    }
    if (Math.abs(b.x) < b.u + 0.01 && Math.abs(b.z) < b.v + 0.01) continue
    if (rand() < 0.23) {
      b.vx = uniform(-0.31, 0.31)
      b.vz = uniform(-0.31, 0.31)
    }
    boxes.push(b)
  }
  const inertia = rand() < 0.4 ? 0 : uniform(-1, 1)
  readFan(input, boxes, 0, 0, dx, dz, 1, goal, inertia, rand(), 0, rand() < 0.5 ? -1 : 1)
}
// A slow, wide look-around is the teacher. Prefer open swept arcs that make
// progress. Allow a little extra room for timid, fast or loaded animals.
// Signal current clearance as well as the direction of approaching trouble.
function teacher(v) {
  const wanted = v[35],
    previous = v[34],
    care = v[36]
  const scan = i => Math.min(1, (v[i] + Math.min(0, v[i + rayCount]) * 0.84) / wanted)
  for (let k = 0; k < turns; k++) {
    const i = k + 2,
      a = (k - 6) / 6,
      straight = Math.cos((k - 6) * sector)
    const span = scan(i)
    const throat = Math.min(scan(i - 1), scan(i + 1))
    const space = (scan(i - 1) + scan(i + 1)) * 0.31 + (scan(i - 2) + scan(i + 2)) * 0.19
    const clearance = span * 0.67 + throat * 0.12 + space * 0.21
    const avoid = squash(1 - span / (0.35 + 0.26 * care))
    const prefer = previous * 0.9 + v[37] * 0.022
    ref[k] =
      2.15 * clearance +
      1.15 * straight -
      0.32 * Math.abs(a) -
      (0.4 + 0.36 * Math.abs(previous)) * Math.abs(a - prefer) -
      1.75 * avoid +
      Math.sign(a) * v[37] * 0.06 +
      0.2 * care * space
  }
}
const temp = 0.151
function softmax(p) {
  let tot = 0
  const max = p[maxAt(p)]
  for (let j = 0; j < p.length; j++) tot += p[j] = Math.exp((p[j] - max) / temp)
  for (let j = 0; j < p.length; j++) p[j] /= tot
}
function example() {
  sample(x[0])
  teacher(x[0])
  const v = infer(w, x),
    error = grad[grad.length - 1]
  softmax(ref)
  softmax(v)
  for (let j = 0; j < turns; j++) error[j] = (v[j] - ref[j]) / temp
  let layer = n
  for (let i = x.length - 1; i > 0; i--) {
    const h = x[i],
      input = x[i - 1],
      prev = grad[i - 1]
    layer -= (input.length + 1) * h.length
    let k = layer
    prev.fill(0)
    for (let j = 0; j < h.length; j++) {
      const d = grad[i][j] * (i < x.length - 1 && h[j] < 0 ? 0.12 : 1)
      g[k++] += d
      for (let a = 0; a < input.length; a++) {
        if (i > 1) prev[a] += d * w[k]
        g[k++] += d * input[a]
      }
    }
  }
}
const batch = 40,
  batches = 5400
function improve(t) {
  const rate =
    ((0.002 * 0.5 * (1 + Math.cos((Math.PI * (t - 1)) / batches)) + 0.00018) * Math.sqrt(1 - 0.999 ** t)) /
    (1 - 0.9 ** t)
  for (let j = 0; j < n; j++) {
    const d = g[j] / batch
    mu[j] = mu[j] * 0.9 + d * 0.1
    sig[j] = sig[j] * 0.999 + d * d * 0.001
    w[j] -= (rate * mu[j]) / (Math.sqrt(sig[j]) + 1e-7)
  }
  g.fill(0)
}
function measure(weights) {
  const count = 12000
  let correct = 0,
    close = 0,
    ok = 0,
    avoid = 0,
    base = 0,
    mean = 0
  for (let i = 0; i < count; i++) {
    const v = x[0]
    sample(v)
    teacher(v)
    const best = maxAt(ref),
      got = maxAt(infer(weights, x))
    mean += ref[best] - ref[got]
    if (best === got) correct++
    if (Math.abs(best - got) <= 1) close++
    if (v[8] < 0.46 * v[35] && v[best + 2] > 0.72 * v[35]) {
      base++
      if (v[got + 2] > 0.68 * v[35]) ok++
      if (Math.abs(got - 6) > 0) avoid++
    }
  }
  return {
    count,
    correct,
    within15Degrees: close,
    meanRegret: +(mean / count).toFixed(5),
    blockedAhead: base,
    avoided: avoid,
    choseClear: ok,
  }
}
for (let t = 1; t <= batches; t++) {
  for (let j = 0; j < batch; j++) example()
  improve(t)
}
state = 51490081
const values = Array.from(w, s => Math.round(s * 10000))
const validation = measure(Float32Array.from(values, x => x / 10000))
console.log(JSON.stringify({ n, layers, training: batch * batches, validation }))
if (validation.within15Degrees < 0.9 * validation.count || validation.choseClear < 0.9 * validation.blockedAhead)
  throw Error('Inadequate model')
const lines = []
for (let i = 0; i < values.length; i += 18) lines.push('  ' + values.slice(i, i + 18).join(', ') + ',')
writeFileSync(
  new URL('../sim/steering-weights.mjs', import.meta.url),
  '// Generated with node tools/teach-steering.mjs. Fixed-point weights, scale 10,000.\n' +
    '// prettier-ignore\nexport const weights = Float32Array.from([\n' +
    lines.join('\n') +
    '\n], x => x / 10000)\n',
)
