import {
  control,
  rollout,
  brief,
  iconFor,
  label,
  pointNames,
  own,
  html,
  worldPos,
  pointSurface,
} from './gate-labels.mjs'
import { instrument } from './cable.mjs'
import { pointers, visit } from './visit.mjs'
import { returnLift } from '../sim/return-lift.mjs'
import * as T from 'three'
import { $, show, active, text } from './input.mjs'
import { atlas } from './atlas.mjs'
import { dialog } from './hud.mjs'
import { touchesPet } from './praise.mjs'
import { forks } from './forks.mjs'
import { thoughts } from './thoughts.mjs'
import { fieldMind } from './choices.mjs'
import { playground } from './play-yard.mjs'
import { pairedWalk } from './duet.mjs'
import { plate, stations } from '../sim/pier.mjs'
import { span } from '../sim/span.mjs'
import { workbench } from './workbench.mjs'
import { icon } from './marks.mjs'
import { announce } from './new-parts.mjs'
import { smallBody, wayHome } from './signposts.mjs'
import { angles } from '../sim/math.mjs'
import { done, kit, gateLabel, objective, objectivePoint, hasSight } from '../sim/trials.mjs'

export function journey(app) {
  const l = app.link
  const body = document.body
  body.classList.add('explore')
  app.lift = instrument(app, (tag, id) => Object.assign(document.createElement(tag), { id }))
  document.title = 'The Lost Heart · Snapyard'
  $('play').setAttribute('aria-label', 'Move your builder and tap the ground to point. Your creature moves by itself.')
  const tools = $('tools')
  const card = html(
    '<section id="assignment"><button id="chart" aria-label="Gate map"></button><div id="mission"><b id="missionTitle"></b><span id="missionGoal"></span></div></section>',
  )
  $('game').append(
    card,
    html('<button id="ping" aria-label="Point to objective"></button>'),
    html('<div id="response" aria-live="polite"><div id="feeling"></div><div id="reason"></div></div>'),
    html('<section id="crossing" hidden><b></b><span></span><button id="enter"></button></section>'),
  )
  for (const id of ['sendCompanion', 'ride', 'roam']) tools.append(html('<button id="' + id + '"></button>'))
  const controls = ['jack', 'sendCompanion', 'whistle', 'order', 'roam', 'eye', 'switch', 'ride', 'wide']
  for (const b of tools.children) b.hidden = true
  for (const id of controls) {
    tools.append($(id))
    show(id, true)
  }
  document.querySelector('header .tools').append($('restart'))
  show('restart', true)
  control('restart', 'reset', '', '', 'Return to the jack')
  control('help', 'hint', '', '', 'Help')
  control('invite', 'invite', '', '', 'Play together')
  control('jack', 'build', 'Build', 'J')
  control('whistle', 'whistle', 'Whistle', 'R')
  control('order', 'stay', 'Stay', 'P')
  control('roam', 'roam', 'Roam')
  control('eye', 'eye', 'Vision', 'V', 'Creature Vision')
  control('switch', 'camera', 'Watch', 'X')
  control('ride', 'seat', 'Ride', 'T')
  control('wide', 'map', 'Deck', 'B')
  control('lift', 'walk', 'Jump')
  $('sound').addEventListener('click', () => control('sound', app.calls.on ? 'sound' : 'silent', '', '', 'Sound'))
  control('sound', 'sound', '', '', 'Sound')
  pointers(app)
  if (app.visiting) return visit(app, control)
  const byTouch = () => matchMedia('(pointer:coarse)').matches || innerWidth < 700
  let lastStamp = '',
    told = '',
    waitingUntil = 0,
    awaitingScout = false
  const look = mode => {
    const c = app.cam
    awaitingScout = false
    if (!c) return
    const seen = mode === 'eye' || mode === 'pet'
    if (!seen && (c.pilot || c.wide)) c.yaw = c.heading = 0
    if (seen) c.yaw = 0
    c.eye = mode === 'eye'
    c.pilot = seen
    c.bySea = mode === 'water'
    c.wide = c.bySea || mode === 'wide'
    c.pitch =
      mode === 'eye' ? -0.09 : mode === 'pet' ? -0.326 : l.info.garden ? -0.31 : l.info.stage === 0 ? -0.078 : -0.17
    if (c.wide) {
      c.yaw = 2.18
      c.pitch = -0.288
    }
    if (c.bySea) {
      c.yaw = 1.685
      c.pitch = -0.136
    }
    c.zoom = c.bySea ? 1.088 : 1
    app.view.reset()
    app.input.clear()
    app.hud = 0
    body.dataset.camera = mode
  }
  const manner = fieldMind(app, look)
  workbench(app, look, manner.enterBuilder)
  const pier = pairedWalk(app, control, look)
  const yard = playground(app, look, control)
  const intent = (mode, p) => {
    if (!app.ready || app.preview) return
    if (l.act('intent', { mode, p })) {
      if (mode === 'task' && !app.cam.eye && (l.info.stage !== 0 || app.cam.pilot)) look('pet')
      if (mode === 'point') awaitingScout = false
      if (mode === 'follow' || mode === 'roam' || mode === 'stay') look('player')
    }
  }
  const send = () => {
    if (manner.retryHere()) return
    manner.clear()
    if (l.info.garden) return yard.run()
    if (l.info.echoWalk) return pier.guide()
    if (own(app).design.cells.length === 1) return $('jack').click()
    if (app.me.mind.mode === 'task') {
      look('pet')
      return
    }
    intent('task')
  }
  app.reflections = thoughts(app, manner)
  const fork = forks(app)
  $('whistle').onclick = () => (l.info.echoWalk ? pier.recall() : intent('follow'))
  $('order').onclick = () => intent('stay')
  $('roam').onclick = () => intent('roam')
  $('ping').onclick = $('sendCompanion').onclick = send
  $('enter').onclick = () => (l.info.echoWalk ? pier.quit() : l.act('next'))
  $('switch').onclick = () => look(app.cam.pilot ? 'player' : 'pet')
  $('eye').onclick = () => look(app.cam.eye ? 'pet' : 'eye')
  $('wide').onclick = () => look(app.cam.wide ? 'player' : 'wide')
  $('restart').onclick = () => {
    if (l.act('restart')) {
      look('player')
      app.cam.yaw = app.cam.heading = 0
    }
  }
  $('ride').onclick = () => {
    if (app.me.mounted != null) {
      if (l.act('ride')) look('player')
      return
    }
    const choices = l.info.people.filter(p => p.design.cells.some(c => c.kind === 'seat'))
    const mount = id => {
      if (l.act('ride', { id })) {
        $('modal').close()
        look('pet')
      }
    }
    if (choices.length === 1) return mount(choices[0].id)
    dialog(
      app,
      'Choose a saddle',
      ...choices.map(p => {
        const b = document.createElement('button')
        b.textContent = p.who.name + (p.id === l.id ? ' (yours)' : '')
        b.onclick = () => mount(p.id)
        return b
      }),
    )
  }
  $('chart').title = 'Gate map (M or Esc)'
  $('chart').onclick = () => {
    if (l.info.garden) return yard.help()
    if (l.info.echoWalk) return pier.help()
    atlas(app, { pier, yard, own, look })
  }
  $('help').onclick = () => {
    if (l.info.fork) {
      const carrier = l.info.people.find(p => p.id === l.info.deliveredBy)
      const pet = carrier?.who.name ?? 'your companion'
      const mine = l.info.deliveredBy === l.id
      return dialog(
        app,
        'Which gate will open?',
        mine
          ? 'Remember what you taught ' +
              pet +
              '. If the lessons seem to disagree, open Brain to see how they fit together here.'
          : 'The builder who brought the coil chooses a gate. Watch how ' + pet + ' reacts.',
        l.info.fork === 1
          ? 'Likely to rush ahead before the bell? That opens the Sun Gate. Likely to wait until the bell rings? That opens the Moon Gate.'
          : 'A quiet companion can pass the Sleeping Owl. A companion who chirps back opens the Keeper’s Call.',
        mine
          ? 'Tap any time. You choose a gate. ' + pet + ' decides how to act. If you guess wrong, try again here.'
          : 'If the gate stays shut, the group can try again here.',
      )
    }
    if (l.info.garden) return yard.help()
    if (l.info.echoWalk) return pier.help()
    const info = l.info,
      touch = byTouch()
    dialog(
      app,
      'Training your companion',
      info.room === 'complex'
        ? kit(info.stage).hint
        : 'Your earlier builds live on here with cyan Hearts. Build a new body or pick a saved one. The island walks on its own.',
      touch
        ? 'Drag to turn. Choose Rotate or Remove, then tap a piece. New starts with just the Heart. Finish a task to save that body automatically, or tap Save to keep it now.'
        : 'In Build, drag to turn. Point at a piece and press R to rotate or X to remove. Z undoes an edit, including New. Finish a task to save a body automatically, or use Save to keep it now.',
      'The plus sign shows which habit grows. Tap a thought to see what your companion remembers. Give advice to step in. If a plan fails, choose Build to fix the body or Change advice to replace the lesson.',
      'Your companion knows how to move, dodge and fetch. You teach how it feels. Keep the Eye clear and give the Jaw room to open.',
      'Tap the ground to investigate. Whistle to follow, Stay to wait or Roam to explore.',
      touch
        ? 'Drag to look. The stick moves you. Watch trails your companion. Vision looks through its eye.'
        : 'Move with WASD. Move the mouse to look, or press Tab for a cursor and drag to look. J builds, F points, R whistles. X follows the action, V looks through Pip’s eye.',
      ...(app.ashore
        ? [
            touch
              ? 'Tap the map, then Back to the pier to leave with progress saved.'
              : 'Press M or Esc for the map. Choose Back to the pier to leave with progress saved.',
          ]
        : []),
      'Walk through an open gate or use its shortcut. The map lets the host revisit earlier areas.',
    )
  }
  const targetPoint = s => (s.stage === 2 && app.me?.mind.landed ? span.finish : objectivePoint(s))
  const ray = new T.Raycaster(),
    uv = new T.Vector2()
  app.pointAt = (x, y, touch = false) => {
    const view = app.view
    if (l.info?.fork) return fork.point(x, y)
    if (app.answering || !l.info || !view.world || app.cam.eye || l.info.waking || app.me.mounted != null) return
    const r = view.canvas.getBoundingClientRect()
    if (!app.cam.beds && touchesPet(view.characters.get(l.id), view.camera, x, y, r, touch, ray)) {
      app.reflections?.inspect()
      return
    }
    uv.set(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2)
    ray.setFromCamera(uv, view.camera)
    if (l.info.garden) {
      const q = ray.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), 0), worldPos)
      if (q && Math.abs(q.x) < 11.98 && Math.abs(q.z) < 11.98) {
        if (app.cam.beds) l.act('planter', { x: q.x, z: q.z })
        else intent('point', { x: q.x, y: 0, z: q.z })
      }
      return
    }
    if (l.info.echoWalk) {
      const i = app.me.lane?.lit
      if (i == null || i >= stations.length) return
      const aim = plate(l.id, i, true)
      const point = ray.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), -0.08), worldPos)
      if (point && Math.hypot(point.x - aim.x, point.z - aim.z) < 1.22) pier.guide()
      return
    }
    if (view.world.habitat) {
      const deck = view.world.deck
      const plane = new T.Plane(new T.Vector3(0, 1, 0), 0).applyMatrix4(deck.matrixWorld)
      const q = ray.ray.intersectPlane(plane, worldPos)
      if (q) {
        const { x, z } = deck.worldToLocal(q)
        if (Math.abs(x) < 37.8 && Math.abs(z) < 58.8) intent('point', { x, y: 0, z })
      }
      return
    }
    const path = view.world.path
    const hit = pointSurface(ray.ray, path.boxes)
    const prop = path[objective(l.info.stage, l.info.charged)]
    if (!l.info.cleared && app.state.key && !app.state.key.delivered && prop?.visible) {
      const picked = ray.intersectObject(prop, true)[0]
      if (picked && picked.distance < hit.distance) return send()
    }
    const p = hit.floor
    if (!p) return
    if (!l.info.cleared && p.distanceTo(targetPoint(app.state)) < 1.2) send()
    else intent('point', { x: p.x, y: p.y, z: p.z })
  }
  let reached = 0
  const configure = (info, change) => {
    // How far the course was open before this task was finished.
    if (!info.cleared) reached = info.progress
    if (change) {
      if (!info.walkIn) app.input.clear()
      waitingUntil = 0
      awaitingScout = false
      lastStamp = ''
      body.dataset.camera = info.room === 'titan' ? 'wide' : 'player'
    }
    const { stage: i } = info,
      k = kit(i),
      end = info.room === 'titan',
      mine = own(app)
    const empty = mine.design.cells.length === 1
    const b = $('chart')
    b.setAttribute('aria-label', 'Gate map')
    b.innerHTML = icon('map') + '<span>' + gateLabel(k) + ' / 4</span>'
    text('missionTitle', end ? 'The Living Island' : i === 2 && info.cleared ? 'The Falling Bridge' : k.title)
    text(
      'missionGoal',
      end
        ? app.ashore
          ? wayHome(byTouch())
          : 'Your companion woke the island.'
        : info.cleared
          ? rollout[i] + '.'
          : i === 4 && info.charged
            ? 'Lift a coil to the high socket.'
            : i === 0 && !empty
              ? 'Point at the key. Watch for the gears.'
              : brief[i],
    )
    show('jack', true)
    show('switch', !empty)
    show('whistle', !empty)
    show('order', !empty)
    show('roam', !empty)
    show('eye', !empty && hasSight(mine.design))
    show('sendCompanion', !info.cleared && !end && !empty)
    show('ride', i === 3 && info.people.some(p => p.design.cells.some(b => b.kind === 'seat')))
    show('wide', end)
    show('restart', !empty)
    show('crossing', info.cleared)
    body.classList.toggle('solved', !!info.cleared)
    body.classList.toggle('first', empty)
    body.classList.toggle('awake', end)
    body.classList.toggle('hush', !!info.waking || (info.arrival && change))
    body.classList.toggle('inHall', !!info.fork)
    if (info.fork) {
      if (app.preview) app.closeJack()
      app.input.clear()
      show('toast', false)
      show('restart', false)
      show('ping', false)
      show('response', false)
      look('player')
    }
    if (!end) {
      const part = i === 4 && info.charged ? 'socket' : label[i]
      const name = i === 4 && info.charged ? 'Connect' : pointNames[i]
      control('sendCompanion', 'aim', name, 'F')
      $('ping').innerHTML =
        '<i>' + icon(i === 4 ? (info.charged ? 'socket' : 'spark') : iconFor[i]) + '</i><span>' + part + '</span>'
      $('ping').setAttribute('aria-label', 'Point to the ' + part)
    }
    if (info.waking) {
      clearTimeout(app.toastTime)
      show('toast', false)
      if (app.preview) app.closeJack()
      if ($('modal').open) $('modal').close()
      look('player')
    }
    if (info.cleared) {
      const next = kit(i + 1),
        box = $('crossing')
      box.querySelector('b').textContent = rollout[i]
      announce(box.querySelector('span'), i + 1, i >= reached)
      control('enter', 'next', l.id === 0 ? next.title : 'Waiting for host')
      $('enter').disabled = l.id !== 0
      waitingUntil = performance.now() + (i === 3 ? 2400 : 1100)
      if (!app.preview && (i !== 2 || app.cam.eye)) look(i === 2 ? 'pet' : 'player')
    }
    pier.configure(info, empty)
    yard.configure(info, empty, change)
    if (app.cam.eye && !hasSight(mine.design)) look('player')
  }
  return {
    info: configure,
    event(e, own) {
      if (e.type === 'called' && own && l.info.stage === 0 && !app.cam.pilot && !app.preview) awaitingScout = true
      if (e.type === 'spark') {
        app.toast('Spark secured. The high socket is live.', 2200)
        look('player')
      }
      if (e.type === 'puzzled' && own) waitingUntil = performance.now() + 1400
    },
    before(s) {
      if (l.info.arrival) {
        const intro = s.t < returnLift.wide && app.cam.wide
        body.classList.toggle('hush', intro)
        // Once the ending has been seen to its end, and not over it.
        if (!intro && s.t >= returnLift.wide && told !== s.epoch && app.ashore) {
          told = s.epoch
          app.toast('You woke the island! ' + wayHome(byTouch()), 9000)
        }
        if (s.t < returnLift.clear) {
          app.input.clear()
          return
        }
      }
      const m = app.me
      const walking =
        ['KeyW', 'KeyA', 'KeyD', 'KeyS'].some(key => app.input.keys.has(key)) ||
        Math.hypot(app.input.x, app.input.z) > 0.08
      if (walking && app.cam.bySea) look('player')
      if (walking || app.preview || m.mind.reason) awaitingScout = false
      // Wait for the host's acknowledgement, so a slow guest gets the same
      // pointing gesture, chirp and first push-off. Explicit views always win.
      if (awaitingScout && m.mind.mode === 'task' && m.mind.age >= 0.68) {
        const from = app.view.camera
        look('pet')
        if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
          app.view.handoff = {
            time: s.t,
            position: from.position.clone(),
            angle: from.quaternion.clone(),
            fov: from.fov,
          }
      }
      if (app.cam.pilot && !app.cam.eye && m.mounted == null && !l.info.waking && walking) {
        const yaw = angles(m.pet.q).yaw + app.cam.yaw
        app.cam.eye = app.cam.pilot = false
        app.cam.yaw = app.cam.heading = yaw
        body.dataset.camera = 'player'
        app.view.reset()
      }
    },
    after(s) {
      fork.update(s)
      if (s.locks) {
        show('thought', false)
        return
      }
      manner.draw(s.t)
      app.reflections.frame(s)
      const m = app.me
      const flight = m.mind.mode === 'task'
      const showMarker =
        !s.garden &&
        !s.echoWalk &&
        !s.waking &&
        !s.cleared &&
        s.stage !== done &&
        !flight &&
        !app.cam.eye &&
        !m.mind.reason
      const pin = $('ping')
      pin.hidden = !showMarker
      if (showMarker) {
        const camera = app.view.camera
        worldPos.copy(targetPoint(s))
        const beacon = s.stage === 2 && m.mind.landed
        worldPos.y += beacon
          ? 0.24
          : s.stage === 0
            ? 0.74
            : s.stage === 1
              ? 1.03
              : s.stage === 4 && !s.charged
                ? 0.87
                : 1.77
        const mouth = s.stage === 0 && !app.cam.pilot && camera.position.z > 6.5
        pin.classList.toggle('through', mouth)
        if (mouth) worldPos.set(0, 0.48, 4.766)
        if (s.stage === 4 && !s.charged && camera.position.z > -143.9) worldPos.set(-5, 12.581, -143.68)
        worldPos.project(camera)
        if (mouth)
          worldPos.x += Math.min(
            0.46,
            Math.max(97 / innerWidth, (0.78 * camera.projectionMatrix.elements[0]) / (camera.position.z - 4.766)),
          )
        const topRoom = ((1 - worldPos.y) * innerHeight) / 2
        // In a short landscape view the far beacon is close to the title.
        // Keep the clickable label on the platform and clear of the HUD.
        if (
          worldPos.z >= 1 ||
          worldPos.z < -1 ||
          Math.abs(worldPos.x) > 0.91 ||
          Math.abs(worldPos.y) > 0.75 ||
          (beacon && topRoom < (innerHeight <= 540 ? 100 : 158))
        )
          pin.hidden = true
        else {
          pin.style.left = (worldPos.x + 1) * 50 + '%'
          // Never under the title or off the top of a small screen.
          pin.style.top = 'max(var(--pin-top, 0px), ' + (1 - worldPos.y) * 50 + '%)'
        }
      }
    },
    hud(s) {
      if (s.locks) return manner.hud(s)
      if (s.echoWalk) {
        pier.hud(s)
        return manner.hud(s)
      }
      const { me: m, cam } = app
      const b = m.mind,
        n = own(app).who.name
      const busy = b.mode === 'task'
      if (s.garden) yard.hud(s)
      if (!s.garden && s.stage === 2 && !s.cleared) {
        text('missionTitle', b.landed ? 'The Falling Bridge' : kit(2).title)
        text('missionGoal', b.landed ? 'Reach the far beacon before the planks fall.' : brief[2])
      }
      if (!s.garden && s.stage === 0 && !s.cleared && own(app).design.cells.length > 1) {
        const carrying = s.key?.holder === m.id
        text(
          'missionGoal',
          carrying
            ? 'Bring the key home through the drain.'
            : busy
              ? s.brake != null
                ? 'The brake is on. Get the key.'
                : 'Get past the gears and pick up the key.'
              : 'Point at the key. Watch for the gears.',
        )
      }
      if (!s.garden && s.stage === 4 && !s.charged && !s.cleared)
        text(
          'missionGoal',
          s.friendAsked != null
            ? 'The keeper opens the gate. Bring the spark to the cradle.'
            : b.path === 'vent'
              ? 'The keeper opens this gate only for a friend from the bridge.'
              : smallBody(app.book, own(app).design) || brief[4],
        )
      const pocket = innerWidth < 760 || matchMedia('(pointer: coarse)').matches
      const sig = [
        cam.eye,
        cam.pilot,
        cam.wide,
        m.mounted,
        b.mode,
        b.cross?.phase,
        b.landed,
        !!b.reason,
        b.waiting,
        l.info.revision,
        pocket,
      ].join(':')
      if (lastStamp !== sig) {
        lastStamp = sig
        body.classList.toggle('busy', busy && b.cross?.phase !== 'lesson')
        body.classList.toggle('inEye', cam.eye)
        body.classList.toggle('riding', m.mounted != null)
        for (const [id, status] of Object.entries({
          eye: cam.eye,
          switch: cam.pilot && !cam.eye,
          order: b.mode === 'stay',
          roam: b.mode === 'roam',
          whistle: b.mode === 'follow',
          ride: m.mounted != null,
          sendCompanion: busy && b.cross?.phase !== 'lesson',
        }))
          active(id, status)
        control('switch', 'camera', cam.pilot ? (pocket ? 'Back' : 'Builder') : 'Watch', 'X')
        control('ride', 'seat', m.mounted != null ? 'Get off' : 'Ride', 'T')
        control('wide', 'map', cam.wide ? 'Deck' : 'Island', 'B')
        $('ping').classList.toggle('beacon', s.stage === 2 && !!b.landed)
        if (s.stage === 2 && !s.garden) {
          const goal = b.landed ? 'beacon' : 'landing'
          $('ping').querySelector('span').textContent = goal
          $('ping').setAttribute('aria-label', 'Point to the ' + goal)
        }
        if (busy)
          control(
            'sendCompanion',
            'aim',
            b.cross?.phase === 'lesson' || b.waiting === 'passage' ? 'Try again' : 'On it',
            'F',
          )
        else if (s.garden) control('sendCompanion', 'reset', pocket ? 'Again' : 'Run again', 'F')
        else if (s.stage !== done)
          control(
            'sendCompanion',
            'aim',
            b.reason
              ? 'Try again'
              : b.landed
                ? pocket
                  ? 'Cross'
                  : 'Cross bridge'
                : pocket
                  ? 'Point'
                  : s.stage === 4 && s.charged
                    ? 'Connect'
                    : pointNames[s.stage],
            'F',
          )
      }
      if (s.cleared) $('enter').disabled = l.id !== 0 || performance.now() < waitingUntil
      const note = b.reason || b.phase
      show('response', !!note && !s.cleared && !s.waking && !cam.wide && !body.classList.contains('first'))
      text('feeling', n + (b.reason ? ' needs help' : ' · ' + b.phase))
      text('reason', manner.miss(b) || b.reason || '')
      $('response').classList.toggle('problem', !!b.reason || !!manner.miss(b))
      manner.hud(s)
    },
  }
}
