// A browser with just enough in it to open the relay's status page in Node: elements, their attributes, and what somebody does with a
// chart. Nothing is laid out: every drawing is as wide as `wide` says.
import { createContext, runInContext } from 'node:vm'
import { makePage } from '../relay/dashboard.ts'

type Listener = (e: Record<string, unknown>) => unknown
class Bit {
  parent: Thing | null = null
}
class Letters extends Bit {
  readonly data: string
  constructor(data: string) {
    super()
    this.data = data
  }
  get textContent() {
    return this.data
  }
}
export class Thing extends Bit {
  readonly tag: string
  kids: (Thing | Letters)[] = []
  className = ''
  hidden = false
  open = false
  readonly style: Record<string, string> = {}
  readonly attributes = new Map<string, string>()
  readonly listeners = new Map<string, Listener[]>()
  readonly classList = {
    toggle: (name: string, on: boolean) => {
      const rest = this.className.split(' ').filter(c => c && c !== name)
      this.className = [...rest, ...(on ? [name] : [])].join(' ')
    },
  }
  private readonly room: { wide: number }
  constructor(tag: string, room: { wide: number }) {
    super()
    this.tag = tag
    this.room = room
  }
  get clientWidth() {
    return this.room.wide
  }
  append(...some: (Thing | Letters | string)[]) {
    for (const s of some) {
      const kid = typeof s === 'string' ? new Letters(s) : s
      if (kid.parent) kid.parent.kids = kid.parent.kids.filter(k => k !== kid)
      kid.parent = this
      this.kids.push(kid)
    }
  }
  replaceChildren(...some: (Thing | Letters | string)[]) {
    this.kids = []
    this.append(...some)
  }
  get textContent(): string {
    return this.kids.map(k => k.textContent).join('')
  }
  set textContent(text: string) {
    this.replaceChildren(...(text ? [text] : []))
  }
  setAttribute(name: string, value: unknown) {
    this.attributes.set(name, String(value))
  }
  addEventListener(type: string, does: Listener) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), does])
  }
  getBoundingClientRect() {
    return { left: 100, top: 200, width: this.room.wide, height: 40 }
  }
  /** What somebody does with it, for those who listen. */
  happen(type: string, more: object = {}) {
    const e = { preventDefault() {}, ...more },
      own = (this as unknown as Record<string, unknown>)[`on${type}`]
    if (typeof own === 'function') (own as Listener)(e)
    for (const l of this.listeners.get(type) ?? []) l(e)
  }
  all(what: (t: Thing) => boolean): Thing[] {
    return this.kids.flatMap(k => (k instanceof Thing ? [...(what(k) ? [k] : []), ...k.all(what)] : []))
  }
  /** Everything about it that somebody could see, as text. */
  get written(): string {
    const said = [
      ...(this.className ? [['class', this.className]] : []),
      ...this.attributes,
      ...Object.entries(this.style).map(([k, v]) => [`style.${k}`, v]),
      ...(this.hidden ? [['hidden', '']] : []),
      ...(this.open ? [['open', '']] : []),
    ]
    return (
      `<${this.tag}${said.map(([k, v]) => ` ${k}="${v}"`).join('')}>` +
      `${this.kids.map(k => (k instanceof Thing ? `\n${k.written}` : k.data)).join('')}</${this.tag}>`
    )
  }
}

/** What the page's next question is answered with: numbers, a status without any, or no answer at all. */
export type Reply = object | number | Error
/** Opens the page as it is served. `at` is the time of day there, in UTC and in English whatever this computer's own are. */
export async function watching(first: Reply, at: number) {
  const { body } = await makePage(),
    html = body.toString(),
    script = /<script type="module">([^]*)<\/script>/.exec(html)![1],
    room = { wide: 700 },
    ids = new Map<string, Thing>(),
    observers: (() => void)[] = [],
    timers: { does: () => unknown; every: number }[] = [],
    asked: string[] = [],
    own = new Map<string, Listener>(),
    now = { at, reply: first }
  for (const [, tag, id] of html.matchAll(/<(\w+) id="(\w+)"/g)) ids.set(id, new Thing(tag, room))
  for (const id of ['main', 'tip']) ids.get(id)!.hidden = true
  const page = new Thing('body', room),
    document = {
      body: page,
      hidden: false,
      getElementById: (id: string) => ids.get(id) ?? null,
      createElement: (tag: string) => new Thing(tag, room),
      createElementNS: (_: string, tag: string) => new Thing(tag, room),
      addEventListener: (type: string, does: Listener) => void own.set(type, does),
    },
    // Its answers are there at once, so whatever the page makes of one is done before the computer turns to something new.
    settle = () => new Promise(done => setImmediate(done)),
    zone = { timeZone: 'UTC' }
  class Clock extends Date {
    constructor(...some: [number?]) {
      super(some[0] ?? now.at)
    }
    static override now() {
      return now.at
    }
    override getHours() {
      return this.getUTCHours()
    }
    override getMinutes() {
      return this.getUTCMinutes()
    }
    override toLocaleTimeString(_?: Intl.LocalesArgument, how: Intl.DateTimeFormatOptions = {}) {
      return super.toLocaleTimeString('en', { ...zone, ...how }).replaceAll('\u202f', ' ')
    }
    override toLocaleDateString(_?: Intl.LocalesArgument, how: Intl.DateTimeFormatOptions = {}) {
      return super.toLocaleDateString('en', { ...zone, ...how })
    }
    override toLocaleString(_?: Intl.LocalesArgument, how: Intl.DateTimeFormatOptions = {}) {
      return super.toLocaleString('en', { ...zone, ...how }).replaceAll('\u202f', ' ')
    }
  }
  const world = createContext({
    document,
    Node: Bit,
    Date: Clock,
    AbortSignal,
    innerWidth: 1200,
    setInterval: (does: () => unknown, every: number) => timers.push({ does, every }),
    ResizeObserver: class {
      private readonly does: () => void
      constructor(does: () => void) {
        this.does = does
      }
      observe() {
        observers.push(this.does)
      }
    },
    fetch: async (path: string) => {
      asked.push(path)
      const { reply } = now
      if (reply instanceof Error) throw reply
      return typeof reply === 'number'
        ? { ok: false, status: reply }
        : { ok: true, status: 200, json: async () => JSON.parse(JSON.stringify(reply)) as unknown }
    },
  })
  runInContext(`(() => {${script}\n})()`, world)
  await settle()
  const resize = (wide = room.wide) => {
    room.wide = wide
    for (const o of observers) o()
  }
  resize()
  return {
    asked,
    timers,
    document,
    resize,
    $: (id: string) => ids.get(id)!,
    /** The chart under this heading. */
    chart: (title: string) =>
      [...ids.values()]
        .flatMap(t => t.all(k => k.className === 'card' && k.kids[0]?.textContent.startsWith(title)))
        .flatMap(card => card.all(k => k.tag === 'svg'))[0],
    /** Some time goes by, and the page asks again and is told this. */
    async later(ms: number, reply: Reply) {
      now.at += ms
      now.reply = reply
      timers[0].does()
      await settle()
    },
    /** Somebody comes back to the page. */
    async back() {
      own.get('visibilitychange')!({})
      await settle()
    },
    /** All that is on the page, as text. */
    written: () => [page.written, ...[...ids].map(([id, t]) => `#${id} ${t.written}`)].join('\n'),
  }
}
