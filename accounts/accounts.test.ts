import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { GoogleAuthProvider } from 'firebase/auth'
import { getDatabase, ref, serverTimestamp, update, get } from 'firebase/database'
import { getApp } from 'firebase/app'
import { Accounts } from '../src/net/accounts.ts'

/** Plays several people against the local Firebase, with the real rules. Run it with `npm test` in this folder. */
const all: Accounts[] = []
let n = 0
async function until(what: () => unknown, why = 'it never happened') {
  for (let i = 0; i < 100; i++) {
    if (what()) return
    await new Promise(r => setTimeout(r, 50))
  }
  assert.fail(why)
}
/** Somebody who has signed in, and has a name unless it is empty. */
async function person(name: string, sub = `${name || 'nobody'}-${++n}`) {
  const app = `page-${++n}`,
    a = new Accounts('local', app)
  all.push(a)
  await a.signInWith(
    GoogleAuthProvider.credential(JSON.stringify({ sub, email: `${sub}@example.test`, email_verified: true })),
  )
  await until(() => a.look().phase !== 'wait' && a.look().connected, 'never signed in')
  if (name && a.look().phase === 'naming') assert.equal(await a.claim(name), '')
  await until(() => !name || a.look().phase === 'in')
  const db = getDatabase(getApp(app)),
    uid = (a as unknown as { uid: string }).uid
  return {
    a,
    uid,
    sub,
    /** Writes straight to the database, as a tampered page would. */
    force: (v: Record<string, unknown>) =>
      update(ref(db), v).then(
        () => 'done',
        () => 'refused',
      ),
    read: (p: string) =>
      get(ref(db, p)).then(
        s => s.val() as unknown,
        () => 'refused',
      ),
  }
}
type P = Awaited<ReturnType<typeof person>>
async function befriend(x: P, y: P) {
  assert.equal(await x.a.ask(y.a.look().name), '')
  await until(() => y.a.look().requests.length)
  assert.equal(await y.a.accept(x.uid), '')
  await until(() => x.a.look().friends.length && y.a.look().friends.length)
}
const now = serverTimestamp(),
  HERE = { island: 'four-forts', name: 'Four Forts', free: 2, code: 'abcd1234' }
/** What is really kept at a place, read as the owner of the project would. */
const kept = (p: string) =>
  fetch(`http://localhost:9000/${p}.json?ns=demo-snapyard-default-rtdb`, {
    headers: { Authorization: 'Bearer owner' },
  }).then(r => r.json() as Promise<unknown>)
/** Puts something there as the owner of the project would, past the rules. */
const put = (p: string, v: unknown) =>
  fetch(`http://localhost:9000/${p}.json?ns=demo-snapyard-default-rtdb`, {
    method: 'PUT',
    headers: { Authorization: 'Bearer owner' },
    body: JSON.stringify(v),
  }).then(r => assert.ok(r.ok))
/** Takes another name, as if the 30 days were over. */
async function rename(p: P, name: string) {
  await put(`claims/${p.uid}`, 1)
  assert.equal(await p.a.claim(name), '')
}
after(() => Promise.all(all.map(a => a.stop())))

test('a name belongs to one person, whatever its capitals', async () => {
  const [ann, two] = await Promise.all([person('Ann'), person('')])
  assert.match(await two.a.claim('aNN'), /already/)
  assert.equal(
    await two.force({ 'names/ann': { uid: two.uid }, [`people/${two.uid}/name`]: 'ann', [`claims/${two.uid}`]: now }),
    'refused',
  )
  assert.equal(await two.force({ [`people/${two.uid}/name`]: 'Ann', [`claims/${two.uid}`]: now }), 'refused')
  for (const bad of [
    'ad',
    'Admin',
    '9lives',
    'a b c',
    'seventeen-letters',
    'Snap-yard',
    'The_Adm1n',
    'Real_Staff',
    'Mods',
  ])
    assert.equal(
      await two.force({
        [`names/${bad.toLowerCase()}`]: { uid: two.uid },
        [`people/${two.uid}/name`]: bad,
        [`claims/${two.uid}`]: now,
      }),
      'refused',
      bad,
    )
  assert.equal(await ann.a.claim('ANN'), '', 'its owner may change the capitals')
  assert.match(await ann.a.claim('Annabel'), /30 days/)
})
test('two people who want a name at the same moment: one gets it', async () => {
  const [x, y] = await Promise.all([person(''), person('')]),
    got = await Promise.all([x.a.claim('Racer'), y.a.claim('racer')])
  assert.equal(got.filter(s => s === '').length, 1)
})
test('nobody can hoard names, or free one without giving it up', async () => {
  const p = await person('Hoarder')
  assert.equal(await p.force({ 'names/another': { uid: p.uid } }), 'refused')
  assert.equal(await p.force({ 'names/hoarder': null }), 'refused')
  assert.equal(await p.force({ [`claims/${p.uid}`]: null }), 'refused')
  assert.equal(await p.force({ [`people/${p.uid}`]: null }), 'refused')
})
test('asking, accepting, and taking a friend away', async () => {
  const [bo, cleo] = await Promise.all([person('Bo_'), person('Cleo')])
  assert.equal(await bo.a.ask('nobody-here'), 'Nobody has that name')
  assert.equal(await bo.a.ask('BO_'), 'That is you')
  assert.equal(await bo.a.ask('cleo'), '')
  await until(() => cleo.a.look().requests[0]?.name === 'Bo_')
  assert.equal(bo.a.look().sent[0].name, 'Cleo')
  assert.equal(await cleo.a.accept(bo.uid), '')
  await until(() => bo.a.look().friends[0]?.name === 'Cleo' && cleo.a.look().friends[0]?.name === 'Bo_')
  await until(() => !bo.a.look().sent.length && !cleo.a.look().requests.length) // each list comes by itself
  assert.equal(await bo.a.unfriend(cleo.uid), '')
  await until(() => !cleo.a.look().friends.length)
})
test('each asking the other makes them friends', async () => {
  const [x, y] = await Promise.all([person('Dot-1'), person('Dot-2')])
  await x.a.ask('Dot-2')
  await until(() => y.a.look().requests.length)
  assert.equal(await y.a.ask('Dot-1'), '')
  await until(() => x.a.look().friends.length && y.a.look().friends.length)
})
test('nobody becomes a friend without being asked', async () => {
  const [mal, eve] = await Promise.all([person('Mal'), person('Evelyn')]),
    both = { [`friends/${mal.uid}/${eve.uid}`]: now, [`friends/${eve.uid}/${mal.uid}`]: now }
  assert.equal(await mal.force(both), 'refused')
  assert.equal(await mal.a.ask('Evelyn'), '')
  assert.equal(await mal.force(both), 'refused', 'nor by accepting their own request')
  await until(() => eve.a.look().requests.length)
  assert.equal(await eve.force(both), 'refused', 'the request has to be used up, or it could be used again')
  assert.equal(
    await mal.force({ [`requests/${mal.uid}/${eve.uid}`]: now, [`sent/${eve.uid}/${mal.uid}`]: now }),
    'refused',
  )
})
test('what is private stays private', async () => {
  const [x, y] = await Promise.all([person('Pry'), person('Quiet')])
  y.a.where(HERE)
  for (const p of ['friends', 'requests', 'sent', 'blocked', 'hidden', 'status', 'invites', 'claims', 'asks'])
    assert.equal(await x.read(`${p}/${y.uid}`), 'refused', p)
  for (const p of ['names', 'people', 'status', '/']) assert.equal(await x.read(p), 'refused', `the whole of ${p}`)
  assert.equal(await x.force({ [`status/${y.uid}/x`]: { i: 'a', n: 'b', at: now } }), 'refused')
  assert.equal(
    await x.force({
      [`invites/${y.uid}/${x.uid}`]: { c: 'abcd', i: 'a', n: 'b', at: now },
      [`asks/${x.uid}`]: { at: now, to: y.uid },
    }),
    'refused',
  )
})
test('a name can be read only by whoever has something to do with its owner', async () => {
  const [x, y, z] = await Promise.all([person('Renamer'), person('Follower'), person('Passer-by')])
  assert.deepEqual(await x.read(`people/${x.uid}`), { name: 'Renamer' })
  assert.equal(await z.read(`people/${x.uid}`), 'refused', 'a stranger who has the number')
  assert.equal(await z.read(`people/${x.uid}/name`), 'refused')
  assert.equal(await y.a.ask('renamer'), '', 'asking still works without reading it first')
  await until(() => x.a.look().requests[0]?.name === 'Follower' && y.a.look().sent[0]?.name === 'Renamer')
  assert.equal(await x.a.block(y.uid), '')
  await until(() => x.a.look().blocked[0]?.name === 'Follower' && !y.a.look().sent.length)
  assert.equal(await y.read(`people/${x.uid}/name`), 'refused', 'whoever was blocked cannot follow the name any longer')
})
test('nobody can follow a name by blocking its owner', async () => {
  const [x, y, z] = await Promise.all([person('Hunted'), person('Hunter'), person('Looker')])
  await befriend(x, y)
  assert.equal(await x.a.block(y.uid), '')
  assert.equal(await y.force({ [`blocked/${y.uid}/${x.uid}`]: now }), 'done', 'anybody may block, also back')
  assert.equal(((await z.read('names/hunted')) as { uid: string }).uid, x.uid)
  assert.equal(await z.force({ [`blocked/${z.uid}/${x.uid}`]: now }), 'done', 'also a stranger')
  await rename(x, 'Hidden')
  for (const [who, p] of Object.entries({ 'who was blocked': y, 'a stranger': z })) {
    assert.equal(await p.read(`people/${x.uid}/name`), 'refused', who)
    assert.equal(await p.read(`people/${x.uid}`), 'refused', who)
    assert.equal(
      ((await p.read('names/hunted')) as { uid: string }).uid,
      'gone',
      'the old name does not say whose it was',
    )
  }
})
test('nobody can follow a name by taking back only half of a request', async () => {
  const [x, y] = await Promise.all([person('Asked-1'), person('Asker-1')])
  assert.equal(await y.a.ask('Asked-1'), '')
  assert.equal(await y.force({ [`requests/${x.uid}/${y.uid}`]: null }), 'refused', 'it would read the name unseen')
  assert.equal(await y.a.drop(x.uid), '')
  assert.equal(await kept(`requests/${x.uid}`), null)
  assert.equal(await y.read(`people/${x.uid}/name`), 'refused')
})
test('the blocked are listed by the name they had then, and old blocks without one can still be undone', async () => {
  const [x, y, z] = await Promise.all([person('Lister'), person('Nuisance'), person('Long-ago')])
  await befriend(x, y)
  assert.equal(await x.a.block(y.uid), '')
  await until(() => x.a.look().blocked[0]?.name === 'Nuisance')
  await rename(y, 'Nuisance-2')
  await put(`blocked/${x.uid}/${z.uid}`, 1_700_000_000_000)
  await until(() => x.a.look().blocked.length === 2, 'an old block is not listed')
  const again = await person('Lister', x.sub)
  await until(() => again.a.look().blocked.length === 2)
  assert.equal(again.a.look().blocked[0].name, 'Nuisance', 'not the new one')
  assert.deepEqual(again.a.look().blocked[1], { uid: z.uid, name: '', at: 1_700_000_000_000 })
  assert.equal(await z.a.ask('Lister'), 'That request could not be sent', 'an old block still holds')
  assert.equal(await again.a.unblock(z.uid), '')
  await until(() => again.a.look().blocked.length === 1)
})
test('a block holds when and a name, and nothing else', async () => {
  const [x, y] = await Promise.all([person('Keeper'), person('Kept-out')]),
    block = (v: unknown) => x.force({ [`blocked/${x.uid}/${y.uid}`]: v })
  for (const bad of [
    'text',
    1,
    { at: now },
    { name: 'Kept-out' },
    { at: 1, name: 'Kept-out' },
    { at: now, name: 5 },
    { at: now, name: 'a'.repeat(17) },
    { at: now, name: 'Kept-out', more: 1 },
    { at: now, name: { '.value': 'Kept-out', '.priority': 'A'.repeat(5000) } },
  ])
    assert.equal(await block(bad), 'refused', JSON.stringify(bad))
  assert.equal(await block({ at: now, name: 'Kept-out' }), 'done')
  assert.equal(await x.force({ [`blocked/${x.uid}/${y.uid}/name`]: 'Other' }), 'refused')
  assert.equal(await block(now), 'done', 'as a page from before names were kept does it')
})
test('a link that says whose name it was is no good once the name is somebody else’s', async () => {
  const [x, y] = await Promise.all([person('Linker'), person('Linked')])
  assert.equal((await x.a.find('Linked', y.uid)).to, y.uid)
  assert.match((await x.a.find('Linked', x.uid)).why, /somebody else now/)
  assert.match(await x.a.ask('Linked', 'somebodyElse99'), /somebody else now/)
  assert.equal(await x.a.ask('Linked', y.uid), '')
})
test('nothing can carry a priority, which the other checks do not see', async () => {
  const [x, y] = await Promise.all([person('Stuffer'), person('Stuffed')]),
    big = 'A'.repeat(5000),
    heavy = (v: unknown) => ({ '.value': v, '.priority': big })
  await befriend(x, y)
  await new Promise(r => setTimeout(r, 2500))
  const ask = { [`asks/${x.uid}`]: { at: now, to: y.uid } },
    invite = { c: 'abcd', i: 'a', n: 'b', at: now }
  for (const [what, write] of Object.entries({
    'a name': { [`people/${x.uid}/name`]: heavy('Stuffer') },
    'a person': { [`people/${x.uid}`]: { name: 'Stuffer', '.priority': big } },
    'being hidden': { [`hidden/${x.uid}`]: heavy(true) },
    'a page': { [`status/${x.uid}/a`]: { i: 'a', n: 'b', at: now, '.priority': big } },
    'a line of a page': { [`status/${x.uid}/a`]: { i: heavy('a'), n: 'b', at: now } },
    'an invitation': { [`invites/${y.uid}/${x.uid}`]: { ...invite, '.priority': big }, ...ask },
    'the code of an invitation': { [`invites/${y.uid}/${x.uid}`]: { ...invite, c: heavy('abcd') }, ...ask },
    'when we asked': { [`invites/${y.uid}/${x.uid}`]: invite, [`asks/${x.uid}`]: { at: now, to: heavy(y.uid) } },
    'a block': {
      [`blocked/${x.uid}/${y.uid}`]: heavy(now),
      [`friends/${x.uid}/${y.uid}`]: null,
      [`friends/${y.uid}/${x.uid}`]: null,
    },
  }))
    assert.equal(await x.force(write), 'refused', what)
  assert.equal(await x.force({ [`invites/${y.uid}/${x.uid}`]: invite, ...ask }), 'done', 'and the same without one')
  const z = await person('Stuffed-too')
  await new Promise(r => setTimeout(r, 2500))
  const to = { [`sent/${x.uid}/${z.uid}`]: now, [`asks/${x.uid}`]: { at: now, to: z.uid } }
  assert.equal(await x.force({ [`requests/${z.uid}/${x.uid}`]: heavy(now), ...to }), 'refused', 'a request')
  assert.equal(
    await x.force({ [`requests/${z.uid}/${x.uid}`]: now, ...to, [`sent/${x.uid}/${z.uid}`]: heavy(now) }),
    'refused',
  )
  assert.equal(await x.force({ [`requests/${z.uid}/${x.uid}`]: now, ...to }), 'done')
})
test('friends see where you are, until you hide or leave', async () => {
  const [x, y] = await Promise.all([person('Sun'), person('Moon')])
  await befriend(x, y)
  y.a.where(HERE)
  await until(() => x.a.look().friends[0].at?.code === 'abcd1234')
  assert.deepEqual(x.a.look().friends[0].at, HERE)
  await y.a.hide(true)
  await until(() => !x.a.look().friends[0].at, 'still seen after hiding')
  await y.a.hide(false)
  await until(() => x.a.look().friends[0].at, 'never came back')
  const again = await person('Moon', y.sub)
  again.a.where({ ...HERE, code: '', name: 'Green Isle' })
  await until(() => x.a.look().friends[0].at?.name === 'Green Isle')
  await again.a.stop()
  await until(() => x.a.look().friends[0].at?.name === 'Four Forts', 'the other page is still open')
  await y.a.stop()
  await until(() => !x.a.look().friends[0].at, 'still online after closing the page')
})
test('signing out on one computer leaves you online on the other', async () => {
  const [x, y] = await Promise.all([person('Dawn'), person('Dusk')])
  await befriend(x, y)
  y.a.where(HERE)
  await until(() => x.a.look().friends[0].at?.name === 'Four Forts')
  const again = await person('Dusk', y.sub)
  again.a.where({ ...HERE, name: 'Green Isle' })
  await until(() => x.a.look().friends[0].at?.name === 'Green Isle')
  await again.a.signOut()
  await until(
    () => x.a.look().friends[0].at?.name === 'Four Forts',
    'the line of the page that signed out is still there',
  )
  // A line called 1 alone comes back as a list with a gap before it.
  assert.equal(Object.values((await kept(`status/${y.uid}`)) as object).filter(Boolean).length, 1)
})
test('a page that hides or goes quiet gives up its line, and does not take down whoever has it next', async () => {
  for (const leave of ['stop', 'signOut'] as const) {
    const [x, y] = await Promise.all([person(`See-${leave}`), person(`Seen-${leave}`)]),
      at = `status/${y.uid}`,
      lines = async () => Object.entries(((await kept(at)) ?? {}) as object).flatMap(([k, v]) => (v ? [k] : [])),
      seen = () => x.a.look().friends[0].at?.name
    await befriend(x, y)
    y.a.where(HERE)
    await until(() => seen() === 'Four Forts')
    const [mine] = await lines()
    y.a.where(null)
    await until(() => !seen())
    // All the other lines are taken, so the next page of the same person gets the one that has just been given up.
    const others = [...'0123456789abcdef'].filter(k => k !== mine)
    await put(at, Object.fromEntries(others.map(k => [k, { i: 'island', n: 'Elsewhere', f: 0, at: Date.now() - 9e4 }])))
    const again = await person(`Seen-${leave}`, y.sub)
    again.a.where({ ...HERE, name: 'Green Isle' })
    await until(() => seen() === 'Green Isle')
    for (const k of others) await put(`${at}/${k}`, null)
    assert.deepEqual(await lines(), [mine], 'they have the same line')
    await y.a[leave]()
    await new Promise(r => setTimeout(r, 700))
    assert.deepEqual(await lines(), [mine], `${leave}: the line of the other page went with us`)
    assert.equal(seen(), 'Green Isle')
  }
})
test('taking away a friend stops them seeing where you are', async () => {
  const [x, y] = await Promise.all([person('Rose'), person('Thorn')])
  await befriend(x, y)
  y.a.where(HERE)
  await until(() => x.a.look().friends[0].at)
  await y.a.unfriend(x.uid)
  await until(() => !x.a.look().friends.length)
  assert.equal(await x.read(`status/${y.uid}`), 'refused')
})
test('invitations reach friends, and go when the game does', async () => {
  const [x, y] = await Promise.all([person('Host-1'), person('Pal-1')])
  await befriend(x, y)
  assert.equal(await x.a.invite(y.uid, HERE), '')
  await until(() => y.a.look().invites[0]?.place === 'Four Forts')
  await x.a.uninvite()
  await until(() => !y.a.look().invites.length)
  assert.equal(await x.a.invite(y.uid, HERE), '')
  await until(() => y.a.look().invites.length)
  await x.a.stop()
  await until(() => !y.a.look().invites.length, 'left behind by a closed page')
})
test('requests and invitations cannot be sent by the thousand', async () => {
  const [x, y, z] = await Promise.all([person('Spam'), person('Spammed-1'), person('Spammed-2')]),
    to = (p: P) => ({ [`requests/${p.uid}/${x.uid}`]: now, [`sent/${x.uid}/${p.uid}`]: now })
  assert.equal(await x.force(to(y)), 'refused', 'without saying when')
  const ask = (p: P) => ({ [`asks/${x.uid}`]: { at: now, to: p.uid } })
  assert.equal(await x.force({ ...to(y), [`asks/${x.uid}`]: now }), 'refused', 'without saying to whom')
  assert.equal(await x.force({ ...to(y), ...to(z), ...ask(y) }), 'refused', 'two in one write')
  assert.equal(await x.force({ ...to(y), ...ask(y) }), 'done')
  assert.equal(await x.force({ ...to(z), ...ask(z) }), 'refused', 'one straight after another')
})
test('invitations cannot be sent to several friends in one write', async () => {
  const [x, y, z] = await Promise.all([person('Inviter'), person('Pal-2'), person('Pal-3')])
  await befriend(x, y)
  await befriend(x, z)
  await new Promise(r => setTimeout(r, 2500))
  const to = (p: P) => ({ [`invites/${p.uid}/${x.uid}`]: { c: 'abcd', i: 'a', n: 'b', at: now } }),
    ask = { [`asks/${x.uid}`]: { at: now, to: y.uid } }
  assert.equal(await x.force({ ...to(y), ...to(z), ...ask }), 'refused')
  assert.equal(await x.force({ ...to(y), ...ask }), 'done')
})
test('nobody can fill the database with pages or with people who do not exist', async () => {
  const x = await person('Filler'),
    page = { i: 'a', n: 'b', at: now }
  assert.equal(await x.force({ [`status/${x.uid}/a`]: page }), 'done')
  for (const k of ['g', '10', '-Oabcdefghijklmnopqr'])
    assert.equal(await x.force({ [`status/${x.uid}/${k}`]: page }), 'refused', k)
  assert.equal(await x.force({ [`blocked/${x.uid}/nobody`]: now }), 'refused')
})
test('blocking ends a friendship and stops requests, without saying so', async () => {
  const [x, y] = await Promise.all([person('Blocker'), person('Pest')])
  await befriend(x, y)
  assert.equal(await x.a.block(y.uid), '')
  await until(() => !y.a.look().friends.length && x.a.look().blocked[0]?.name === 'Pest')
  assert.equal(await y.a.ask('Blocker'), 'That request could not be sent')
  assert.match(await x.a.ask('Pest'), /Unblock/)
  assert.equal(await x.a.unblock(y.uid), '')
  await until(() => !x.a.look().blocked.length)
  assert.equal(await y.a.ask('Blocker'), '')
})
test('deleting an account leaves nothing behind but the name, kept back', async () => {
  const [x, y, z] = await Promise.all([person('Leaver'), person('Stayer'), person('Asked')])
  await befriend(x, y)
  await x.a.ask('Asked')
  await until(() => z.a.look().requests.length)
  assert.deepEqual(await kept(`asks/${x.uid}/to`), z.uid)
  assert.equal(await x.force({ [`asks/${x.uid}`]: null }), 'refused', 'not while the account is there')
  assert.equal(await x.a.erase(false), '')
  await until(() => !y.a.look().friends.length && !z.a.look().requests.length && x.a.look().phase === 'out')
  for (const p of ['people', 'asks', 'friends', 'sent', 'status', 'hidden', 'blocked'])
    assert.equal(await kept(`${p}/${x.uid}`), null, p)
  assert.match(await (await person('')).a.claim('Leaver'), /already/)
  assert.equal(await y.a.ask('Leaver'), 'Nobody has that name')
})
test('somebody who never chose a name can delete the sign-in, and nothing is left', async () => {
  const x = await person('')
  assert.equal(x.a.look().phase, 'naming')
  assert.equal(await x.a.erase(false), '')
  await until(() => x.a.look().phase === 'out')
  for (const p of ['people', 'claims', 'asks', 'status', 'hidden']) assert.equal(await kept(`${p}/${x.uid}`), null, p)
  const back = await person('', x.sub)
  assert.notEqual(back.uid, x.uid, 'signing in again makes another account')
})
