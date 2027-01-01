import { $, show, text, active } from './input.mjs'
import { dialog } from './hud.mjs'
import { icon } from './marks.mjs'
import { kit, done } from '../sim/trials.mjs'
import { stations } from '../sim/pier.mjs'

export function pairedWalk(app, control, look) {
  const l = app.link
  const add = (id, parent) => {
    const b = document.createElement('button')
    b.id = id
    b.hidden = true
    $(parent).append(b)
    return b
  }
  const side = add('tryWalk', 'crossing')
  const back = add('backToGate', 'tools')
  const why = add('whatChanged', 'crossing')
  why.innerHTML = icon('brain') + 'See what I learned'
  why.onclick = () => {
    const pace = app.me.lane.pace
    app.school.showHabits(pace, { site: 'pair' })
  }
  const lights = document.createElement('div')
  lights.id = 'laneLamps'
  lights.hidden = true
  lights.innerHTML = '<span></span><span></span><span></span>'
  $('mission').append(lights)
  function go(type) {
    if (l.act(type)) $('modal').close()
  }
  function quit() {
    if (l.id === 0) go('resume')
  }
  side.innerHTML = icon('walk') + '<span>Try Echo Walk</span><small>Optional</small>'
  side.onclick = () => go('echo')
  back.onclick = quit
  control('backToGate', 'undo', 'Return', '', 'Return to the course')
  const entry = () => {
    const b = document.createElement('button')
    b.className = 'echoRoute'
    b.disabled = l.id !== 0
    b.innerHTML =
      icon('walk') +
      '<span><b>Echo Walk</b><small>Step together on three pairs of pads.</small></span><em>' +
      (app.book.identity.inStep ? 'Gold rim' : 'Optional') +
      '</em>'
    b.onclick = () => go('echo')
    return b
  }
  function help() {
    const ret = l.info.echoWalk.stage
    const next = ret === done ? 'The Living Island' : kit(ret).title
    const b = document.createElement('button')
    b.textContent = l.id === 0 ? 'Return to ' + next : 'The host chooses when to return'
    b.disabled = l.id !== 0
    b.onclick = quit
    dialog(
      app,
      'Echo Walk',
      'Step onto gold. Your scout sees you move and chooses what to do on the blue path. You can walk there yourself or tap a gold pad.',
      'When your scout asks, show it how to match your steps or tell it to run ahead. Stop together to charge each pair. Watch out for the wheel on the last one.',
      'Light all three to earn a gold rim for your Heart. Your lessons travel back with you, even if you leave early.',
      b,
    )
  }
  function guide() {
    if (app.me?.mind?.reason || l.info.people.find(o => o.id === l.id)?.design.cells.length === 1)
      return $('jack').click()
    if (app.me?.lane?.lit === stations.length) {
      l.act('restart')
      return look('player')
    }
    l.act('guide')
  }
  function configure(info, empty) {
    lastKey = ''
    const here = !!info.echoWalk
    document.body.classList.toggle('pier', here)
    for (const b of ['sendCompanion', 'whistle']) $(b).disabled = false
    show('tryWalk', info.cleared && info.stage === 0 && !here && l.id === 0)
    show('backToGate', here && l.id === 0)
    why.hidden = true
    lights.hidden = !here
    if (!here) {
      $('enter').classList.remove('pairExit')
      $('chart').setAttribute('aria-label', 'Gate map')
      control('whistle', 'whistle', 'Whistle', 'R')
      control('restart', 'reset', '', '', 'Return to the jack')
      return
    }
    for (const id of ['roam', 'order', 'ping', 'crossing']) show(id, false)
    control('whistle', 'whistle', 'Recall', 'R', 'Restart this pair')
    control('restart', 'reset', '', '', 'Restart Echo Walk')
    control('sendCompanion', 'walk', 'Walk to gold', 'F')
    text('missionTitle', 'Echo Walk')
    text('missionGoal', empty ? 'Build a scout with an Eye and Mini legs.' : 'Walk to gold. Stop together.')
    $('chart').innerHTML = icon('map') + '<span>0 / 3</span>'
    $('chart').setAttribute('aria-label', 'Echo Walk and return to the course')
    $('enter').disabled = l.id !== 0
  }
  let lastKey
  function hud(s) {
    const m = app.me,
      r = m.lane
    if (!r) return
    const b = m.mind,
      name = app.book.identity.name
    const finished = r.lit === stations.length
    const empty = l.info.people.find(o => o.id === l.id)?.design.cells.length === 1
    $('chart').lastElementChild.textContent = r.lit + ' / 3'
    for (const [i, lamp] of [...lights.children].entries()) {
      lamp.classList.toggle('earned', r.lit > i)
      lamp.classList.toggle('now', r.lit === i)
      lamp.style.setProperty('--lit', Math.round(r.charge * 100) + '%')
    }
    text(
      'missionGoal',
      finished
        ? 'Three pairs in sync.'
        : empty
          ? 'Build a scout with an Eye and Mini legs.'
          : b.reason
            ? 'Check your scout on the jack.'
            : r.charge
              ? 'Stay still together.'
              : r.owner
                ? 'Hold gold while ' + name + ' catches up.'
                : r.lit === 2
                  ? 'Walk to gold. Watch the wheel.'
                  : 'Walk to gold. Stop together.',
    )
    const inEye = app.cam.eye
    const key = [s.epoch, r.lit, app.cam.pilot, inEye, !!b.reason, r.auto, r.owner].join('-')
    if (key !== lastKey) {
      lastKey = key
      document.body.classList.toggle('inEye', inEye)
      document.body.classList.remove('busy', 'riding')
      active('eye', inEye)
      active('switch', app.cam.pilot && !inEye)
      control('switch', 'camera', app.cam.pilot ? 'Back' : 'Watch', 'X')
      const label = finished ? 'Walk again' : r.owner ? 'On gold' : r.auto ? 'Walking…' : 'Walk to gold'
      control('sendCompanion', finished ? 'reset' : 'walk', label, r.owner || r.auto ? '' : 'F')
    }
    show('sendCompanion', !empty && !b.reason)
    $('sendCompanion').disabled = !finished && (r.owner || r.auto)
    active('sendCompanion', !finished && r.auto)
    const reward = finished && r.age > 0.86
    show('backToGate', l.id === 0 && !reward)
    show('whistle', !empty && !finished)
    show('crossing', reward)
    why.hidden = !reward || r.pace == null
    if (reward) {
      const box = $('crossing')
      box.querySelector('b').textContent = 'In step with ' + name
      box.querySelector('span').textContent = 'Your Heart earned a gold rim.'
      if (!$('enter').classList.contains('pairExit')) {
        control('enter', 'next', l.id === 0 ? 'Back to the course' : 'Waiting for host')
        $('enter').classList.add('pairExit')
      }
      $('enter').disabled = l.id !== 0
    }
    show('response', !empty && !finished)
    text('feeling', name + (b.reason ? ' needs help' : ' · ' + b.phase))
    text('reason', b.reason || '')
    $('response').classList.toggle('problem', !!b.reason)
  }
  return {
    entry,
    configure,
    guide,
    help,
    hud,
    quit,
    recall() {
      if (l.act('recall')) look('player')
    },
  }
}
