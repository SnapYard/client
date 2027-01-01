import assert from 'node:assert/strict'
import { quay } from '../../src/core/sanctuary.ts'
import { picture, share, closePages, isReady } from './help.mjs'

import { put, turtle, helpWithHabits, clickStud, scout, progress, waitGate, stand, sameStand } from './heart-studs.mjs'
import { slowRelay } from './together-help.mjs'
import { onPhone, secondBench, told } from './heart-news.mjs'

export async function dock(page) {
  const site = await page.evaluate(() => game.sim.terrain.island.sanctuary)
  await page.evaluate(q => {
    const g = game,
      c = g.sim.character
    if (g.building) g.setBuilding(false)
    const p = c.pos.clone().set(q.x + q.length - 2.85, q.y + 0.04, q.z)
    g.sim.terrain.ensure(p.x, p.z, 15)
    c.teleport(p)
    c.yaw = g.yaw = -Math.PI / 2
    g.pitch = -0.06
  }, quay(site))
  await page.waitForFunction(() => game.sanctuary.mountain.ready && game.sanctuary.hint().startsWith('Enter'))
}

export async function inside(page, id) {
  await page.waitForSelector('iframe[title="The Lost Heart"]', { timeout: 12000 })
  const room = await page
    .locator('iframe[title="The Lost Heart"]')
    .elementHandle()
    .then(handle => handle.contentFrame())
  await room.waitForFunction(n => window.lab?.state && window.lab.me?.id === n && window.lab.hud > 0, id, {
    timeout: 25000,
  })
  await page.waitForFunction(() => game.sanctuary.inside && getComputedStyle(game.sanctuary.glass).opacity === '1')
  return room
}

function check(p, log) {
  p.on('pageerror', e => log('WRONG', e.stack?.slice(0, 480)))
  p.on('requestfailed', r => {
    if (r.failure()?.errorText === 'net::ERR_CONNECTION_REFUSED') log('Refused', r.url().slice(0, 150))
  })
  p.on('response', r => {
    if (r.status() >= 400) log('HTTP', r.status(), r.url().slice(0, 150))
  })
  p.setDefaultTimeout(10500)
}

export async function launch(page) {
  await share(page)
  await page.click('text=Open my island')
  const link = await page.inputValue('.invite input')
  await closePages(page)
  await page.click('.go')
  return link
}
export async function join(two, link, log) {
  check(two, log)
  await two.goto(link)
  await isReady(two)
  await two.waitForFunction(() => !!game.together.guest)
  if (!(await two.evaluate(() => game.playing))) await two.click('.go')
}
async function pass(owner, friend, id = 1) {
  await owner.click('#passTools')
  await owner.click('[data-visitor="' + id + '"]')
  await friend.waitForFunction(n => window.lab.preview && window.lab.link.info.bench?.editor === n, id)
}
export async function returnTogether(owner, pages) {
  await owner.click('#chart')
  await owner.click('#toQuay')
  if (pages.length > 1) await owner.click('text=Bring everyone back')
  await Promise.all(
    pages.map(p => p.waitForFunction(() => game.playing && !game.sanctuary.glass && !game.sanctuary.temple.inside)),
  )
}
async function firstGate({ page, shot, log }, two, link) {
  await join(two, link, log)
  await page.waitForFunction(() => game.sim.others.size === 1)
  log('ok', 'two on Green Isle')
  await dock(page)
  await shot('pier')
  await page.keyboard.press('KeyF')
  const [owner, friend] = await Promise.all([inside(page, 0), inside(two, 1)])
  log(
    'ok',
    'crossed',
    await owner.evaluate(() => [window.lab.link.info.visitors, window.lab.link.info.room, window.lab.link.info.stage]),
  )
  assert.equal(await friend.evaluate(() => window.lab.visiting && !window.lab.storage && !window.lab.link.sim), true)
  await shot('gate')
  await picture(two, 'lostHeart-friend')
  await sameStand(owner, friend, 'the bare Heart')
  await owner.click('#jack')
  await owner.waitForFunction(() => window.lab.link.info.bench?.editor === 0)
  await pass(owner, friend)
  await put(friend, 'mini')
  await owner.waitForFunction(() => window.lab.jack.design.cells.length === 2)
  await put(friend, 'eye', [0, 0, 0], [0, 1, 0])
  await owner.waitForFunction(() => window.lab.jack.design.cells.length === 3)
  await put(friend, 'jaw')
  await owner.waitForFunction(() => window.lab.jack.design.cells.length === 4)
  await picture(two, 'lostHeart-helper')
  await shot('monitor')
  assert.equal(await friend.isVisible('#fit'), false)
  assert.equal(await friend.isVisible('#save'), false)
  const kept = () =>
    owner.evaluate(() => {
      const { draft, ownDraft } = JSON.parse(localStorage.getItem('snapyard.lost-heart.1'))
      return [draft?.cells.length, ownDraft?.cells.length]
    })
  assert.deepEqual(await kept(), [1, undefined], 'the saved draft is the owner’s own while a friend builds')
  await owner.click('#handover')
  await friend.waitForFunction(() => !window.lab.preview)
  assert.deepEqual(await kept(), [4, 1], 'the friend’s work is saved beside the draft it began from')
  const large = await stand(friend)
  assert.ok(large.times > 1.4 && large.shown === large.times, 'the friend sees the sleeping body up there, and large')
  await owner.click('#fit')
  await friend.waitForFunction(
    () => !window.lab.link.info.bench && window.lab.link.info.people[0].design.cells.length === 4,
  )
  log('ok', 'friend built the scout and the owner took back the tools and woke Pip')
  await owner.click('#sendCompanion')
  const lessons = await helpWithHabits(owner)
  await friend.waitForFunction(() => window.lab.state.cleared)
  await owner.waitForFunction(() => window.lab.book.progress === 1)
  await told(owner, friend, shot)
  log('ok', 'same key delivered, teacher was the owner', lessons)
  await owner.click('#enter')
  await friend.waitForFunction(() => window.lab.state.stage === 1 && window.lab.me?.walker)
  return { owner, friend }
}
async function lostHeart(args) {
  const { page, log } = args
  check(page, log)
  const link = await launch(page),
    two = await page.context().newPage()
  const { owner, friend } = await firstGate(args, two, link)
  await secondBench(args, two, { owner, friend }, pass)
  await returnTogether(owner, [page, two])
  assert.equal(await page.evaluate(() => game.sim.others.size), 1)
  assert.equal(await two.evaluate(() => game.together.myId), 1)
  log('ok', 'same party returned to Green Isle')
  await args.shot('back')
  await onPhone(page, two, log, { dock, inside })
}
lostHeart.long = 4
async function heartOnline(args) {
  const { page, log, shot } = args
  const net = await slowRelay(),
    browser = page.context().browser()
  const other = await browser.newContext({ viewport: { width: 1080, height: 680 }, hasTouch: true })
  try {
    check(page, log)
    await page.goto('http://localhost:5191/')
    await isReady(page)
    const link = await launch(page)
    const two = await other.newPage()
    await other.addInitScript(() => {
      if (!location.protocol.startsWith('http')) return
      if (!localStorage.getItem('snapyard-3'))
        localStorage.setItem(
          'snapyard-3',
          JSON.stringify({ look: { head: ['knight', 'steel', 'blue'], chest: ['knight'], back: ['knightcape'] } }),
        )
      const key = 'snapyard.lost-heart.1'
      if (!localStorage.getItem(key))
        localStorage.setItem(key, JSON.stringify({ identity: { seed: 1013, name: 'Moss' }, progress: 2 }))
    })
    const { owner, friend } = await firstGate(args, two, link).catch(async err => {
      await shot('issue')
      await picture(two, 'heartOnline-helper-issue')
      log(err.stack?.slice(0, 540))
      throw err
    })
    const saved = () => two.evaluate(() => localStorage.getItem('snapyard.lost-heart.1'))
    const personal = JSON.stringify({ identity: { seed: 1013, name: 'Moss' }, progress: 2 })
    assert.equal(await saved(), personal)
    await owner.click('#jack')
    await pass(owner, friend)
    const late = await other.newPage()
    await join(late, link, log)
    const third = await inside(late, 2)
    await third.waitForFunction(() => window.lab.link.info.stage === 1 && window.lab.link.info.bench.editor === 1)
    log('ok', 'late arrival sees the stage and current helper')
    await shot('three')
    const last = await other.newPage()
    await join(last, link, log)
    const fourth = await inside(last, 3)
    await owner.waitForFunction(() => window.lab.link.info.visitors.length === 3)
    await fourth.waitForFunction(() => window.lab.link.info.bench.editor === 1)
    // The workbench only draws the model on the jack. Go back to the court
    // to compare the rigs for all four players, including both late arrivals.
    await owner.click('#handover')
    await owner.waitForFunction(() => window.lab.link.info.bench.editor === 0)
    await owner.click('#cancel')
    const seats = [owner, friend, third, fourth]
    const looks = await Promise.all(
      seats.map(async room => {
        await room.waitForFunction(() => [0, 1, 2, 3].every(id => window.lab.view.avatars.rigs.get(id)?.look), null, {
          timeout: 9000,
        })
        return room.evaluate(() => [0, 1, 2, 3].map(id => window.lab.view.avatars.rigs.get(id).look))
      }),
    )
    assert.equal(looks[0][0].head[0], 'hardhat')
    assert.equal(looks[0][1].head[0], 'knight')
    for (const row of looks.slice(1)) assert.deepEqual(row, looks[0])
    assert.equal(
      await fourth.evaluate(
        () => window.lab.book.joining && !window.lab.storage && !window.lab.link.info.personalities,
      ),
      true,
    )
    log('ok', 'all four screens agree on the wardrobe of each builder')
    await owner.click('#jack')
    await pass(owner, friend)
    await fourth.waitForFunction(() => window.lab.link.info.bench?.editor === 1)
    const before = await friend.evaluate(() => window.lab.state.t)
    net.cut(true)
    await page.waitForTimeout(900)
    net.cut(false)
    await friend.waitForFunction(t => window.lab.state.t > t + 2 && !window.lab.link.resuming, before, {
      timeout: 21000,
    })
    await fourth.waitForFunction(t => window.lab.state.t > t + 2 && !window.lab.link.resuming, before, {
      timeout: 21000,
    })
    assert.equal(await owner.evaluate(() => window.lab.link.info.visitors.length), 3)
    assert.equal(await friend.evaluate(() => window.lab.link.info.bench.editor), 1)
    log('ok', 'all four reconnected at gate two with the same editor')
    await two.close()
    await owner.waitForFunction(
      () => window.lab.link.info.bench.editor === 0 && window.lab.link.info.visitors.length === 2,
    )
    await owner.click('#cancel')
    await returnTogether(owner, [page, late, last])
    await page.waitForFunction(() => game.sim.others.size === 2)
    assert.equal(await last.evaluate(() => localStorage.getItem('snapyard.lost-heart.1')), personal)
    assert.equal(await late.evaluate(() => localStorage.getItem('snapyard.lost-heart.1')), personal)
    log('ok', 'owner recovered tools and returned with both remaining visitors. Guest saves unchanged')
  } finally {
    net.cut(false)
    await other.close()
    await net.stop()
  }
}
heartOnline.startsItself = heartOnline.online = true
heartOnline.long = 4

async function heartVoyage({ page, shot, log }) {
  check(page, log)
  await page.setViewportSize({ width: 1440, height: 858 })
  await page.click('.go')
  await page.waitForFunction(() => game.playing)
  await dock(page)
  await page.keyboard.press('KeyF')
  const p = await inside(page, 0)
  const wait = async (fn, timeout = 18000) => p.waitForFunction(fn, null, { timeout })
  const click = async id => p.click(id, { timeout: 4000 })
  const tick = async t => p.waitForTimeout(1000 * t)
  let taught = 0
  const recordAdvice = async (lessons, expected) => {
    assert.ok(lessons.length <= 1)
    if (lessons.length) assert.deepEqual(lessons, [expected])
    taught += lessons.length
    assert.equal(await p.evaluate(() => window.lab.book.identity.personality.count), taught)
  }
  const paid = async i => {
    const lessons = await helpWithHabits(p, 'cleared', shot)
    log('ok', 'habits changed', i, lessons)
    await recordAdvice(lessons, ['curious', 'bold', 'friendly', 'curious'][i - 1])
    await waitGate(p)
    await tick(i === 4 ? 3.9 : 2.35)
    await shot('win-' + i)
    log('ok', 'gate', await progress(p))
    assert.equal(await p.evaluate(() => window.lab.book.bodies.length), i, 'Only completed tasks should add bodies')
    await click('#enter')
    await p.waitForFunction(
      i => window.lab.state.stage === i && !window.lab.state.passage && window.lab.state.t > 0.37,
      i,
    )
    await shot('gate-' + i)
  }
  let learned
  const first = async () => {
    await click('#jack')
    await scout(p, 2)
    await click('#fit')
    await wait(() => window.lab.link.info.people[0].design.cells.length === 7)
    assert.equal(await p.locator('#actMode,#resetBrain,#likeChoice').count(), 0)
    assert.equal(await p.evaluate(() => window.lab.book.bodies.length), 0, 'Waking an untested scout must not save it')
    await click('#ping')
    await paid(1)
  }
  const turn = async angle => {
    const box = await p.locator('#preview').boundingBox()
    for (let j = 0; j < 4; j++) {
      const yaw = await p.evaluate(() => window.lab.preview.yaw)
      const dx = Math.atan2(Math.sin(yaw - angle), Math.cos(yaw - angle)) / 0.0058
      if (Math.abs(dx) < 1) break
      const x = box.x + box.width * (dx > 0 ? 0.06 : 0.94)
      const y = box.y + box.height * 0.6
      await p.page().mouse.move(x, y)
      await p.page().mouse.down()
      await p.page().mouse.move(x + Math.sign(dx) * Math.min(Math.abs(dx), box.width * 0.87), y, { steps: 4 })
      await p.page().mouse.up()
    }
    await p.waitForTimeout(100)
  }
  const mid = [0, 0, 0],
    x = [1, 0, 0],
    left = [-1, 0, 0]
  const legs = async () => {
    await click('#jack')
    await click('[data-frame="1"]')
    await turn(2.45)
    await click('[data-part="stride"]')
    for (const at of [x, left]) {
      if (at === left) await click('#under')
      await clickStud(p, at)
    }
    await shot('heavy')
    await click('#fit')
    await click('#sendCompanion')
    await wait(() => !!window.lab.me.mind.reason, 24000)
    await shot('tip')
    log('ok', 'before tail', await progress(p))
    assert.equal(await p.evaluate(() => window.lab.book.bodies.length), 1, 'The failed hauler stays off the shelf')
    await click('#jack')
    const working = () =>
      p.evaluate(() => [window.lab.jack.design, window.lab.book.bodies, window.lab.book.identity.personality])
    const before = await working()
    await click('#new')
    await wait(() => window.lab.jack.design.cells.length === 1)
    await shot('new-body')
    const after = await working()
    assert.equal(after[0].unit, before[0].unit)
    assert.equal(after[0].cells[0].kind, 'heart')
    assert.deepEqual(after.slice(1), before.slice(1))
    await click('#undo')
    await wait(() => window.lab.jack.design.cells.length > 1)
    assert.deepEqual(await working(), before)
    await turn(0.46)
    await put(p, 'ballast', mid, [0, 0, 1])
    await shot('balance')
    await click('#fit')
    await click('#sendCompanion')
    await tick(8.2)
    await shot('climb')
    await paid(2)
  }
  const wings = async () => {
    await click('#jack')
    await click('[data-frame="2"]')
    await put(p, 'fin', x)
    await click('#under')
    await put(p, 'fin', left)
    await shot('fin')
    await click('#fit')
    await click('#sendCompanion')
    await tick(3.68)
    await shot('soar')
    await paid(3)
    learned = await p.evaluate(() => window.lab.book.identity.personality)
    assert.ok(learned.memory.some(([mask, k, y]) => mask === 5 && k === 1 && y === 1))
    await click('#jack')
    await click('[data-part="wing"]')
    await clickStud(p, x)
    await click('#under')
    await clickStud(p, left)
    await put(p, 'seat', left)
    await shot('ferry')
    await click('#fit')
    await tick(0.48)
    await click('#ride')
    await click('#sendCompanion')
    await tick(4.5)
    await shot('ride')
    await paid(4)
  }
  const chamber = async () => {
    await click('#jack')
    await click('#shelf')
    await p.locator('.archiveEntry').last().click()
    await shot('restored')
    await click('#fit')
    await click('#sendCompanion')
    const choices = await helpWithHabits(p, 'charged', shot)
    await recordAdvice(choices, 'focused')
    await shot('spark')
    assert.ok(await p.evaluate(() => window.lab.state.charged), JSON.stringify(await progress(p)))
    await click('#jack')
    await click('#shelf')
    await p.locator('.archiveEntry').first().click()
    await put(p, 'coil', x, [0, 1, 0])
    await shot('socket')
    await click('#fit')
    await click('#sendCompanion')
    const final = await helpWithHabits(p, 'waking', shot)
    await recordAdvice(final, 'rings')
    await shot('vault')
    assert.ok(await p.evaluate(() => window.lab.state.waking > 0), JSON.stringify(await progress(p)))
    await wait(() => window.lab.state.age > 1.34, 20000)
    await shot('surprise')
    await wait(() => window.lab.state.age > 9.14, 18000)
    await shot('deck')
    log('ok', 'end', await progress(p))
    assert.equal(await p.evaluate(() => window.lab.book.progress), 5)
    if (learned) {
      const record = await p.evaluate(() => JSON.parse(localStorage.getItem('snapyard.lost-heart.1')))
      assert.ok(record.personality.count >= learned.count)
      assert.ok(!record.neural)
      assert.equal(record.progress, 5)
      assert.equal(record.bodies.length, 5, 'Four bodies plus the coil flyer, with the scout reused for the spark')
      await click('#train')
      assert.equal(await p.locator('#exampleHistory > div').count(), taught)
      await click('#backToWorld')
      assert.equal(await p.evaluate(() => window.lab.book.identity.personality.count), taught)
      assert.equal(await p.evaluate(() => window.lab.book.bodies.length), record.bodies.length)
      log('ok', taught, 'examples retained across all body swaps.')
    }
    await returnTogether(p, [page])
    await page.waitForFunction(() => game.sanctuary.traveler?.book?.who?.name === 'Pip')
    await shot('home')
  }
  try {
    await first()
    await legs()
    await wings()
    await chamber()
  } catch (e) {
    await shot('failure')
    if (!p.isDetached())
      log(
        'WRONG',
        await progress(p),
        await p.evaluate(() => window.lab.jack?.design || window.lab.link.info.people[0].design),
      )
    throw e
  }
}

heartVoyage.long = 9

async function heartHome({ page: p, log, shot }) {
  check(p, log)
  const { creature } = await import('../../heart/tests/builders.mjs')
  const { freshPersonality } = await import('../../heart/sim/personality.mjs')
  const { teachExample } = await import('../../heart/sim/examples.mjs')
  const { signature } = await import('../../heart/sim/parts.mjs')
  const identity = { name: 'Mochi', seed: 713 }
  const scout = creature({ legs: 4 }),
    hauler = creature({ legs: 4, scale: 1, weight: 1, tail: 1 }),
    flyer = creature({ legs: 4, scale: 2, wing: 5.6 })
  const forms = { 0: scout, 1: hauler, 3: flyer }
  const training = teachExample(
    { who: identity, personality: freshPersonality(identity.seed), story: { lessons: [], events: [] } },
    0,
    'curious',
  )
  const init = { progress: 5, active: flyer, inStep: true, identity, forms, ...training }
  const key = 'snapyard.lost-heart.1'
  const read = () => p.evaluate(k => JSON.parse(localStorage.getItem(k)), key)

  await p.evaluate(({ key, init }) => localStorage.setItem(key, JSON.stringify(init)), { key, init })
  const rest = async () => {
    await p.reload()
    await isReady(p)
    await p.click('.go')
    await p.waitForFunction(() => game.playing && game.sanctuary.traveler.book?.who?.name === 'Mochi')
  }
  const wait = t => p.waitForTimeout(t * 1000)
  const until = fn => p.waitForFunction(fn)
  const menu = async () => {
    await p.keyboard.press('i')
    await p.waitForSelector('.pip-sheet[open]')
  }
  const action = async name => {
    await menu()
    await button(name)
    await p.waitForSelector('.pip-sheet[open]', { state: 'hidden' })
  }
  await rest()
  const button = name => p.getByRole('button', { name, exact: true }).click({ timeout: 3300 })
  await until(() => game.sanctuary.traveler.book?.who?.name === 'Mochi')
  await menu()
  await wait(0.75)
  await shot('graduate')
  await button('Teach Mochi')
  await p.getByRole('combobox', { name: 'Recent moment' }).selectOption('greeting', { timeout: 2400 })
  await p.locator('.pip-examples button').first().click({ timeout: 2300 })
  await wait(1.25)
  await shot('advice')
  await button('Call Mochi')
  const lesson = (await read()).personality
  assert.equal(lesson.count, 2)
  await wait(0.7)
  await action('Hauler')
  await wait(0.49)
  await menu()

  const count = () => p.evaluate(() => game.sim.build.parts.size)
  const before = await count()
  await button('Starter homes')
  await button('Crown Keep')
  await shot('castle')
  assert.equal(await count(), before)
  await button('Build here')
  await until(() => !game.sanctuary.traveler.open)
  await wait(0.8)
  assert.equal(await count(), before + 138)
  const home = await p.evaluate(() => game.sanctuary.traveler.book.log.bed)
  assert.ok(home, 'building the castle marks a home')
  log('ok', 'built a 138-piece home with the saved hauler')
  await menu()
  await button('Rebuild')
  await wait(0.45)
  await button('Large')
  await wait(0.32)
  await shot('change')
  await button('Save & wake')
  const name = p.getByRole('textbox', { name: 'Body name' })
  await name.fill('Sherpa', { timeout: 1900 })
  await name.press('Enter')
  await until(() => !game.sanctuary.traveler.open)
  await wait(0.6)
  await action('Put away')
  await wait(0.4)
  const saved = await read()
  assert.equal(saved.bodies.length, 1)
  assert.equal(saved.bodies[0].name, 'Sherpa')
  assert.notEqual(signature(hauler), signature(saved.bodies[0].design))
  assert.deepEqual(saved.forms, init.forms)
  assert.deepEqual(saved.active, init.active)
  assert.deepEqual(saved.personality, lesson)

  await p.evaluate(() => game.save())
  await rest()
  assert.deepEqual(await p.evaluate(() => game.sanctuary.traveler.book.log.bed), home)
  assert.equal(await count(), before + 138)
  log('ok', 'castle and bed survived reloading Green Isle')
  await turtle(p)
  await until(() => game.sanctuary.traveler.book?.log?.away)
  await menu()
  await wait(0.41)
  await shot('back')
  await button('Summon Mochi')
  await until(() => game.sanctuary.traveler.friend?.draw?.group?.visible)
  const who = await p.evaluate(() => {
    const t = game.sanctuary.traveler,
      b = t.book
    return { name: b.who.name, body: b.forms[b.pick].name, seed: t.friend.pet.identity.seed }
  })
  assert.deepEqual(who, { name: 'Mochi', body: 'Sherpa', seed: 713 })
  assert.deepEqual((await read()).personality, lesson)

  await dock(p)
  await p.keyboard.press('KeyF')
  const temple = await inside(p, 0)
  await shot('reentry')
  log(
    'ok',
    'reentered the saved gate',
    await temple.evaluate(() => [window.lab.state.stage, window.lab.link.info.room]),
  )
  const x = await temple.evaluate(() => ({
    names: window.lab.book.bodies.map(b => b.name),
    progress: window.lab.book.progress,
    identity: window.lab.book.identity,
  }))
  assert.equal(x.progress, 5)
  assert.ok(x.names.includes('Sherpa'))
  assert.deepEqual(x.identity.personality, lesson)
  assert.equal(x.identity.story.lessons.at(-1).site, 'greeting')
  assert.equal(x.identity.examples.rows[0].pick, 'curious')
  await temple.click('#invite')
  await temple.getByRole('button', { name: 'Get invite link' }).click()
  const link = await temple.getByLabel('Green Isle invite link').inputValue()
  await temple.click('#close')
  const two = await p.context().newPage()
  await join(two, link, log)
  const friend = await inside(two, 1)
  const stage = await temple.evaluate(() => window.lab.link.info.stage)
  await friend.waitForFunction(n => window.lab.link.info.stage === n && window.lab.visiting, stage)
  assert.equal(await friend.evaluate(() => window.lab.link.info.people.filter(p => p.echo).length), 3)
  await shot('guests')
  await picture(two, 'heartHome-visitor')
  await returnTogether(temple, [p, two])
  assert.deepEqual(await p.evaluate(() => game.sanctuary.traveler.book.log.bed), home)
  assert.equal(await two.evaluate(() => game.sanctuary.traveler.book == null), true)
  await two.waitForFunction(() => !!game.sanctuary.traveler.watching?.draw?.group.visible)
  for (const member of [p, two]) {
    const range = await member.evaluate(() => game.stage.camera.position.distanceTo(game.sim.character.pos))
    assert.ok(range < 15, 'camera should be back at the pier, was ' + range.toFixed(1) + ' m away')
  }
  await shot('crew')
  log('ok', 'Mochi kept the owner’s lessons and body. A new invitation worked from inside the mountain.')
}
heartHome.long = 3
export const SCENES = { lostHeart, heartOnline, heartVoyage, heartHome }
