// How somebody swims: a hand that goes in ahead, holds the water and comes back over it with a bent elbow, legs that kick with soft
// knees, and no jump in any limb on the way in or out.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { startLook } from '../src/core/look.ts'
import { waterHeight } from '../src/core/water.ts'
import { palmAt } from '../src/render/figure/hands.ts'
import { walker } from './on-foot.ts'

const FRAME = 1 / 60,
  SIDES = ['L', 'R'] as const,
  LIMBS = ['handL', 'handR', 'foreL', 'foreR', 'bootL', 'bootR', 'shinL', 'shinR', 'head', 'torso'],
  /** Of an ordinary swim and of one with the key held: see src/core/character.ts. */
  SLOW = 3.35,
  FAST = 4.75
type Walker = ReturnType<typeof walker>
const water = ({ pos }: Walker) => waterHeight(pos.x, pos.z, 0, []),
  bent = (w: Walker, joint: string) => 2 * Math.acos(Math.min(1, Math.abs(w.f.bone[joint].quaternion.w))),
  palm = (w: Walker, side: 'L' | 'R') => w.f.bone[`hand${side}`].localToWorld(palmAt(side === 'L' ? -1 : 1))

/** Goes on for some frames at a speed, with the water where a swimmer floats, and tells of each. */
function swims(w: Walker, frames: number, speed: number, each: (n: number) => void = () => {}, turn = 0) {
  const { person, pos } = w
  person.swimming = true
  person.grounded = false
  for (let n = 0; n < frames; n++) {
    person.yaw += turn * FRAME
    person.vel.set(-speed * Math.sin(person.yaw), 0, -speed * Math.cos(person.yaw))
    pos.addScaledVector(person.vel, FRAME)
    const deep = 1.01 - 0.21 * Math.min(1, speed / 3.35)
    pos.y += (water(w) - deep - pos.y) * 0.15
    w.frame()
    each(n)
  }
}
/** The farthest that any limb goes in a frame, as seen from the figure. */
function hops(w: Walker) {
  const was = new Map<string, THREE.Vector3>()
  let most = 0,
    which = '',
    when = 0,
    n = 0
  return {
    look() {
      n++
      for (const name of LIMBS) {
        const at = w.f.root.worldToLocal(w.f.bone[name].getWorldPosition(new THREE.Vector3())),
          before = was.get(name)
        if (before && at.distanceTo(before) > most) {
          most = at.distanceTo(before)
          which = name
          when = n
        }
        was.set(name, at)
      }
    },
    get most() {
      return { most, which, when }
    },
  }
}

for (const speed of [SLOW, FAST])
  test(`a stroke at ${speed} m/s: in ahead of the shoulder, still in the water, and back over it with a bent elbow`, () => {
    const w = walker(),
      { f } = w
    swims(w, 120, speed)
    const last = [new THREE.Vector3(), new THREE.Vector3()],
      slips: number[] = [],
      elbows: number[] = [],
      highs: number[] = []
    let dips = 0
    swims(w, 240, speed, n => {
      for (const [i, side] of SIDES.entries()) {
        const at = palm(w, side),
          shoulder = f.bone[`arm${side}`].getWorldPosition(new THREE.Vector3()),
          over = at.y - water(w)
        if (f.swim.dip === (i ? 1 : -1)) {
          dips++
          assert.ok(shoulder.z - at.z > 0.3, `in ${(shoulder.z - at.z).toFixed(2)} m ahead of the shoulder`)
          assert.ok(Math.abs(over) < 0.08, `in at ${over.toFixed(2)} m over the water`)
        }
        const beside = Math.abs(at.z - shoulder.z) < 0.1
        if (n && beside && over < -0.2) slips.push(Math.abs(at.z - last[i].z) / FRAME / speed)
        if (beside && over > 0) {
          elbows.push(bent(w, `fore${side}`))
          highs.push(f.bone[`fore${side}`].getWorldPosition(shoulder).y - at.y)
        }
        last[i].copy(at)
      }
    })
    assert.ok(dips >= 7 && dips <= 11, `${dips} strokes in four seconds`)
    assert.ok(slips.length > 10 && elbows.length > 10, `${slips.length} and ${elbows.length} frames`)
    assert.ok(Math.max(...slips) < 0.12, `a hand slips by ${Math.max(...slips).toFixed(2)} of the speed`)
    assert.ok(Math.min(...elbows) > 0.9, `an elbow bends by only ${Math.min(...elbows).toFixed(2)}`)
    assert.ok(Math.min(...highs) > 0.02, 'the elbow is over the hand on the way back')
    f.dispose()
  })

test('both arms are half a cycle apart, and the body is close to level and rolls toward the arm that pulls', () => {
  const w = walker(),
    { f } = w
  swims(w, 120, SLOW)
  const right = new THREE.Vector3(),
    long = new THREE.Vector3()
  let apart = 0,
    toward = 0
  swims(w, 180, SLOW, () => {
    const [l, r] = SIDES.map(s => palm(w, s)),
      { matrixWorld } = f.bone.torso
    right.setFromMatrixColumn(matrixWorld, 0)
    long.setFromMatrixColumn(matrixWorld, 1)
    assert.ok(long.y < 0.4, 'close to level')
    apart = Math.max(apart, Math.abs(l.z - r.z))
    if (Math.min(l.y, r.y) - water(w) < -0.3) toward += Math.sign((l.y - r.y) * -right.y)
  })
  assert.ok(apart > 0.6, `the hands are ${apart.toFixed(2)} m apart at most`)
  assert.ok(toward > 25, 'the shoulder goes down on the side of the hand that is deep')
  f.dispose()
})

test('the legs kick from the hips with soft knees and pointed toes, more at speed', () => {
  const size = [SLOW, FAST].map(speed => {
    const w = walker(),
      knees: number[] = [],
      heights: number[] = []
    swims(w, 120, speed)
    swims(w, 120, speed, () => {
      knees.push(bent(w, 'shinL'))
      heights.push(w.f.bone.bootL.getWorldPosition(new THREE.Vector3()).y - water(w))
      assert.ok(bent(w, 'bootL') > 0.4, 'the toes point')
    })
    assert.ok(Math.min(...knees) > 0.02 && Math.max(...knees) > 0.35 && Math.max(...knees) < 0.9, String(knees))
    assert.ok(Math.max(...heights) < 0.12 && Math.min(...heights) > -0.6, 'the feet are near the surface')
    w.f.dispose()
    return Math.max(...heights) - Math.min(...heights)
  })
  assert.ok(size[1] > size[0] * 1.15, `the kick is ${size.map(s => s.toFixed(2)).join(' and ')} m`)
})

test('in one place they stay upright, with the hands out and in just under the surface', () => {
  const w = walker()
  swims(w, 150, 0)
  const out: number[] = []
  swims(w, 240, 0, () => {
    assert.equal(w.f.swim.dip, 0)
    assert.ok(new THREE.Vector3().setFromMatrixColumn(w.f.bone.torso.matrixWorld, 1).y > 0.95, 'upright')
    const at = palm(w, 'R')
    assert.ok(Math.abs(at.y - water(w)) < 0.14, `a hand is ${(at.y - water(w)).toFixed(2)} m from the surface`)
    out.push(at.x - w.pos.x)
  })
  assert.ok(Math.max(...out) - Math.min(...out) > 0.2, 'the hands work')
  w.f.dispose()
})

test('nothing jumps on wading in, stopping, turning about or coming out, and on land no limb stays bent', () => {
  let floor = 0
  const w = walker(() => floor),
    { f, person, pos } = w,
    seen = hops(w),
    level = water(w)
  /** On the ground at a walk, with the water ever deeper or shallower. */
  const wades = (from: number, to: number) => {
    person.swimming = false
    person.grounded = true
    for (let n = 0; n <= 60; n++) {
      person.vel.set(0, 0, -SLOW)
      pos.z -= SLOW * FRAME
      pos.y = floor = level - from - ((to - from) * n) / 60
      w.frame()
      if (n) seen.look()
    }
  }
  wades(0, 0.72)
  swims(w, 90, SLOW, seen.look)
  swims(w, 60, 0, seen.look)
  swims(w, 60, FAST, seen.look)
  swims(w, 60, SLOW, seen.look, 3)
  swims(w, 60, SLOW, seen.look)
  // Up onto a beach: the feet are on the ground before the water is too shallow to swim in.
  for (let n = 0; n < 30; n++) {
    pos.y += (level - 0.5 - pos.y) * 0.12
    w.frame()
    seen.look()
  }
  wades(0.5, 0)
  const { most, which, when } = seen.most
  assert.ok(most < 0.13, `${which} (${when}) goes ${most.toFixed(3)} m in a frame`)
  person.vel.set(0, 0, 0)
  for (let n = 0; n < 90; n++) w.frame()
  const fresh = walker()
  for (let n = 0; n < 90; n++) fresh.frame()
  for (const name of ['armL', 'foreR', 'handL', 'hips', 'torso', 'head'])
    assert.ok(f.bone[name].position.distanceTo(fresh.f.bone[name].position) < 0.01, `${name} is back in its place`)
  f.dispose()
  fresh.f.dispose()
})

test('a fall is a plunge, and wading in is not', () => {
  const enter = (fall: number) => {
    const w = walker()
    w.pos.y = water(w) - 0.7
    w.person.grounded = false
    w.person.vel.set(0, -fall, 0)
    w.frame()
    let plunges = 0,
      low = Infinity
    swims(w, 90, 0, () => {
      plunges += Number(w.f.swim.entry)
      low = Math.min(low, w.f.bone.head.getWorldPosition(new THREE.Vector3()).y - water(w))
    })
    w.f.dispose()
    return { plunges, low }
  }
  const [fell, waded] = [enter(9), enter(0)]
  assert.equal(fell.plunges, 1)
  assert.equal(waded.plunges, 0)
  assert.ok(fell.low < waded.low - 0.12, 'it takes them under to the chin')
})

test('a cape stays behind the head of a fast swimmer', () => {
  const w = walker(),
    { f } = w,
    look = startLook(),
    head = new THREE.Vector3(),
    ahead: number[] = []
  look.back = ['cape', 'red', 'maroon']
  f.wear(look)
  swims(w, 60, FAST)
  swims(w, 240, FAST, () => {
    f.bone.head.getWorldPosition(head)
    f.cape.some(at => (ahead.push(head.z - at.z), false))
  })
  assert.ok(ahead.length > 1000)
  assert.ok(Math.max(...ahead) < 0.12, `cloth is ${Math.max(...ahead).toFixed(2)} m ahead of the neck`)
  f.dispose()
})

test('somebody whose arms and legs belong to a cast swims as everybody does', () => {
  const plain = walker(),
    cast = walker()
  cast.f.lent = { legs: 1, arms: 0 }
  cast.f.over = b => {
    b.armL.rotation.set(1, 0, 0)
    b.armR.rotation.set(1, 0, 0)
  }
  for (const w of [plain, cast]) swims(w, 150, SLOW)
  for (const name of LIMBS)
    assert.ok(
      cast.f.bone[name]
        .getWorldPosition(new THREE.Vector3())
        .distanceTo(plain.f.bone[name].getWorldPosition(new THREE.Vector3())) < 0.01,
      name,
    )
  plain.f.dispose()
  cast.f.dispose()
})
