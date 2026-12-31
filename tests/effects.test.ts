// The short sounds that are made in code: what each of them starts. Nobody hears them in a test, so a change to one shows here,
// and its new lines are for whoever changed it to write down.
import assert from 'node:assert/strict'
import { mock, test } from 'node:test'
import { node, Speakers, started, type Node } from './speakers.ts'

Object.assign(globalThis, {
  __RECORDED__: [],
  document: { hidden: false, addEventListener() {} },
  AudioContext: Speakers,
})
const { Sound } = await import('../src/audio.ts'),
  effects = await import('../src/audio/effects.ts')
type Sound = InstanceType<typeof Sound>

/** The time on the pretended clock, which is not 0, so that a sound that forgets to ask for it is found out. */
const NOW = 100
/** What chance always says here. */
const CHANCE = 0.25
/** A page that has been touched, with nothing of the start left in the list of what is begun. */
function touched(...how: ConstructorParameters<typeof Sound>) {
  const sound = new Sound(...how)
  Object.assign(sound.start()!, { currentTime: NOW })
  started.length = 0
  return sound
}
/** The part of a `Sound` that nobody else may see. */
const inside = (sound: Sound, name: string): unknown => Reflect.get(sound, name)
const short = (n: number) => String(Number(n.toPrecision(5)))
/** How a number goes: `0.5>0.0001` is a fall from one to the other. The last of its times goes to `ends`. */
const course = ({ asked, value }: Node['gain'], starts: number, ends: number[]) =>
  asked.length
    ? asked
        .map(([how, to, at]) => {
          if (how === 'set' && at === starts) return short(to)
          ends.push(at)
          return `${how === 'exponential' ? '>' : ` ${how} `}${short(to)}`
        })
        .join('')
    : short(value)
/**
 * One sound in a line. A rush of air: `noise bandpass 1700 Q5, loud 0.5>0.0001, 0 to 0.05 s`. A tone: `triangle 240>520, loud
 * 0.14>0.0001, 0 to 0.07 s`. The seconds are from now to where it is stopped, and to where its changes end if that is another moment.
 */
function line(sound: Sound, s: Node) {
  const first = s.to[0] as Node,
    filter = first.kind === 'filter' ? first : undefined,
    gain = filter ? (filter.to[0] as Node) : first,
    [from = NOW, into = CHANCE] = s.from!,
    ends = [...(s.until ?? [])],
    what =
      s.kind === 'oscillator'
        ? `${s.type} ${course(s.frequency, from, ends)}`
        : s.buffer === inside(sound, 'noise')
          ? 'noise'
          : `recording at ${short(s.playbackRate.value)}`,
    through = filter ? ` ${filter.type} ${short(filter.frequency.value)} Q${short(filter.Q.value)}` : '',
    loud = course(gain.gain, from, ends),
    until = [...new Set(ends.map(t => short(t - NOW)))].join(' or ')
  assert.equal(into, CHANCE, 'the noise begins anywhere in its first second')
  return `${what}${through}, loud ${loud}, ${short(from - NOW)} to ${until || 'its end'}${until && ' s'}`
}
let clock = 1000
/** What a call starts, a line for each. It comes long after the one before, or in the same moment (`soon`). */
function starts(sound: Sound, call: (s: Sound) => void, soon = false) {
  if (!soon) clock += 1000
  started.length = 0
  mock.method(Math, 'random', () => CHANCE)
  mock.method(performance, 'now', () => clock)
  mock.timers.enable({ apis: ['setTimeout'] })
  try {
    call(sound)
    mock.timers.runAll()
  } finally {
    mock.timers.reset()
    mock.restoreAll()
  }
  return started.map(s => line(sound, s))
}

const EFFECTS: Record<string, [call: (s: Sound) => void, starts: string[]][]> = {
  bell: [
    [s => s.bell(0), ['sine 392>391.22, loud 0.13>0.0001, 0 to 0.7 s', 'sine 784>784, loud 0.05>0.0001, 0 to 0.35 s']],
    [
      s => s.bell(3),
      ['sine 587.34>586.16, loud 0.13>0.0001, 0 to 0.7 s', 'sine 1174.7>1174.7, loud 0.05>0.0001, 0 to 0.35 s'],
    ],
  ],
  bolt: [
    [
      s => s.bolt(),
      ['sine 720>280, loud 0.06>0.0001, 0 to 0.16 s', 'noise bandpass 2200 Q1.5, loud 0.06>0.0001, 0 to 0.12 s'],
    ],
    [
      s => s.bolt(0.5),
      ['sine 720>280, loud 0.03>0.0001, 0 to 0.16 s', 'noise bandpass 2200 Q1.5, loud 0.03>0.0001, 0 to 0.12 s'],
    ],
  ],
  boom: [
    [
      s => s.boom(1),
      ['noise lowpass 190 Q0.6, loud 0.7>0.0001, 0 to 0.8 s', 'sine 95>34, loud 0.4>0.0001, 0 to 0.7 s'],
    ],
    [
      s => s.boom(0.2, 0.5),
      ['noise lowpass 190 Q0.6, loud 0.21>0.0001, 0 to 0.44 s', 'sine 95>34, loud 0.12>0.0001, 0 to 0.42 s'],
    ],
  ],
  chord: [
    [
      s => s.chord(true),
      [
        'triangle 262>262, loud 0.09>0.0001, 0 to 0.9 s',
        'triangle 330>330, loud 0.09>0.0001, 0.12 to 1.02 s',
        'triangle 392>392, loud 0.09>0.0001, 0.24 to 1.14 s',
        'triangle 523>523, loud 0.09>0.0001, 0.36 to 1.26 s',
      ],
    ],
    [
      s => s.chord(false),
      [
        'triangle 262>262, loud 0.09>0.0001, 0 to 0.9 s',
        'triangle 220>220, loud 0.09>0.0001, 0.12 to 1.02 s',
        'triangle 175>175, loud 0.09>0.0001, 0.24 to 1.14 s',
        'triangle 131>131, loud 0.09>0.0001, 0.36 to 1.26 s',
      ],
    ],
  ],
  clang: [
    [
      s => s.clang(),
      [
        'triangle 1240>1180, loud 0.045>0.0001, 0 to 0.2 s',
        'triangle 1870>1800, loud 0.03>0.0001, 0 to 0.13 s',
        'noise bandpass 2400 Q2.5, loud 0.16>0.0001, 0 to 0.05 s',
      ],
    ],
    [
      s => s.clang(0.5),
      [
        'triangle 1240>1180, loud 0.0225>0.0001, 0 to 0.2 s',
        'triangle 1870>1800, loud 0.015>0.0001, 0 to 0.13 s',
        'noise bandpass 2400 Q2.5, loud 0.08>0.0001, 0 to 0.05 s',
      ],
    ],
  ],
  crack: [
    [
      s => s.crack(),
      [
        'noise bandpass 2150 Q5, loud 0.5>0.0001, 0 to 0.05 s',
        'noise bandpass 2150 Q5, loud 0.5>0.0001, 0.028 to 0.078 s',
        'noise bandpass 2150 Q5, loud 0.5>0.0001, 0.056 to 0.106 s',
        'noise bandpass 2150 Q5, loud 0.5>0.0001, 0.084 to 0.134 s',
      ],
    ],
  ],
  drum: [
    [
      s => s.drum(1),
      [
        'noise lowpass 780 Q0.72, loud 0.29>0.0001, 0 to 0.083 s',
        'sine 176>62, loud 0.32>0.0001, 0 to 0.16 s',
        'sine 91>72, loud 0.35>0.0001, 0 to 1.31 s',
        'sine 193>158, loud 0.095>0.0001, 0 to 0.53 s',
        'noise lowpass 210 Q0.55, loud 0.23>0.0001, 0.04 to 0.95 s',
        'sine 88>62, loud 0.065>0.0001, 0.245 to 1.495 s',
      ],
    ],
  ],
  deny: [[s => s.deny(), ['square 170>120, loud 0.18>0.0001, 0 to 0.11 s']]],
  flap: [
    [
      s => s.flap(),
      [
        'noise lowpass 520 Q0.6, loud 0.2>0.0001, 0 to 0.26 s',
        'noise bandpass 1500 Q0.7, loud 0.07>0.0001, 0.05 to 0.17 s',
      ],
    ],
  ],
  harpoons: [
    [
      s => s.harpoons(),
      [
        'noise bandpass 1500 Q1.2, loud 0.096>0.0001, 0 to 0.03 s',
        'noise bandpass 900 Q0.8, loud 0.1>0.0001, 0 to 0.22 s',
      ],
    ],
  ],
  hiss: [
    [
      s => s.hiss(),
      ['noise highpass 3000 Q0.5, loud 0.4>0.0001, 0 to 0.65 s', 'sine 95>45, loud 0.5>0.0001, 0 to 0.3 s'],
    ],
  ],
  horn: [
    [
      s => s.horn(),
      [
        'sawtooth 98>98.98, loud 0.1>0.0001, 0 to 1.1 s',
        'sawtooth 147>148.47, loud 0.1>0.0001, 0.02 to 1.12 s',
        'sawtooth 98>98.98, loud 0.1>0.0001, 0.9 to 2 s',
        'sawtooth 196>197.96, loud 0.1>0.0001, 0.92 to 2.02 s',
        'noise lowpass 300 Q0.7, loud 0.08>0.0001, 0 to 1.4 s',
      ],
    ],
  ],
  hum: [
    [s => s.hum(true), ['sine 98>196, loud 0.16>0.0001, 0 to 0.9 s', 'sine 147>294, loud 0.07>0.0001, 0 to 0.75 s']],
    [s => s.hum(false), ['sine 196>82, loud 0.16>0.0001, 0 to 0.9 s', 'sine 294>123, loud 0.07>0.0001, 0 to 0.75 s']],
  ],
  impact: [
    [
      s => s.impact(500),
      ['noise bandpass 930 Q0.9, loud 0.215>0.0001, 0 to 0.125 s', 'triangle 150>50, loud 0.06>0.0001, 0 to 0.135 s'],
    ],
    [
      s => s.impact(9000),
      ['noise bandpass 300 Q0.9, loud 0.89>0.0001, 0 to 0.35 s', 'triangle 150>50, loud 0.6>0.0001, 0 to 0.27 s'],
    ],
  ],
  pop: [
    [
      s => s.pop(),
      [
        'noise lowpass 1500 Q0.7, loud 0.7>0.0001, 0 to 0.09 s',
        'noise bandpass 2600 Q1.2, loud 0.35>0.0001, 0 to 0.03 s',
      ],
    ],
  ],
  pull: [
    [
      s => s.pull(),
      ['noise bandpass 1700 Q5, loud 0.5>0.0001, 0 to 0.05 s', 'triangle 240>520, loud 0.14>0.0001, 0 to 0.07 s'],
    ],
  ],
  roar: [
    [
      s => s.roar(),
      [
        'sawtooth 150>82, loud 0.12>0.0001, 0 to 0.65 s',
        'sawtooth 203>110, loud 0.06>0.0001, 0 to 0.6 s',
        'noise bandpass 620 Q0.9, loud 0.16>0.0001, 0 to 0.55 s',
      ],
    ],
    [
      s => s.roar(0.5),
      [
        'sawtooth 150>82, loud 0.06>0.0001, 0 to 0.65 s',
        'sawtooth 203>110, loud 0.03>0.0001, 0 to 0.6 s',
        'noise bandpass 620 Q0.9, loud 0.08>0.0001, 0 to 0.55 s',
      ],
    ],
  ],
  scatter: [
    [
      s => s.scatter(),
      [
        'noise bandpass 1850 Q5, loud 0.16>0.0001, 0.0075 to 0.0475 s',
        'noise bandpass 1850 Q5, loud 0.16>0.0001, 0.0425 to 0.0825 s',
        'noise bandpass 1850 Q5, loud 0.16>0.0001, 0.0775 to 0.1175 s',
        'noise bandpass 1850 Q5, loud 0.16>0.0001, 0.1125 to 0.1525 s',
      ],
    ],
    [
      s => s.scatter(0.5),
      [
        'noise bandpass 1850 Q5, loud 0.08>0.0001, 0.0075 to 0.0475 s',
        'noise bandpass 1850 Q5, loud 0.08>0.0001, 0.0425 to 0.0825 s',
        'noise bandpass 1850 Q5, loud 0.08>0.0001, 0.0775 to 0.1175 s',
        'noise bandpass 1850 Q5, loud 0.08>0.0001, 0.1125 to 0.1525 s',
      ],
    ],
  ],
  snap: [
    [s => s.snap(8), ['noise bandpass 1500 Q1.2, loud 0.12>0.0001, 0 to 0.03 s']],
    [s => s.snap(24, 0.5, 'stamp'), ['noise bandpass 1500 Q1.2, loud 0.06>0.0001, 0 to 0.03 s']],
  ],
  step: [[s => s.step(), ['noise bandpass 900 Q2, loud 0.16>0.0001, 0 to 0.045 s']]],
  swing: [
    [s => s.swing(), ['noise bandpass 950 Q0.9, loud 0.14>0.0001, 0 to 0.13 s']],
    [s => s.swing(true, 0.5), ['noise bandpass 420 Q0.9, loud 0.12>0.0001, 0 to 0.24 s']],
  ],
  thud: [
    [
      s => s.thud(1),
      ['noise lowpass 260 Q0.8, loud 0.55>0.0001, 0 to 0.19 s', 'triangle 90>55, loud 0.26>0.0001, 0 to 0.18 s'],
    ],
    [
      s => s.thud(0.2, 0.5),
      ['noise lowpass 468 Q0.8, loud 0.175>0.0001, 0 to 0.11 s', 'triangle 122>55, loud 0.074>0.0001, 0 to 0.116 s'],
    ],
  ],
  tick: [[s => s.tick(), ['noise bandpass 3600 Q8, loud 0.22>0.0001, 0 to 0.02 s']]],
  twang: [
    [
      s => s.twang(),
      ['triangle 210>105, loud 0.16>0.0001, 0 to 0.13 s', 'noise bandpass 1700 Q1.2, loud 0.12>0.0001, 0 to 0.1 s'],
    ],
    [
      s => s.twang(0.5),
      ['triangle 210>105, loud 0.08>0.0001, 0 to 0.13 s', 'noise bandpass 1700 Q1.2, loud 0.06>0.0001, 0 to 0.1 s'],
    ],
  ],
}
for (const [name, calls] of Object.entries(EFFECTS))
  test(`the sound ${name} is made as it was`, () => {
    for (const [call, made] of calls) assert.deepEqual(starts(touched(), call), made, String(call))
  })
test('every sound made in code is written down here', () => {
  // `snap` is a recording with a plain knock in its place, so it is not in that file.
  assert.deepEqual(Object.keys(EFFECTS).sort(), [...Object.keys(effects), 'snap'].sort())
})
test('a piece that goes in has its recording where there is one, a touch lower for a bigger piece', () => {
  const sound = touched()
  Reflect.set(sound, 'placed', {})
  assert.deepEqual(
    starts(sound, s => s.snap(8, 0.5)),
    ['recording at 0.995, loud 0.5, 0 to its end'],
  )
})
test('many of a kind in one moment are heard once, and only of the kinds that come in numbers', () => {
  const once = Object.keys(EFFECTS).filter(name => {
    const sound = touched(),
      [[call]] = EFFECTS[name]
    starts(sound, call)
    return !starts(sound, call, true).length
  })
  assert.deepEqual(once, ['crack', 'hiss', 'hum', 'impact', 'pop', 'pull', 'snap'])
})
test('a recording comes before the sound made in code', () => {
  const quiet = (own: string) => {
    const asked: string[] = [],
      sound = Object.assign(touched(), { own: (cue: string) => (asked.push(cue), cue === own) })
    const silent = Object.keys(EFFECTS).filter(name => !starts(sound, EFFECTS[name][0][0]).length)
    return [silent, asked]
  }
  const asked = ['deny', 'cloth', 'land', 'step', 'tick']
  assert.deepEqual(quiet('deny'), [['deny'], asked])
  assert.deepEqual(quiet('cloth'), [['flap'], asked])
  assert.deepEqual(quiet('land'), [['impact'], asked])
  assert.deepEqual(quiet('step'), [['step'], asked])
  assert.deepEqual(quiet('tick'), [['tick'], asked])
})
test('at Four Forts three of them are the fort’s own', () => {
  const sound = touched([], true),
    played: unknown[] = []
  sound.forts!.play = (...how) => void played.push(how)
  assert.deepEqual(
    Object.keys(EFFECTS).filter(name => !starts(sound, EFFECTS[name][0][0]).length),
    ['deny', 'impact', 'step'],
  )
  assert.deepEqual(played, [['wait'], ['land', 500 / 620], ['step']])
})
test('all but the buttons ring in a great room, and only the buttons are heard at the main menu', () => {
  const sound = touched(),
    echo = node(),
    ui = inside(sound, 'ui'),
    out = inside(sound, 'out')
  Object.defineProperty(sound.tides!, 'echo', { value: echo })
  for (const [name, [[call]]] of Object.entries(EFFECTS)) {
    starts(sound, call)
    assert.ok(started.length, name)
    for (const s of started) {
      const first = s.to[0] as Node,
        { to } = first.kind === 'filter' ? (first.to[0] as Node) : first
      // By comparison and not deepEqual, which would write out the whole of both.
      const right = name === 'deny' || name === 'tick' ? [ui] : [out, echo]
      assert.ok(to.length === right.length && right.every((n, i) => to[i] === n), name)
    }
  }
})
