/**
 * Measures recordings, for whoever makes them and cannot listen: how loud, how sudden, how bright, how well a loop joins, and
 * whether anything in it hums. No network calls. Needs ffmpeg.
 *
 *   node audio/measure.mjs takes/forge/air-a-1.mp3            one file, or several
 *   node audio/measure.mjs --loops takes/forge/air-*.mp3      with the join, as something that repeats
 *   node audio/measure.mjs --cuts forge temple                every cut in src/audio/<name>-cuts.ts
 *
 * A hum is a narrow line that stands out of the noise around it and stays. Two numbers say so. `held` is the longest that any
 * one line keeps more than HELD dB above its surroundings, in seconds, and `line` is how far the worst line stands out of the
 * average of the whole cut. What is more than 60 dB under the cut itself cannot be heard, and does not count. A bed that goes on for as long as you are in a room passes with held at most 2 and line at most 5.
 */
import { execFileSync, spawnSync } from 'node:child_process'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

export const RATE = 44100
/** What a line may stand out by for a moment, for how many seconds, and what it may stand out by in all. */
export const HELD = 8,
  SECONDS = 2,
  LINE = 5
const HERE = dirname(fileURLToPath(import.meta.url)),
  SOUNDS = join(HERE, '../public/assets/sounds')
const dB = power => 10 * Math.log10(power + 1e-14)

/** Both sides of a recording, or of part of it. */
export function read(file, start = 0, length = 0) {
  const part = [...(start ? ['-ss', `${start}`] : []), ...(length ? ['-t', `${length}`] : [])],
    raw = execFileSync(
      'ffmpeg',
      ['-v', 'error', ...part, '-i', file, '-ac', '2', '-ar', `${RATE}`, '-f', 'f32le', '-'],
      {
        maxBuffer: 2e9,
      },
    ),
    all = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length)),
    n = all.length / 2,
    left = new Float32Array(n),
    right = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    left[i] = all[2 * i]
    right[i] = all[2 * i + 1]
  }
  return { left, right, mono: left.map((x, i) => (x + right[i]) / 2) }
}

function fft(re, im) {
  const n = re.length
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) {
      ;[re[i], re[j]] = [re[j], re[i]]
      ;[im[i], im[j]] = [im[j], im[i]]
    }
  }
  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1,
      turn = (-2 * Math.PI) / size
    for (let k = 0; k < half; k++) {
      const c = Math.cos(turn * k),
        s = Math.sin(turn * k)
      for (let p = k; p < n; p += size) {
        const q = p + half,
          x = re[q] * c - im[q] * s,
          y = re[q] * s + im[q] * c
        re[q] = re[p] - x
        im[q] = im[p] - y
        re[p] += x
        im[p] += y
      }
    }
  }
}
const N = 8192,
  HOP = 2048,
  WINDOW = Float64Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N))
/** The power in every band of 5.4 Hz, a row for each 46 ms. */
export function spectra(x) {
  const rows = []
  for (let at = 0; at + N <= x.length; at += HOP) {
    const re = new Float64Array(N),
      im = new Float64Array(N)
    for (let i = 0; i < N; i++) re[i] = x[at + i] * WINDOW[i]
    fft(re, im)
    rows.push(Float64Array.from({ length: N / 2 }, (_, k) => re[k] ** 2 + im[k] ** 2))
  }
  return rows
}
const mean = rows => {
  const out = new Float64Array(N / 2)
  for (const r of rows) for (let k = 0; k < out.length; k++) out[k] += r[k] / rows.length
  return out
}
const LOW = Math.ceil((35 * N) / RATE),
  HIGH = Math.floor((9000 * N) / RATE)
/** How far each band stands out of the middle of those around it, in dB. `least` is the power that can be heard. */
function standing(p, least) {
  const out = new Float64Array(p.length).fill(-99)
  for (let k = LOW; k < HIGH; k++) {
    if (p[k] < least) continue
    const reach = Math.max(9, Math.round(k * 0.14)),
      step = Math.max(1, Math.floor(reach / 24)),
      round = []
    for (let j = Math.max(2, k - reach); j <= k + reach && j < p.length; j += step)
      if (Math.abs(j - k) > 2) round.push(p[j])
    round.sort((a, b) => a - b)
    out[k] = dB(p[k]) - dB(round[round.length >> 1])
  }
  return out
}
/** The line that is held longest, and the one that stands out most from the whole. */
export function hum(x) {
  const rows = spectra(x),
    whole = mean(rows),
    least = whole.reduce((a, b) => a + b, 0) * 1e-6,
    all = standing(whole, least),
    second = Math.round(RATE / HOP),
    run = new Float64Array(N / 2),
    worst = { held: 0, at: 0, line: -99, hertz: 0 }
  for (let k = LOW; k < HIGH; k++)
    if (all[k] > worst.line) Object.assign(worst, { line: all[k], hertz: (k * RATE) / N })
  const step = Math.round(second / 4)
  for (let r = 0; r + second <= rows.length; r += step) {
    const now = standing(mean(rows.slice(r, r + second)), least),
      was = run.slice()
    for (let k = LOW; k < HIGH; k++) {
      // It may waver by a band to either side.
      run[k] = now[k] > HELD ? 1 + Math.max(was[k - 1], was[k], was[k + 1]) : 0
      const held = run[k] ? 1 + ((run[k] - 1) * step * HOP) / RATE : 0
      if (held > worst.held) Object.assign(worst, { held, at: (k * RATE) / N })
    }
  }
  return { ...worst, passes: worst.held <= SECONDS && worst.line <= LINE }
}

const power = (x, from, to) => {
  let sum = 0
  for (let i = Math.max(0, from); i < Math.min(x.length, to); i++) sum += x[i] * x[i]
  return sum / Math.max(1, to - from)
}
const EDGES = [20, 150, 500, 1500, 3000, 6000, 16000]
const bandsOf = p => {
  const all = p.reduce((a, b) => a + b, 0)
  return EDGES.slice(1).map((to, i) => {
    let sum = 0
    for (let k = Math.ceil((EDGES[i] * N) / RATE); k < (to * N) / RATE; k++) sum += p[k]
    return dB(sum / all)
  })
}
/** Loudness and the true peak, as broadcasters measure them. */
export function loudness(file, start = 0, length = 0) {
  const part = [...(start ? ['-ss', `${start}`] : []), ...(length ? ['-t', `${length}`] : [])],
    said = spawnSync('ffmpeg', [
      '-hide_banner',
      ...part,
      '-i',
      file,
      '-af',
      'ebur128=peak=true',
      '-f',
      'null',
      '-',
    ]).stderr.toString(),
    end = said.slice(said.lastIndexOf('Summary'))
  return { lufs: +(end.match(/I:\s+(-?[\d.]+)/)?.[1] ?? NaN), peak: +(end.match(/Peak:\s+(-?[\d.]+)/)?.[1] ?? NaN) }
}
/**
 * How a cut of so many samples joins its own start. The game plays on past the end from the start, so the two have to be the same
 * sound: `match` is 1 where what follows the end in the file is just what follows the start. `level` is how much louder the first
 * 100 ms are than the last, and `spectrum` the most that a band changes from the last second to the first, both in dB.
 * It is read from a little before, because the first moment after a jump into an MP3 is not decoded right.
 */
function seam(file, start, n) {
  const pad = Math.min(start, 0.1),
    { mono } = read(file, start - pad, n / RATE + 2 * pad),
    from = Math.round(pad * RATE),
    end = Math.min(from + n, mono.length),
    tenth = RATE / 10
  let both = 0,
    here = 1e-12,
    there = 1e-12
  for (let i = 0; i < 2000; i++) {
    both += mono[from + i] * (mono[end + i] ?? 0)
    here += mono[from + i] ** 2
    there += (mono[end + i] ?? 0) ** 2
  }
  const first = bandsOf(mean(spectra(mono.slice(from, from + RATE)))),
    last = bandsOf(mean(spectra(mono.slice(end - RATE, end))))
  return {
    match: both / Math.sqrt(here * there),
    level: dB(power(mono, from, from + tenth)) - dB(power(mono, end - tenth, end)),
    spectrum: Math.max(...last.slice(0, 5).map((v, i) => Math.abs(v - first[i]))),
  }
}

export function measure(file, start = 0, length = 0) {
  const { left, right, mono } = read(file, start, length),
    n = mono.length,
    rows = spectra(mono),
    // Every 5 ms, over 20 ms.
    beat = Math.round(RATE / 200),
    level = Array.from({ length: Math.floor(n / beat) }, (_, i) => dB(power(mono, i * beat, (i + 4) * beat))),
    top = Math.max(...level),
    peak = level.findIndex(v => v > top - 3),
    quiet = level.slice(0, peak + 1).findLastIndex(v => v < top - 20),
    jump = Math.max(0, ...level.slice(4).map((v, i) => (v > top - 25 ? v - Math.max(level[i], -90) : 0)))
  let side = 0
  for (let i = 0; i < n; i++) side += ((left[i] - right[i]) / 2) ** 2 / n
  return {
    seconds: n / RATE,
    ...loudness(file, start, length),
    /** Milliseconds from 20 dB under the loudest moment to 3 under it, and the most dB that it rises in 20. */
    rise: (peak - quiet) * 5,
    jump,
    side: dB(side / power(mono, 0, n)),
    bands: bandsOf(mean(rows)),
    hum: hum(mono),
    seam: seam(file, start, n),
    course: Array.from({ length: Math.floor(n / RATE) }, (_, i) => dB(power(mono, i * RATE, (i + 1) * RATE))),
  }
}

const cell = (x, wide = 6, digits = 1) => x.toFixed(digits).padStart(wide)
function line(name, m, loops) {
  const { hum: h, seam: s } = m
  console.log(
    `${name.padEnd(22)}${cell(m.seconds)}s ${cell(m.lufs)} LUFS ${cell(m.peak)} dBTP  ${cell(Math.max(...m.course), 5)} dB in its loudest second  rise ${cell(m.rise, 5, 0)} ms  jump ${cell(m.jump, 4, 0)}` +
      `  bands ${m.bands.map(b => cell(b, 4, 0)).join('')}` +
      (loops
        ? `  held ${cell(h.held, 4)}s at ${cell(h.at, 5, 0)}  line ${cell(h.line, 4)} at ${cell(h.hertz, 5, 0)}  ${h.passes ? 'no hum' : 'HUMS'}  joins ${s.match.toFixed(3)}, ${cell(s.level, 5)} dB, spectrum ${s.spectrum.toFixed(1)} dB`
        : ''),
  )
}
/** The cuts of `src/audio/<name>-cuts.ts`, each with its file, which that names in FILES. */
export async function cutsIn(name) {
  const all = await import(pathToFileURL(join(HERE, `../src/audio/${name}-cuts.ts`)).href)
  return Object.entries(all).flatMap(([bank, cuts]) => {
    const file = FILES[name]?.[bank]
    return file
      ? Object.entries(cuts).flatMap(([cut, at]) =>
          Array.isArray(at[0])
            ? at.map((a, i) => ({ bank, name: cut + i, file, start: a[0], length: a[1] }))
            : [{ bank, name: cut, file, start: at[0], length: at[1] }],
        )
      : []
  })
}
/** Those that go on for as long as somebody is there. */
const LOOPS = [
  'air',
  'lap',
  'lava',
  'hearth',
  'cave',
  'hull',

  'wash',
  'hush',
  'fire',
  'surf',
  'idle',
  'power',
  'wake',
  'falls',
  'crater',
  'engine',
  'wind',
  'canvas',
  'rigging',
  'clocks',
  'chain',
]
const FILES = {
  temple: {
    TEMPLE: 'temple.mp3',
    SAHRA: 'priestess-sahra.mp3',
    HALL: 'stone-hall.mp3',
    VAULT: 'stone-vault.mp3',
    PAIRS: 'sun-wall.mp3',
    SOLVED: 'sun-wall-whole.mp3',
  },
  forge: {
    ODELL: 'forgemaster-odell.mp3',
    HALL: 'forge-hall.mp3',
    DOCK: 'forge-dock.mp3',
    MOLDS: 'forge-floor.mp3',
    WHOLE: 'forge-floor-whole.mp3',
    GATE: 'forge-gate.mp3',
    STEAM: 'forge-steam.mp3',
    ENGINE: 'forge-engine.mp3',
  },
  tide: { TIDES: 'tides.mp3', FINN: 'captain-finn.mp3' },
  skyworks: { WREN: 'rigger-wren.mp3', HALL: 'hangar-hall.mp3', DOME: 'star-dome.mp3', SHUTTER: 'great-shutter.mp3' },
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2),
    loops = args.includes('--loops'),
    names = args.filter(a => !a.startsWith('--'))
  console.log(`bands are dB of the whole, from ${EDGES.join(', ')} Hz`)
  if (args.includes('--cuts'))
    for (const name of names)
      for (const c of await cutsIn(name))
        line(`${c.bank}.${c.name}`, measure(join(SOUNDS, c.file), c.start, c.length), LOOPS.includes(c.name))
  else for (const f of names) line(basename(f, '.mp3'), measure(f), loops)
}
