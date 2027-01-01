// A lesson is an example given at a particular obstacle. The host supplies
// the situation and accepts only a disposition, never a route or weights.
import { plan, crossing, observations } from './paths.mjs'
import { shape, readPersonality, traits } from './personality.mjs'
import { readStory, annotate } from './recollection.mjs'

function example(id, site, trait, goal, action) {
  return { id, site, trait, goal, mask: observations[site], name: traits[trait][goal], action }
}
export const scenes = [
  {
    place: 'The gears',
    question: 'How do I get past those gears?',
    options: [
      example('bold', 'drain', 0, 1, 'Tell @ to dash between the gears'),
      example('cautious', 'drain', 0, 0, 'Tell @ to be very careful around the gears'),
      example('curious', 'drain', 1, 1, 'Tell @ to check out the surroundings'),
    ],
  },
  {
    place: 'The climb',
    question: 'How do I get this heavy core up there?',
    options: [
      example('bold', 'stairs', 0, 1, 'Encourage @ to climb straight up'),
      example('cautious', 'stairs', 0, 0, 'Show @ the smaller steps on the side'),
    ],
  },
  {
    place: 'The falling bridge',
    question: 'How do I get across before the bridge falls?',
    options: [
      example('bold', 'signal', 0, 1, 'Tell @ to race across the bridge'),
      example('curious', 'drive', 1, 1, 'Ask @ to look around for a brake'),
      example('friendly', 'keeper', 3, 1, 'Help @ talk to the keeper'),
    ],
  },
  {
    place: 'The gorge',
    question: 'How should I cross the gorge?',
    options: [
      example('bold', 'sky', 0, 1, 'Tell @ to fly straight for the latch'),
      example('curious', 'sky', 1, 1, 'Ask @ to explore the warm air on the left'),
    ],
  },
  {
    place: 'The fork',
    question: 'Which way to the spark?',
    options: [
      example('focused', 'passage', 1, 0, 'Tell @ to follow the gold trail into the tunnel'),
      example('friendly', 'passage', 3, 1, 'Help @ ask the keeper for a way in'),
    ],
  },
  {
    place: 'Echo Walk',
    question: 'How should we light the pads?',
    options: [
      example('close', 'pair', 2, 1, 'Show @ how to match your steps'),
      example('independent', 'pair', 2, 0, 'Tell @ to run ahead to the next pad'),
    ],
  },
]
// A failed final ascent can replace the vault example without undoing
// the powered cradle. It uses the same slot, even with a different body.
export const socketLesson = {
  place: 'The high socket',
  question: 'How can I reach that socket?',
  options: [
    example('rise', 'socket', 0, 1, 'Encourage @ to fly straight up'),
    example('rings', 'socket', 1, 1, 'Ask @ to explore the glowing rings'),
  ],
}
export const sceneFor = q => (q.socket ? socketLesson : scenes[q.level])
export const advice = (example, name) => example.action.replace('@', () => name)
export const bonus = ex => (ex.id === 'close' ? 'Closeness' : ex.id === 'independent' ? 'Independence' : ex.name)
export const lessonAt = (level, pick) =>
  scenes[level]?.options.find(o => o.id === pick) ||
  (level === 4 ? socketLesson.options.find(o => o.id === pick) : undefined)
export const remembered = (examples, level) => examples?.rows?.find(row => row.level === level)?.pick
export const where = w => (w.pier || w.echoWalk ? 5 : w.stage)

// A demonstration may contrast two habits. Looking around means slowing
// down if a strong urge to rush drowns out curiosity. Check the learned
// preference only. Never rehearse a physical result like clearing a jump.
function contrast(net, { site, trait, goal }) {
  const path = plan(net, site).path
  switch (site) {
    case 'drain':
      if (trait === 1) return path === 'release' ? null : [0, 0]
      if (path === 'release') return [1, 0]
      if (path !== (goal ? 'weave' : 'patience')) return [2, 1 - goal]
      break
    case 'stairs':
      if (path !== (goal ? 'scramble' : 'switchback')) return [1, 1 - goal]
      break
    case 'drive':
    case 'signal':
      if (crossing(net).route === 'duet') return [3, 0, observations.keeper]
      if (site === 'signal' && plan(net, 'drive').path === 'brake') return [1, 0, observations.drive]
      if (site === 'drive' && path !== 'brake') return [0, 0]
      break
    case 'keeper':
      if (path !== 'duet') return [2, 1]
      break
    case 'socket':
    case 'sky':
      if (trait === 1 && path !== (site === 'socket' ? 'spiral' : 'thermal')) return [0, 0]
      if (trait === 0 && path !== (site === 'socket' ? 'ascend' : 'direct')) return [1, 0]
      break
    case 'passage':
      if (trait === 1 && path !== 'duct') return [3, 0]
      if (trait === 3 && path !== 'vent') return [1, 1]
      break
    case 'pair':
      if (path !== (goal ? 'match' : 'lead')) return [0, 1 - goal]
  }
  return null
}

export function demonstrate(net, ex, seed) {
  const { mask, trait, goal } = ex
  const first = shape(net, mask, trait, goal, seed).next
  let next = first
  // Usually the first gradient is enough. Older saves can hold a mix of
  // strong and conflicting habits from the free-practice version.
  for (let pass = 0; pass < 4; pass++) {
    const cue = contrast(next, ex)
    if (!cue) break
    const [k, y, m = mask] = cue
    next = shape(next, m, k, y, seed, { outputOnly: true }).next
  }
  // Only the example the player chose enters long-term rehearsal.
  return next === first ? first : { ...first, params: next.params }
}

// Keep the pre-course weights for players bringing an older Heart. Only
// the picked examples are replayed when a lesson is replaced. A failed
// experiment cannot secretly reinforce a trait or erase a different level.
export function readExamples(raw, net, seed) {
  const rows = []
  if (Array.isArray(raw?.rows))
    for (const row of raw.rows.slice(0, scenes.length)) {
      if (Number.isInteger(row?.level) && lessonAt(row.level, row.pick) && !rows.some(r => r.level === row.level))
        rows.push({ level: row.level, pick: row.pick })
    }
  if (!rows.length || !raw.base) return { rows: [] }
  const base = readPersonality(raw.base, seed)
  // Once a graduate learns at home, those weights become the starting
  // point for any new expedition. Remember the old choices without
  // rehearsing them twice when the trainer changes a later example.
  const settled = Number.isInteger(raw.settled) && raw.settled > 0 && raw.settled <= rows.length ? raw.settled : 0
  if (net.count !== base.count + rows.length - settled) return { rows: [] }
  return {
    base,
    lessons: readStory({ lessons: raw.lessons }, base).lessons,
    rows,
    ...(settled ? { settled } : {}),
  }
}

export function teachExample(profile, level, pick) {
  const { personality: net, story, who } = profile
  const { base = net, lessons = story.lessons, rows = [], settled: earlier = 0 } = profile.examples || {}
  const keep = rows.filter(r => r.level !== level)
  const settled = rows.slice(0, earlier).filter(r => r.level !== level).length
  const examples = { base, lessons, rows: [...keep, { level, pick }], ...(settled ? { settled } : {}) }
  let last = net,
    memory = story
  if (keep.length !== rows.length) {
    last = base
    memory = { lessons, events: story.events }
    for (const row of keep.slice(settled)) {
      const ex = lessonAt(row.level, row.pick)
      const after = demonstrate(last, ex, who.seed)
      memory = annotate(memory, last, after, ex)
      last = after
    }
  }
  const ex = lessonAt(level, pick)
  const personality = demonstrate(last, ex, who.seed)
  personality.rev = net.rev + 1
  return { personality, story: annotate(memory, last, personality, ex), examples }
}
