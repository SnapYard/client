import { $ } from './input.mjs'
import { hasBackup, swapRun } from './progress.mjs'
import { dialog } from './hud.mjs'
import { icon } from './marks.mjs'
import { done, trays, gateLabel, materials } from '../sim/trials.mjs'

const html = s => {
  const el = document.createElement('div')
  el.innerHTML = s
  return el.firstChild
}

const pins = [
  [300, 309],
  [425, 292],
  [397, 210],
  [238, 167],
  [353, 375],
]
const traces = [
  'M148 316 H300',
  'M300 309 H380 L425 292',
  'M425 292 L495 286 V219 L397 210',
  'M397 210 Q336 146 238 167',
  'M238 167 L197 184 V375 H353',
]
const inset = [
  'Find the key through the drain',
  'Lift the core up the stairs',
  'Ride the lift up 23 m',
  'Cross the high bridge',
  'Take the lift down 51 m',
]
function cutaway(app, path, look) {
  const l = app.link,
    { stage, progress } = l.info
  const shell = html(
    '<div class="fieldAtlas"><section class="isleSketch"><div class="sketchTop"></div><div class="sketchFrame"></div><div class="whereAmI"></div></section><section class="roomList"></section></div>',
  )
  const frame = shell.querySelector('.sketchFrame')
  const list = shell.querySelector('.roomList')
  const head = shell.querySelector('.sketchTop')
  const title = html('<div class="routeLead">' + icon('map') + '<strong>The Lost Heart</strong></div>')
  head.append(title)
  const caption = shell.querySelector('.whereAmI')
  const chart = html(
    '<div class="routeArt"><img src="' +
      new URL('../art/atlas.webp', import.meta.url).href +
      '" alt="From the pier, two courtyards lead to a lift. The route crosses Sky Canyon, then descends by a second lift to a sealed vault."/><svg viewBox="0 0 690 493" aria-hidden="true" class="trail">' +
      traces.map((d, i) => '<path d="' + d + '" class="' + (i <= progress ? 'lit' : 'sealed') + '"/>').join('') +
      '</svg></div>',
  )
  frame.append(chart)
  const rows = [...path.querySelectorAll('[data-station]')]
  for (const [i, [x, y]] of pins.entries()) {
    const row = rows[i],
      tag = gateLabel(trays[i])
    const pin = html('<button type="button" tabindex="-1" aria-hidden="true" class="siteMark">' + tag + '</button>')
    pin.style.left = (x / 690) * 100 + '%'
    pin.style.top = (y / 493) * 100 + '%'
    pin.classList.toggle('solved', i < progress)
    pin.classList.toggle('chosen', stage === i)
    pin.disabled = row.disabled
    pin.title = row.querySelector('b').textContent
    pin.onclick = () => row.click()
    for (const node of [pin, row]) {
      const set = on => {
        pin.classList.toggle('examined', on)
        row.classList.toggle('examined', on)
      }
      node.onpointerenter = () => set(true)
      node.onpointerleave = () => set(false)
      node.onfocus = () => set(true)
      node.onblur = () => set(false)
    }
    chart.append(pin)
  }
  if (progress === done) {
    const flip = html('<button class="mapTurn"></button>')
    head.append(flip)
    const image = html(
      '<img class="mapSea" src="' +
        new URL('../art/whole.webp', import.meta.url).href +
        '" alt="The island is awake, walking on four huge legs."/>',
    )
    frame.append(image)
    const showSea = on => {
      image.hidden = !on
      chart.hidden = on
      flip.textContent = on ? 'See inside' : 'See outside'
      flip.onclick = () => showSea(!on)
    }
    showSea(stage === done)
  }
  caption.innerHTML =
    icon(stage === done ? 'heart' : 'aim') +
    '<span><strong>' +
    (stage === done ? 'Neck Lookout' : trays[stage].zone) +
    '</strong>' +
    (stage === done ? 'The island is awake' : inset[stage]) +
    '</span>'
  if (stage === done) {
    const observe = html(
      '<button id="oceanCam">' +
        icon('camera') +
        '<span>' +
        (app.cam.bySea ? 'Island view' : 'View from the sea') +
        '</span></button>',
    )
    observe.onclick = () => {
      $('modal').close()
      look(app.cam.bySea ? 'wide' : 'water')
    }
    caption.append(observe)
  }
  list.append(
    html(
      '<div class="routeTitle"><strong>' +
        (l.id === 0 ? 'Visit a gate' : 'Your host chooses the gate') +
        '</strong></div>',
    ),
  )
  list.append(path)
  return shell
}
export function atlas(app, { pier, yard, own, look }) {
  const l = app.link
  const aux = html('<div class="atlasPlay"></div>')
  const foot = html('<div class="atlasFooter"></div>')
  const iconFor = ['key', 'build', 'cliff', 'flight', 'heart']
  const path = document.createElement('div')
  path.id = 'routeMap'
  const info = l.info
  if (app.ashore && l.id === 0) {
    const quay = html(
      '<button id="toQuay">' +
        icon('back') +
        '<span><b>Back to the pier</b><small>' +
        (info.progress === done ? 'Bring your companion home' : 'Your progress is saved') +
        '</small></span></button>',
    )
    const leave = () => parent.postMessage('back-to-water', location.origin)
    quay.onclick = () => {
      if (!l.info.visitors?.length) return leave()
      const go = html('<button>Bring everyone back</button>'),
        stay = html('<button>Stay together</button>')
      go.onclick = leave
      stay.onclick = () => $('modal').close()
      dialog(
        app,
        'Back to the pier?',
        'Everyone returns to Green Isle together. Your progress and this party stay with you.',
        go,
        stay,
      )
    }
    foot.append(quay)
  }
  if (app.visiting) {
    const back = html(
      '<button id="leaveVisit">' +
        icon('back') +
        '<span><b>Leave visit</b><small>Return to your own game</small></span></button>',
    )
    back.onclick = () => parent.postMessage('leave-visit', location.origin)
    foot.append(back)
  }
  for (const [i, k] of trays.entries()) {
    const locked = i > info.progress
    const b = document.createElement('button')
    b.dataset.station = String(i)
    b.disabled = locked || l.id !== 0
    b.className = locked ? 'locked' : i === info.stage ? 'here' : ''
    b.innerHTML =
      icon(locked ? 'lock' : i < info.progress ? 'fit' : iconFor[i]) +
      '<span><b>' +
      gateLabel(k) +
      ' · ' +
      (locked && i === 4 ? 'Sealed vault' : k.title) +
      '</b><small>' +
      k.budget +
      ' pieces  ·  ' +
      (locked ? 'Locked' : k.add.map(t => materials[t].label).join(' + ')) +
      '</small></span>' +
      (i === info.stage && info.stage !== done ? '<em>Here</em>' : '')
    b.onclick = () => {
      if (i === info.stage && !info.cleared) {
        $('modal').close()
        return
      }
      if (l.act('visit', { stage: i })) $('modal').close()
    }
    path.append(b)
    if (!app.visiting && i === 0 && info.progress >= 1) aux.append(pier.entry())
  }
  if (!app.visiting && (info.progress >= 1 || own(app).design.cells.length > 1)) aux.append(yard.entry())
  if (!app.visiting && info.progress === done) {
    const b = html('<button>' + icon('heart') + ' Return to the island</button>')
    b.disabled = l.id !== 0
    b.onclick = () => {
      if (l.act('visit', { stage: done })) $('modal').close()
    }
    const replay = html('<button id="playForks">' + icon('heart') + ' Replay the last two paths</button>')
    replay.disabled = l.id !== 0
    replay.onclick = () => {
      if (l.act('visit', { stage: 4, hall: true })) $('modal').close()
    }
    b.id = 'deckReturn'
    aux.append(replay, b)
  }
  const runActions = []
  if (l.id === 0 && !app.book.joining && !info.visitors?.length && app.storage) {
    const row = html('<div id="runActions"></div>')
    for (const restore of hasBackup(app.storage) ? [false, true] : [false]) {
      const button = html(
        '<button>' + icon(restore ? 'undo' : 'reset') + (restore ? 'Restore previous run' : 'Start over') + '</button>',
      )
      button.onclick = () => {
        const ok = html('<button id="changeRun">' + (restore ? 'Restore run' : 'Start fresh') + '</button>')
        const cancel = html('<button>Cancel</button>')
        cancel.onclick = () => $('modal').close()
        ok.onclick = () => {
          if (l.info.visitors?.length) return dialog(app, 'Someone joined', 'Return to a solo game to switch runs.')
          const err = swapRun(app.storage, app.book, restore)
          if (err) return dialog(app, 'Your run is safe', err)
          location.reload()
        }
        dialog(
          app,
          restore ? 'Restore your previous run?' : 'Start from the beginning?',
          restore
            ? 'Restore your last backup, including bodies and lessons. This run will become the backup.'
            : 'Begin at the Drain Gate with a new Heart, empty shelves and no lessons. You can restore this run from the map. This replaces any older backup.',
          ok,
          cancel,
        )
      }
      row.append(button)
    }
    runActions.push(row)
  }

  if (!app.ashore && l.id === 0) foot.append(html('<a class="labReturn" href="./">Physics lab</a>'))
  foot.append(...runActions)
  const map = cutaway(app, path, look)
  if (aux.children.length) map.querySelector('.roomList').append(aux)
  dialog(app, 'The Lost Heart', map, foot)
}
