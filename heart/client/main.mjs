import { receiveHull } from './mooring.mjs'
import { received, warm } from './scenery.mjs'
import { loadFigure } from './doll.mjs'
import { View } from './view.mjs'
import { Link } from './link.mjs'
import { still } from '../sim/walker.mjs'
import { Input, $, text, show, camera } from './input.mjs'
import { wire, stop } from './hud.mjs'
import { Soundscape } from './acoustics.mjs'
import { Calls } from './voice.mjs'
import { returnLift } from '../sim/return-lift.mjs'
import { archive, storeArchive, syncArchive, remember } from './archive.mjs'
import { touchesRun } from './progress.mjs'

const app = {
  ready: false,
  last: 0,
  times: [],
  fps: 0,
  p95: 0,
  hud: 0,
  view: null,
  link: null,
  cam: null,
}
function fail(ex) {
  if (app.failed) return
  console.error(ex)
  stop(app, 'scene')
}
// Keep the last completed frame until the next scene and its mechanisms are ready.
// Local time stands still during a cold read, including both of the lift rides.
const names = {
  portico: 'The Sun Court',
  up: 'The east lift',
  canyon: 'Sky Canyon',
  down: 'The west lift',
  vault: 'The Silent Vault',
  crown: 'The lookout',
  harbor: 'The landing',
  orchard: 'The Play Yard',
  cloister: 'Echo Walk',
}
function arrive(config) {
  const world = app.view.world
  const assets = [
    world.path?.art,
    world.cable?.art,
    world.shaft?.art,
    world.land?.art,
    world.habitat?.art,
    world.guardian?.art,
    world.scutes?.art,
  ].filter(Boolean)
  app.reading = null
  if (!assets.length) return
  const ticket = (app.reading = { assets, started: performance.now() })
  const destination = assets[0].name
  text('loadingStep', names[destination] || 'The Lost Heart')
  $('carriage').style.setProperty('--done', 0.04)
  Promise.all(assets.map(a => a.complete))
    .then(() => {
      if (ticket !== app.reading) return
      app.reading = null
      app.last = performance.now()
      const next = {
        1: ['up', 'canyon'],
        3: ['down', 'vault'],
        4: ['crown', 'guardian', 'well', 'tideback'],
      }[config.stage]
      if (config.expedition && config.room === 'complex' && !config.garden && !config.echoWalk)
        next?.forEach((key, i) =>
          setTimeout(
            () => {
              if (app.epoch === config.epoch) warm(key)
            },
            1550 + i * 1750,
          ),
        )
    })
    .catch(e => {
      if (ticket === app.reading) fail(e)
    })
}
function info(config) {
  if (app.failed) return
  const mine = config.people.find(p => p.id === (app.visiting ? 0 : app.link.id))
  if (!mine) return
  const changed = config.epoch !== app.epoch
  if (changed) {
    if (app.preview) app.closeJack()
    const continueOnFoot = config.walkIn && app.cam && !app.cam.pilot
    if (!continueOnFoot) app.cam = camera(config.room)
    if (!continueOnFoot && config.expedition && config.room === 'complex')
      Object.assign(app.cam, { eye: false, pilot: false, yaw: 0, pitch: config.stage === 0 ? -0.078 : -0.17 })
    if (!continueOnFoot) app.input.clear()
    app.epoch = config.epoch
    app.hud = 0
    app.me = null
    show('toast', false)
  }
  // The shared Heart belongs to the owner. The walking camera belongs to
  // the local builder, including after a visitor gets a new slot.
  app.view.load(config, app.link.id)
  if (changed) arrive(config)
  if (config.expedition) {
    if (!app.visiting) remember(app, config, mine, app.link.sim?.lastWin)
    if (app.failed) return
    app.quest?.info(config, changed)
    app.school?.info(config, changed, mine)
    app.bench?.sync(config)
  }
}
function event(e) {
  if (!app.view?.characters) return
  const own = e.id === (app.visiting ? 0 : app.link.id)
  app.quest?.event(e, own)
  app.audio?.event(e, own)
  if (['bolt', 'keeper', 'winch', 'lit', 'crumble', 'slip', 'splash', 'meadow', 'updraft'].includes(e.type))
    app.calls.chime(
      e.type,
      e.detail,
      0,
      (own ? 1 : 0.28) *
        (app.audio?.cache?.has('companions') && ['winch', 'crumble', 'splash', 'bolt', 'slip'].includes(e.type)
          ? 0.25
          : 1),
    )
  if (e.type === 'lock') {
    const model = app.view.characters.get(e.id)
    if (e.detail === 'reply') {
      if (model) app.calls.play(model.info.who, model.a.mass, 0, 0.84)
    } else app.calls.chime('lock', e.detail)
  }
  if (e.type === 'keeper') {
    const model = app.view.characters.get(e.id)
    if (model) app.calls.play(model.info.who, model.a.mass, 0, own ? 0.65 : 0.15)
  }
  if (e.type === 'praise' && own) app.calls.chime('praise')
  if (e.type === 'unlock') app.calls.chime('unlock', e.detail, 0.18)
  if (e.type === 'pair') {
    app.calls.chime('pair', e.detail, 0, own ? 1 : 0.23)
    if (e.detail === 3) {
      const model = app.view.characters.get(e.id)
      if (model) app.calls.play(model.info.who, model.a.mass, 0.47, own ? 1 : 0.21)
    }
  }
  if (
    e.type === 'woke' ||
    e.type === 'voice' ||
    e.type === 'praise' ||
    e.type === 'called' ||
    e.type === 'grab' ||
    e.type === 'delivered' ||
    e.type === 'gate' ||
    e.type === 'unlock' ||
    e.type === 'spark'
  ) {
    // The body revision arrives just after the wake notification.
    setTimeout(
      () => {
        const model = app.view.characters.get(e.id)
        if (model) app.calls.play(model.info.who, model.a.mass, 0, own ? 1 : 0.22)
      },
      e.type === 'woke' ? 170 : e.type === 'called' ? 108 : 1,
    )
  }
  if (e.type === 'rise') {
    const group = [...app.view.characters.values()].filter(m => !m.info.echo).sort((a, b) => a.info.id - b.info.id)
    const listener = 0
    group.forEach((m, i) => app.calls.play(m.info.who, m.a.mass, i * 0.16, m.info.id === listener ? 0.9 : 0.25))
    const local = app.view.characters.get(listener)
    if (local) app.calls.play(local.info.who, local.a.mass, returnLift.echo, 1, true)
    app.calls.chime('rumble', 0, returnLift.echo + 0.47)
  }
}
// Green Isle already has a worker clock for a host in another tab. Keep
// accepting visitors' movements without drawing or continuing a held key.
function unseen(delta) {
  if (app.failed || app.reading || !app.link.sim?.connected || !document.hidden) return
  app.last = performance.now()
  try {
    app.link.tick(delta, { ...still(), yaw: app.cam?.heading ?? 0 })
  } catch (error) {
    fail(error)
  }
}
function frame(now) {
  if (app.failed) return
  if (document.hidden && app.link.sim?.connected) {
    requestAnimationFrame(frame)
    return
  }
  const delta = app.last ? Math.max(0.00001, (now - app.last) / 1000) : 0.0167
  app.last = now
  try {
    const loading = app.reading
    if (loading) {
      const { assets, started } = loading
      if (!app.ready || now - started > 160) {
        show('loading', true)
        const done = assets.reduce((n, a) => n + received(a.name), 0) / assets.length
        $('carriage').style.setProperty('--done', 0.04 + 0.96 * done)
      }
    }
    const s = !loading && app.link.tick(delta, app.input.read(delta))
    if (app.failed) return
    if (s && !app.reading) {
      const m = (app.visiting ? s.visitors : s.players)?.find(p => p.id === app.link.id)
      if (m) {
        app.me = m
        app.state = s
        app.lift?.(s)
        app.audio?.update(app, s)
        // Use the shared time, not a browser timeout, across the room swap.
        if (app.link.info.arrival && app.ascentSound !== s.epoch && s.t < 0.52) {
          app.ascentSound = s.epoch
          app.calls.chime('hoist')
        }
        if (app.link.info.arrival && s.t >= 3.92 && s.t < 4.47 && app.spraySound !== s.epoch) {
          app.spraySound = s.epoch
          app.calls.chime('spray')
        }
        if (!$('loading').hidden) show('loading', false)
        if (!app.ready) {
          show('game', true)
          app.ready = true
          if (app.ashore) parent.postMessage('at-sun-court', location.origin)
        }
        if ((m.mind?.prompt || m.mind?.consider || m.mind?.received) && app.school?.active) app.school.close()
        if (app.school?.active) app.school.draw(delta)
        else if (app.preview) app.preview.draw(s.t)
        else {
          app.quest?.before(s)
          app.view.draw(s, app.cam, Math.min(delta, 0.09))
          app.quest?.after(s)
          app.showPointers?.(s)
        }
        app.times.push(delta * 1000)
        if (app.times.length > 60) app.times.shift()
        const tag = [
          s.revision,
          m.pilot,
          m.mind?.encounter?.id,
          m.mind?.prompt?.id,
          m.mind?.consider?.id,
          m.mind?.received?.id,
          s.key?.holder,
          s.key?.delivered,
          m.gates,
          m.crossing,
          app.cam.eye,
          app.cam.wide,
          s.moving,
          m.order,
        ].join('.')
        if (now - app.hud > 135 || app.lastTag !== tag) {
          app.lastTag = tag
          const a = app.times
          app.fps = Math.round((a.length * 1000) / a.reduce((s, n) => s + n, 0))
          app.p95 = Math.round([...a].sort((a, b) => a - b)[Math.floor(a.length * 0.95)])
          if (!app.preview && !app.school?.active) {
            app.quest.hud(s)
          }
          app.hud = now
        }
      }
    }
  } catch (e) {
    fail(e)
    return
  }
  requestAnimationFrame(frame)
}
function watchSave() {
  // Check again on focus and before saving. A suspended tab can miss the
  // storage event, or its close handler can run ahead of that event.
  const check = () => {
    if (app.failed) return false
    if (syncArchive(app.storage, app.book, !!app.preview) !== 'changed') return true
    stop(app, 'newer')
    app.link?.port.detach()
    return false
  }
  addEventListener('storage', event => {
    if (event.storageArea === app.storage && touchesRun(event.key, app.book)) check()
  })
  addEventListener('pageshow', check)
  addEventListener('focus', check)
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) check()
  })
  return check
}
async function main() {
  const passage = window.frameElement?.snapyardPassage
  if (!passage) {
    location.replace(new URL('./', document.baseURI))
    return
  }
  const params = new URLSearchParams(location.search)
  app.visiting = passage.id !== 0
  if (!app.visiting) {
    try {
      app.storage = localStorage
    } catch {}
  }
  // Do not even load a personal shelf into the shared workbench.
  if (app.visiting) app.storage = null
  app.book = archive(app.storage, app.visiting)
  if (app.book.problem) {
    stop(app, 'storage')
    return
  }
  const check = !app.visiting && app.storage ? watchSave() : () => true
  app.persist = () => {
    if (app.visiting) return true
    if (!check()) return false
    if (storeArchive(app.storage, app.book)) return true
    if (check()) app.toast?.('Storage unavailable. Keep this tab open.')
    return false
  }
  if (!app.visiting && app.book.progress < 2) warm('portico')
  // It comes beside the first room. If it does not, that is said below, where everything else is ready to say it.
  loadFigure().catch(() => {})
  app.calls = new Calls()
  app.audio = new Soundscape(app.calls)
  addEventListener('pointerdown', () => app.calls.unlock(), { capture: true })
  addEventListener('keydown', () => app.calls.unlock(), { capture: true })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      app.persist()
    }
  })
  app.view = new View($('play'))
  app.view.outfit = passage.outfit
  app.link = new Link({
    info,
    unseen,
    event,
    error: message => app.toast(message),
    closed: code => stop(app, code),
  })
  app.input = new Input(app)
  wire(app)
  const { journey } = await import('./journey.mjs')
  app.quest = journey(app)
  if (!app.visiting) {
    const { school } = await import('./school.mjs')
    app.school = school(app)
  }
  $('play').addEventListener('webglcontextlost', e => {
    e.preventDefault()
    app.toast('Graphics paused. Restoring…', 9000)
  })
  $('play').addEventListener('webglcontextrestored', () => app.toast('Graphics restored'))
  await loadFigure()
  if (!check()) return
  app.ashore = true
  await app.link.start(app.book.identity)
  if (app.ashore) receiveHull(app.view)
  if (app.ashore && params.has('quiet') && app.calls.on) $('sound').click()
  window.lab = app
  requestAnimationFrame(frame)
}
main().catch(fail)
