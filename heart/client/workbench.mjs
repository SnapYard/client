import { bodyShelf } from './body-shelf.mjs'
import { clearDraft, keepDraft, lend, settle } from './loan.mjs'
import { $, text, show } from './input.mjs'
import { dialog } from './hud.mjs'
import { peer, tint } from './peers.mjs'
import { placeOnHeart } from '../sim/placement.mjs'
import { Jack, signature } from './library.mjs'

import { Preview } from './view.mjs'
import { icon, partIcon } from './marks.mjs'
import { moreBelow } from './more-below.mjs'
import { marks, settleSize, startingSize } from './new-parts.mjs'
import { clamp, copy, validName, UNIT, anatomy } from '../sim/parts.mjs'
import {
  materials,
  counts,
  kit,
  gateLabel,
  inspectFit,
  limits,
  scaleNames,
  flight,
  haulProfile,
  beakWarning,
  lowerBeak,
  starter,
} from '../sim/trials.mjs'

export function workbench(app, look, enterBuilder) {
  const l = app.link
  const lengths = {}
  let tool, stage, held, peek, previous, meadow, hover
  let waiting = false,
    seenEditor = null,
    own = null
  const editor = () => l.info?.bench?.editor === l.id
  /** Only the course has a draft to go back to. */
  const onCourse = () => !l.info.echoWalk && !l.info.garden
  const allowed = () => !!app.preview && editor() && !waiting && !l.resuming
  const click = (id, fn) => ($(id).onclick = fn)
  const btn = (id, ic, label) =>
    '<button id="' + id + '" type="button" title="' + label + '" aria-label="' + label + '">' + icon(ic) + '</button>'
  $('preview').innerHTML =
    '<div id="pieceTools"><button data-part="rotate" title="Rotate one piece (R)">' +
    icon('rotate') +
    'Rotate</button><button data-part="erase" title="Remove one piece (X)">' +
    partIcon('erase') +
    'Remove</button></div><div id="viewpad">' +
    btn('under', 'flip', 'Flip view') +
    btn('near', 'zoom', 'Zoom in') +
    btn('far', 'out', 'Zoom out') +
    '</div><div id="orbitTip">Drag to turn  ·  Tap a brick to build</div><div id="bearing">Front</div><div id="toolTip"></div>' +
    '<div id="beakGuide" hidden><span role="status">' +
    icon('key') +
    '<b>Jaw too high for the key</b></span><button id="lowerBeak">Lower jaw</button></div>'
  $('panel').innerHTML =
    '<div class="benchTop"><div><small id="benchGate"></small><h2>Build a body</h2></div>' +
    '<button id="passTools" hidden>' +
    icon('invite') +
    '<span>Pass tools</span></button>' +
    btn('cancel', 'close', 'Return without fitting') +
    '</div>' +
    '<div class="body"><div id="soul"><span>' +
    icon('heart') +
    '</span><input id="name" maxlength="24" aria-label="Companion name" placeholder="Give it a name"><button id="shelf">' +
    icon('shelf') +
    ' My bodies</button></div>' +
    '<p id="benchGoal"></p><div id="frameSizes"></div>' +
    '<div id="trayHead"><b>Parts</b><output id="usage"></output></div><div id="meter"><i></i></div><div id="parts"></div>' +
    '<div id="lengthRow"><label for="length">Length</label><input id="length" type="range" step=".05"><output id="studs"></output></div>' +
    '</div><div id="verdict"><div id="numbers"></div><p id="editHint"></p></div>' +
    '<footer><div class="editActions">' +
    btn('undo', 'undo', 'Undo') +
    '<button id="new" title="Start a new body with just the Heart. Undo brings the old one back.">' +
    icon('add') +
    ' New</button>' +
    '<button id="save" title="Keep this body in My bodies before it completes a task">' +
    icon('save') +
    ' Save</button><button id="fit">' +
    icon('heart') +
    ' Wake up</button><span id="benchNote" role="status" hidden></span><button id="handover" hidden></button></div></footer>'
  moreBelow($('panel').querySelector('.body'))
  function choose(t) {
    app.preview?.showDrop(null)
    if (!['erase', 'rotate'].includes(t)) previous = t
    tool = t
    for (const b of $('pieceTools').children) b.setAttribute('aria-pressed', String(b.dataset.part === t))
    held = materials[t]
    for (const b of $('parts').children) b.setAttribute('aria-pressed', String(b.dataset.part === t))
    const n = held.n
    $('lengthRow').hidden = !n
    if (n) {
      const pair = { mini: [0.8, 1.45], stride: [1.5, 3.8], fin: [1, 2.25], wing: [2.3, 7] }[t]
      $('length').min = pair[0]
      $('length').max = pair[1]
      $('length').value = lengths[t] ?? n
      $('length').oninput()
    }
    tip()
  }
  function tip(msg = '') {
    $('toolTip').classList.remove('high')
    text('toolTip', msg || held.desc)
    $('toolTip').classList.toggle('warning', !!msg)
    clearTimeout(peek)
    if (msg) peek = setTimeout(() => tip(), 2800)
  }
  $('length').oninput = () => {
    const n = (lengths[tool] = +$('length').value)
    text('studs', n.toFixed(2).replace(/0$/, ''))
  }
  let offered = null
  const atKey = () => stage === 0 && !l.info.echoWalk && !l.info.garden
  click('lowerBeak', () => {
    if (!allowed() || !atKey() || !offered) return
    const { at, next } = offered
    const err = app.jack.use(next)
    refresh(err)
    if (!err) app.preview.flashAt([at.x, at.y, at.z], 'jaw')
  })
  function stats() {
    const d = app.jack.design,
      a = anatomy(d),
      k = kit(stage),
      total = d.cells.length
    const n = counts(d)
    text('usage', total + ' / ' + k.budget + ' pieces')
    $('meter').firstChild.style.width = (total / k.budget) * 100 + '%'
    $('undo').disabled = !l.info.bench?.undo || waiting
    $('new').disabled = total === 1
    $('save').disabled = total === 1
    $('fit').disabled = total === 1
    $('shelf').disabled = !app.book.bodies.length
    $('shelf').title = 'Bodies are saved when they complete a task. Use Save to keep any other design.'
    for (const b of $('parts').children) {
      const p = b.dataset.part
      const stock = k.limits[p] - (n[p] || 0)
      b.querySelector('small').textContent = stock
      b.classList.toggle('empty', stock <= 0)
    }
    for (const b of $('frameSizes').children) b.setAttribute('aria-pressed', String(UNIT[b.dataset.frame] === d.unit))
    const strength = flight(a),
      str = strength > 1.04 ? 'Flight' : strength > 0 ? 'Glide' : 'Ground'
    const profile = stage === 1 ? haulProfile(a) : null
    const measure = profile
      ? profile.moment < -0.81
        ? 'Nose heavy'
        : profile.moment > 0.81
          ? 'Tail heavy'
          : profile.footing.unstable
            ? 'Off balance'
            : 'Balanced'
      : str
    const lengths = a.legs.map(v => v.n)
    const reaches = new Set(lengths).size > 1 ? Math.min(...lengths) + '–' + Math.max(...lengths) : lengths[0]
    const specs = profile
      ? scaleNames[UNIT.indexOf(a.u)] + '  ·  ' + reaches + ' studs  ·  '
      : a.mass.toFixed(1) + ' kg   ·   ' + a.legs.length + (a.legs.length === 1 ? ' leg' : ' legs') + '   ·   '
    text('numbers', specs + measure)
    const { text: hint, parts } = inspectFit(d, l.info.garden ? 5 : stage, {
      a,
      lane: l.info.echoWalk,
      charged: l.info.charged,
    })
    const high = atKey() && beakWarning(a)
    offered = high ? lowerBeak(d, a) : null
    $('beakGuide').hidden = !high
    $('lowerBeak').hidden = !offered
    if (high) {
      $('beakGuide').querySelector('b').textContent = offered ? high : high + '. Move it just above the feet.'
      if (offered)
        $('lowerBeak').title =
          'Move just the Jaw down ' +
          offered.drop +
          (offered.drop === 1 ? ' brick' : ' bricks') +
          ' to the green outline'
    }
    app.preview.markParts(high ? [...new Set([...parts, a.jaw])] : parts, offered?.at)
    text(
      'editHint',
      hint ||
        (l.info.garden
          ? 'Eyes spot friends and prizes. Low jaws can pick up the ball.'
          : l.info.echoWalk
            ? 'A compact scout can slip past the wheel. No Jaw needed.'
            : stage === 5
              ? 'Call it back with Whistle or let it explore the deck.'
              : k.hint),
    )
    $('editHint').classList.toggle('needs', !!hint)
  }
  function refresh(error = '', reset = false, publish = true) {
    if (error) {
      tip(error)
      return
    }
    const b = l.info.bench,
      edit = publish && b && signature(app.jack.design) !== signature(b.design)
    if (edit) {
      if (!allowed() || !submit('draft', { design: app.jack.design })) {
        app.jack.design = copy(b.design)
      }
    }
    app.preview.use(app.jack.design, reset)
    if (reset) app.preview.faceFront()
    stats()
    tip()
    if (!app.visiting && editor()) {
      if (onCourse()) keepDraft(app.book, app.jack.design, edit)
      app.persist()
    }
    permissions()
  }
  function restoreBody(d, label) {
    const err = app.jack.use(d, label)
    if (err) {
      tip(err)
      return
    }
    $('modal').close()
    refresh('', true)
  }
  bodyShelf(app, { click, allowed, stats, restoreBody, newBody, getStage: () => stage })
  click('under', () => {
    const p = app.preview
    p.yaw = p.yaw > 0.35 && p.yaw < Math.PI - 0.01 ? -2.45 : 2.45
    p.pitch = -0.479
  })
  click('near', () => (app.preview.zoom = clamp(app.preview.zoom * 0.8, 0.32, 2.7)))
  click('far', () => (app.preview.zoom = clamp(app.preview.zoom * 1.25, 0.32, 2.7)))
  click('undo', () => {
    if (allowed()) submit('undoDraft')
  })
  function newBody() {
    if (!allowed() || app.visiting || $('new').disabled) return
    if ($('modal').open) $('modal').close()
    const err = app.jack.use({ ...starter(), unit: app.jack.design.unit }, 'New')
    if (!err) choose('brick')
    refresh(err, true)
  }
  click('new', newBody)
  function hide() {
    app.preview?.dispose()
    app.preview = app.jack = null
    waiting = false
    seenEditor = null
    document.body.classList.remove('benchWatching', 'benchHelping')
    app.input.clear()
    show('game', true)
    show('edit', false)
    app.hud = 0
    clearTimeout(peek)
  }
  app.closeJack = hide
  click(
    'cancel',
    (app.cancel = () => {
      if (!app.preview) return
      if (app.visiting) {
        if (editor()) {
          if (!waiting) submit('returnTools')
        } else hide()
        return
      }
      if (!allowed()) return
      if (!l.act('cancel')) return
      if (onCourse()) clearDraft(app.book)
      app.persist()
      hide()
      if (meadow) look('pet')
    }),
  )
  click('fit', () => {
    if (app.visiting || !allowed()) return
    const d = copy(app.jack.design)
    const changedBody = signature(d) !== signature(l.info.people.find(p => p.id === l.id).design)
    if (!l.act('fit', { ticket: l.info.bench.ticket, name: validName($('name').value) })) return
    settleSize(app.book, l.info, d, true)
    if (onCourse()) clearDraft(app.book)
    app.persist()
    hide()
    look(meadow && !changedBody ? 'pet' : 'player')
    app.cam.yaw = app.cam.heading = 0
  })
  const editing = () => tool === 'erase' || tool === 'rotate' || held.kind === 'leg' || held.kind === 'wing'
  for (const b of $('pieceTools').children) b.onclick = () => choose(b.dataset.part)
  function placement(hit, action = tool, reverse = false) {
    return placeOnHeart(app.jack.design, stage, hit, action, lengths[action] || 0, app.preview.yaw, reverse)
  }
  app.editHit = (x, y, action = tool, reverse = false) => {
    if (!allowed()) return
    const r = placement(app.preview.hit(x, y, action === 'erase' || action === 'rotate' || editing()), action, reverse)
    const err = typeof r === 'string' ? r : app.jack.use(r.d)
    refresh(err)
    if (!err) {
      app.preview.flashAt(r.at, action, lengths[action])
      if (r.orientation) {
        text('toolTip', 'Facing ' + r.orientation + '. Tap again to turn.')
        peek = setTimeout(() => tip(), 1450)
      }
    }
  }
  addEventListener('keydown', e => {
    if (
      app.failed ||
      !allowed() ||
      app.input.drag ||
      app.school?.active ||
      $('modal').open ||
      e.altKey ||
      e.ctrlKey ||
      e.metaKey ||
      e.repeat ||
      e.target.matches('input:not([type="range"]),select,textarea')
    )
      return
    if (['KeyX', 'Delete', 'Backspace'].includes(e.code)) {
      e.preventDefault()
      if (hover && app.preview.hit(...hover, true)) app.editHit(...hover, 'erase')
      else tip('Point at a piece and press X to remove it.')
    } else if (e.code === 'KeyZ') {
      e.preventDefault()
      if (!$('undo').disabled) $('undo').click()
    } else if (e.code === 'KeyR') {
      e.preventDefault()
      if (hover && app.preview.hit(...hover, true)) app.editHit(...hover, 'rotate', e.shiftKey)
      else choose(tool === 'rotate' ? previous : 'rotate')
    }
  })
  $('preview').addEventListener('pointermove', e => {
    if (!allowed() || app.input.drag || e.pointerType === 'touch') return
    hover = e.target.closest('button') ? null : [e.clientX, e.clientY]
    if (!hover) {
      if ($('toolTip').classList.contains('high')) tip()
      app.preview.showDrop(null)
      return
    }
    const r = placement(app.preview.hit(...hover, editing()))
    const ok = typeof r !== 'string' && !limits(r.d, stage)
    const high = ok && tool === 'jaw' && atKey() && beakWarning(anatomy(r.d))
    const message = high && high + '. Try a lower brick.'
    if (high && $('toolTip').textContent !== message) {
      clearTimeout(peek)
      $('toolTip').classList.remove('warning')
      $('toolTip').classList.add('high')
      text('toolTip', message)
    } else if (!high && $('toolTip').classList.contains('high')) tip()
    app.preview.showDrop(ok ? r.at : null, tool, lengths[tool], false, !!high, tool === 'erase' ? app.jack.design : r.d)
  })
  $('preview').addEventListener('pointerup', e => {
    hover = e.pointerType === 'mouse' && !e.target.closest('button') ? [e.clientX, e.clientY] : null
  })
  $('preview').onpointerleave = () => {
    hover = null
    if ($('toolTip').classList.contains('high')) tip()
    app.preview?.showDrop(null)
  }
  $('preview').addEventListener(
    'pointerdown',
    e => {
      hover = e.target.closest('button') || e.pointerType !== 'mouse' ? null : [e.clientX, e.clientY]
      if (e.target.closest('button')) e.stopPropagation()
      app.preview?.showDrop?.(null)
    },
    true,
  )
  click('jack', () => {
    if (app.visiting || app.preview) return
    const landed = l.info.stage === 2 && !l.info.cleared && app.me?.mind?.landed
    const prev = onCourse() && app.book.draft
    if (!l.act('jack', { design: prev || undefined, own: (prev && app.book.ownDraft) || undefined })) return
    meadow = landed
    enterBuilder()
    open()
    // An edit like any other, so Undo takes it back.
    const size = startingSize(app.book, l.info, app.jack.design)
    if (size >= 0) refresh(app.jack.size(size), true)
  })
  function open() {
    if (!l.info?.bench || app.preview) return
    if ($('modal').open) $('modal').close()
    app.input.clear()
    show('game', false)
    show('edit', true)
    stage = l.info.stage
    const mine = l.info.people.find(p => p.id === 0)
    const start = l.info.bench.design
    app.jack = new Jack(start, d => limits(d, stage))
    app.preview = new Preview(app.view, mine.who, mine.id)
    $('name').value = mine.who.name
    const k = kit(stage),
      fresh = marks(l.info)
    text(
      'benchGate',
      l.info.garden
        ? 'Play Yard'
        : l.info.echoWalk
          ? 'Echo Walk   /   Scout'
          : stage === 5
            ? 'The Living Island'
            : 'Gate ' + gateLabel(k) + '   /   ' + k.zone,
    )
    text(
      'benchGoal',
      meadow
        ? 'Keep this body to stay at the bridge. A new body glides again.'
        : l.info.echoWalk
          ? 'Build a small scout that can follow your steps.'
          : stage === 5
            ? 'Build freely on deck or try a body you saved.'
            : stage === 4 && l.info.charged
              ? 'Connect the high socket with a flying coil.'
              : k.goal,
    )
    $('frameSizes').replaceChildren()
    for (let i = 0; i < k.scales; i++) {
      const b = document.createElement('button')
      b.textContent = scaleNames[i]
      b.dataset.frame = i
      b.classList.toggle('new', i === fresh.size)
      b.onclick = () => {
        if (allowed()) refresh(app.jack.size(i), true)
      }
      $('frameSizes').append(b)
    }
    $('frameSizes').hidden = k.scales === 1
    $('parts').replaceChildren()
    hover = null
    for (const key of Object.keys(k.limits)) {
      const el = document.createElement('button')
      el.dataset.part = key
      el.classList.toggle('new', fresh.parts.includes(key))
      el.title = materials[key].desc
      el.innerHTML = partIcon(key) + '<span>' + materials[key].label + '</span><small></small>'
      el.onclick = () => choose(key)
      $('parts').append(el)
    }
    choose(start.cells.length === 1 ? 'mini' : stage === 5 ? 'brick' : k.add[0])
    refresh('', true, false)
    $('panel').querySelector('.body').scrollTop = 0
  }

  function permissions() {
    const b = l.info?.bench
    if (!app.preview || !b) return
    const viewer = !editor(),
      helper = app.visiting && editor()
    document.body.classList.toggle('benchWatching', viewer)
    document.body.classList.toggle('benchHelping', helper)
    const owner = b.editor === 0 ? 'Owner' : peer(l, b.editor)
    $('panel').querySelector('h2').textContent = viewer
      ? owner + ' is building'
      : helper
        ? 'Help build'
        : 'Build a body'
    show('passTools', !app.visiting && !viewer && l.info.visitors.length > 0)
    show('handover', viewer || helper)
    show('benchNote', viewer)
    text('benchNote', app.visiting ? 'Watching live' : 'You decide when to wake up.')
    text('handover', helper ? 'Return tools' : app.visiting ? 'Back to island' : 'Take back')
    $('handover').disabled = waiting
    for (const id of ['new', 'save', 'fit', 'shelf', 'cancel']) show(id, !viewer && !helper)
    $('name').readOnly = helper || viewer
    show('undo', !viewer)
    $('undo').disabled = !b.undo || waiting
    for (const id of ['parts', 'pieceTools', 'frameSizes', 'lengthRow', 'lowerBeak']) $(id).inert = viewer
    $('orbitTip').textContent = viewer
      ? 'Drag to turn the view'
      : matchMedia('(pointer: fine)').matches
        ? 'Drag to turn  ·  R rotate  ·  X remove  ·  Z undo'
        : 'Drag to turn  ·  Tap a brick to build'
    if (viewer) {
      app.preview.showDrop(null)
      tip('You can turn the view while ' + (b.editor === 0 ? 'the owner' : peer(l, b.editor)) + ' builds.')
    } else if (seenEditor !== b.editor) tip()
    seenEditor = b.editor
  }
  function submit(type, data = {}) {
    const b = l.info.bench
    if (!b || waiting) return false
    if (app.visiting) waiting = true
    const sent = l.act(type, { ticket: b.ticket, ...data })
    if (!sent) waiting = false
    permissions()
    return sent
  }
  click('passTools', () => {
    if (app.visiting || !allowed()) return
    const choices = l.info.visitors.map(id => {
      const b = document.createElement('button')
      b.className = 'passChoice'
      b.dataset.visitor = id
      b.style.setProperty('--marker', tint(id))
      b.textContent = peer(l, id)
      b.onclick = () => {
        $('modal').close()
        if (l.info.visitors.includes(id)) submit('passTools', { to: id })
        else tip('That friend has left.')
      }
      return b
    })
    dialog(
      app,
      'Pass the tools',
      'Choose a friend to build. You can take the tools back at any time. Only you can wake your companion.',
      ...choices,
    )
  })
  click('handover', () => {
    if (app.visiting) app.cancel()
    else submit('passTools', { to: 0 })
  })
  app.bench = {
    open,
    sync(info) {
      const b = info.bench
      const was = seenEditor
      waiting = false
      if (!b) {
        if (app.visiting && app.preview) hide()
        return
      }
      if (app.visiting && was === l.id && b.editor !== l.id) {
        hide()
        app.toast('The owner has the tools.')
        return
      }
      if (app.visiting && b.editor === l.id && !app.preview) open()
      if (!app.preview) return
      if (!app.visiting) settleSize(app.book, info, b.design)
      if (signature(app.jack.design) !== signature(b.design)) {
        const resized = app.jack.design.unit !== b.design.unit
        app.jack.design = copy(b.design)
        if (!editor() || resized) hover = null
        app.preview.showDrop(null)
        refresh('', resized, false)
      }
      permissions()
      if (!app.visiting && was === 0 && b.editor > 0) {
        own = copy(b.design)
        if (onCourse()) lend(app.book)
      }
      if (!app.visiting && was > 0 && b.editor === 0) {
        if (onCourse()) settle(app.book, own, b.design)
        app.persist()
        tip(
          info.visitors.includes(was)
            ? 'The tools are yours.'
            : 'Your friend left. You have the tools and their latest edits.',
        )
      }
    },
  }
}
