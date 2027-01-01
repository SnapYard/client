// How the moving scene travels to friends. Now and then a whole scene goes out, numbered. Between two of them a frame says only
// how far each number has moved from that scene, as whole ten-thousandths in a short text. A frame leans on nothing but its
// numbered scene, so any frame can be lost on the way.
const fine = 1e4
const whole = v => Math.round(v * fine)
/** Seconds until a whole scene goes again, so that the differences stay short. */
const afresh = 3

const take = (o, names) => {
  const out = {}
  for (const k of names) if (o[k] !== undefined) out[k] = o[k]
  return out
}
const thought = ['mode', 'age', 'reason', 'offer', 'path', 'waiting', 'watching', 'watchingFor', 'point', 'settle']
const crossing = ['id', 'phase', 'path', 'since']
function mindOf(m) {
  const out = take(m, thought)
  // Friends see that Pip is asking or answering, not what about.
  for (const k of ['prompt', 'consider', 'received']) if (m[k]) out[k] = true
  if (m.yard) out.yard = { path: m.yard.path }
  if (m.cross) out.cross = take(m.cross, crossing)
  return out
}
function playerOf(p) {
  const out = take(p, ['id', 'echo', 'walker', 'pet', 'mounted', 'lane'])
  if (p.mind) out.mind = mindOf(p.mind)
  return out
}
const scene = [
  't',
  'epoch',
  'revision',
  'age',
  'key',
  'ball',
  'echoWalk',
  'garden',
  'opened',
  'locks',
  'span',
  'brake',
  'friendAsked',
  'stage',
  'charged',
  'cleared',
  'waking',
  'answer',
  'passage',
  'visitors',
]
/** What friends are shown of a moment on the owner's page. */
export const shown = s => ({ ...take(s, scene), players: s.players.map(playerOf) })

/** Goes through all that is in it, in order. `number` may give another number to put in the copy that comes out. */
function copyWith(o, number) {
  if (typeof o === 'number') return Number.isFinite(o) ? number(o) : null
  if (Array.isArray(o)) return o.map(v => copyWith(v ?? null, number))
  if (!o || typeof o !== 'object') return o
  const out = {}
  for (const k of Object.keys(o)) if (o[k] !== undefined) out[k] = copyWith(o[k], number)
  return out
}
function numbersOf(o) {
  const list = []
  const shape = copyWith(o, v => {
    list.push(whole(v))
    return 0
  })
  return { list, shape }
}

const digits = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
const values = new Map([...digits].map((c, i) => [c, i]))
/** Five bits to a letter. The sixth says that more follow. */
function put(n) {
  let out = ''
  for (; n >= 32; n = Math.floor(n / 32)) out += digits[32 + (n % 32)]
  return out + digits[n]
}
/** Small numbers are short, and a row of zeros is a zero and how many. */
function write(list) {
  let out = ''
  for (let i = 0; i < list.length; i++) {
    const v = list[i]
    if (v) out += put(v > 0 ? 2 * v : -2 * v - 1)
    else {
      const from = i
      while (list[i + 1] === 0) i++
      out += put(0) + put(i - from)
    }
  }
  return out
}
/** Exactly so many numbers, or nothing. */
function read(text, count) {
  const list = []
  let at = 0
  const get = () => {
    for (let n = 0, scale = 1; scale < 2 ** 50; scale *= 32) {
      const v = values.get(text[at++])
      if (v === undefined) return NaN
      n += (v % 32) * scale
      if (v < 32) return n
    }
    return NaN
  }
  while (at < text.length && list.length < count) {
    const n = get()
    if (n) list.push(n % 2 ? -(n + 1) / 2 : n / 2)
    else {
      let row = get() + 1
      if (!(row <= count - list.length)) return
      while (row--) list.push(0)
    }
    if (Number.isNaN(list.at(-1))) return
  }
  return at === text.length && list.length === count ? list : undefined
}

/** On the owner's side. */
export class Telling {
  n = 0
  base = null
  /** The next word to everybody: a whole scene if something came, went or changed its kind, or else what has moved. */
  next(sample, now) {
    const view = shown(sample),
      { list, shape } = numbersOf(view),
      form = JSON.stringify(shape)
    if (!this.base || this.base.form !== form || now - this.base.at > afresh * 1000) {
      this.base = { list, form, at: now, sample: copyWith(view, v => whole(v) / fine) }
      this.n++
      return this.scene
    }
    return { kind: 'frame', n: this.n, moved: write(list.map((v, i) => v - this.base.list[i])) }
  }
  /** The last whole scene again, for whoever has just come. */
  get scene() {
    return this.base && { kind: 'scene', n: this.n, sample: this.base.sample }
  }
}

/** On a friend's side. `valid` judges a scene, however it came. */
export class Following {
  base = null
  constructor(valid) {
    this.valid = valid
  }
  /** The scene that this word makes, or nothing if it makes no sense or belongs to a scene that is not here. */
  hear(m) {
    if (m.kind === 'scene') {
      this.base = null
      if (!Number.isSafeInteger(m.n) || !this.valid(m.sample)) return
      this.base = { n: m.n, sample: m.sample, list: numbersOf(m.sample).list }
      return m.sample
    }
    const { base } = this
    if (!base || m.n !== base.n || typeof m.moved !== 'string' || m.moved.length > base.list.length * 11) return
    const moved = read(m.moved, base.list.length)
    if (!moved) return
    let i = 0
    const sample = copyWith(base.sample, () => (base.list[i] + moved[i++]) / fine)
    return this.valid(sample) ? sample : undefined
  }
}
