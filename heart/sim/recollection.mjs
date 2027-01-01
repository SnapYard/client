// The scrapbook is a record, not a controller. No outcome, remembered
// phrase or lesson count is ever read by movement, scoring or the network.
// There is one exception. In the vault the keeper opens a gate for a
// companion who asked for their help at the bridge: see friend-gate.mjs.
import { feel, traits, attitudes } from './personality.mjs'
import { yardScenes } from './yard-lessons.mjs'
import { focus } from './interests.mjs'
import { help } from './friend-gate.mjs'
import { observations, plan, crossing, readChoice, lureStrength } from './paths.mjs'

export const sites = {
  arch: 'Drain Gate',
  drain: 'the gears',
  stairs: 'the climb',
  drive: 'the bridge',
  signal: 'the gold light',
  keeper: 'the keeper',
  sky: 'the gorge',
  passage: 'the vault',
  socket: 'the high socket',
  pair: 'Echo Walk',
  practice: 'practice',
  meadow: 'the Play Yard',
  roam: 'Roam',
  ...Object.fromEntries(Object.keys(yardScenes).map(s => [s, 'Green Isle'])),
}
const records = [
  'gearSwitch',
  'stairs',
  'keeper',
  'partner',
  'bridgeBrake',
  'ran',
  'fellEarly',
  'fellLate',
  'short',
  'thermal',
  'vent',
  'duct',
  'coil',
  'ring',
  'pair',
  'saved',
  'gearWeave',
  'gearWait',
  'yardBall',
  'yardPal',
]
const recalled = (v, defaultValue = 0) =>
  Number.isFinite(v) ? Math.max(0, Math.min(100, Math.round(v))) : defaultValue
const places = [...Object.keys(observations), 'meadow']
const playground = 19
const isPlace = v => typeof v === 'string' && Object.hasOwn(sites, v)
const direction = (net, mask, k, y) => {
  const p = feel(net, mask).values[k]
  return recalled(100 * (y ? p : 1 - p))
}
function moved(net, mirror, observe = plan) {
  if (mirror === 'meadow') return focus(attitudes(feel(net, playground).values, playground), playground).path
  if (mirror === 'signal') {
    const { delay } = crossing(net, observe)
    return delay > 0.43 ? 'hesitate' : 'sprint'
  }
  if (mirror === 'drive') {
    const { route, rush } = crossing(net, observe)
    return route === 'clock' && rush > 0.4 ? 'early' : route
  }
  return observe(net, mirror).path
}
export function readStory(raw, net) {
  const source = Array.isArray(raw?.lessons) ? raw.lessons.slice(-12) : []
  const lessons = net.memory.map(([mask, k, y]) => {
    const old = source.findLast(q => q && q.mask === mask && q.k === k && q.y === y)
    const links = Array.isArray(old?.links) ? [...new Set(old.links.filter(t => places.includes(t)))].slice(-12) : []
    return {
      mask,
      k,
      y,
      site: isPlace(old?.site) ? old.site : 'practice',
      links,
      before: old?.before == null ? null : recalled(old.before),
      after: old?.after == null ? null : recalled(old.after),
    }
  })
  const events = Array.isArray(raw?.events) ? [...new Set(raw.events.slice(-24).filter(v => records.includes(v)))] : []
  return { lessons, events }
}
export function annotate(story, net, next, op) {
  if (op.reset) return { lessons: [], events: [] }
  const { mask, trait: k, goal: y } = op
  const site =
    isPlace(op.site) &&
    (mask === observations[op.site] ||
      (op.site === 'pair' && mask === 32) ||
      ['meadow', 'roam'].includes(op.site) ||
      Object.hasOwn(yardScenes, op.site))
      ? op.site
      : 'practice'
  const links = places.filter(t => moved(net, t) !== moved(next, t))
  const row = {
    mask,
    k,
    y,
    site,
    links,
    before: direction(net, mask, k, y),
    after: direction(next, mask, k, y),
  }
  const lessons = [...story.lessons.filter(v => v.k !== k || v.mask !== mask), row].slice(-12)
  return { lessons, events: story.events }
}
export function stamp(w, m, event) {
  const profile = w.profiles.get(m.id)
  if (!profile || !records.includes(event) || profile.story.events.at(-1) === event) return
  const events = [...profile.story.events.filter(v => v !== event), event]
  profile.story = { ...profile.story, events }
  w.revision++
}
export function recordFinish(w, m) {
  const b = m.brain,
    c = b.cross
  if (w.stage === 0) stamp(w, m, w.brake != null ? 'gearSwitch' : b.path === 'patience' ? 'gearWait' : 'gearWeave')
  if (w.stage === 1 && b.path === 'switchback') stamp(w, m, 'stairs')
  if (w.stage === 2 && c)
    stamp(
      w,
      m,
      c.path === 'duet' ? (w.span?.helper != null ? 'partner' : 'keeper') : c.path === 'brake' ? 'bridgeBrake' : 'ran',
    )
  if (w.stage === 3 && b.path === 'thermal') stamp(w, m, 'thermal')
  if (w.stage === 4) stamp(w, m, w.charged ? (b.path === 'spiral' ? 'ring' : 'coil') : b.path)
}

// Which lesson can honestly explain a decision? An exact situation can
// recall its own lesson. A different place needs evidence of transfer:
// that update must actually have changed a prediction there.
export function influence(net, story, site, mask = observations[site]) {
  if (!net || !story || mask == null) return null
  const values = feel(net, mask).values
  const relevant = r => {
    if (r.mask !== mask && !r.links.includes(site)) return false
    if ((r.y ? values[r.k] : 1 - values[r.k]) <= 0.59) return false
    if (site === 'meadow' || site === 'roam') {
      const neutral = values.slice()
      neutral[r.k] = 0.5
      const activity = v => {
        const mood = attitudes(v, mask)
        return site === 'meadow' ? focus(mood, mask).path : mood.attention + ':' + mood.visit
      }
      if (r.mask !== mask && mask !== playground) return false
      return activity(values) !== activity(neutral)
    }
    if (!places.includes(site)) return false
    const actual = (n, where) => plan(n, where, where === site ? mask : observations[where])
    const neutral = (n, where) => {
      if (where !== site) return actual(n, where)
      const untrained = values.slice()
      untrained[r.k] = 0.5
      return readChoice(site, mask, untrained)
    }
    return moved(net, site, actual) !== moved(net, site, neutral)
  }
  const entry = story.lessons.findLast(relevant)
  if (!entry) return null
  return {
    k: entry.k,
    y: entry.y,
    tag: traits[entry.k][entry.y],
    from: entry.site,
    mask: entry.mask,
    strength: direction(net, mask, entry.k, entry.y),
    transfer: entry.site !== site && entry.links.includes(site),
  }
}

const routes = {
  alone: ['arch', 'key', 'I can go by myself.'],
  together: ['arch', 'home', 'Come with me?'],
  release: ['drain', 'switch', 'What’s that blue button?'],
  patience: ['drain', 'gear', 'Wait for a gap…'],
  weave: ['drain', 'gear', 'I see a way through!'],
  switchback: ['stairs', 'stairs', 'Smaller steps over there!'],
  scramble: ['stairs', 'core', 'Straight up. I’ve got this!'],
  brake: ['drive', 'switch', 'That blue lever moves!'],
  early: ['drive', 'plank', 'I can make it now!'],
  clock: ['drive', 'plank', 'Still moving…'],
  hesitate: ['signal', 'light', 'Should I go?'],
  sprint: ['signal', 'light', 'Gold! Now!'],
  duet: ['keeper', 'keeper', 'Maybe they can help!'],
  direct: ['sky', 'wing', 'All the way across!'],
  thermal: ['sky', 'wind', 'Warm air! I can ride it!'],
  compare: ['passage', 'spark', 'The spark or the keeper?'],
  duct: ['passage', 'spark', 'I’ll follow that glint.'],
  vent: ['passage', 'keeper', 'They know another way!'],
  spiral: ['socket', 'wind', 'I’ll circle up on the breeze.'],
  ascend: ['socket', 'coil', 'It’s straight above me!'],
  lead: ['pair', 'feet', 'I’ll meet you there!'],
  match: ['pair', 'feet', 'I’ll match your steps.'],
}
const again = {
  release: ['gearSwitch', 'That button stopped them!'],
  brake: ['gearSwitch', 'Blue stopped the gears!'],
  switchback: ['stairs', 'Those steps worked before.'],
  duet: ['keeper', 'My friend helped last time!'],
  vent: ['keeper', 'My friend from the bridge!'],
  thermal: ['short', 'I fell short. Try the breeze!'],
  spiral: ['thermal', 'Warm air lifted me before!'],
  clock: ['fellEarly', 'I went too soon last time.'],
  sprint: ['fellLate', 'Last time I waited too long!'],
}
// Why the keeper's gate is shut, and what would open it.
const shutGate = ['Shut! They only open it for a friend.', 'I should ask for their help at the bridge first.']
export function decision(w, m, path, scene) {
  const [site, icon, first] = routes[path]
  const { story } = w.profiles.get(m.id)
  const mask = scene ?? observations[site]
  const prior = again[path]
  const recall = prior && story.events.includes(prior[0])
  const link = influence(m.personality, story, site, mask)
  const choice = m.brain?.resolved
  const learned = choice?.path === path && choice.mask === mask && choice.rev === m.personality.rev ? choice : null
  const note = recall ? 'I remember' : learned ? traits[learned.k][learned.goal] : link ? link.tag : ''
  const line = recall ? prior[1] : first
  const fact = { site, icon, line, note, mask, link, path, rev: m.personality.rev }
  if (learned) {
    const { source, k, goal, score } = learned
    fact.transfer = { source, k, goal, score, mask, path }
  }
  return fact
}

function say(w, m, fact, life = 2.75) {
  m.idea = { ...fact, at: w.t, until: w.t + life }
}
export function reflect(w, m) {
  const b = m.brain,
    c = b.cross
  if (b.prompt || b.consider || b.received?.until > w.t || w.waking != null || w.cleared || m.pet.sleep) {
    m.idea = null
    return
  }
  if (m.idea && w.t > m.idea.until) m.idea = null
  if (c?.phase === 'lesson' && b.missed !== c.id) {
    b.missed = c.id
    if (c.miss === 'early' || c.miss === 'late') stamp(w, m, c.miss === 'early' ? 'fellEarly' : 'fellLate')
    b.lastIdea = null
    m.idea = null
  }
  if (b.reason) {
    if (b.offer === 'direct' && !b.rememberedShort) {
      b.rememberedShort = true
      stamp(w, m, 'short')
    }
    if (!b.sawReason) {
      b.sawReason = true
      const text = b.reason
      const type = /eye|behind me|see|view/i.test(text)
        ? 'eye'
        : /jaw|snout|mouth|bite/i.test(text)
          ? 'jaw'
          : /wing|lift|fly|far side|\bshort\b|air/i.test(text)
            ? 'wing'
            : /leg|feet|foot|weight|tip|heavy|ankle/i.test(text)
              ? 'feet'
              : 'gear'
      const line = {
        eye: 'I can’t see it!',
        jaw: 'I can’t get a grip.',
        wing: 'Oof! I need more lift.',
        feet: 'Whoa! Help me balance!',
        gear: 'Hmm. I’m stuck.',
      }[type]
      say(w, m, { icon: type, line, fix: true }, 2.6)
    }
    return
  }
  if (b.mode === 'answer' || b.mode === 'wait' || b.mode === 'stay') return
  if (b.yard) return
  if (b.mode === 'point' || b.mode === 'follow' || b.mode === 'roam') {
    if (b.nav?.misses && !b.unsure) {
      b.unsure = true
      say(w, m, { icon: 'eye', line: 'Is there a way around?', site: 'roam' }, 1.8)
    } else if (b.detour && !b.foundWay && b.nav?.turns > 1) {
      b.foundWay = true
      say(w, m, { icon: 'feet', line: 'I’ll go around!', site: 'roam' }, 1.9)
    } else if (b.decision && b.decision !== b.thoughtOf) {
      b.thoughtOf = b.decision
      const d = b.decision,
        scene = d.mood.scene
      if ((m.nextRoamIdea || 0) > w.t) return
      const [icon, line] = d.mood.visit
        ? ['keeper', 'A new friend!']
        : d.mask & 4
          ? ['gear', 'Careful. Sharp teeth!']
          : d.mask & 8
            ? ['wing', 'That’s a long way down.']
            : d.mask & 1
              ? ['key', 'Something shiny!']
              : d.mood.attention === 'owner'
                ? ['home', 'I’ll stay with you.']
                : ['eye', 'What’s over there?']
      const link = influence(m.personality, w.profiles.get(m.id).story, 'roam', scene)
      say(w, m, { icon, line, site: 'roam', mask: scene, link, note: link?.tag }, 2.3)
      m.nextRoamIdea = w.t + 10
    }
    return
  }
  if (c?.phase === 'fall') {
    if (b.fell !== c.since) {
      b.fell = c.since
      say(w, m, { icon: 'splash', line: c.early ? 'Too soon!' : 'Whoa!', site: c.early ? 'drive' : 'signal' }, 1.2)
    }
    return
  }
  if (c?.phase === 'lesson') return
  let path = b.waiting === 'arch' ? 'together' : b.waiting === 'passage' ? 'compare' : c?.path || b.path
  // Show recognition while the keeper is still in view. Announce the
  // preference early only if even the brightest opposing lure cannot flip it.
  if (b.fork?.steady > 0.61 && Math.abs(b.fork.bias) > lureStrength && !b.waiting) path = b.fork.side
  if (c?.path === 'clock')
    path = c.aligned ? (c.delay > 0.43 ? 'hesitate' : 'sprint') : c.rush > 0.4 ? 'early' : 'clock'
  const keeper = (line, life) => say(w, m, { icon: 'keeper', line, site: 'passage' }, life)
  if (b.asked && !b.sawHelp && w.t - w.friendAsked > help.grip) {
    b.sawHelp = true
    keeper('They’re opening it for me!', 2.4)
  } else if (b.asked && b.outlet === 1 && !b.thanked) {
    b.thanked = true
    keeper('Thanks, friend!', 2.2)
  } else if (b.shut?.looked > 0 && (b.told ?? 0) < shutGate.length) {
    if (!m.idea || !b.told) {
      b.told ??= 0
      keeper(shutGate[b.told++], 3)
    }
  } else if (path && routes[path] && b.lastIdea !== path && !(b.shut && m.idea)) {
    b.lastIdea = path
    const fact = decision(w, m, path, w.pier ? (m.lane.lit < 2 ? 32 : 34) : undefined)
    // No lesson sent Pip this way: the gate was shut.
    if (b.shut) Object.assign(fact, { note: '', link: null, transfer: undefined })
    say(w, m, fact, c?.phase === 'count' ? 1.2 : 2.7)
  } else if (!m.idea && b.grabAt != null && !b.happyCarry) {
    b.happyCarry = true
    if (b.age - b.grabAt < 1.4 && w.stage !== 1)
      say(
        w,
        m,
        {
          icon: w.stage === 4 ? 'spark' : 'key',
          line: 'I’ve got it!',
          site: w.stage === 4 ? 'passage' : 'drain',
        },
        1.8,
      )
  }
}
