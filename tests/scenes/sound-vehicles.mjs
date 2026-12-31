// What a car and a plane sound like as they are driven.
import { wait } from './help.mjs'

async function vehicleSound(page, log, plane) {
  // Watch the actual Web Audio gains without relying on the order nodes are created.
  await page.evaluate(() => {
    const connect = AudioNode.prototype.connect
    const names = new Map()
    window.flightMix = {}
    AudioNode.prototype.connect = function (to, ...rest) {
      if (this instanceof AudioBufferSourceNode && this.loop && to instanceof BiquadFilterNode)
        names.set(to, { 260: 'road', 420: 'wind', 900: 'jet', 1150: 'skid' }[to.frequency.value])
      if (this instanceof OscillatorNode && this.type === 'sawtooth') names.set(to, 'engine')
      if (names.get(this) && to instanceof GainNode) flightMix[names.get(this)] = to.gain
      return connect.call(this, to, ...rest)
    }
  })
  await page.click('.go')
  await page.waitForFunction(() => game.playing)
  await page.evaluate(plane => {
    const s = game.sim,
      m = s.vehicles.machines.find(
        m => m.seat && (plane ? m.thrusters.some(t => t.def.prop) : m.power && m.wheels.length && !m.thrusters.length),
      )
    s.build.release(m.seat.links[0])
    game.driver.enter(m.seat)
    game.pitch = -0.21
  }, plane)
  const read = () =>
    page.evaluate(() => {
      const m = game.driver.machine
      return {
        ...Object.fromEntries(Object.entries(flightMix).map(([k, g]) => [k, +g.value.toFixed(5)])),
        active: [...document.querySelectorAll('.prompts .firing')].map(el => el.textContent).join(' '),
        thrust: m.thrusters
          .filter(p => game.sim.vehicles.firing(m, p))
          .map(p => p.def.id)
          .sort()
          .join(' '),
        speed: +m.speed.toFixed(1),
        wheels: m.wheels.filter(w => w.contact).length,
      }
    })
  const say = (ok, what, m) => log(ok ? 'ok' : 'WRONG', what, JSON.stringify(m))
  const quiet = m => !m.wheels && m.engine < 0.001 && m.road < 0.001 && m.jet < 0.001 && m.skid < 0.001 && m.wind > 0
  const wheelsDown = () =>
    page.waitForFunction(() => game.driver.machine.wheels.some(w => w.contact) && flightMix.engine.value > 0.03, null, {
      timeout: 16000,
    })
  await wheelsDown()
  return { read, quiet, say, wheelsDown }
}

export const SCENES = {
  async roadSound({ page, log }) {
    const { read, quiet, say, wheelsDown } = await vehicleSound(page, log, false)
    await wait(950)
    await page.keyboard.down('w')
    await page.waitForFunction(() => flightMix.engine.value > 0.083 && flightMix.road.value > 0.005)
    let m = await read()
    say(m.wheels && m.engine < 0.09 && m.road > 0.005, 'roadster revs at −3 dB with tire noise', m)
    await page.evaluate(() => {
      for (const g of game.driver.machine.groups) {
        const v = g.body.linvel()
        g.body.setLinvel({ x: v.x, y: 6.8, z: v.z }, true)
      }
    })
    await page.waitForFunction(
      () =>
        !game.driver.machine.wheels.some(w => w.contact) &&
        flightMix.engine.value < 0.001 &&
        flightMix.road.value < 0.001,
    )
    m = await read()
    say(quiet(m), 'a jump cuts the motor even with W held', m)
    await page.keyboard.up('w')
    await wheelsDown()
    m = await read()
    say(m.wheels && m.engine > 0.03, 'roadster landing', m)
  },
  async planeSound({ page, shot, log }) {
    const { read, quiet, say, wheelsDown } = await vehicleSound(page, log, true)
    // Land vertically before testing thrust, so every run touches down on the flat apron.
    const low = await page.evaluate(() => game.sim.character.pos.y)
    const rise = async () => {
      await page.keyboard.press('2')
      await page.waitForFunction(y => game.sim.character.pos.y > y + 3, low)
    }
    await rise()
    let m = await read()
    say(quiet(m) && !m.thrust, 'lift cuts the engine and road noise', m)
    await page.keyboard.press('2')
    await wheelsDown()
    await wait(650)
    m = await read()
    say(m.wheels && m.engine > 0.03 && m.engine < 0.037, 'quieter idle returns on landing', m)
    await shot('landing')
    await rise()
    await page.keyboard.down('w')
    await wait(900)
    m = await read()
    say(
      quiet(m) &&
        m.thrust === 'propeller' &&
        m.active.includes('Propeller') &&
        !m.active.includes('Rocket') &&
        m.speed > 2,
      'W flies quietly on the propeller',
      m,
    )
    await shot('propeller')
    await page.keyboard.down('3')
    await wait(540)
    m = await read()
    say(
      quiet(m) && m.thrust === 'propeller thruster' && m.active.includes('Propeller') && m.active.includes('Rocket'),
      '3 adds the rocket',
      m,
    )
    await shot('both')
    await page.keyboard.up('3')
    await page.keyboard.up('w')
    await wait(420)
    m = await read()
    say(quiet(m) && !m.thrust && !m.active, 'coasting', m)
    // The rocket joins the propeller on W, and then the propeller is taken off it.
    for (const key of ['j', 'w', '3', '1', 'j']) await page.keyboard.press(key)
    await page.keyboard.down('w')
    await wait(480)
    m = await read()
    say(
      quiet(m) && m.thrust === 'thruster' && m.active.includes('W / 3Rocket'),
      'W follows the pilot’s reassignment',
      m,
    )
    await shot('remapped')
    await page.keyboard.up('w')
  },
}
