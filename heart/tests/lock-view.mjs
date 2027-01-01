import { creature } from './builders.mjs'
import { freshPersonality } from '../sim/personality.mjs'
import { demonstrate, scenes } from '../sim/examples.mjs'
export function heart(dash, calls, seed = 494) {
  let net = freshPersonality(seed)
  for (const [k, i] of [
    [0, dash ? 0 : 1],
    [2, calls ? 2 : dash ? 0 : 1],
  ])
    net = demonstrate(net, scenes[k].options[i], seed)
  return {
    progress: 4,
    charged: true,
    fork: 1,
    identity: { seed, name: 'Pip' },
    active: creature({ scale: 2, legs: 4, wing: 6, coil: true, tail: 3 }),
    personality: net,
  }
}
export default async function ({ page: p, root, boot, snap, log }) {
  const init = heart(true, true)
  await p.addInitScript(save => localStorage.setItem('snapyard.lost-heart.1', JSON.stringify(save)), init)
  await p.setViewportSize({ width: 1440, height: 852 })
  await boot(p, root + '?complex')
  const shot = async n => {
    await p.waitForTimeout(325)
    await snap(p, 'arch-' + n)
  }
  const sizes = async i => {
    await shot(i + '-d')
    for (const [mark, width, height] of [
      ['p', 390, 844],
      ['s', 812, 375],
    ]) {
      await p.setViewportSize({ width, height })
      await shot(i + '-' + mark)
    }
    await p.setViewportSize({ width: 1440, height: 852 })
    await p.waitForTimeout(340)
  }
  await sizes(1)
  log('ok', await p.evaluate(() => [lab.state.locks, lab.view.stats, lab.fps]))
  if (process.env.SHORT) return
  const wait = phase => p.waitForFunction(phase => lab.state.locks?.phase === phase, phase, { timeout: 16500 })
  for (const [i, n] of [2, 1, 1, 2].entries()) {
    await p.click(n === 1 ? '#pathOne' : '#pathTwo', { timeout: 2500 })
    await wait('read')
    await shot('signal' + i)
    await wait(i % 2 === 0 ? 'recoil' : 'pass')
    await shot('respond' + i)
    if (i < 3) {
      await wait('ready')
      if (i === 1) await sizes(2)
      else await shot('returned' + i)
    }
  }
  await p.waitForFunction(() => lab.state.waking > 0, null, { timeout: 12000 })
  for (const t of [0.1, 2, 4.5, 6]) {
    await p.waitForFunction(t => lab.state.waking >= t, t, { timeout: 4000 })
    await shot('finish' + t)
  }
  await p.waitForFunction(() => lab.state.stage === 5, null, { timeout: 6500 })
  await shot('titan')
}
