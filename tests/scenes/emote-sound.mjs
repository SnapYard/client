import { existsSync } from 'node:fs'
import { CUES, DANCE, EFFECTS, effectsFor } from '../../src/audio/emote-cuts.ts'
import { MOVES, DANCE_SECONDS } from '../../src/core/emotes.ts'
import { travel, begin, frames, plainName, wait } from './help.mjs'

const have = name => existsSync(new URL('../../public/assets/sounds/' + name, import.meta.url))
export const soundPresent = have(DANCE) && have(EFFECTS)

// Monitor actual decoded buffers in the muted test browser.
export function watchEmotes() {
  window.heard = []
  const stop = AudioBufferSourceNode.prototype.stop
  const sources = new WeakMap()
  AudioBufferSourceNode.prototype.stop = function (at) {
    const item = sources.get(this)
    if (item) item.until = at ?? this.context.currentTime
    return stop.apply(this, arguments)
  }
  const wire = AudioNode.prototype.connect,
    start = AudioBufferSourceNode.prototype.start
  const gains = new WeakMap()
  AudioNode.prototype.connect = function (to, ...args) {
    if (to instanceof GainNode) {
      if (this instanceof MediaElementAudioSourceNode) window.songLevel = to.gain
      if (this instanceof AudioBufferSourceNode) gains.set(this, to.gain)
    }
    return wire.call(this, to, ...args)
  }
  AudioBufferSourceNode.prototype.start = function (...args) {
    if ((this.loop && this.loopEnd === 16) || Math.abs(this.buffer?.duration - 17.75) < 0.075) {
      const [when, offset, duration] = args
      const ctx = this.context,
        lead = Math.min(0.18, (ctx.outputLatency || 0) + (ctx.baseLatency || 0))
      const entry = {
        when,
        offset,
        duration,
        clock: game.sim.time,
        loop: this.loop,
        lead,
        seconds: this.buffer.duration,
        clip: this.buffer,
        level: gains.get(this),
        ended: false,
        ctx,
      }
      sources.set(this, entry)
      window.heard.push(entry)
      this.addEventListener('ended', () => (entry.ended = true))
    }
    return start.apply(this, args)
  }
}

const pick = async (page, move) => {
  await page.keyboard.press('Period')
  await page.keyboard.press(String(MOVES.indexOf(move) + 1))
  await frames(page, 4)
}
export const readMusic = page =>
  page.evaluate(() => {
    const playing = window.heard.filter(e => !e.ended && e.loop && (e.until ?? Infinity) > e.ctx.currentTime)
    const loops = window.heard.filter(e => e.loop)
    const overlap = loops.some((e, i) => i && (loops[i - 1].until ?? Infinity) > e.when + 0.0001)
    const sample = playing.at(-1)
    const phase = sample && sample.offset + sample.ctx.currentTime - sample.when - sample.lead - game.sim.time
    return {
      count: playing.filter(e => e.when <= e.ctx.currentTime).length,
      overlap,
      bed: window.songLevel?.value,
      offset: sample?.offset,
      drift: sample ? Math.abs(phase - 16 * Math.round(phase / 16)) : null,
      seconds: sample?.seconds,
      fx: window.heard.filter(e => !e.loop && !e.ended).map(e => [e.offset, e.level.value]),
    }
  })

export async function emoteMusic({ page, log, shot }) {
  const say = (ok, what, details = '') => log(ok ? 'ok' : 'WRONG', what, JSON.stringify(details))
  const playlist = have('amber-dawn.m4a')
  if (playlist) {
    await travel(page, 'desert')
  }
  await page.evaluate(watchEmotes)
  await begin(page)
  await page.waitForFunction(() => game.sim.character.grounded)
  await page.keyboard.press('Period')
  await page.hover('[data-move=dance]')
  await wait(580)
  say(await page.evaluate(() => !window.heard.length), 'silent previews')
  await page.keyboard.press('3')
  await wait(510)
  if (!soundPresent) {
    if (!have(DANCE) && !have(EFFECTS))
      say(
        await page.evaluate(() => !window.heard.length && game.sim.emotes.playing.get(0)?.move === 'dance'),
        'works without recordings',
      )
    return
  }
  let s = await readMusic(page)
  say(
    s.count === 1 &&
      !s.overlap &&
      Math.abs(s.seconds - DANCE_SECONDS) < 0.035 &&
      s.drift < 0.09 &&
      (!playlist || s.bed < 0.01),
    'one aligned loop, island fades out',
    s,
  )
  await pick(page, 'dance')
  await wait(370)
  s = await readMusic(page)
  say(s.count === 1 && !s.overlap && s.drift < 0.09, 'choosing Dance twice stays on the beat', s)
  await page.keyboard.press('k')
  await wait(310)
  say((await readMusic(page)).count === 0, 'muted')
  await page.keyboard.press('k')
  await wait(420)
  s = await readMusic(page)
  say(s.count === 1 && s.offset > 1 && s.drift < 0.09, 'unmute rejoins in phase', s)
  for (const [move, at] of Object.entries(CUES)) {
    await pick(page, move)
    await wait(210)
    s = await readMusic(page)
    say(!s.count && s.fx.length === 1 && Math.abs(s.fx[0][0] - at) < 0.35, 'isolated cue for ' + move, s)
  }
  await wait(340)
  say(!playlist || (await readMusic(page)).bed > 0.99, 'island song restored')
  await page.evaluate(() => game.pause('home'))
  await wait(210)
  s = await readMusic(page)
  say(!s.count && !s.fx.length, 'no cue after pause')
  await page.click('.adjust')
  await shot('mix')
  const flip = label => page.locator('.options .pair label').filter({ hasText: label }).click()
  const close = async () => {
    await page.click('.menu-pages .shut')
    await begin(page)
    await frames(page)
  }
  await flip('Emote FX')
  await close()
  await pick(page, 'laugh')
  say(!(await readMusic(page)).fx.length, 'effects switch silences Laugh')
  await pick(page, 'dance')
  say((await readMusic(page)).count === 1, 'music still works')
  await page.evaluate(() => game.pause('home'))
  await page.click('.adjust')
  await flip('Emote FX')
  await flip('Music')
  await close()
  await pick(page, 'dance')
  await wait(240)
  say((await readMusic(page)).count === 0, 'music switch silences Dance')
  await pick(page, 'clap')
  say((await readMusic(page)).fx.length === 1, 'claps still work')
}

// Compare the actual decoded laugh on two devices, including a wardrobe change mid-session.
export async function guestVoices(host, guest, log) {
  if (!have(effectsFor('robot')) || !have(effectsFor('wizard'))) return
  const pages = [host, guest]
  // Vite dev loads enough modules to exhaust the browser's resource timing entries.
  const loaded = pages.map(p => {
    const files = new Set()
    p.on('response', r => {
      if (r.ok()) files.add(plainName(r.url()))
    })
    return files
  })
  let previous
  for (const name of ['Robot', 'Wizard']) {
    await guest.keyboard.press('o')
    await guest.click('.wardrobe .tabs button:text-is("Outfits")')
    await guest.click(`.racks .tile:has(span:text-is("${name}"))`)
    await guest.keyboard.press('o')
    await guest.waitForFunction(() => document.querySelector('.wardrobe').hidden)
    const file = effectsFor(name.toLowerCase())
    await frames(guest, 8)
    const lengths = await Promise.all(pages.map(p => p.evaluate(() => window.heard.length)))
    await pick(guest, 'laugh')
    const voices = await Promise.all(
      pages.map(async (p, i) => {
        await p.waitForFunction(
          n => window.heard.slice(n).some(h => !h.loop && h.offset >= 10 && h.offset < 12),
          lengths[i],
          { timeout: 4000 },
        )
        return p.evaluate(n => {
          const clip = window.heard.slice(n).find(h => !h.loop && h.offset >= 10 && h.offset < 12).clip
          const x = clip.getChannelData(0)
          const size = Math.round(clip.sampleRate / 10)
          const levels = []
          for (let k = 0; k < 23; k++) {
            const t = clip.sampleRate * 10 + k * size
            let power = 0
            for (const v of x.subarray(t, t + size)) power += v * v
            levels.push(Math.round(1000 * Math.sqrt(power / size)))
          }
          return levels.join()
        }, lengths[i])
      }),
    )
    const [a, b] = voices
    const ok = loaded.every(files => files.has(file)) && a === b && a !== previous
    log(ok ? 'ok' : 'WRONG', name, 'guest and host hear the new laugh', ok ? '' : JSON.stringify(voices))
    previous = a
  }
}

export const SCENES = { emoteMusic }
