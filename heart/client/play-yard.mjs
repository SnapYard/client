import { $, text, active, show } from './input.mjs'
import { icon } from './marks.mjs'
import { dialog } from './hud.mjs'
import { kit, done } from '../sim/trials.mjs'
export function playground(app, look, control) {
  const l = app.link
  const box = document.createElement('div')
  box.id = 'outside'
  box.innerHTML = '<button id="bed"></button><button id="shuffleBeds"></button><button id="leaveYard"></button>'
  $('assignment').append(box)
  box.hidden = true
  control('shuffleBeds', 'correct', '', '', 'Shuffle the planters')
  control('leaveYard', 'back', 'Back', '', 'Return to the course')
  function build(on) {
    if (!app.cam) return
    if (on) look('player')
    app.cam.beds = on
    document.body.classList.toggle('movingBeds', on)
    control('bed', on ? 'fit' : 'planter', on ? 'Done' : 'Planters')
    active('bed', on)
    app.view.reset()
    app.hud = 0
  }
  const back = () => {
    if (l.act('resume')) $('modal').close()
  }
  $('bed').onclick = () => build(!app.cam.beds)
  $('shuffleBeds').onclick = () => {
    if (l.act('shuffle')) app.toast('A new layout. Same Heart.', 1450)
  }
  $('leaveYard').onclick = back
  function help() {
    const button = document.createElement('button')
    button.disabled = l.id !== 0
    const k = l.info.garden.stage
    button.textContent =
      l.id === 0 ? 'Return to ' + (k === done ? 'The Living Island' : kit(k).title) : 'The host chooses when to return'
    button.onclick = back
    dialog(
      app,
      'Play Yard',
      'A ball, a waving keeper and you. Your companion decides who gets attention.',
      'Tap a thought to see how your companion used a lesson. Run again starts at the same spot. Watch follows the action.',
      'Choose Planters, then tap the grass to place one. Tap it again to lift it. Shuffle changes the layout for everyone.',
      'The yard uses your unlocked pieces. Your lessons from the gates carry over here. Your original body waits at your gate.',
      button,
    )
  }
  function entry() {
    const b = document.createElement('button')
    b.className = 'echoRoute'
    b.id = 'playYard'
    b.disabled = l.id !== 0
    b.innerHTML =
      icon('planter') +
      '<span><b>Play Yard</b><small>Try habits outside · Move the obstacles</small></span>' +
      icon('next')
    b.onclick = () => {
      if (l.act('yard')) $('modal').close()
    }
    return b
  }
  function configure(info, empty, change) {
    if (change) build(false)
    box.hidden = !info.garden
    document.body.classList.toggle('inGarden', !!info.garden)
    if (!info.garden) return
    $('chart').innerHTML = icon('planter')
    $('chart').setAttribute('aria-label', 'About the Play Yard')
    show('restart', false)
    show('ride', false)
    for (const id of ['leaveYard', 'shuffleBeds', 'bed']) show(id, l.id === 0)
    if (change) app.cam.pitch = -0.31
    text('missionTitle', 'Play Yard')
    text('missionGoal', 'Who gets your companion’s attention?')
  }
  function hud() {
    const empty = document.body.classList.contains('first')
    if ((app.cam.pilot || app.preview) && app.cam.beds) build(false)
    text(
      'missionGoal',
      app.cam.beds
        ? 'Tap grass to add or lift. ' + l.info.garden.beds.length + ' / 20'
        : empty
          ? 'Build a companion to explore the yard.'
          : 'You, the ball or the keeper?',
    )
    box.hidden = app.cam.eye
  }
  function run() {
    if (app.cam.beds) build(false)
    if (l.act('trial') && !app.cam.pilot) look('player')
  }
  return { entry, run, configure, hud, help, build }
}
