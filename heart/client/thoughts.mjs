import * as T from 'three'
import { $ } from './input.mjs'
import { icon } from './marks.mjs'
import { clamp } from '../sim/parts.mjs'

// Tiny souvenirs drawn in the colors of the actual gate props.
const art = {
  cart: '<path fill="#2aafa1" d="M6 17h21l2 6h11l4 10H6z"/><path fill="#ffba34" d="M10 8h6v8h-6zM21 8h5v8h-5zM30 13h8v10h-8z"/><path d="M2 24h12m-9 4h6" stroke="white"/><circle fill="#364352" cx="14" cy="35" r="5"/><circle fill="#364352" cx="36" cy="35" r="5"/>',
  ball: '<circle cx="24" cy="24" r="19" fill="#ffb421"/><path fill="#fff4b7" d="M18 5q22 18 5 37l-9-1q20-20-4-29z"/><path d="M6 26q20 5 33-12m-6 4 4 4"/>',
  key: '<g transform="rotate(33 24 24)"><path fill="#ffaf36" d="M20 19v24h13v-5h-6v-5h6v-6h-6v-8z"/><circle fill="#ffdd60" cx="23.5" cy="14" r="11"/><circle fill="#fffcde" cx="23.5" cy="14" r="4"/><path stroke="#fff8bc" d="M16 14q0-6 6-7"/></g>',
  switch:
    '<path fill="#0c6573" d="M4 27l20-9 20 9v9l-20 9-20-9z"/><path fill="#6ccfc1" d="M4 27l20-9 20 9-20 10z"/><path fill="#267ac4" d="M11 17h26v10c-5 6-21 6-26 0z"/><ellipse fill="#52dfff" cx="24" cy="17" rx="13" ry="6"/><path stroke="#fff" d="M17 17l5-2M40 8l3-3M9 8L6 5M24 6V2"/>',
  gear: '<path fill="#59c7c7" d="M20 4h8l1 5 4 2 5-3 4 6-3 5 1 3 5 2-2 7-6 1-2 3 1 6-7 3-4-5h-4l-4 4-7-4 2-6-2-3-6-1-1-7 5-2 1-4-3-5 7-5 5 4 2-1z"/><circle fill="#19637b" cx="24" cy="24" r="10"/><circle fill="#ffd465" cx="24" cy="24" r="5"/>',
  keeper:
    '<path fill="#19cbb9" d="M12 26C1 29 1 12 5 10l4 6 5-6c3 4 3 11-2 16m24-1c12 2 10-11 7-14l-5 6-4-6c-5 6-3 11 2 14Z"/><path fill="#ffb341" d="M11 24h26l4 13H7z"/><rect x="8" y="19" width="32" height="18" rx="7" fill="#26cdb6"/><path d="M10 33l-5 6m10-4-3 7m27-9 5 6m-11-4 3 7"/><path fill="#ffd751" d="M19 11l5-8 5 8-5 7z"/><circle fill="white" cx="16" cy="23" r="6"/><circle fill="white" cx="32" cy="23" r="6"/><path stroke-width="4" d="M17 23v1m14-1v1"/><path d="M21 31q3 3 6 0"/>',
  plank:
    '<g fill="#f8b251"><path d="M4 12l9 2-2 24-8-2zM17 15l9 2-2 24-9-2zM28 15l9-4 7 21-9 4z"/></g><path d="M8 31l1-12m11 16 1-13m16 5-3-9" stroke="#ffefad"/>',
  light:
    '<path fill="#ffd332" d="m24 3 7 13 14 3-10 11 2 14-13-7-13 7 2-14L3 19l15-3z"/><path d="m16 21 5-1 3-6" stroke="#fff"/>',
  wind: '<path stroke="#148e99" stroke-width="4.5" d="M5 32c3-4 18-3 23-5 16-4 12-19 3-16-5 1-6 6-2 7M9 25c5-4 12-1 12-9 0-7-11-7-9 1M12 39c6-6 21-2 28-10"/><path fill="#ffd358" d="M37 4l1 5 5 2-5 1-2 5-1-5-5-2 5-1z"/>',
  wing: '<path fill="#20b7ac" d="M4 35q4-17 16-19L43 6l-2 9-12 7 11-2-4 8-14 3 9 2-6 6-18 1z"/><path fill="#ffe379" d="M4 35l17-14-7 18-8 3z"/>',
  core: '<path fill="#196d80" d="M6 13l17-8 18 8v22l-18 8-17-8z"/><path fill="#ffa532" d="M6 13l17 8 18-8-18-8zM23 21v22l-17-8V13z"/><path fill="#fff3a3" d="M32 22l5 4-4 9-5-5z"/>',
  coil: '<rect x="11" y="5" width="26" height="38" rx="5" fill="#267886"/><path stroke="#ffcd37" stroke-width="5" d="M10 18l28-7M10 27l28-7M10 36l28-7"/><path fill="#fffbe7" d="M26 9l-11 18h7l-2 11 13-17h-8z"/>',
  eye: '<rect x="6" y="8" width="36" height="32" rx="9" fill="white"/><rect x="10" y="12" width="28" height="23" rx="7" fill="#104960"/><circle fill="#31cedc" cx="24" cy="23.5" r="8"/><circle stroke="none" fill="white" cx="27" cy="20" r="3"/>',
  home: '<path fill="#ff6475" d="M24 42L7 25C-6 11 15 0 24 13 33 0 54 11 41 25z"/><path stroke="#fff" d="M10 18q0-5 5-5"/>',
  stairs: '<path d="M4 39v-9h11v-9h10v-9h15v27z" fill="#62ccc3"/><path d="M5 23 21 7M12 7h9v9" stroke-width="4"/>',
  feet: '<g fill="#159792"><path d="M9 35c0-5 9-15 15-15s15 9 15 15c0 12-9 6-15 6s-15 6-15-6z"/><ellipse cx="7" cy="21" rx="4" ry="6"/><ellipse cx="17" cy="11" rx="5" ry="7"/><ellipse cx="31" cy="11" rx="5" ry="7"/><ellipse cx="41" cy="21" rx="4" ry="6"/></g>',
  jaw: '<path fill="#ffad33" d="M4 18 37 7l6 9L10 28l33 4-2 10-35-4z"/><circle fill="#139897" cx="10" cy="27" r="7"/>',
  splash:
    '<path d="M5 36q6-11 12-6C8 3 30 1 28 28q18-17 12 7z" fill="#46deef"/><path d="M8 41h31M5 16l6 6M35 16l5-6m-15-3V3"/>',
  spark: '<path fill="#ffd342" d="M19 4h11L18 29H7zM28 16h12L19 45l5-19h-8z"/>',
}
export const souvenir = code =>
  '<svg aria-hidden="true" class="souvenir" viewBox="0 0 48 48" stroke="#123444" stroke-width="2.2" fill="none" stroke-linejoin="round" stroke-linecap="round">' +
  (art[code] || art.home) +
  '</svg>'
export function thoughts(app, manner) {
  const bubble = document.createElement('button')
  bubble.id = 'thought'
  bubble.hidden = true
  bubble.innerHTML =
    '<i></i><i></i><span id="thoughtArt"></span><span id="words"><small></small><b></b></span>' + icon('next')
  $('game').append(bubble)
  const status = $('response')
  const badge = document.createElement('button')
  badge.id = 'recallIdea'
  badge.innerHTML = icon('heart')
  badge.hidden = true
  status.prepend(badge)
  const remember = $('words').firstElementChild,
    thought = $('words').lastElementChild
  const pt = new T.Vector3()
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  let key,
    last,
    epoch,
    side = 1,
    anchor,
    cache,
    rects = [],
    nextCheck = 0
  function inspect() {
    if (!app.me || app.preview || app.state.waking || app.school?.active) return
    const fact = app.me.mind.idea || last
    if (fact?.fix && app.me.mind.reason) {
      $('jack').click()
      return
    }
    if (fact?.site && manner.reflectHere(fact.site, fact)) return
    app.school.showHabits(fact?.mask ?? null)
  }
  bubble.onclick = badge.onclick = inspect
  function reset() {
    last = key = anchor = null
    badge.hidden = bubble.hidden = true
  }
  function frame(s) {
    const m = app.me
    if (!m) return
    if (epoch !== s.epoch) {
      reset()
      epoch = s.epoch
    }
    const fact = m.mind.idea
    if (last && last.rev != null && last.rev !== app.book.identity.personality.rev) reset()
    if ((last?.fix && !m.mind.reason) || app.preview) reset()
    const visible = fact && s.t <= fact.until && s.t >= fact.at - 0.05
    if (fact && fact.at !== last?.at) {
      last = fact
      badge.title = 'Recall “' + fact.line + '”'
      badge.setAttribute('aria-label', badge.title)
      badge.innerHTML = icon(fact.fix ? 'build' : 'heart')
    }
    badge.hidden =
      !last ||
      !!app.cam.eye ||
      s.cleared ||
      !!s.waking ||
      app.link.info.people.find(v => v.id === m.id)?.design.cells.length < 2
    if (
      !visible ||
      app.cam.beds ||
      app.cam.eye ||
      app.cam.wide ||
      s.cleared ||
      s.waking ||
      app.answering ||
      $('modal').open ||
      $('game').hidden ||
      !app.view.characters.get(m.id)?.group.visible
    ) {
      bubble.hidden = true
      anchor = null
      return
    }
    const camera = app.view.camera,
      model = app.view.characters.get(m.id)
    const W = app.view.w,
      H = app.view.h
    const { at, times } = app.view.pedestals.seen(m)
    pt.copy(at)
    pt.y += Math.max(0.19, (model.a.height - model.a.stance) * times) + 0.055
    app.view.world.deck.localToWorld(pt)
    pt.project(camera)
    if (pt.z < -1 || pt.z >= 1 || Math.abs(pt.x) > 1 || pt.y < -0.78 || pt.y > 0.95) {
      bubble.hidden = true
      anchor = null
      return
    }
    const tag = s.epoch + '/' + fact.at + '/' + fact.line
    const x = W * (1 + pt.x) * 0.5,
      y = H * (1 - pt.y) * 0.5
    if (key !== tag) {
      key = tag
      anchor = null
      $('thoughtArt').innerHTML = souvenir(fact.icon)
      thought.textContent = fact.line
      remember.textContent = fact.note || ''
      remember.hidden = !fact.note
      bubble.classList.toggle('recalled', fact.note === 'I remember')
      bubble.setAttribute(
        'aria-label',
        app.book.identity.name + ' thinks “' + fact.line + '” ' + (fact.fix ? 'Edit body' : 'See why'),
      )
      if (!reduce.matches)
        bubble.animate(
          [
            { opacity: 0, scale: '.83' },
            { opacity: 1, scale: '1.055', offset: 0.63 },
            { opacity: 1, scale: 1 },
          ],
          { duration: 250, easing: 'ease-out' },
        )
      side = x > W * 0.57 ? -1 : 1
    }
    const wasHidden = bubble.hidden
    bubble.hidden = false
    const now = performance.now()
    if (!cache || wasHidden || !anchor || cache.W !== W || cache.H !== H || now > nextCheck) {
      cache = { W, H, w: bubble.offsetWidth, h: bubble.offsetHeight }
      rects = ['assignment', 'outside', 'network', 'spanSignal', 'response', 'tools', 'ping', 'joystick', 'actions']
        .map(id => $(id))
        .concat(document.querySelector('header .tools'))
        .filter(el => el && el.offsetWidth)
        .map(el => el.getBoundingClientRect())
      nextCheck = now + 180
    }
    const { w, h } = cache
    // A friend at work, and what they move, stays in sight.
    const busy = (app.view.world.path.friendGate?.busy(s) ?? []).map(corners => {
      const on = corners.map(v => app.view.world.deck.localToWorld(v).project(camera))
      const [xs, ys] = [on.map(v => W * (1 + v.x) * 0.5), on.map(v => H * (1 - v.y) * 0.5)]
      return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) }
    })
    // Try both sides of the companion before covering a goal or a control.
    // Reuse the chosen side through a turn to keep text still while reading.
    let best = null,
      lowest = Infinity
    for (const sign of [side, -side])
      for (const lift of [0, 1, 2]) {
        const left = clamp(x + (sign > 0 ? -0.14 : -0.86) * w, 9, W - w - 9)
        const top = clamp(y - h - 28 - lift * 38, 10, H - h - 8)
        let score = lift * 26 + (side !== sign ? 19 : 0) + Math.abs(left + w * 0.5 - x) * 0.07
        if (top + h >= y - 6 && x > left - 5 && x < left + w + 5) score += 1200
        for (const box of [...rects, ...busy])
          if (left < box.right + 5 && left + w + 5 > box.left && top < box.bottom + 5 && top + h + 5 > box.top)
            score += 800
        if (score < lowest) {
          best = { left, top, sign }
          lowest = score
        }
      }
    if (lowest >= 790) {
      bubble.hidden = true
      return
    }
    side = best.sign
    const { left, top } = best
    const damp = anchor && !reduce.matches ? 1 - Math.exp(-0.021 * Math.max(1, now - anchor.now)) : 1
    const ax = anchor ? anchor.x + (left - anchor.x) * damp : left
    const ay = anchor ? anchor.y + (top - anchor.y) * damp : top
    anchor = { x: ax, y: ay, now }
    // Not a transform: the bubble grows in its place, and a transform would grow with it and slide.
    bubble.style.translate = Math.round(ax) + 'px ' + Math.round(ay) + 'px'
    const toe = clamp(x - ax, 13, w - 13)
    bubble.style.setProperty('--toe', toe + 'px')
    bubble.style.setProperty('--bend', side * 7 + 'px')
    bubble.style.opacity = reduce.matches ? '1' : String(clamp((fact.until - s.t) * 4, 0, 1))
  }
  return { frame, inspect, reset }
}
