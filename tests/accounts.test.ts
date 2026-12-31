// Accounts and friends without Firebase: what is written, when, and what a page is shown. The rules that guard it all, and the real
// Firebase, are tried by accounts/accounts.test.ts, which needs a server of its own.
import assert from 'node:assert/strict'
import { after, beforeEach, mock, test } from 'node:test'
import { server } from './firebase.ts'

const { Accounts } = await import('../src/net/accounts.ts')
type Accounts = InstanceType<typeof Accounts>

const START = 1_800_000_000_000,
  HERE = { island: 'four-forts', name: 'Four Forts', free: 2, code: 'abcd1234' },
  open: Accounts[] = []
beforeEach(() => {
  mock.timers.reset()
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: START })
  server.begin()
})
mock.method(performance, 'now', () => Date.now() - START + 5000)
after(async () => {
  mock.timers.reset()
  for (const a of open) await a.stop()
})

/** Lets everything happen that waits for nothing but its turn. */
const settle = () => new Promise(done => setImmediate(done))
async function pass(ms: number) {
  for (let gone = 0; gone < ms; gone += 50) {
    mock.timers.tick(50)
    await settle()
  }
}
/** Somebody's page. `kept` is what the database has already, and without a name they have still to choose one. */
async function page(name = 'Ann', kept: Record<string, unknown> = {}) {
  server.put({ ...(name ? { 'people/ann/name': name, [`names/${name.toLowerCase()}`]: { uid: 'ann' } } : {}), ...kept })
  const a = new Accounts({})
  open.push(a)
  server.become('ann')
  server.put({ '.info/connected': true })
  await settle()
  return a
}
const friend = (uid: string, name: string) => ({ [`people/${uid}/name`]: name, [`friends/ann/${uid}`]: 1 })
/** The last thing that was written, and nothing of it is kept for the next time. */
const wrote = () => server.writes.splice(0)
const AT = { '.sv': 'timestamp' }

test('a page knows nothing at first, then that nobody is signed in, then who it is', async () => {
  const a = new Accounts({}),
    phases: string[] = []
  open.push(a)
  a.changed = () => {
    const { phase } = a.look()
    if (phase !== phases.at(-1)) phases.push(phase)
  }
  assert.equal(a.look().phase, 'wait')
  assert.deepEqual(server.log, ['offline'], 'no connection is held for somebody who is not signed in')
  server.become('')
  server.become('ann')
  assert.equal(a.look().phase, 'wait')
  await settle()
  assert.deepEqual([phases, a.look().connected], [['out', 'wait', 'naming'], false])
  assert.equal(await a.claim('Ann'), 'You are not connected right now')
  server.put({ '.info/connected': true })
  assert.equal(await a.claim('Ann'), '')
  assert.deepEqual([a.look().phase, a.look().name, a.look().connected], ['in', 'Ann', true])
  assert.equal(await a.token(), 'proof of ann')
  await a.signOut()
  assert.deepEqual([a.look().phase, a.look().name, a.me, await a.token()], ['out', '', '', ''])
  assert.equal(server.log.at(-1), 'offline')
  assert.ok(
    server.watched().every(p => p.startsWith('.info')),
    server.watched().join(),
  )
})

test('whoever signs in next finds nothing of the one before', async () => {
  const a = await page('Ann', friend('bo', 'Bo'))
  a.where(HERE)
  await settle()
  server.become('zoe')
  await settle()
  assert.deepEqual([a.look().phase, a.look().friends, a.me], ['naming', [], 'zoe'])
  assert.ok(
    server.watched().every(p => !/ann|bo/.test(p)),
    server.watched().join(),
  )
  await a.stop()
  assert.deepEqual([server.watched(), server.log.slice(-2)], [[], ['offline', 'app deleted']])
  const { length } = server.log
  await a.stop()
  assert.equal(server.log.length, length)
})

test('friends are told where we are, once, and the server takes it down when we go', async () => {
  const a = await page()
  wrote()
  a.where(HERE)
  await settle()
  const [said, ...more] = wrote(),
    [line] = Object.keys(said)
  assert.match(line, /^status\/ann\/[0-9a-f]$/)
  assert.deepEqual([said[line], more], [{ i: 'four-forts', n: 'Four Forts', f: 2, c: 'abcd1234', at: AT }, []])
  assert.ok(server.takesDown.has(line))
  a.where({ ...HERE })
  await settle()
  assert.deepEqual(wrote(), [], 'the same again is not written')
  a.where({ island: 'island', name: 'A name longer than any island has', free: 0, code: '' })
  await settle()
  assert.deepEqual(
    wrote(),
    [{ [line]: { i: 'island', n: 'A name longer than any i', f: 0, at: AT } }],
    'on the same line',
  )
  // A connection that comes back finds nothing there any more.
  server.put({ '.info/connected': false })
  a.where(HERE)
  await settle()
  assert.deepEqual(wrote(), [])
  server.put({ '.info/connected': true })
  await settle()
  assert.deepEqual(Object.keys(wrote()[0]), [line])
  // Nobody is told of somebody who hides, or who has gone.
  assert.equal(await a.hide(true), '')
  await settle()
  assert.deepEqual(wrote(), [{ 'hidden/ann': true }, { [line]: null }])
  assert.ok(!server.takesDown.has(line), 'another page of ours may have it now')
  assert.equal(await a.hide(false), '')
  await settle()
  const [shown, told, ...rest] = wrote().map(Object.keys),
    [next] = told
  assert.deepEqual([shown, rest], [['hidden/ann'], []])
  assert.match(next, /^status\/ann\/[0-9a-f]$/, 'any line that is free')
  assert.ok(server.takesDown.has(next))
  // Another computer of ours, where we are still signed in, goes on being seen.
  const other = { 'status/ann/x': { i: 'desert', n: 'Dune', f: 3, at: START } }
  server.put(other)
  await a.signOut()
  assert.deepEqual([server.at(next), server.at('status/ann')], [null, { x: other['status/ann/x'] }])
})

test('where we are is said again when it was not taken', async () => {
  const a = await page()
  server.refuse = () => true
  a.where(HERE)
  await settle()
  server.refuse = () => false
  wrote()
  a.where(HERE)
  await settle()
  assert.equal(wrote().length, 1)
  a.where(HERE)
  await settle()
  assert.equal(wrote().length, 0)
})

test('a friend whose whereabouts we may not see any more is not online', async () => {
  const a = await page('Ann', {
    ...friend('u1', 'Bo'),
    'status/u1': { a: { i: 'island', n: 'Green Isle', f: 1, at: 5 } },
  })
  await settle()
  assert.ok(a.look().friends[0].at)
  let changes = 0
  a.changed = () => changes++
  server.forbid('status/u1')
  assert.deepEqual([a.look().friends[0].at, changes], [null, 1])
})

test('somebody without a name is nowhere, and two pages have a line each', async () => {
  const a = await page('')
  a.where(HERE)
  await settle()
  assert.deepEqual(wrote(), [])
  server.begin()
  const taken = Object.fromEntries([...'0123456789abcde'].map(k => [k, { i: 'x', n: 'x', at: 1 }])),
    b = await page('Ann', { 'status/ann': taken })
  b.where(HERE)
  await settle()
  assert.deepEqual(Object.keys(wrote()[0]), ['status/ann/f'])
})

test('friends are shown by name, those who are online first, and where their latest page is', async () => {
  const a = await page('Ann', {
    ...friend('u1', 'Zed'),
    ...friend('u2', 'Bo'),
    ...friend('u3', 'cy'),
    'friends/ann/u4': 1, // whose name has not come, or is gone
    'status/u1': {
      a: { i: 'island', n: 'Old', f: 1, at: 5 },
      b: { i: 'desert', n: ' Amber\n Reach ', f: 2, c: 'code1', at: 9 },
    },
    'status/u3': { a: { i: 'x'.repeat(99), n: 5, f: 'many', c: 'no code!', at: 1 } },
  })
  await settle()
  assert.deepEqual(a.look().friends, [
    { uid: 'u3', name: 'cy', at: { island: 'x'.repeat(40), name: '', free: 0, code: '' } },
    { uid: 'u1', name: 'Zed', at: { island: 'desert', name: 'Amber Reach', free: 2, code: 'code1' } },
    { uid: 'u2', name: 'Bo', at: null },
  ])
  assert.ok(server.watched().includes('status/u1'))
  server.put({ 'friends/ann/u1': null, 'blocked/ann/u1': { at: 1, name: 'Zed' } })
  await settle()
  const { friends, blocked } = a.look()
  assert.deepEqual([friends.map(f => f.name), blocked], [['cy', 'Bo'], [{ uid: 'u1', name: 'Zed', at: 1 }]])
  assert.ok(!server.watched().includes('status/u1'), 'where they are is no business of ours any more')
  assert.ok(!server.watched().includes('people/u1/name'), 'nor a new name of theirs')
})

test('invitations are shown while they are good, from friends alone, the latest first', async () => {
  const party = 'p'.repeat(20),
    a = await page('Ann', {
      '.info/serverTimeOffset': 60_000,
      ...friend('u1', 'Bo'),
      ...friend('u2', 'Cy'),
      ...friend('u3', 'Di'),
      ...friend('u5', 'Flo'),
      'people/u4/name': 'Ed',
      'invites/ann': {
        u1: { c: 'code1', i: 'island', n: 'Green Isle', at: START - 5 * 60_000 },
        u2: { c: party, i: 'desert', n: 'Amber Reach', at: START },
        u3: { c: 'code3', i: 'island', n: 'Green Isle', at: START - 9.5 * 60_000 },
        u4: { c: 'code4', i: 'island', n: 'Green Isle', at: START },
        u5: { c: 'no code!', i: 'island', n: 'Green Isle', at: START },
      },
    })
  await settle()
  assert.deepEqual(a.look().invites, [
    { uid: 'u2', name: 'Cy', island: 'desert', place: 'Amber Reach', code: party, party: true, at: START },
    {
      uid: 'u1',
      name: 'Bo',
      island: 'island',
      place: 'Green Isle',
      code: 'code1',
      party: false,
      at: START - 5 * 60_000,
    },
  ])
  await pass(5 * 60_000)
  assert.deepEqual(
    a.look().invites.map(v => v.name),
    ['Cy'],
    'ten minutes by the clock of the server',
  )
})

test('whom we cannot ask, and why', async () => {
  const names = { bo: 'u1', cy_: 'u2', dina: 'u3', edd: 'u4', gone_: 'gone', new_: 'u6' },
    a = await page('Ann', {
      ...Object.fromEntries(Object.entries(names).map(([n, uid]) => [`names/${n}`, { uid }])),
      'names/bob': { uid: 'u1' },
      ...friend('u1', 'Bob'),
      'blocked/ann/u2': 1,
      'sent/ann/u3': 1,
      'requests/ann/u4': 1,
      'people/u6/name': 'New_',
    }),
    find = async (name: string, of?: string) => (await a.find(name, of)).why
  await settle()
  for (const name of ['x', 'nobody', 'gone_', 'not a name'])
    assert.equal(await find(name), 'Nobody has that name', name)
  assert.match(await find('ann'), /That is you/)
  assert.match(await find('bob'), /friends already/)
  assert.match(await find('cy_'), /blocked/)
  assert.match(await find('dina'), /asked them already/)
  assert.match(await find('new_', 'u7'), /somebody else now/)
  assert.deepEqual(await a.find('new_', 'u6'), { to: 'u6', name: 'New_', why: '', asked: false })
  assert.deepEqual(await a.find('EDD'), { to: 'u4', name: 'EDD', why: '', asked: true })
  assert.deepEqual(wrote(), [], 'looking writes nothing')
  server.put({ '.info/connected': false })
  assert.match(await find('nobody'), /not connected/)
})

test('a request says whom, to whom and when, and one that crosses theirs settles it', async () => {
  const a = await page('Ann', { 'names/bob': { uid: 'u1' }, 'names/cyd': { uid: 'u2' }, 'requests/ann/u2': 1 })
  await settle()
  assert.equal(await a.ask('Bob'), '')
  assert.deepEqual(wrote(), [{ 'requests/u1/ann': AT, 'sent/ann/u1': AT, 'asks/ann': { at: AT, to: 'u1' } }])
  assert.equal(await a.ask('cyd'), '')
  assert.deepEqual(wrote(), [
    {
      'requests/ann/u2': null,
      'sent/u2/ann': null,
      'requests/u2/ann': null,
      'sent/ann/u2': null,
      'friends/ann/u2': AT,
      'friends/u2/ann': AT,
    },
  ])
})

test('one request waits for the other, and only the first of a page is tried twice', async () => {
  const a = await page('Ann', { 'names/bob': { uid: 'u1' }, 'names/cyd': { uid: 'u2' }, 'names/dee': { uid: 'u3' } })
  let refusals = 1
  server.refuse = () => refusals-- > 0
  const answers: string[] = [],
    ask = (name: string) => void a.ask(name).then(why => answers.push(why || name))
  ask('bob')
  await settle()
  assert.deepEqual([wrote().length, answers], [1, []], 'the account may have asked somebody just before this page')
  await pass(2000)
  assert.equal(wrote().length, 0)
  await pass(400)
  assert.deepEqual([wrote().length, answers.splice(0)], [1, ['bob']])
  refusals = 1
  ask('cyd')
  await settle()
  ask('dee')
  await pass(2000)
  assert.equal(wrote().length, 0)
  await pass(400)
  assert.deepEqual([wrote().length, answers.splice(0)], [1, ['That request could not be sent']])
  await pass(2400)
  assert.deepEqual([wrote().length, answers], [1, ['dee']])
})

test('what is written when a friendship changes', async () => {
  const a = await page('Ann', friend('u1', 'Bob')),
    noRequest = { 'requests/ann/u1': null, 'sent/u1/ann': null, 'requests/u1/ann': null, 'sent/ann/u1': null },
    noFriend = { 'friends/ann/u1': null, 'friends/u1/ann': null, 'invites/ann/u1': null, 'invites/u1/ann': null }
  for (const [does, what] of [
    [() => a.accept('u1'), { ...noRequest, 'friends/ann/u1': AT, 'friends/u1/ann': AT }],
    [() => a.drop('u1'), noRequest],
    [() => a.unfriend('u1'), noFriend],
    [() => a.block('u1'), { ...noRequest, ...noFriend, 'blocked/ann/u1': AT }],
    [() => a.unblock('u1'), { 'blocked/ann/u1': null }],
    [() => a.dismiss('u1'), { 'invites/ann/u1': null }],
  ] as const) {
    assert.equal(await does(), '')
    assert.deepEqual(wrote(), [what])
  }
  server.refuse = () => true
  assert.match(await a.accept('u1'), /did not work/)
})

test('a name is taken with the one before given up, and its capitals changed for nothing', async () => {
  const a = await page('Ann', {
    'names/bob': { uid: 'u1' },
    'names/fresh': { uid: 'gone', left: START - 89 * 86_400_000 },
    'names/stale': { uid: 'gone', left: START - 91 * 86_400_000 },
  })
  assert.match(await a.claim('x'), /at least/)
  assert.match(await a.claim('Bob'), /already/)
  assert.match(await a.claim('Fresh'), /already/)
  assert.deepEqual(wrote(), [])
  assert.equal(await a.claim('ANN'), '')
  assert.deepEqual(wrote(), [{ 'people/ann/name': 'ANN' }])
  assert.equal(await a.claim('Stale'), '')
  assert.deepEqual(wrote(), [
    {
      'people/ann/name': 'Stale',
      'names/stale': { uid: 'ann' },
      'claims/ann': AT,
      'names/ann': { uid: 'gone', left: AT },
    },
  ])
  server.refuse = () => true
  assert.match(await a.claim('Another'), /30 days/)
  server.begin()
  const b = await page('')
  assert.equal(await b.claim('First'), '')
  assert.deepEqual(wrote(), [{ 'people/ann/name': 'First', 'names/first': { uid: 'ann' }, 'claims/ann': AT }])
})

test('an invitation goes with the page that made it, and all are taken back when the game closes', async () => {
  const a = await page('Ann', { ...friend('u1', 'Bob'), ...friend('u2', 'Cy') })
  assert.equal(await a.invite('u1', HERE), '')
  assert.ok(server.takesDown.has('invites/u1/ann'))
  assert.deepEqual(wrote(), [
    {
      'invites/u1/ann': { c: 'abcd1234', i: 'four-forts', n: 'Four Forts', at: AT },
      'asks/ann': { at: AT, to: 'u1' },
    },
  ])
  server.refuse = () => true
  const no = a.invite('u2', HERE)
  await pass(2400)
  assert.match(await no, /could not be sent/)
  server.refuse = () => false
  wrote()
  await a.uninvite()
  assert.deepEqual(wrote(), [{ 'invites/u1/ann': null }], 'the one that never went is not taken back')
  await a.uninvite()
  assert.deepEqual(wrote(), [])
})

test('deleting an account clears every list that we are on, and the name last of ours is kept back', async () => {
  const a = await page('Ann', {
    ...friend('u1', 'Bob'),
    'sent/ann/u2': 1,
    'requests/ann/u3': 1,
    'blocked/ann/u4': 1,
  })
  await settle()
  const why = await a.erase(true, async () => 'Not yet')
  assert.deepEqual([why, server.log.at(-1), wrote()], ['Not yet', 'confirmed', []], 'nothing is deleted then')
  // It may be too soon after the last request to forget when that was. The rest is deleted all the same.
  server.refuse = all => 'asks/ann' in all
  assert.equal(await a.erase(false), '')
  const [first, second, ...more] = wrote()
  assert.deepEqual([first, more], [{ ...second, 'asks/ann': null }, []])
  const lists = (u: string) =>
    ['requests', 'sent', 'friends', 'invites'].flatMap(l => [`${l}/ann/${u}`, `${l}/${u}/ann`])
  assert.deepEqual(
    Object.keys(second).sort(),
    [
      ...['u1', 'u2', 'u3'].flatMap(lists),
      'blocked/ann/u4',
      'hidden/ann',
      'status/ann',
      'people/ann',
      'names/ann',
    ].sort(),
  )
  assert.deepEqual(second['names/ann'], { uid: 'gone', left: AT })
  assert.ok(Object.entries(second).every(([k, v]) => v === null || k === 'names/ann'))
  assert.deepEqual([server.log.includes('deleted'), a.look().phase], [true, 'out'])
  assert.match(await a.erase(), /not signed in/)
})

test('however many ask to be friends, only the oldest thirty are followed, and the next as those are answered', async () => {
  const asks: Record<string, unknown> = {}
  for (let i = 0; i < 500; i++) {
    asks[`requests/ann/u${i}`] = 1000 - i
    asks[`people/u${i}/name`] = `Asker${i}`
  }
  const a = await page('Ann', { ...asks, ...friend('bob', 'Bob'), 'sent/ann/cyd': 1, 'people/cyd/name': 'Cyd' }),
    names = () => server.watched().filter(p => /^people\/u\d/.test(p)),
    shown = () => a.look().requests.map(r => r.uid)
  await settle()
  assert.deepEqual([names().length, shown().length], [30, 30])
  assert.ok(shown().includes('u499') && shown().includes('u470') && !shown().includes('u469'), shown().join())
  assert.deepEqual([a.look().friends.length, a.look().sent.length], [1, 1])
  server.put({ 'requests/ann/u499': null })
  await settle()
  assert.ok(shown().length === 30 && shown().includes('u469') && !shown().includes('u499'), shown().join())
  // Somebody further back can still be accepted by name.
  server.put({ 'names/asker3': { uid: 'u3' } })
  assert.equal(await a.ask('Asker3'), '')
  assert.ok(a.look().friends.some(f => f.uid === 'u3'))
})

test('an account is not deleted while a list of it has still to come', async () => {
  server.put({ 'people/ann/name': 'Ann' })
  const a = new Accounts({})
  open.push(a)
  server.become('ann')
  server.put({ '.info/connected': true })
  assert.match(await a.erase(), /Still connecting/)
  assert.ok(!server.log.includes('confirmed') && !server.log.includes('deleted'))
  assert.deepEqual(wrote(), [])
})

test('an account is not deleted without a yes from Google, and what is left is said', async () => {
  const a = await page()
  server.fails = 'auth/popup-closed-by-user'
  assert.match(await a.erase(), /Nothing was deleted/)
  assert.deepEqual(wrote(), [])
  assert.match(await a.erase(false), /Your name and friends are deleted, but the sign-in is not/)
})

test('what goes wrong with signing in is said in words', async () => {
  const a = await page('')
  assert.equal(await a.signIn(), '')
  const { warn } = console
  console.warn = () => {}
  for (const [code, why] of [
    ['auth/popup-closed-by-user', /was closed/],
    ['auth/popup-blocked', /pop-ups/],
    ['auth/network-request-failed', /connection/],
    ['auth/anything-else', /Try again/],
  ] as const) {
    server.fails = code
    assert.match(await a.signIn(), why)
  }
  console.warn = warn
})
