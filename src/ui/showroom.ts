import { NAME, tidyName, type Kit } from '../core/kit.ts'
import { ROOMS } from '../core/showroom.ts'
import type { Studio } from '../render/showroom.ts'
import { browse, downloadPhoto, orbit } from './build-photo.ts'
import { kitFacts } from './builds.ts'
import { words } from './device.ts'
import { composing, copy, el } from './dom.ts'
import { icon } from './icons.ts'

type Actions = {
  saved: () => Kit[]
  starters: () => Kit[]
  close: () => void
  rename: (kit: Kit, name: string) => boolean
  duplicate: (kit: Kit, name: string) => Kit | null
  forget: (kit: Kit) => boolean
  place: (kit: Kit, save: boolean) => string
  destination: (kit: Kit, starter: boolean) => { action: string; hint: string }
  thumb: (kit: Kit) => HTMLCanvasElement
}
const button = (label: string, shape: Parameters<typeof icon>[0], onclick: () => void, cls = '', short = false) =>
  el(
    'button',
    { title: label, ariaLabel: label, onclick, className: cls },
    icon(shape),
    ...(short ? [] : [el('span', {}, label)]),
  )

/** A full screen gallery in front of the WebGL canvas. No changes to the live island until the player confirms placement. */
export class Gallery {
  readonly root = el('dialog', { className: 'showroom', ariaLabel: 'My builds' })
  private readonly stage = el('div', {
    className: 'turntable',
    ariaLabel: 'Drag to turn, scroll or pinch to zoom',
    role: 'img',
  })
  private readonly badge = el('span')
  private readonly room = el('span')
  private readonly title = el('h1', { ariaLive: 'polite' })
  private readonly stats = el('div', { className: 'build-stats' })
  private readonly play = el('button', { className: 'bring-build' })
  private readonly note = el('p')
  private readonly management = el('div', { className: 'organize' })
  private readonly collection = el('div', { className: 'collection' })
  private readonly swap = el('button', { className: 'swap-shelf' })
  private readonly labels = el('div', { className: 'shelf-label' })
  private readonly strip = el('div', { className: 'build-strip' })
  private readonly caption = el('span')
  private readonly lenses = el('div', { className: 'lenses', role: 'group', ariaLabel: 'Camera views' })
  private readonly popup = el('dialog', { className: 'garage-card' })
  private readonly message = el('span', { role: 'status', className: 'show-message', hidden: true })
  private readonly studio: Studio
  private readonly events: Actions
  private readonly savePhoto = button('Save photo', 'download', () => void this.capture(), 'save-photo')
  private items: Kit[] = []
  private samples = false
  private index = 0
  private timer = 0
  private readonly visible = new Set<HTMLElement>()
  private readonly watcher = new IntersectionObserver(
    entries => {
      for (const entry of entries) {
        const b = entry.target as HTMLElement
        if (entry.isIntersecting && b.parentNode === this.strip && !b.firstChild) this.visible.add(b)
        else this.visible.delete(b)
      }
    },
    { root: this.strip, rootMargin: '0px 20px' },
  )
  private get kit() {
    return this.items[this.index]
  }
  constructor(studio: Studio, events: Actions) {
    this.studio = studio
    this.events = events
    const bar = el(
      'header',
      {},
      button('My builds', 'back', () => this.back(), 'garage-back'),
      button('Photo mode', 'camera', () => this.photo(true), 'photo-mode'),
      button('Garage help', 'info', () => this.help(), 'garage-help', true),
    )
    const info = el(
      'section',
      { className: 'exhibit-info' },
      el('div', { className: 'room-name' }, this.room, this.badge),
      this.title,
      this.stats,
      this.play,
      this.note,
    )
    const shoot = el(
      'div',
      { className: 'shoot' },
      button('Back', 'back', () => this.photo(false)),
      button('Hide controls', 'hide', () => this.hide(), 'hide-controls'),
      this.savePhoto,
    )
    this.labels.append(this.caption, this.swap)
    this.collection.append(
      this.labels,
      el(
        'div',
        { className: 'film' },
        button('Previous build', 'left', () => this.shift(-1), 'prev', true),
        this.strip,
        button('Next build', 'right', () => this.shift(1), 'next', true),
      ),
    )
    this.root.append(
      this.stage,
      bar,
      info,
      this.management,
      this.collection,
      this.lenses,
      shoot,
      this.message,
      this.popup,
    )
    this.play.onclick = () => {
      const why = this.events.place(this.kit, this.samples)
      if (why) this.tell(why)
    }
    this.swap.onclick = () => this.load(!this.samples)
    this.root.oncancel = e => {
      e.preventDefault()
      this.back()
    }
    // Something else can shut it too, such as the island closing.
    this.root.onclose = () => this.events.close()
    this.root.onkeydown = e => this.key(e)
    this.popup.onkeydown = e => e.stopPropagation()
    this.popup.oncancel = e => e.stopPropagation()
    orbit(
      this.stage,
      studio,
      () => {
        if (studio.photo) this.hide()
      },
      () => this.active(-1),
    )
    this.strip.onkeydown = e => {
      if (e.code === 'Space') e.stopPropagation()
    }
    browse(this.strip, n => this.shift(n))
    this.views()
  }
  open() {
    document.body.classList.add('showing-builds')
    document.body.append(this.root)
    this.root.showModal()
    this.load(!this.events.saved().length)
    if (!this.play.hidden) this.play.focus({ preventScroll: true })
  }
  close() {
    this.watcher.disconnect()
    this.visible.clear()
    this.popup.close()
    this.root.onclose = null
    this.root.close()
    this.root.remove()
    clearTimeout(this.timer)
    document.body.classList.remove('showing-builds')
  }
  private views() {
    for (const [i, [name, symbol]] of (
      [
        ['Full build', 'cube'],
        ['Body', 'car'],
        ['Detail', 'machine'],
      ] as const
    ).entries()) {
      this.lenses.append(button(name, symbol, () => this.preset(i), 'lens'))
    }
    this.lenses.append(
      button('Zoom out', 'minus', () => this.zoom(0.82), 'zoom', true),
      button('Zoom in', 'plus', () => this.zoom(1.22), 'zoom', true),
    )
  }
  private active(n: number) {
    this.lenses.querySelectorAll('.lens').forEach((b, i) => b.setAttribute('aria-pressed', String(i === n)))
  }
  private preset(n: number) {
    this.studio.preset(n)
    this.active(n)
  }
  private zoom(factor: number) {
    this.studio.orbit(0, 0, factor)
    this.active(-1)
  }
  private key(e: KeyboardEvent) {
    e.stopPropagation()
    if (e.altKey || e.ctrlKey || e.metaKey) return
    if (e.code === 'Escape') {
      e.preventDefault()
      this.back()
    } else if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
      e.preventDefault()
      const side = e.code === 'ArrowLeft' ? -1 : 1
      if (this.studio.photo) this.studio.orbit(side * 0.12, 0)
      else this.shift(side)
    } else if (e.code === 'KeyH' && this.studio.photo) this.hide()
    else if (e.code === 'KeyP') this.photo(!this.studio.photo)
    else if (e.code === 'Equal' || e.code === 'Minus') this.zoom(e.code === 'Equal' ? 1.16 : 0.86)
    else if (['Digit1', 'Digit2', 'Digit3'].includes(e.code)) this.preset(Number(e.code.slice(-1)) - 1)
  }
  private back() {
    if (this.root.classList.contains('clean')) this.hide()
    else if (this.studio.photo) this.photo(false)
    else this.events.close()
  }
  private photo(on: boolean) {
    this.studio.photo = on
    this.root.classList.toggle('taking', on)
    this.root.classList.remove('clean')
    this.message.hidden = true
    if (on) this.savePhoto.focus()
    else this.root.querySelector<HTMLButtonElement>('.photo-mode')?.focus()
  }
  private hide() {
    this.root.classList.toggle('clean')
    this.message.hidden = true
  }
  private async capture() {
    this.savePhoto.disabled = true
    try {
      const size = await downloadPhoto(this.studio, this.kit.name)
      if (this.root.open) this.tell('Photo saved · ' + size)
    } catch {
      this.tell('Couldn’t save this photo. Try again.')
    } finally {
      this.savePhoto.disabled = false
    }
  }
  private load(samples: boolean, id?: string) {
    const own = this.events.saved()
    this.samples = samples || !own.length
    this.items = this.samples ? this.events.starters() : own
    this.swap.hidden = !own.length
    this.swap.textContent = this.samples ? 'Saved builds' : 'Starter builds'
    this.watcher.disconnect()
    this.visible.clear()
    this.strip.replaceChildren(
      ...this.items.map((kit, i) => {
        const b = el('button', { title: kit.name, ariaLabel: kit.name, onclick: () => this.select(i) })
        b.dataset.index = String(i)
        this.watcher.observe(b)
        return b
      }),
    )
    for (const b of this.collection.querySelectorAll('button.prev,button.next'))
      (b as HTMLButtonElement).disabled = this.items.length < 2
    this.select(
      Math.max(
        0,
        this.items.findIndex(k => k.id === id),
      ),
    )
  }
  /** Queue visible cards first. Large collections mustn't force a synchronous graphics readback for every save. */
  thumbnails() {
    const b = this.visible.values().next().value
    if (!b) return
    this.visible.delete(b)
    this.watcher.unobserve(b)
    b.append(copy(this.events.thumb(this.items[Number(b.dataset.index)])))
  }
  private shift(by: number) {
    this.select((this.index + by + this.items.length) % this.items.length)
  }
  private select(i: number) {
    this.index = i
    const kit = this.kit
    const number = this.studio.display(kit)
    this.active(0)
    this.room.textContent = ROOMS[number]
    this.badge.textContent = this.samples ? 'Starter' : ''
    this.badge.hidden = !this.samples
    this.title.textContent = kit.name
    this.title.classList.toggle('long', kit.name.length > 12 || (kit.name.length > 8 && !kit.name.includes(' ')))
    const [parts, mass] = kitFacts(kit)
    this.stats.replaceChildren(el('span', {}, icon('cube'), parts), el('span', {}, icon('weight'), mass))
    const { action, hint } = this.events.destination(kit, this.samples)
    this.play.hidden = !action
    this.play.replaceChildren(el('span', {}, action), icon('play'))
    this.note.textContent = hint
    this.caption.textContent =
      (this.samples ? 'Starter builds' : 'Saved builds') + ' · ' + (i + 1) + ' / ' + this.items.length
    Array.from(this.strip.children).forEach((b, j) => b.setAttribute('aria-pressed', String(j === i)))
    this.strip.children[i].scrollIntoView({ block: 'nearest', inline: 'nearest' })
    const duplicate = button(this.samples ? 'Save a copy' : 'Duplicate', 'duplicate', () => this.edit('copy'))
    this.management.replaceChildren(
      ...(this.samples
        ? [duplicate]
        : [
            button('Rename', 'edit', () => this.edit('rename')),
            duplicate,
            button('Delete', 'trash', () => this.edit('delete')),
          ]),
    )
  }
  private tell(text: string) {
    clearTimeout(this.timer)
    this.message.textContent = text
    this.message.hidden = false
    this.timer = window.setTimeout(() => (this.message.hidden = true), 2600)
  }
  private help() {
    this.popup.replaceChildren(
      el('h2', {}, 'My builds'),
      el(
        'p',
        {},
        'Drag to turn your build. Pinch or scroll to zoom. Swipe the shelf or use the arrows to pick another build.',
      ),
      el(
        'p',
        {},
        `Save a starter, or ${words(
          'aim at a build on a jack and press P on your island',
          'build beside a jack on your island and tap Save build',
        )}. Bigger builds get bigger rooms.`,
      ),
      el('p', {}, 'Photo mode saves a clean PNG. Tap the picture to hide or bring back the controls.'),
      button('Got it', 'check', () => this.popup.close(), 'confirm'),
    )
    this.popup.showModal()
  }
  private edit(kind: 'rename' | 'copy' | 'delete') {
    const kit = this.kit,
      gone = kind === 'delete',
      make = kind === 'copy'
    const name = make ? freeName(kit.name, this.events.saved()) : kit.name
    const input = el('input', {
      value: name,
      type: 'text',
      maxLength: NAME,
      ariaLabel: 'Build name',
      autocomplete: 'off',
    })
    const error = el('p', { role: 'alert', className: 'storage-error' })
    const save = () => {
      const n = tidyName(input.value)
      if (
        !gone &&
        (!n || this.events.saved().some(k => (make || kit.id !== k.id) && k.name.toLowerCase() === n.toLowerCase()))
      ) {
        error.textContent = n ? 'This name is taken. Try another.' : 'Give this build a name.'
        input.focus()
        return
      }
      const result = gone ? this.events.forget(kit) : make ? this.events.duplicate(kit, n) : this.events.rename(kit, n)
      if (!result) {
        error.textContent = 'Couldn’t save the change. Check your browser storage.'
        return
      }
      this.popup.close()
      this.load(false, typeof result === 'object' ? result.id : gone ? undefined : kit.id)
      this.tell(gone ? 'Build deleted' : make ? 'Saved ' + n : 'Build renamed')
    }
    const confirm = gone ? 'Delete' : make ? 'Save copy' : 'Rename'
    this.popup.replaceChildren(
      el('h2', {}, gone ? 'Delete ' + kit.name + '?' : make ? 'Save a copy' : 'Rename build'),
      gone ? el('p', {}, 'This removes the saved copy. Anything already on your island stays there.') : input,
      error,
      el(
        'div',
        {},
        el('button', { onclick: () => this.popup.close() }, 'Cancel'),
        el('button', { className: gone ? 'remove' : 'confirm', onclick: save }, confirm),
      ),
    )
    input.onkeydown = e => {
      if (e.key === 'Enter' && !composing(e)) {
        e.preventDefault()
        save()
      }
    }
    this.popup.showModal()
    if (!gone) input.select()
  }
}

function freeName(name: string, kits: Kit[]) {
  const used = new Set(kits.map(k => k.name.toLowerCase()))
  let value = name
  for (let i = 2; used.has(value.toLowerCase()); i++) {
    const suffix = ' ' + i
    value = name.slice(0, NAME - suffix.length).trimEnd() + suffix
  }
  return value
}
