import { clamp, wrap } from '../sim/parts.mjs'

export function turnView(camera, dx, dy, rate, bench = false) {
  camera.yaw = wrap(camera.yaw - dx * rate)
  camera.pitch = clamp(camera.pitch - dy * rate, -1.25, bench || camera.eye ? 1.35 : 0.1)
}

// The pier and the court run in different documents. A browser may release
// the pointer at the gate and require a fresh gesture inside the court.
export class MouseLook {
  active = false
  entered = false
  manual = false
  pending = false
  owned = false
  last = null
  constructor(app, canvas) {
    this.app = app
    this.canvas = canvas
    const hud = document.getElementById('game')
    const dot = (this.dot = document.createElement('i'))
    dot.id = 'aimPoint'
    dot.setAttribute('aria-hidden', 'true')
    const tip = (this.tip = document.createElement('div'))
    tip.id = 'mouseTip'
    dot.hidden = tip.hidden = true
    hud.append(dot, tip)
    document.addEventListener('pointerlockchange', () => {
      this.pending = false
      this.exiting = false
      const was = this.owned
      this.owned = this.locked
      this.last = null
      if (this.owned && (!this.active || !this.canLook())) return this.release()
      this.dot.hidden = !this.owned
      // Physical Esc can unlock the pointer without sending a key event.
      if (was && !this.owned && this.active) {
        this.release()
        if (document.hasFocus() && this.canLook()) this.map()
      }
    })
    document.addEventListener('pointerlockerror', () => {
      this.pending = false
    })
    canvas.addEventListener('mousemove', e => {
      if (!this.active || !this.canLook()) return
      let dx = e.movementX,
        dy = e.movementY
      if (!this.locked) {
        // Embedded browsers may decline capture. Use absolute deltas for
        // normal hovering, leaving real drags to the shared touch handler.
        const last = this.last
        this.last = { x: e.clientX, y: e.clientY }
        if (!last || e.buttons || this.app.input.drag) return
        dx = e.clientX - last.x
        dy = e.clientY - last.y
      }
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 400) turnView(app.cam, dx, dy, 0.0022)
    })
    canvas.addEventListener('mouseleave', () => {
      this.last = null
    })
    addEventListener('blur', () => this.release())
  }
  get locked() {
    return document.pointerLockElement === this.canvas
  }
  canLook() {
    const a = this.app,
      info = a.link.info
    return (
      a.ready &&
      !a.failed &&
      !a.preview &&
      !a.input.drag &&
      !a.school?.active &&
      !a.answering &&
      !a.reading &&
      !a.state?.passage &&
      !a.state?.locks &&
      !info?.fork &&
      !info?.waking &&
      !a.cam?.beds &&
      !document.body.classList.contains('hush') &&
      !document.getElementById('modal').open &&
      !document.hidden
    )
  }
  update() {
    if (this.active && this.app.input.drag) return
    if (!this.canLook()) {
      if (this.active) this.release()
      this.tip.hidden = true
      return
    }
    // Offer the cursor on the first frame of a recovery or crossing.
    // Walking again or pressing Tab always gives the camera back.
    const panel =
      document.getElementById('recovery')?.hidden === false ? 'repair' : this.app.link.info?.cleared ? 'next' : ''
    if (panel && panel !== this.panel && this.active) this.release()
    this.panel = panel
    if (!this.entered && this.app.ashore && document.hasFocus() && !panel) {
      this.entered = true
      this.start()
    }
    if (this.entered && this.tip.hidden) this.hint()
  }
  hint() {
    this.tip.textContent = this.active ? 'Tab  ·  Show cursor' : 'Tab  ·  Mouse look'
    if (!this.app.visiting) this.tip.textContent += '     Esc  ·  Map'
    this.tip.hidden = false
  }
  start() {
    if (!this.canLook()) return
    this.entered = true
    this.active = true
    this.last = null
    this.hint()
    if (this.locked || this.pending || !this.canvas.requestPointerLock) return
    this.pending = true
    try {
      const request = this.canvas.requestPointerLock()
      request?.catch(() => {
        this.pending = false
      })
    } catch {
      this.pending = false
    }
  }
  release() {
    this.active = false
    this.last = null
    this.dot.hidden = true
    this.tip.hidden = true
    if (this.locked && !this.exiting) {
      this.exiting = true
      document.exitPointerLock()
    }
  }
  map() {
    const chart = document.getElementById('chart')
    if (!chart || chart.hidden) return
    this.release()
    this.app.input.clear()
    chart.click()
  }
  key(e) {
    if (e.repeat || !this.canLook()) return false
    if (e.code === 'Tab') {
      this.entered = true
      this.manual = this.active
      if (this.active) this.release()
      else this.start()
      this.hint()
      return true
    }
    if (!this.manual && !this.app.visiting && /^(KeyW|KeyA|KeyS|KeyD)$/.test(e.code) && !this.locked) this.start()
    return false
  }
  aim() {
    if (!this.locked || !this.canLook()) return
    const x = innerWidth / 2,
      y = innerHeight / 2
    // A raised objective icon uses the same interaction as a tap.
    const pin = document.getElementById('ping')
    if (pin && !pin.hidden && !pin.disabled) {
      const rect = pin.getBoundingClientRect()
      if (x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) return pin.click()
    }
    this.app.pointAt?.(x, y, false)
  }
}
