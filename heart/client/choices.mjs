import { $ } from './input.mjs'
import { icon } from './marks.mjs'
import { souvenir } from './thoughts.mjs'
import { insight, response } from './insights.mjs'
import { mindMap, lastUpdate, gain, pct, animateChange } from './mind-map.mjs'
import { advice, bonus, sceneFor, remembered, scenes, where, lessonAt } from '../sim/examples.mjs'
import { span } from '../sim/span.mjs'

const pictures = [
  { bold: 'gear', cautious: 'feet', curious: 'switch' },
  { bold: 'core', cautious: 'stairs' },
  { bold: 'plank', curious: 'switch', friendly: 'keeper' },
  { bold: 'wing', curious: 'wind' },
  { focused: 'spark', friendly: 'keeper', rise: 'coil', rings: 'wind' },
  { close: 'feet', independent: 'light' },
]
/** What went wrong on the bridge, and what helps. */
export const misses = {
  early: 'I ran before the last plank was in place. Let me try the brake or the keeper.',
  late: 'I waited too long and the boards fell. Tell me to race across.',
  slow: 'I couldn’t outrun the collapse. Let me try the brake or the keeper.',
  stuck: 'I couldn’t reach the other side. Fit longer legs.',
}
export function fieldMind(app, look) {
  const link = app.link
  const who = () => app.book.identity
  const hud = $('game')
  hud.insertAdjacentHTML(
    'beforeend',
    `
    <section id="example" role="dialog" aria-labelledby="exampleQuestion" aria-describedby="showMe" tabindex="-1" hidden>
      <div id="questionBubble" role="status"><small id="asker"></small><strong id="exampleQuestion"></strong></div>
      <div id="ownPlan" hidden><b id="tryIt"></b><button id="advise" aria-keyshortcuts="Enter Space">Give advice</button><i aria-hidden="true"></i></div>
      <div id="answerDock"><div id="answerHead"><p id="showMe"></p></div><div id="examples" role="group" aria-labelledby="showMe"></div></div>
    </section>
    <aside id="network" hidden><div id="networkLabel"></div><div id="networkView"></div><div role="status" id="resultLine" hidden></div></aside>
    <div id="spanSignal" hidden>${icon('gear')}<b></b><i><u></u></i></div>`,
  )
  const beat = $('spanSignal'),
    dial = $('example'),
    list = $('examples'),
    graph = $('network')
  const again = document.createElement('button')
  again.id = 'chooseAgain'
  again.innerHTML = icon('undo') + 'Change advice'
  again.hidden = true
  const recovery = document.createElement('div')
  recovery.id = 'recovery'
  recovery.hidden = true
  recovery.append(again)
  $('response').append(recovery)
  // Keep a single real Build control, including its shortcut and accessible
  // name. When the toolbar is hidden the jack belongs with the decision.
  const jack = $('jack'),
    tools = $('tools'),
    answerHead = $('answerHead')
  jack.setAttribute('aria-keyshortcuts', 'J')
  function buildAt(target) {
    if (jack.parentElement === target) return
    if (target === tools) tools.insertBefore(jack, $('sendCompanion'))
    else if (target === recovery) recovery.prepend(jack)
    else target.append(jack)
  }
  function hideRecovery() {
    recovery.hidden = again.hidden = true
    if (jack.parentElement === recovery) buildAt(tools)
  }
  let open = '',
    notice = '',
    sending = 0,
    fadeAt = 0,
    motion = null,
    shownNet = null,
    pending = null
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const canRedo = () => {
    const s = link.info,
      b = app.me?.mind
    if (
      !s ||
      !b ||
      app.preview ||
      s.cleared ||
      s.garden ||
      s.waking ||
      s.fork ||
      b.prompt ||
      b.consider ||
      b.received ||
      (b.mode === 'task' && !b.reason && !b.waiting && b.cross?.phase !== 'lesson') ||
      (!s.echoWalk && s.stage >= scenes.length - 1) ||
      (app.me.mounted != null && app.me.mounted !== link.id) ||
      app.me.lane?.lit === 3
    )
      return false
    return b.tried || !!remembered(who().examples, where(s))
  }
  function revise() {
    if (!canRedo()) return
    const s = link.info
    if (!link.act('rethink', { epoch: s.epoch, rev: who().personality.rev })) return
    if (!s.echoWalk && !app.cam.pilot) look('pet')
    hideRecovery()
    app.hud = 0
  }
  app.rethink = { canRedo, revise }
  again.onclick = revise
  const showBrain = (name, mask, update, recall) => {
    graph.hidden = false
    graph.classList.remove('leaving')
    graph.classList.toggle('changed', !!update)
    graph.classList.toggle('recalling', !!recall)
    $('networkLabel').textContent = name
    $('networkView').innerHTML = mindMap(who().personality, mask, update, recall)
    $('resultLine').hidden = !update
    motion = null
  }
  function present(mode, whoSays, line) {
    $('questionBubble').hidden = false
    $('asker').textContent = whoSays
    $('exampleQuestion').textContent = line
    $('ownPlan').hidden = mode !== 'plan'
    $('answerDock').hidden = mode !== 'ask'
    buildAt(mode === 'ask' ? answerHead : tools)
    dial.dataset.step = mode
    app.input.clear()
    app.answering = true
    document.body.classList.add('deciding')
    dial.hidden = false
    dial.setAttribute('aria-describedby', mode === 'plan' ? 'tryIt' : mode === 'ask' ? 'showMe' : 'resultLine')
    dial.focus({ preventScroll: true })
  }
  function consider(idea) {
    const key = 'thought-' + [idea.epoch, idea.id, idea.rev].join('-')
    if (open === key) return
    open = key
    pending = idea
    notice = ''
    sending = 0
    const { title, line, label } = insight(idea, who())
    showBrain(label, idea.mask, null, idea)
    $('tryIt').textContent = who().name + ' will try this'
    $('advise').onclick = () => {
      if (!pending || sending > performance.now()) return
      const { level, id, rev, epoch } = pending
      if (link.act('advise', { level, id, rev, epoch })) sending = performance.now() + 950
    }
    present('plan', title, line)
    if (!app.cam.eye && !app.cam.pilot && idea.level !== 5) look('pet')
  }
  function clear() {
    if (open) {
      open = ''
      app.input.clear()
      dial.hidden = true
      buildAt(tools)
      app.answering = false
      document.body.classList.remove('deciding')
      if (dial.dataset.step !== 'learned') graph.hidden = true
      else graph.classList.add('leaving')
      pending = null
      sending = 0
    }
  }
  function enterBuilder() {
    clear()
    hideRecovery()
    graph.hidden = true
    motion = shownNet = pending = null
    fadeAt = 0
    app.hud = 0
  }
  function question(q) {
    const key = [q.level, q.socket, q.id, q.rev, q.epoch].join('-')
    if (!q || open === key) return
    open = key
    notice = ''
    sending = 0
    pending = null
    shownNet = who().personality
    const level = q.level,
      scene = sceneFor(q),
      old = remembered(who().examples, level)
    const prior = old && lessonAt(level, old)
    const knowsKeeper = level === 4 && !q.socket && who().story?.events.includes('keeper')
    const questionText = (knowsKeeper ? 'My friend from the bridge! ' : '') + scene.question
    $('showMe').textContent = prior
      ? 'What should ' + who().name + ' try instead?'
      : 'What will you tell ' + who().name + '?'
    list.replaceChildren()
    for (const [i, ex] of scene.options.entries()) {
      const button = document.createElement('button')
      button.dataset.example = ex.id
      button.setAttribute('aria-keyshortcuts', String(i + 1))
      button.innerHTML =
        souvenir(pictures[level][ex.id]) + '<span><b></b><small></small></span><kbd>' + (i + 1) + '</kbd>'
      button.querySelector('b').textContent = advice(ex, who().name)
      button.querySelector('small').textContent = prior === ex ? 'Last choice · ' + bonus(ex) : '+' + bonus(ex)
      button.classList.toggle('previous', prior === ex)
      button.onclick = () => {
        if (app.preview || open !== key || performance.now() < sending) return
        if (!link.act('example', { ...q, pick: ex.id })) return
        sending = performance.now() + 1250
        app.hud = 0
      }
      list.append(button)
    }
    showBrain(who().name + '’s brain', scene.options[level === 2 ? 1 : 0].mask)
    present('ask', who().name, questionText)
    if (!app.cam.eye && !app.cam.pilot && level !== 5) look('pet')
  }
  function confirm(received, t) {
    const tag = [received.epoch, received.id, received.rev].join('-')
    if (tag === notice) return
    const update = lastUpdate(who())
    const ex = lessonAt(received.level, received.pick)
    if (!ex || (received.changed && (!update || received.rev === who().personality.rev))) return
    notice = tag
    pending = null
    open = 'reply-' + tag
    const same = !received.changed
    fadeAt = received.until + (same ? 0 : 1.5)
    // On a replacement the player saw the old lesson's actual result,
    // not the intermediate weights after the host removed that lesson.
    if (!same && shownNet?.rev === received.rev) update.net = shownNet
    shownNet = null
    showBrain(
      same ? 'Trying again' : who().name.length > 10 ? 'Lesson learned' : who().name + ' learned',
      ex.mask,
      same ? null : update,
    )
    if (!same) {
      $('resultLine').textContent = gain(update)
      if (!reduced.matches) {
        const paint = animateChange($('networkView'), update)
        paint(0)
        motion = { start: t, paint }
      }
    }
    present('learned', who().name, response(received))
  }
  function retryHere() {
    const b = app.me?.mind
    if (b?.prompt || b?.received || b?.consider) return true
    if (b?.waiting === 'passage') {
      revise()
      return true
    }
    if (b?.cross?.phase !== 'lesson') return false
    link.act('attempt', { id: b.cross.id, rev: who().personality.rev })
    return true
  }
  addEventListener('keydown', e => {
    if (app.failed) return
    if (!open || app.preview || $('modal').open || app.school?.active || e.metaKey || e.ctrlKey || e.altKey) return
    if (e.code === 'KeyJ' && dial.dataset.step !== 'learned') {
      e.preventDefault()
      if (!e.repeat) jack.click()
      return
    }
    if (dial.dataset.step === 'plan' && (e.code === 'Space' || e.key === 'Enter')) {
      e.preventDefault()
      if (!e.repeat) $('advise').click()
      return
    }
    if (dial.dataset.step !== 'ask') return
    const which = list.children[Number(e.key) - 1]
    if (!which) return
    e.preventDefault()
    if (!e.repeat) which.click()
  })
  function clock(s, c) {
    const live =
      c && c.phase !== 'fall' && s.span?.id === app.me.id && s.span?.begin != null && !s.cleared && !app.cam.eye
    beat.hidden = !live
    if (!live) return
    const sec = s.t - s.span.begin
    const locked = s.span.lock
    const lit = sec >= span.ready
    const stage = locked ? 'locked' : lit ? 'lit' : 'rising'
    beat.dataset.light = stage
    beat.querySelector('b').textContent = locked ? 'Brake locked' : !lit ? 'Gears turning' : 'Gold light'
    beat.querySelector('u').style.width = pct(lit ? Math.max(0, 1 - (c.progress || 0)) : Math.max(0, sec / span.ready))
  }

  function update(s) {
    const b = app.me.mind,
      c = b.cross
    clock(s, c)
    const active = !s.cleared && !s.waking && !s.locks && !app.preview
    if (active && (b.prompt || b.consider || b.received)) {
      hideRecovery()
      if (b.prompt) question(b.prompt)
      else if (b.consider) consider(b.consider)
      else confirm(b.received, s.t)
      return
    }
    clear()
    if (!active || s.t > fadeAt || !graph.classList.contains('leaving')) graph.hidden = true
    const atBridge = c?.phase === 'lesson'
    if (!active || s.garden || $('response').hidden || !(b.reason || atBridge || b.waiting === 'passage')) {
      hideRecovery()
      return
    }
    recovery.hidden = false
    buildAt(recovery)
    again.hidden = !canRedo()
    // Give the body fix priority if Pip describes a physical limitation.
    // Timing and indecision are worth coaching first, and so is another way over the bridge.
    recovery.classList.toggle('coach', !again.hidden && (b.waiting === 'passage' || (atBridge && c.miss !== 'stuck')))
    if (!again.hidden) {
      const label = remembered(who().examples, where(s)) ? 'Change advice' : 'Give advice'
      if (again.textContent !== label) again.innerHTML = icon('undo') + label
    }
  }
  return {
    hud: update,
    draw(t) {
      if (motion && motion.paint(t - motion.start)) motion = null
      if (pending) {
        const ratio = Math.max(0, Math.min(1, (pending.until - t) / (pending.until - pending.at)))
        $('ownPlan').style.setProperty('--left', String(ratio))
      }
    },
    clear,
    enterBuilder,
    retryHere,
    miss: b => (b.cross?.phase === 'lesson' ? misses[b.cross.miss] || 'Let’s try another way.' : ''),
    reflectHere(site, fact) {
      app.school.showHabits(fact.mask, fact)
      return true
    },
  }
}
