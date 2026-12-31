import { el, guarded, svg } from './dom.ts'

export type Side = 'top' | 'front' | 'back' | 'left' | 'right'
/** What a touch does. */
export type Touching = 'place' | 'remove' | 'copy' | 'channel'
const SIDES: [Side, string][] = [
  ['top', 'Top'],
  ['front', 'Front'],
  ['back', 'Back'],
  ['left', 'Left'],
  ['right', 'Right'],
]
interface Events {
  side(s: Side): void
  turn(): void
  stand(): void
  /** Begins doing this, or goes back to placing. */
  mode(m: Touching): void
  undo(): void
  redo(): void
  clear(): void
  /** Opens the forts that are kept. */
  forts(): void
  ready(): void
  done(): void
  release(): void
  save(): void
  down(e: PointerEvent): void
  move(e: PointerEvent): void
  up(e: PointerEvent, cut: boolean): void
}

/** Some things are hard to take back, so one touch by accident is not enough. */
function sure(b: HTMLButtonElement, act: () => void) {
  const says = b.textContent
  let timer = 0
  const calm = () => {
    clearTimeout(timer)
    timer = 0
    b.textContent = says
  }
  b.onclick = () => {
    if (timer) {
      calm()
      act()
      return
    }
    b.textContent = 'Sure?'
    timer = window.setTimeout(calm, 2500)
  }
}

/** What surrounds the plot while you build with fingers: the views, what can be done with a piece, and Ready. The pieces themselves are the usual bar. */
export class BoardHud {
  readonly root = el('div', { className: 'board' })
  readonly opened = guarded(this.root)
  private readonly plot = el('div', { className: 'plot' })
  private readonly hint = el('p', { className: 'tell' })
  private readonly release = el('button', { className: 'do', textContent: 'Drop it off the jack', tabIndex: -1 })
  private readonly sides: HTMLButtonElement[]
  private readonly modes: [Touching, HTMLButtonElement][]
  private readonly ready: HTMLButtonElement
  private readonly done: HTMLButtonElement
  private readonly jacked: HTMLElement
  private readonly clear: HTMLButtonElement
  private readonly forts: HTMLButtonElement
  private box: DOMRect | null = null
  private key = ''
  constructor(does: Events) {
    const button = (name: string, icon: string, act: () => void, more = '') => {
      const b = el('button', { className: `tool ${more}`, tabIndex: -1 })
      b.append(svg(icon, 26), el('span', { textContent: name }))
      b.onclick = act
      return b
    }
    this.sides = SIDES.map(([s, name]) => {
      const b = el('button', { textContent: name, tabIndex: -1 })
      b.onclick = () => does.side(s)
      return b
    })
    const remove = button(
        'Remove',
        '<path d="M4 7h16M9 7V4h6v3M6.500 7l1 13h9l1-13"/>',
        () => does.mode('remove'),
        'remove',
      ),
      copy = button('Copy', '<path d="M9 9h11v11H9zM15 9V4H4v11h5"/>', () => does.mode('copy'), 'copy'),
      channel = button(
        'Channel',
        '<path d="M12 21v-8M8 9a5 5 0 1 1 8 0M5 12a9 9 0 1 1 14 0"/>',
        () => does.mode('channel'),
        'channel',
      )
    this.forts = button(
      'Forts',
      '<path d="M4 21V4h4v3h2.500V4h3v3H16V4h4v17zM9.500 21v-5a2.500 2.500 0 0 1 5 0v5"/>',
      () => does.forts(),
      'forts',
    )
    this.modes = [
      ['remove', remove],
      ['copy', copy],
      ['channel', channel],
    ]
    this.done = el('button', { className: 'ready yellow', textContent: 'Done', tabIndex: -1 })
    this.done.onclick = () => does.done()
    const release = this.release,
      save = el('button', { className: 'do quiet', textContent: 'Save build', tabIndex: -1 })
    release.onclick = () => does.release()
    save.onclick = () => does.save()
    this.jacked = el('div', { className: 'jacked' }, save, release)
    this.clear = el('button', { className: 'all', textContent: 'Remove everything', tabIndex: -1 })
    sure(this.clear, () => does.clear())
    this.ready = el('button', { className: 'ready brick red', textContent: 'Ready', tabIndex: -1 })
    sure(this.ready, () => does.ready())
    this.root.append(
      el('div', { className: 'head' }, el('div', { className: 'sides' }, ...this.sides), this.ready, this.done),
      this.plot,
      el(
        'div',
        { className: 'does' },
        button('Turn', '<path d="M20 5v6h-6M19.500 11A8 8 0 1 0 18 17.500"/>', () => does.turn()),
        button('Stand up', '<path d="M4 20h9M6 16l9-12 5 4-9 12"/>', () => does.stand()),
        copy,
        remove,
        channel,
        button('Undo', '<path d="M8 5 4 9l4 4M4 9h10a6 6 0 0 1 0 12H9"/>', () => does.undo()),
        button('Redo', '<path d="m16 5 4 4-4 4M20 9H10a6 6 0 0 0 0 12h5"/>', () => does.redo()),
        this.forts,
      ),
      el('div', { className: 'under' }, this.hint, this.clear, this.jacked),
    )
    this.plot.onpointerdown = e => {
      e.preventDefault()
      try {
        this.plot.setPointerCapture(e.pointerId)
      } catch {
        // the finger has already gone
      }
      does.down(e)
    }
    this.plot.onpointermove = e => does.move(e)
    this.plot.onpointerup = e => does.up(e, false)
    this.plot.onpointercancel = this.plot.onlostpointercapture = e => does.up(e, true)
    new ResizeObserver(() => (this.box = null)).observe(this.plot)
    addEventListener('resize', () => (this.box = null))
  }
  /** The part of the screen that is left for the plot. */
  get area() {
    const r = (this.box ??= this.plot.getBoundingClientRect())
    // Before it is laid out, all of it.
    return r.width > 40 && r.height > 40 ? r : new DOMRect(0, 0, innerWidth, innerHeight)
  }
  update(s: {
    side: Side
    mode: Touching
    /** Whether this is a workbench, and not a plot in a match. */
    bench: boolean
    /** Whether what stands here is on a jack, and whether any of it has channels. */
    canTest?: boolean
    jacked: boolean
    boat: boolean
    channels: boolean
    busy: boolean
    /** Why the piece in hand cannot go where it is. The hint says it. */
    refused: string
    hint: string
  }) {
    const key = Object.values(s).join('|')
    if (key === this.key) return
    this.key = key
    this.sides.forEach((b, i) => b.setAttribute('aria-pressed', String(SIDES[i][0] === s.side)))
    for (const [m, b] of this.modes) b.setAttribute('aria-pressed', String(m === s.mode))
    this.sides[3].hidden = this.sides[4].hidden = this.modes[1][1].hidden = this.done.hidden = !s.bench
    const lesson = s.canTest !== undefined
    this.done.textContent = lesson ? 'Test cart' : 'Done'
    this.done.disabled = s.canTest === false
    this.modes[1][1].hidden = !s.bench || lesson
    this.modes[2][1].hidden = !s.channels || lesson
    this.ready.hidden = this.forts.hidden = s.bench
    this.clear.hidden = s.mode !== 'remove' || s.busy || s.bench
    this.jacked.hidden = !s.jacked
    this.release.textContent = s.boat ? 'Launch boat' : 'Drop it off the jack'
    this.hint.textContent = s.hint
    this.hint.hidden = !s.hint
    this.hint.classList.toggle('refused', !!s.refused)
    this.root.classList.toggle('busy', s.busy)
    document.body.classList.toggle('ready', s.busy)
  }
}
