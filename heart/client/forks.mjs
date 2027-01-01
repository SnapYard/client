import * as T from 'three'
import { $, text } from './input.mjs'
import { hall, archZ, laneX } from '../sim/lock-layout.mjs'
import { souvenir } from './thoughts.mjs'

const paths = [
  [
    'Sun Gate',
    'rush ahead',
    'Before the bell',
    '#ffbf49',
    '<circle cx="20" cy="20" r="8"/><path d="M20 3v4m0 26v4M3 20h4m26 0h4M8 8l3 3m18 18 3 3m0-24-3 3M11 29l-3 3"/>',
  ],
  [
    'Moon Gate',
    'wait',
    'After the bell',
    '#83ddff',
    '<path d="M31 27A14 14 0 0 1 15 6a14 14 0 1 0 16 21ZM29 6v9m-4.5-4.5h9"/>',
  ],
  [
    'Sleeping Owl',
    'stay quiet',
    '',
    '#d6b4ff',
    '<path d="M6 7l9 5h10l9-5v14c0 18-28 18-28 0zM10 19q3 4 7 0m6 0q3 4 7 0M18 25l2 2 2-2"/>',
  ],
  [
    'Keeper’s Call',
    'chirp back',
    '',
    '#67f4ce',
    '<path d="M16 14h8v13h-8zM14 11h12m-12 19h12M9 15q-4 5 0 11m22-11q4 5 0 11M4 11q-6 9 0 19m32-19q6 9 0 19"/>',
  ],
]

function prediction(name, behavior) {
  return (name.length <= 6 ? name + ' will ' : 'They’ll ') + behavior
}

// Recall where we have been, never which route worked or how Pip feels
// now. All solutions to a milestone qualify for the same art and words.
export function memoryPrompt(index, events = []) {
  const gears = events.some(e => ['gearWait', 'gearWeave', 'gearSwitch'].includes(e))
  const bridge = events.some(e => ['ran', 'bridgeBrake', 'partner', 'keeper'].includes(e))
  if (index === 0) {
    if (gears && bridge) return ['gear', 'How did I handle the gears and the bridge?']
    if (gears) return ['gear', 'Remember how I got past those spinning gears?']
    if (bridge) return ['plank', 'Remember how I crossed that wobbly bridge?']
    return ['home', 'What have I learned about timing?']
  }
  if (events.includes('duct') || events.includes('vent')) return ['spark', 'Remember how we found the spark?']
  if (bridge) return ['plank', 'Remember who we met at the bridge?']
  return ['home', 'What am I like around someone new?']
}

function line(q, elapsed, name) {
  if (q.phase === 'arrive') return 'Two more gates. Remember what you taught ' + name + '!'
  if (q.miss === 1)
    return q.index
      ? name + ' chirped back and woke the owl. The owl needs silence.'
      : name + ' waited. The Sun Gate needs a step before the bell.'
  if (q.miss === 2)
    return q.index
      ? name + ' stayed quiet. The keeper needed a reply.'
      : name + ' rushed ahead. The Moon Gate needs a step after the bell.'
  if (q.phase === 'out') {
    if (q.index) return q.side === 1 ? 'The owl needs silence.' : 'The keeper needs a reply.'
    return q.side === 1
      ? 'The Sun Gate opens for a step before the bell.'
      : 'The Moon Gate opens for a step after the bell.'
  }
  if (q.phase === 'read') {
    if (q.index) {
      if (elapsed < hall.hear) return 'The keeper calls…'
      return q.calls ? name + ' chirps back!' : name + ' stays quiet.'
    }
    if (elapsed < q.step) return elapsed < hall.strike ? name + ' watches the dial…' : 'The bell rings!'
    return q.step < hall.strike ? name + ' steps in early!' : name + ' steps after the bell.'
  }
  if (q.phase === 'pass') {
    if (q.index)
      return name + (q.calls ? ' chirped back. The keeper opens the gate!' : ' stayed quiet. The owl is still asleep!')
    return name + (q.side === 1 ? ' rushed ahead. The Sun Gate opens!' : ' waited. The Moon Gate opens!')
  }
  if (q.phase === 'home') return q.index ? 'Both locks are open.' : 'First lock open. One to go.'
  return ''
}

export function forks(app) {
  const section = document.createElement('section')
  section.id = 'forks'
  section.hidden = true
  section.setAttribute('aria-label', 'Choose a path')
  section.innerHTML = `<div id="keeperThought" aria-live="polite"><i></i><div><small></small><b></b></div></div>
    <output id="pathReport" aria-live="polite"></output>
    <div id="pathOptions" role="group" aria-labelledby="pathQuestion">
      <b id="pathQuestion"></b><button id="pathOne"></button><button id="pathTwo"></button>
    </div>`
  $('game').append(section)
  const report = $('pathReport'),
    bubble = $('keeperThought'),
    buttons = [$('pathOne'), $('pathTwo')]
  let stamp = '',
    pending = null,
    demonstrated = null
  function pick(side) {
    const q = app.state?.locks,
      l = app.link
    if (
      !q ||
      q.phase !== 'ready' ||
      q.id !== l.id ||
      pending === q.turn ||
      app.school?.active ||
      $('modal').open ||
      app.preview
    )
      return
    if (l.act('path', { side, turn: q.turn, epoch: app.state.epoch })) {
      pending = q.turn
      for (const b of buttons) b.disabled = true
    }
  }
  app.selectPath = pick
  buttons.forEach((b, i) => (b.onclick = () => pick(i + 1)))
  const aim = new T.Vector3()
  const ray = new T.Raycaster()
  function point(x, y) {
    const q = app.state?.locks
    if (!q || q.phase !== 'ready') return
    const bounds = app.view.canvas.getBoundingClientRect()
    ray.setFromCamera(
      { x: ((x - bounds.left) * 2) / bounds.width - 1, y: 1 - ((y - bounds.top) * 2) / bounds.height },
      app.view.camera,
    )
    const z = archZ(q.index)
    if (!ray.ray.intersectPlane(new T.Plane(new T.Vector3(0, 0, 1), -z + 1.13), aim)) return
    for (const side of [1, 2]) {
      if (Math.abs(aim.x - laneX(side)) < 4.66 && aim.y > hall.floor && aim.y < hall.floor + 7.63) return pick(side)
    }
  }
  function update(s) {
    const q = s.locks
    if (!q || s.waking) {
      stamp = ''
      demonstrated = pending = null
      section.hidden = true
      return
    }
    const info = app.link.info
    const leader = info.people.find(o => o.id === q.id)
    if (!leader) return
    const mine = q.id === app.link.id,
      name = leader.who.name
    const ready = q.phase === 'ready'
    // The two introductions at the second fork always play in the same
    // order. Don't queue future sounds when the player leaves early.
    if (ready && !q.miss && !app.school?.active && !$('modal').open && app.calls.on && app.calls.ctx) {
      if (demonstrated?.turn !== q.turn) demonstrated = { turn: q.turn, heard: new Set() }
      const clock = (s.t - q.at) % hall.cycle
      const signals = q.index
        ? [
            [hall.previewOwl, 'snooze'],
            [hall.previewCall, 'listen'],
          ]
        : [[hall.previewBell, 'chime']]
      for (const [at, signal] of signals) {
        if (demonstrated.heard.has(signal) || clock < at || clock > at + 0.48) continue
        if (app.calls.ctx.state === 'suspended') continue
        demonstrated.heard.add(signal)
        app.calls.chime('lock', signal, 0, signal === 'snooze' ? 0.79 : 0.61)
      }
    }
    const message = line(q, s.t - q.at, name)
    const key = [s.epoch, info.revision, q.id, q.index, q.turn, q.phase, q.miss, message, name, mine].join(':')
    if (stamp === key) return
    stamp = key
    // The invitation is identical for every personality, even on a close call.
    app.school?.hintAtFork(ready && mine && !q.miss ? q.turn : null)
    if (pending !== q.turn || !ready) pending = null
    section.hidden = false
    section.classList.toggle('missed', !!q.miss)
    section.classList.toggle('passed', q.phase === 'pass' || q.phase === 'home')
    const selected = q.side ? paths[q.index * 2 + q.side - 1] : null
    text('missionTitle', selected ? selected[0] : ready && mine ? 'Pick a gate' : 'The final gates')
    const subject = name.length <= 8 ? name : 'your friend'
    const prompt = name.length <= 8 ? 'What will ' + name + ' do?' : q.index ? 'Quiet or call?' : 'Rush or wait?'
    const progress = (q.index ? '2' : '1') + ' of 2 · '
    if (selected && (q.phase === 'out' || q.phase === 'read'))
      text('missionGoal', 'Guess · ' + prediction(name, selected[1]))
    else if (selected) text('missionGoal', progress + (q.miss ? 'Gate closed' : 'Gate open'))
    else text('missionGoal', progress + (mine ? prompt : subject + '’s builder chooses.'))
    bubble.hidden = !ready || !!q.miss
    report.hidden = !message
    if (message) report.textContent = message
    if (!bubble.hidden) {
      const [art, phrase] = memoryPrompt(q.index, info.stories?.[q.id]?.events)
      bubble.querySelector('i').innerHTML = souvenir(art)
      bubble.querySelector('small').textContent = name
      bubble.querySelector('b').textContent = phrase
    }
    $('pathOptions').hidden = !ready
    section.classList.toggle('watching', !mine)
    if (ready) {
      $('pathOptions').setAttribute('aria-describedby', q.miss ? 'pathReport' : 'keeperThought')
      const pet = name.length <= 12 ? name : mine ? 'Your companion' : 'Their companion'
      const decision = q.index ? ' decides whether to reply.' : ' decides when to step.'
      text('pathQuestion', pet + decision + (mine ? ' Which gate will open?' : ''))
      buttons.forEach((button, i) => {
        const [title, behavior, timing, color, shape] = paths[q.index * 2 + i]
        button.disabled = !mine || pending === q.turn
        button.style.setProperty('--tint', color)
        if (mine) button.setAttribute('aria-keyshortcuts', String(i + 1))
        else button.removeAttribute('aria-keyshortcuts')
        button.innerHTML = `<svg viewBox="0 0 40 40" aria-hidden="true">${shape}</svg>
        <span><b></b><small>${title}${timing ? '<span class="gateTiming">' + timing + '</span>' : ''}</small></span><kbd aria-hidden="true">${i + 1}</kbd>`
        button.querySelector('b').textContent = prediction(name, behavior)
        button.setAttribute('aria-label', [prediction(name, behavior), title, timing].filter(Boolean).join('. '))
      })
    }
  }
  return { point, update }
}
