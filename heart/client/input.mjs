import { returnLift } from '../sim/return-lift.mjs'
import { clamp, wrap, len } from '../sim/parts.mjs'
import { still } from '../sim/player.mjs'
import { MouseLook, turnView } from './mouse-look.mjs'

export const $ = id => document.getElementById(id)
export const active = (id, on) => $(id).setAttribute('aria-pressed', String(on))
export const show = (id, on) => ($(id).hidden = !on)
export const text = (id, s) => {
  if ($(id).textContent !== s) $(id).textContent = s
}
export function label(id, s) {
  const node = $(id).firstChild
  if (node.nodeValue !== s) node.nodeValue = s
}

export function camera(room) {
  const wide = room === 'titan',
    eye = room === 'air' || room === 'tunnel'
  return {
    wide,
    pilot: !wide,
    eye,
    yaw: wide ? 2.18 : room === 'yard' ? 2.38 : 0,
    heading: 0,
    pitch: wide ? -0.288 : eye ? -0.085 : -0.32,
    zoom: 1,
  }
}
export class Input {
  keys = new Set()
  x = 0
  z = 0
  drag = null
  stick = null
  holds = new Set()
  constructor(app) {
    this.app = app
    if (!matchMedia('(pointer: coarse)').matches) this.look = new MouseLook(app, $('play'))
    addEventListener('keydown', e => {
      if (app.failed) return
      if (app.state?.passage) {
        if (!app.visiting && ['Space', 'Escape', 'Enter'].includes(e.code) && !e.repeat) {
          e.preventDefault()
          $('skipLift').click()
        }
        return
      }
      if (
        app.answering ||
        this.app.school?.active ||
        $('modal').open ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        e.target.matches('input,select,textarea')
      )
        return
      if (e.code === 'Escape' && app.preview) {
        app.cancel()
        return
      }
      if (app.preview || !app.ready || (app.link.info?.arrival && app.state?.t < returnLift.wide)) return
      if (this.look?.key(e)) {
        e.preventDefault()
        return
      }
      if (['Escape', 'KeyM'].includes(e.code) && !e.repeat && !$('chart').hidden) {
        e.preventDefault()
        if (this.look) this.look.map()
        else $('chart').click()
        return
      }
      if (app.link.info?.fork) {
        const match = /^(?:Digit|Numpad)(1|2)$/.exec(e.code)
        if (match) {
          e.preventDefault()
          if (!e.repeat) app.selectPath?.(Number(match[1]))
        } else if (e.code === 'KeyN' && !e.repeat && $('train') && !$('train').hidden) $('train').click()
        else if (e.code === 'KeyH' && !e.repeat) $('help').click()
        return
      }
      const id = {
        KeyJ: 'jack',
        KeyR: 'whistle',
        KeyV: 'eye',
        KeyB: 'wide',
        KeyH: 'help',
        KeyF: 'sendCompanion',
        KeyT: 'ride',
        KeyX: 'switch',
        KeyP: 'order',
        KeyN: 'train',
      }[e.code]
      if (id && $(id) && !$(id).hidden) {
        e.preventDefault()
        if (!e.repeat) $(id).click()
        return
      }
      if (
        [
          'KeyA',
          'KeyW',
          'KeyS',
          'KeyD',
          'ShiftLeft',
          'ShiftRight',
          'KeyC',
          'Space',
          'ArrowRight',
          'ArrowLeft',
          'ArrowUp',
          'ArrowDown',
        ].includes(e.code)
      ) {
        e.preventDefault()
        this.keys.add(e.code)
      }
    })
    addEventListener('keyup', e => this.keys.delete(e.code))
    addEventListener('blur', () => this.clear())
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.clear()
    })
    const stick = $('joystick')
    const steer = e => {
      if (this.stick !== e.pointerId) return
      const r = stick.getBoundingClientRect(),
        size = r.width * 0.34
      const x = (e.clientX - r.x - r.width / 2) / size,
        z = (e.clientY - r.y - r.height / 2) / size
      const k = Math.max(1, len(x, z))
      this.x = x / k
      this.z = z / k
      stick.firstElementChild.style.transform = 'translate(' + size * this.x + 'px,' + size * this.z + 'px)'
    }
    stick.onpointerdown = e => {
      e.preventDefault()
      if (this.stick !== null) return
      stick.setPointerCapture(e.pointerId)
      this.stick = e.pointerId
      steer(e)
    }
    stick.onpointermove = steer
    stick.onlostpointercapture =
      stick.onpointerup =
      stick.onpointercancel =
        e => {
          if (e.pointerId === this.stick) this.resetStick()
        }
    const jump = $('lift')
    jump.onpointerdown = e => {
      e.preventDefault()
      jump.setPointerCapture(e.pointerId)
      this.holds.add('lift')
    }
    jump.onpointercancel = jump.onpointerup = jump.onlostpointercapture = () => this.holds.delete('lift')
    for (const id of ['play', 'preview']) {
      const el = $(id)
      el.oncontextmenu = e => e.preventDefault()
      el.onpointerdown = e => {
        if (this.drag || !app.ready || ![0, 2].includes(e.button)) return
        const orbitOnly = e.button === 2 || (e.pointerType === 'mouse' && e.ctrlKey)
        if (orbitOnly) e.preventDefault()
        if (this.look?.locked) {
          if (!orbitOnly) this.look.aim()
          return
        }
        el.setPointerCapture(e.pointerId)
        this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0, orbitOnly }
      }
      el.onpointermove = e => {
        const d = this.drag
        if (d?.id !== e.pointerId) return
        const dx = e.clientX - d.x,
          dy = e.clientY - d.y
        d.moved += Math.hypot(dx, dy)
        d.x = e.clientX
        d.y = e.clientY
        if (d.moved < 4) return
        const c = app.preview || app.cam
        const rate = e.pointerType === 'touch' ? 0.008 : 0.0058
        turnView(c, dx, dy, rate, !!app.preview)
      }
      el.onpointerup = e => {
        if (this.drag?.id !== e.pointerId) return
        const tap = !this.drag.orbitOnly && this.drag.moved < 4 && !e.button
        this.drag = null
        if (!tap) return
        if (app.preview) app.editHit(e.clientX, e.clientY)
        else app.pointAt?.(e.clientX, e.clientY, e.pointerType === 'touch')
      }
      el.onpointercancel = el.onlostpointercapture = e => {
        if (this.drag?.id === e.pointerId) this.drag = null
      }
      el.onwheel = e => {
        e.preventDefault()
        if (!app.ready) return
        const c = app.preview || app.cam
        c.zoom = clamp(c.zoom * Math.exp(e.deltaY * 0.0014), 0.35, 2.6)
      }
    }
  }
  resetStick() {
    this.x = this.z = 0
    this.stick = null
    $('joystick').firstElementChild.style.transform = ''
  }
  clear() {
    this.resetStick()
    this.drag = null
    this.holds.clear()
    this.keys.clear()
  }
  read(delta) {
    this.look?.update()
    const c = this.app.cam
    if (!c) return still()
    const k = key => (this.keys.has(key) ? 1 : 0)
    if (this.app.preview || $('modal').open) return { ...still(), yaw: c.heading }
    c.yaw = wrap(c.yaw + delta * 2.4 * (k('ArrowLeft') - k('ArrowRight')))
    c.pitch = clamp(c.pitch + delta * 1.7 * (k('ArrowUp') - k('ArrowDown')), -1.25, c.eye ? 1.35 : 0.1)
    if (this.app.visiting && (c.pilot || c.wide)) return still()
    const x = k('KeyD') - k('KeyA') + this.x,
      z = k('KeyS') - k('KeyW') + this.z
    if (len(x, z) > 0.04 || c.eye) c.heading = c.yaw
    const fraction = k('ShiftLeft') || k('ShiftRight') ? 0.29 : 1
    const scale = fraction / Math.max(1, len(x, z))
    if (c.eye || this.app.me?.mounted != null || this.app.link.info.waking) return still()
    return {
      x: x * scale,
      z: z * scale,
      yaw: c.heading,
      face: !c.eye && (this.app.link.info.room === 'yard' || this.app.link.info.room === 'titan'),
      up: !!k('Space') || this.holds.has('lift'),
      down: !!k('KeyC'),
    }
  }
}
