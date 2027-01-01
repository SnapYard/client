// The Heart has one teachable network. Its outputs can ALL be high,
// or all be low. They describe how this moment feels, never a required move.
// The last input is recent experience, even after an obstacle has gone away.
export const traits = [
  ['Careful', 'Bold'],
  ['Focused', 'Curious'],
  ['Independent', 'Stay close'],
  ['Shy', 'Friendly'],
]
export const feelings = ['Prize', 'Near you', 'Gear', 'Edge', 'Friend', 'You moved', 'Startled']
export const recent = 128
export const signals = [1, 2, 4, 8, 16, 32, recent]
export const middle = 6
const hiddenBias = signals.length * middle,
  out = hiddenBias + middle,
  outputBias = out + middle * traits.length
const len = outputBias + traits.length
const input = (j, i) => j * signals.length + i
const output = (k, j) => out + k * middle + j
const list = (n, f) => Array.from({ length: n }, (_, i) => f(i))
const fixed = x => Math.round(Math.min(3, Math.max(-3, x)) * 10000) || 0
const integer = (x, n) => Number.isInteger(x) && x >= 0 && x < n
const validMask = x => integer(x, 256) && !(x & 64)
const valid = (mask, k, y) => validMask(mask) && integer(k, traits.length) && (y === 1 || y === 0)
const cap = 12
export function freshPersonality(seed = 0, rev = 0) {
  let z = (seed ^ 0x625183) >>> 0
  const noise = () => (z = (Math.imul(z, 1664525) + 1013904223) >>> 0) / 4294967296 - 0.5
  // Mixed, overlapping receptive fields. No hidden neuron represents a goal.
  const params = list(len, () => 0)
  const basis = [
    [0.85, 0.61, -0.45, 0.22, -0.54, -0.28, 0.26],
    [0.38, -0.89, 0.54, 0.77, 0.44, 0.5, -0.5],
    [-0.83, -0.29, -0.64, 0.36, 0.74, 0.57, 0.62],
    [0.47, -0.54, -0.85, -0.58, 0.37, -0.72, -0.63],
    [-0.32, 0.54, 0.63, -0.8, -0.37, 0.76, -0.82],
    [0.5, 0.38, -0.29, 0.66, 0.71, 0.55, 0.81],
  ]
  for (let j = 0; j < middle; j++) {
    for (let i = 0; i < signals.length; i++) params[input(j, i)] = fixed(basis[j][i] + noise() * 0.08)
    params[hiddenBias + j] = fixed(noise() * 0.4)
    for (let k = 0; k < traits.length; k++) params[output(k, j)] = fixed(noise() * 0.046)
  }
  params[outputBias] = fixed(-0.06 + noise() * 0.06)
  return { v: 1, rev, count: 0, params, memory: [] }
}
export function readPersonality(value, seed = 0) {
  if (
    value?.v !== 1 ||
    !integer(value.rev, 1e10) ||
    !integer(value.count, value.rev + 1) ||
    !Array.isArray(value.params) ||
    value.params.length !== len ||
    !value.params.every(n => Number.isInteger(n) && Math.abs(n) <= 30000) ||
    !Array.isArray(value.memory) ||
    value.memory.length > cap ||
    !value.memory.every(r => Array.isArray(r) && r.length === 3 && valid(...r))
  )
    return freshPersonality(seed)
  return {
    v: 1,
    count: value.count,
    rev: value.rev,
    params: value.params.slice(),
    memory: value.memory.map(r => r.slice()),
  }
}
export function feel(net, mask) {
  const p = net.params,
    x = signals.map(bit => Number(!!(mask & bit)))
  const h = list(middle, j => Math.tanh(x.reduce((a, v, i) => a + v * p[input(j, i)], p[hiddenBias + j]) / 1e4))
  const logits = list(traits.length, k => h.reduce((a, v, j) => a + v * p[output(k, j)], p[outputBias + k]) / 1e4)
  const values = logits.map(t => 1 / (1 + Math.exp(-t)))
  return { mask, x, h, logits, values }
}
// Derivative of binary cross entropy for just the preference the trainer
// pointed at. A shy animal can still be bold on a ledge.
export function traitGradient(net, pass, k, y) {
  const g = list(len, () => 0)
  const error = pass.values[k] - y
  g[outputBias + k] = error
  for (let j = 0; j < middle; j++) {
    g[output(k, j)] = error * pass.h[j]
    const delta = ((error * net.params[output(k, j)]) / 1e4) * (1 - pass.h[j] ** 2)
    g[hiddenBias + j] = delta
    for (let i = 0; i < signals.length; i++) g[input(j, i)] = delta * pass.x[i]
  }
  return g
}
export function shape(net, mask, k, y, seed = 0, { outputOnly = false } = {}) {
  if (!valid(mask, k, y)) throw Error('Choose a feeling and a direction.')
  const before = feel(net, mask)
  const memory = [...net.memory.filter(r => r[0] !== mask || r[1] !== k).slice(1 - cap), [mask, k, y]]
  const original = freshPersonality(seed).params
  const current = { v: 1, rev: net.rev + 1, count: net.count + 1, memory, params: net.params.slice() }
  let best = current.params,
    low = Infinity
  const sign = 2 * y - 1
  const initial = sign * before.logits[k]
  // A correction should be visible right away. Rehearse earlier examples
  // only if they're slipping. Forward passes never consult these examples.
  const goal = Math.max(1.32, Math.min(4, initial + 0.66))
  const steps = 144
  for (let r = 0; r <= steps; r++) {
    const g = list(len, () => 0)
    let count = 0,
      cost = 0
    for (let n = 0; n < memory.length; n++) {
      const [m, t, to] = memory[n],
        last = n === memory.length - 1
      if (outputOnly && t !== k) continue
      const pass = feel(current, m)
      const slack = (last ? goal : 0.68) - (2 * to - 1) * pass.logits[t]
      if (slack < 0.012) continue
      cost += slack ** 2 * (last ? 5 : 1)
      const grad = traitGradient(current, pass, t, to)
      // Normalize the last layer by the energy of the middle layer. Seeing
      // seven things should not make a single lesson dramatically stronger.
      const energy = 0.33 + 1.22 * pass.h.reduce((s, a) => s + a * a, 0)
      const scale = Math.min(last ? 1.6 : 1, slack / (energy * Math.max(0.05, Math.abs(pass.values[t] - to))))
      for (let i = 0; i < len; i++) g[i] += grad[i] * scale
      count++
    }
    if (cost < low) {
      best = current.params
      low = cost
    }
    if (!count || r === steps) break
    current.params = current.params.map((a, i) => {
      // A secondary cue should never lower the primary score. Freeze
      // the shared features and all the other habits for that cue only.
      if (outputOnly && i !== outputBias + k && (i < output(k, 0) || i >= output(k, 0) + middle)) return a
      const rate = i < hiddenBias ? 0.45 : i < out ? 0.18 : i < outputBias ? 1.22 : 0.33
      return fixed(a / 1e4 - rate * (g[i] / Math.sqrt(count) + (0.002 * (a - original[i])) / 1e4))
    })
  }
  const next = { ...current, params: best }
  if (initial > 0 && sign * feel(next, mask).logits[k] < initial) next.params = net.params.slice()
  return { before, after: feel(next, mask), next, trait: k, goal: y }
}
export function updatePersonality(net, op, seed) {
  if (op.rev !== net.rev) return null
  if (op.reset === true) return freshPersonality(seed, net.rev + 1)
  if (!valid(op.mask, op.trait, op.goal)) return null
  return shape(net, op.mask, op.trait, op.goal, seed).next
}
export function traitLinks(net) {
  return list(middle, j => [
    ...signals.map((_, i) => ({ i, j, index: input(j, i), weight: net.params[input(j, i)] / 1e4 })),
    ...traits.map((_, k) => ({ j, k, index: output(k, j), weight: net.params[output(k, j)] / 1e4 })),
  ]).flat()
}

// Competing priorities decide attention. Never remove a dangerous edge or
// gear from view. A nervous animal may check in before
// taking the very same action as a confident one.
export function outlook(net, scene, goal = 0) {
  return attitudes(feel(net, scene).values, scene, goal)
}
export function attitudes(values, scene, goal = 0) {
  const [bold, curious, close, social] = values.map(v => {
    const d = 2 * v - 1
    return Math.abs(d) < 0.084 ? 0 : d
  })
  const key = !!(scene & 1),
    person = !!(scene & 34),
    friend = !!(scene & 16)
  const scared = !!(scene & recent)
  const risk = (scene & 12 ? 1 : 0) + (scared ? 0.74 : 0)
  const check = Math.max(0, -bold + 0.23 * close - 0.13 * curious) * Math.min(1, risk)
  const priorities = [
    [key, 'prize', curious + 0.33 * bold - 0.31 * close - 0.7 * check],
    [person, 'owner', close + 0.19 * social - 0.18 * curious + 0.75 * check],
    [friend, 'pal', social + 0.37 * curious + 0.13 * bold - 0.18 * close - 0.62 * check],
  ]
    .filter(([on]) => on)
    .sort((a, b) => b[2] - a[2])
  let mask = scene & 127
  let attention = 'all'
  if (priorities.length >= 2 && priorities[0][2] - priorities[1][2] > 0.245) {
    attention = priorities[0][1]
    mask &= (attention === 'prize' ? 1 : attention === 'pal' ? 16 : 34) | 4 | 8 | 64
  }
  const tempo = Math.min(1.23, Math.max(0.54, 1 + 0.25 * bold + 0.12 * curious - 0.42 * check))
  const distance = Math.max(0.69, 1 - 0.43 * close - 0.18 * social)
  const linger = Math.min(1.2, Math.max(0, (check - 0.135) * 1.34))
  // A friend is interesting in their own right. A shy scout watches from
  // farther away. Instincts take over once the Heart picks a target.
  const visit = friend && (attention === 'pal' || (!person && !key && mask & 16 && social > 0.23))
  return {
    scene,
    values,
    mask: mask | goal,
    attention,
    tempo,
    distance,
    linger,
    visit,
    range: Math.max(0.46, 1 + 0.43 * curious + 0.28 * bold - 0.38 * close),
    personalSpace: Math.max(0.57, 1 - 0.52 * social - 0.13 * curious + 0.22 * check),
  }
}
