import assert from 'node:assert/strict'
import { existsSync, readdirSync } from 'node:fs'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { PerspectiveCamera, Vector3, type Object3D } from 'three'
import { act, type Act } from '../src/core/act.ts'
import { BEAT, CLAP_FIRST, CLAP_STEP, DANCE_SECONDS, EMOTES, MOVES, type Emote } from '../src/core/emotes.ts'
import { HEROES, RAIDERS } from '../src/core/heroes.ts'
import { OUTFITS, DESERT_OUTFITS, startLook } from '../src/core/look.ts'
import { voiceOf, VOICES } from '../src/core/voices.ts'
import { DANCE, EFFECTS, effectsFor } from '../src/audio/emote-cuts.ts'
import { CHUCKLES } from '../src/render/chuckles.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import { emoteYaw } from '../src/game/emote-facing.ts'
import { readEmotes } from '../src/net/messages.ts'
import { BONES } from '../src/render/body.ts'
import { skeleton } from '../src/render/dress.ts'
import { palmAt } from '../src/render/figure/hands.ts'
import { SNAP, expression, poseEmote, restEmote } from '../src/render/emotes.ts'
import { run } from './help.ts'
import { world } from './worlds.ts'

await RAPIER.init()

const choose = (s: Sim, move: Emote | null) =>
  act(s, { id: 0, pos: s.character.pos, seat: null }, { do: 'emote', move, yaw: 0.62 }).why

test('a gesture ends on its own without moving the player or touching the build', () => {
  const s = new Sim(RAPIER)
  run(s, 0.3)
  const { pos, yaw } = s.character,
    at = pos.clone(),
    before = s.build.revision
  assert.equal(choose(s, 'cheer'), '')
  run(s, 0.63)
  assert.equal(s.emotes.playing.get(0)?.move, 'cheer')
  assert.ok(pos.distanceTo(at) < 0.003)
  assert.equal(s.character.yaw, yaw)
  run(s, EMOTES.cheer.seconds - 0.6)
  assert.equal(s.emotes.playing.size, 0)
  assert.equal(s.build.revision, before)
  assert.equal(choose(s, 'dance'), '')
  run(s, 4.5)
  assert.ok(s.emotes.playing.has(0))
  s.input.z = -1
  run(s, 0.25)
  assert.equal(s.emotes.playing.size, 0)
  assert.equal(s.emotes.revision, 4)
})
test('play can interrupt, replace or stop an emote, including when an action is no longer available', () => {
  const s = new Sim(RAPIER)
  run(s, 0.3)
  assert.equal(choose(s, 'dance'), '')
  assert.equal(choose(s, 'bow'), '')
  assert.equal(s.emotes.playing.get(0)?.move, 'bow')
  s.character.gliding = true
  assert.ok(choose(s, 'wave'))
  assert.equal(choose(s, null), '')
  assert.equal(s.emotes.playing.size, 0)
  s.character.gliding = false
  assert.equal(choose(s, 'clap'), '')
  s.input.jump = true
  run(s, 0.15)
  assert.equal(s.emotes.playing.size, 0)
})
test('battle and siege phases govern when a player can perform', () => {
  const s = new Sim(RAPIER, new Terrain('training-ground')),
    b = s.battle!
  assert.ok(choose(s, 'bow'))
  b.start()
  run(s, 0.3)
  assert.equal(choose(s, 'dance'), '')
  const me = b.of(0)!
  me.until.hurt = b.time + 0.2
  s.step()
  assert.equal(s.emotes.playing.size, 0)
  assert.ok(choose(s, 'wave'))
  const forts = new Sim(RAPIER, new Terrain('siege-isles'))
  assert.ok(choose(forts, 'wave'))
  forts.match!.ready(0)
  // Matching normally puts the builder on this plot. The default spawn is at sea.
  const plot = forts.match!.of(0)!
  forts.character.teleport(plot.at.clone().add(new Vector3(1.6, 0.05, 1.6)))
  run(forts, 0.3)
  assert.equal(choose(forts, 'wave'), '')
  forts.match!.phase = 'play'
  forts.emotes.step(forts)
  assert.equal(forts.emotes.playing.size, 0)
})
test('guests share only their own moves and late joiners pick up the host clock', async () => {
  const w = await world(1, 'island', 5),
    [bo] = w.players
  const start = w.h.sim.time
  assert.equal(choose(w.h.sim, 'dance'), '')
  const cy = await w.join('Cy')
  assert.equal(cy.sim.emotes.playing.get(0)?.start, start)
  const move = { do: 'emote', move: 'point', yaw: -1.3, pitch: 0.57, id: 0 } as const
  assert.equal(await w.ask(bo, move), '')
  assert.equal(w.h.sim.emotes.playing.get(0)?.move, 'dance')
  assert.equal(w.h.sim.emotes.playing.get(1)?.pitch, 0.57)
  for (const p of [bo, cy]) assert.deepEqual(p.sim.emotes.playing, w.h.sim.emotes.playing)
  assert.equal(await w.ask(bo, { do: 'emote', move: null, yaw: 0 }), '')
  assert.deepEqual([...cy.sim.emotes.playing.keys()], [0])
  assert.equal(choose(w.h.sim, null), '')
  w.run(0.5)
  assert.equal(cy.sim.emotes.playing.size, 0)
})
test('the crosshair picks a friend before distance does, and turns the figure from its feet', async () => {
  const {
    h: { sim },
  } = await world(2)
  const camera = new PerspectiveCamera(58, 16 / 9)
  // An unobstructed patch, with the same shoulder offset used on foot.
  sim.character.pos.set(0, 80, 0)
  camera.position.set(0.55, 81.5, 3.7)
  const a = sim.others.get(1)!.pos.set(0, 80, -2)
  const b = sim.others.get(2)!.pos.set(0.55, 80, -6)
  const turn = (move: Emote = 'wave') => emoteYaw(sim, camera, move, 0)
  for (const move of MOVES) assert.equal(turn(move), move === 'point' ? 0 : Math.atan2(-0.55, 6))
  a.x = 0.55
  assert.equal(turn(), Math.atan2(-0.55, 2)) // both under the crosshair
  b.z = -1
  assert.equal(turn(), Math.atan2(-0.55, 1)) // closer one is last in the list
  // With nobody under the crosshair a figure in company stays as it stands: it does not turn its back on the others.
  sim.character.yaw = 0.7
  a.y += 4
  b.z = -20
  assert.equal(turn('dance'), 0.7)
  b.z = 6
  assert.equal(turn(), 0.7)
  b.set(-4, 80, -1)
  assert.equal(turn(), 0.7)
  assert.equal(emoteYaw(sim, camera, 'wave', 0, -2), -2, 'a move under way has already turned it')
  assert.equal(turn('point'), 0)
  b.set(0.55, 80, -2)
  camera.lookAt(b.x, b.y + 0.45, b.z)
  assert.equal(turn(), Math.atan2(-0.55, 2))
})

test('a wall blocks a gesture but a sensor does not', async () => {
  const {
    h: { sim },
  } = await world(1)
  const camera = new PerspectiveCamera()
  camera.position.set(0.55, 81.1, 3.7)
  sim.character.pos.set(0, 80, 0)
  sim.others.get(1)!.pos.set(0.55, 80, -5)
  const wall = sim.physics.createCollider(RAPIER.ColliderDesc.cuboid(1, 1, 0.2).setTranslation(0.55, 81, -2))
  sim.physics.step()
  sim.character.yaw = 0.4
  assert.equal(emoteYaw(sim, camera, 'bow', 0), 0.4)
  wall.setSensor(true)
  assert.equal(emoteYaw(sim, camera, 'bow', 0), Math.atan2(-0.55, 5))
})

test('a hero can greet another player but never a bot, a downed hero or an invisible one', () => {
  const sim = new Sim(RAPIER, new Terrain('training-ground')),
    battle = sim.battle!
  const camera = new PerspectiveCamera()
  battle.start()
  camera.position.set(0.8, 81.25, 4.9)
  sim.character.pos.set(0, 80, 0)
  for (const f of battle.heroes) f.pos.set(0.8, 80, -2)
  const turn = () => emoteYaw(sim, camera, 'cheer', 0)
  sim.character.yaw = 0.9
  // Among bots alone, the hero turns around to its player.
  assert.equal(turn(), Math.PI)
  assert.ok(battle.join(1, 'Anna'))
  const friend = battle.of(1)!
  friend.pos.z = -5
  assert.equal(turn(), Math.atan2(-0.8, 5))
  // Company that cannot be greeted is still company: the hero stays as it stands.
  friend.down = true
  assert.ok(Math.abs(turn() - 0.9) < 1e-12)
  friend.down = false
  friend.until.unseen = battle.time + 2
  assert.ok(Math.abs(turn() - 0.9) < 1e-12)
  friend.until.unseen = 0
  battle.leave(1)
  assert.equal(turn(), Math.PI)
})

test('alone on an island a figure turns around to its player, whichever way it stood', () => {
  const sim = new Sim(RAPIER),
    camera = new PerspectiveCamera()
  sim.character.yaw = 2
  // The last digit of a sine is not the same on every kind of processor.
  const near = (is: number, want: number) => assert.ok(Math.abs(is - want) < 1e-12, `${is} is not ${want}`)
  near(emoteYaw(sim, camera, 'wave', 0), Math.PI)
  near(emoteYaw(sim, camera, 'dance', 0.3, -1), 0.3 - Math.PI)
  near(emoteYaw(sim, camera, 'point', 0.3), 0.3)
})

test('malformed moves, duplicate players and impossible directions are rejected', () => {
  const s = new Sim(RAPIER)
  const who = { id: 0, pos: s.character.pos, seat: null }
  const valid = { move: 'wave', yaw: 0.5, start: 3, pitch: 0.2 }
  assert.deepEqual(readEmotes([[2, { ...valid, other: 100 }]]), new Map([[2, valid]]))
  for (const item of [
    { move: '__proto__' },
    { move: 'constructor' },
    { move: 0 },
    { yaw: NaN },
    { yaw: 3.2 },
    { pitch: Infinity },
    { pitch: 2 },
  ]) {
    assert.equal(readEmotes([[0, { ...valid, ...item }]]), null)
    assert.ok(act(s, who, { do: 'emote', ...valid, ...item } as Act).why)
  }
  for (const bad of [
    null,
    {},
    [null],
    [[4, valid]],
    [[-1, valid]],
    [
      [1, valid],
      [1, valid],
    ],
    [[0, { ...valid, start: -1 }]],
    [[0, { ...valid, start: Infinity }]],
  ])
    assert.equal(readEmotes(bad), null)
  assert.equal(s.emotes.revision, 0)
})
/** How far apart the palms are, and the backs of the fingers' tips, which must not pass through each other. */
function gaps(bone: Record<string, Object3D>) {
  const at = (down: number) => {
    const [l, r] = ([-1, 1] as const).map(side => {
      const p = palmAt(side)
      return bone[side < 0 ? 'handL' : 'handR'].localToWorld(p.setY(p.y - down))
    })
    // To the left of the other hand is on the wrong side of it.
    return l.distanceTo(r) * Math.sign(bone.torso.worldToLocal(r).x - bone.torso.worldToLocal(l).x)
  }
  return { palms: at(0), tips: at(0.14) }
}
const palms = (bone: Record<string, Object3D>) => gaps(bone).palms
/** Fingers and the balls of the hands meet, and the cupped palms are this far apart. */
function meet(bone: Record<string, Object3D>) {
  const { palms, tips } = gaps(bone)
  assert.ok(palms > 0.07 && palms < 0.11 && tips > 0 && tips < 0.06, `palms ${palms}, fingertips ${tips}`)
}
test('the shoulder and neck pins stay seated on every beat, and the wardrobe stays intact', () => {
  const l = startLook(),
    saved = structuredClone(l)
  const waist = new Vector3().fromArray(BONES.torso.at)
  for (const move of MOVES) {
    const { root, bone } = skeleton()
    expression(l, move)
    for (let i = 0; i < 72; i++) {
      const t = i / 30
      poseEmote(bone, root, move, t, t)
      for (const part of ['armL', 'armR', 'head']) {
        const expected = new Vector3()
          .fromArray(BONES[part].at)
          .sub(waist)
          .applyQuaternion(bone.torso.quaternion)
          .add(waist)
        assert.ok(bone[part].position.distanceTo(expected) < 1e-7, move + ' ' + part)
      }
      restEmote(bone, root)
      assert.equal(bone.torso.rotation.x, 0)
      assert.equal(root.position.x, 0)
    }
  }
  assert.deepEqual(l, saved)
})
test('dancers keep time and pointing follows the aim above and below eye level', () => {
  const pose = (move: Emote, t: number, clock: number, pitch = 0) => {
    const { bone, root } = skeleton()
    poseEmote(bone, root, move, t, clock, 1, pitch)
    root.updateMatrixWorld()
    return bone
  }
  const a = pose('dance', 1, 19.7),
    b = pose('dance', 8, 19.7),
    c = pose('dance', 1, 20.2)
  assert.deepEqual(a.armR.matrixWorld, b.armR.matrixWorld)
  assert.notDeepEqual(a.armR.matrixWorld, c.armR.matrixWorld)
  const hand = (p: number) => pose('point', 1, 1, p).handR.getWorldPosition(new Vector3()).y
  assert.ok(hand(0.7) > hand(0) + 0.18 && hand(-0.7) < hand(0) - 0.18)
  meet(pose('clap', SNAP.clap, SNAP.clap))
  assert.ok(palms(pose('clap', SNAP.clap + 0.177, SNAP.clap + 0.177)) > 0.55)
})

test('the dance lands on the kick, catches each backbeat and loops without a jump', () => {
  const { bone, root } = skeleton()
  const sample = (t: number) => {
    poseEmote(bone, root, 'dance', t, t)
    root.updateMatrixWorld()
    return bone.armR.matrixWorld.clone()
  }
  for (let i = 0; i < DANCE_SECONDS / BEAT; i++) {
    sample(i * BEAT)
    assert.equal(root.position.y, 0)
    // The left foot stays raised during the one-foot turn.
    assert.ok(Math.abs(bone.legR.rotation.x) < 1e-10)
    if (i !== 27) assert.ok(Math.abs(bone.legL.rotation.x) < 1e-10)
    sample((i + 0.5) * BEAT)
    if (i === 29) assert.ok(root.position.y >= 0.24)
    else if (i === 26 || i === 27) assert.ok(bone.legL.rotation.x < -0.36)
    else if (i === 31 || i === 15) assert.equal(Math.abs(bone.legL.rotation.x) + Math.abs(bone.legR.rotation.x), 0)
    else assert.ok(Math.abs((i % 2 === 0 ? bone.legL : bone.legR).rotation.x) > 0.2)
  }
  const gap = (count: number) => {
    sample(count * BEAT)
    return palms(bone)
  }
  for (const i of [9, 11, 13, 15]) {
    sample(i * BEAT)
    meet(bone)
    assert.ok(gap(i - 0.25) > 0.5 && gap(i + 0.25) > 0.5)
  }
  sample(DANCE_SECONDS - 0.00001)
  const last = Object.values(bone).map(b => b.matrixWorld.clone())
  sample(0)
  Object.values(bone).forEach((b, i) =>
    assert.ok(b.matrixWorld.elements.every((n, j) => Math.abs(n - last[i].elements[j]) < 0.0001)),
  )
  for (const t of [0.181, 4.33, 8.48, 13.16, 13.5, 13.92, 14.75, 15.9]) {
    const a = sample(t)
    const b = sample(t + DANCE_SECONDS)
    assert.ok(a.elements.every((n, i) => Math.abs(n - b.elements[i]) < 1e-9))
  }
})
test('hands close on each of the five recorded impacts and reopen in between', () => {
  const { bone, root } = skeleton()
  const gap = (t: number) => {
    poseEmote(bone, root, 'clap', t, t)
    root.updateMatrixWorld()
    return palms(bone)
  }
  for (let i = 0; i < 5; i++) {
    const hit = CLAP_FIRST + i * CLAP_STEP
    gap(hit)
    meet(bone)
    assert.ok(gap(hit - 0.1) > 0.54 && gap(hit + 0.145) > 0.54)
  }
})

test('a full turn keeps the support foot on the same stud at every facing', () => {
  const { bone, root } = skeleton()
  const foot = (count: number, yaw: number) => {
    poseEmote(bone, root, 'dance', 4, count * BEAT, 1, 0, { yaw })
    root.updateMatrixWorld()
    return bone.legR.localToWorld(new Vector3(0, -BONES.legR.at[1], 0))
  }
  for (const yaw of [0, 1.36, -2.91]) {
    const at = foot(26, yaw)
    const start = root.quaternion.clone()
    let rotation = 0
    for (let i = 1; i <= 120; i++) {
      const prev = root.quaternion.clone()
      assert.ok(foot(26 + i / 60, yaw).distanceTo(at) < 1e-8)
      rotation += prev.angleTo(root.quaternion)
    }
    assert.ok(Math.abs(rotation - 2 * Math.PI) < 1e-6)
    assert.ok(start.angleTo(root.quaternion) < 1e-6)
  }
})
test('each outfit has its own voice, including team colors and both appearances of the same Wizard', () => {
  const cast = [...OUTFITS, ...DESERT_OUTFITS, ...HEROES, ...RAIDERS]
  const names = new Set(cast.map(c => c.name))
  assert.equal(VOICES.length, names.size)
  assert.equal(new Set(VOICES.map(effectsFor)).size, names.size)
  for (const { name, look } of cast) {
    const voice = name.toLowerCase().replaceAll(' ', '-')
    assert.equal(voiceOf(look), voice)
    const copy = structuredClone(look)
    for (const part of Object.values(copy)) {
      part[1] = 'red'
      part[2] = 'blue'
    }
    assert.equal(
      voiceOf(copy),
      voice,
      `${name} has the same items as another outfit: colors alone do not tell them apart`,
    )
  }
  assert.equal(voiceOf(), 'builder')
})
test('an outfit laughs in time with its own recording, or as the Builder does when it has none', async () => {
  const { recorded } = (await import(new URL('../audio/emote-cast.mjs', import.meta.url).href)) as {
    recorded: string[]
  }
  for (const id of Object.keys(CHUCKLES)) {
    assert.ok(VOICES.includes(id), `CHUCKLES in src/render/chuckles.ts has ${id}, and no outfit is called that`)
    assert.ok(
      recorded.includes(id),
      `${id} has laugh timings and no recording: take it out of CHUCKLES in src/render/chuckles.ts, and it laughs as the Builder does`,
    )
  }
  for (const id of recorded)
    assert.ok(CHUCKLES[id], `audio/emote-cast.mjs has a recording of ${id}: give its laugh a line in CHUCKLES`)
  // The recordings are not in the repository. Where they are, each of those listed is there, and no other.
  const sounds = new URL('../public/assets/sounds/', import.meta.url),
    files = (existsSync(sounds) ? readdirSync(sounds) : []).filter(
      f => /^emote-.*\.mp3$/.test(f) && f !== EFFECTS && f !== DANCE,
    )
  if (files.length)
    assert.deepEqual(
      files.sort(),
      recorded
        .filter(id => id !== 'builder')
        .map(effectsFor)
        .sort(),
      'the recordings in public/assets/sounds/ are not those that audio/emote-cast.mjs lists',
    )
  const { bone, root } = skeleton(),
    bend = (at: number, voice: string) => {
      poseEmote(bone, root, 'laugh', at, at, 1, 0, { voice })
      return bone.torso.rotation.x
    }
  for (let t = 0; t < EMOTES.laugh.seconds; t += 0.05) assert.equal(bend(t, 'nobody'), bend(t, 'builder'))
})
test('each laugh follows its own recorded timing, with a breath at the end', () => {
  const { bone, root } = skeleton()
  const bend = (at: number, voice: string) => {
    poseEmote(bone, root, 'laugh', at / 1000, at / 1000, 1, 0, { voice })
    return bone.torso.rotation.x
  }
  for (const [id, marks] of Object.entries(CHUCKLES)) {
    assert.ok(marks.length >= 3 && marks[0] > 150 && marks.at(-1)! < 2200)
    for (const [i, t] of marks.entries()) {
      if (i > 0) assert.ok(t - marks[i - 1] >= 120, id)
      assert.ok(bend(t, id) < bend(t + 55, id) && bend(t, id) < bend(t - 55, id), id)
    }
    assert.ok(bend(2290, id) > 0, id)
  }
})

test('the long robe keeps the boots below the hem during both hops and the turn', () => {
  for (const move of ['dance', 'cheer'] as const) {
    const { root, bone } = skeleton()
    const end = move === 'dance' ? DANCE_SECONDS : EMOTES.cheer.seconds
    for (let t = 0; t < end; t += 1 / 60) {
      poseEmote(bone, root, move, t, t, 1, 0, { robe: true })
      for (const leg of [bone.legR, bone.legL]) {
        assert.ok(Math.abs(leg.rotation.x) < 0.05)
        assert.ok(Math.abs(leg.rotation.z) < 0.05)
      }
    }
  }
})
