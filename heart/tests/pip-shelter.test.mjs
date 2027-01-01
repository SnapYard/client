import { test } from 'node:test'
import assert from 'node:assert/strict'
import { meadow, gap } from './meadow.mjs'
import { R, creature } from './builders.mjs'
import { preset } from '../sim/parts.mjs'

const forms = {
  Scout: creature({ legs: 4 }),
  Hauler: creature({ scale: 1, legs: 4, weight: 1, tail: 1 }),
  Dino: preset('dino'),
}

test('A roof against a wall, a corner or an open tunnel is still outside', () => {
  for (const [body, shape] of Object.entries(forms)) {
    const { world, start, run, pet, box, you } = meadow(shape)
    try {
      start(1, 0)
      box(0, -3, 3.1, 3.25, 0.21, 1.68)
      const back = box(0, -4.54, 3, 0.19, 1.68)
      const rejects = () => {
        run(0.05)
        assert.equal(pet.life.shelter.find(you, 0), null, body)
      }
      rejects()
      box(-1.45, -3, 0.22, 3.2, 1.68)
      rejects()
      world.removeCollider(back, true)
      box(1.45, -3, 0.22, 3.2, 1.68)
      rejects()
    } finally {
      world.free()
    }
  }
})

// Enter from the side, from behind, through jambs and past corners
// that fall between consecutive terrain samples. PIP_DEN_STEP=5 checks
// every 5 degrees. Keep the tightest regressions in the ordinary suite.
const angles = process.env.PIP_DEN_STEP
  ? Array.from(
      { length: Math.ceil(360 / Math.max(1, +process.env.PIP_DEN_STEP)) },
      (_, i) => i * Number(process.env.PIP_DEN_STEP),
    )
  : [0, 120, 240, 315]
function visit(shape, degrees, width, fits) {
  const { pet, run, you, start, world, position } = meadow(shape)
  try {
    const a = (degrees * Math.PI) / 180
    const c = Math.cos(a),
      s = Math.sin(a)
    start(0.14, 1.65)
    const put = (x, z, w, l, h = 1.68, y = 0) =>
      world.createCollider(
        R.ColliderDesc.cuboid(w / 2, h / 2, l / 2)
          .setTranslation(x * c + z * s, y + h / 2, z * c - x * s - 3.45)
          .setRotation({ x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) }),
      )
    for (const side of [-1, 1]) put(1.45 * side, 0, 0.22, 3.2)
    put(0, -1.54, 3, 0.19)
    put(0, 0, 3.1, 3.25, 0.21, 1.68)
    if (width < 2.7) for (const side of [-1, 1]) put((0.75 + width / 4) * side, 1.57, 1.5 - width * 0.5, 0.2)
    run(0.1)
    const issue = pet.life.bed(you, 0, true)
    const label = degrees + ' degrees, ' + width + ' m opening'
    assert.equal(!issue, fits, label)
    if (!fits) {
      assert.equal(pet.life.shelter.site, null)
      return
    }
    const site = pet.life.shelter.site
    assert.ok(
      run(27, () => pet.life.napping),
      label,
    )
    assert.ok(!pet.stowed && pet.self.onFloor && gap(position(), site) < 0.36, label)
    assert.ok(pet.route.plans < 40, 'Repeating a blocked step at ' + label)
    pet.whistle()
    assert.ok(
      run(29, p => gap(p, you) < 2.6 && p.z > -1.45),
      'Could not come back out at ' + label,
    )
    assert.ok(!pet.stowed && !pet.life.napping, label)
  } finally {
    world.free()
  }
}
for (const [body, shape] of Object.entries(forms)) {
  test(body + ' needs an open doorway wide enough for this body at any angle', () => {
    for (const width of [0, 0.3, 0.87, 1.85, 2.7])
      for (const angle of angles) visit(shape, angle, width, width >= 1.85 || (width === 0.87 && body === 'Scout'))
  })
}
