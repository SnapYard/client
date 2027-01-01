import { copy, profile, validName, layoutError } from '../sim/parts.mjs'
import { starter, limits, unlocked, kit } from '../sim/trials.mjs'
import { winningForms } from '../sim/sanctuary.mjs'
import { keep, signature } from './library.mjs'
import { readStory } from '../sim/recollection.mjs'
import { readPersonality } from '../sim/personality.mjs'

import { readSized } from './new-parts.mjs'
import { validFork } from '../sim/lock-layout.mjs'
import { activeSlot, decode, version } from './progress.mjs'
import { readExamples } from '../sim/examples.mjs'
const fresh = d => (d && !layoutError(d) ? copy(d) : null)
export const entries = list =>
  Array.isArray(list)
    ? list.flatMap(b => {
        const design = fresh(b?.design)
        return design && typeof b.id === 'string' ? [{ design, name: validName(b.name, 'Body'), id: b.id }] : []
      })
    : []
function hiddenBodies(raw) {
  const hidden = new Set(Array.isArray(raw?.hiddenForms) ? raw.hiddenForms.filter(s => typeof s === 'string') : [])
  if (raw?.draftOffShelf && fresh(raw.draft)) hidden.add(signature(raw.draft))
  return hidden
}
// The simulation mutates the live profile. Remember what this window actually
// read, including writes from other clients with the very same revision number.
// Keep the comparison private, out of the player's save and network messages.
const snapshots = new WeakMap()
const activeBody = book => (book.replaying ? book.solo : book.identity.design)
function snapshot(book, text) {
  const { name, seed, personality, examples, story, inStep, forms } = book.identity
  return {
    text,
    pip: JSON.stringify([seed, name, activeBody(book), readPersonality(personality, seed), examples, story]),
    route: JSON.stringify([book.progress, book.charged, book.fork, inStep, forms]),
    draft: JSON.stringify([book.draft, book.ownDraft, book.sizedAt]),
    shelf: JSON.stringify([book.bodies, [...book.hiddenForms]]),
  }
}
const sameRun = (a, b) => a.pip === b.pip && a.route === b.route
const unchanged = (a, b) => sameRun(a, b) && a.draft === b.draft && a.shelf === b.shelf

export function archive(storage, joining = false) {
  let raw, slot, text, problem
  if (!joining && storage) {
    try {
      slot = activeSlot(storage)
      text = storage.getItem(slot)
      raw = decode(text)
    } catch (error) {
      problem =
        error.message === 'Newer Heart'
          ? 'Your Heart was saved in a different version. Reload the latest game to continue.'
          : 'This browser couldn’t read your Heart. Your saved adventure is untouched.'
    }
  }
  const progress = unlocked(raw?.progress),
    charged = progress === 4 && !!raw?.charged
  const saved = entries(raw?.bodies)
  const active = fresh(raw?.active)
  const draft = fresh(raw?.draft)
  const identity = {
    ...profile(raw?.identity || {}),
    design: active && !limits(active, progress) ? active : starter(),
    progress,
    charged,
    fork: charged ? validFork(raw.fork) : 0,
    forms: winningForms(raw?.forms, progress),
    inStep: raw?.inStep === true,
    scout: saved.findLast(
      b =>
        !limits(b.design, 0) &&
        b.design.cells.some(c => c.kind === 'eye') &&
        b.design.cells.some(c => c.kind === 'leg'),
    )?.design,
  }
  identity.personality = readPersonality(raw?.personality, identity.seed)
  identity.story = readStory(raw?.story, identity.personality)
  identity.examples = readExamples(raw?.examples, identity.personality, identity.seed)
  const book = {
    slot,
    problem,
    identity,
    bodies: saved,
    knownBodies: new Set(saved.map(o => o.id)),
    progress,
    charged,
    fork: identity.fork,
    joining,
    solo: fresh(identity.design),
    draft,
    // Theirs from before a friend's last edits: see loan.mjs.
    ownDraft: draft && fresh(raw?.ownDraft),
    // The last task at which the player settled on a size: see new-parts.mjs.
    sizedAt: readSized(raw?.sizedAt, progress, draft ?? active, identity.forms),
    hiddenForms: hiddenBodies(raw),
    revision: raw?.revision || 0,
  }
  const savedState = snapshot(book, text)
  // The first write migrates older saves without waiting for an edit.
  savedState.upgrade = raw?.heartVersion !== version || !raw.story || !raw.examples || 'neural' in raw
  snapshots.set(book, savedState)
  return book
}

// An idle workbench can take the latest draft. A running simulation or
// open editor has its own state, so never slip a new Heart underneath it.
export function syncArchive(storage, book, editing = false) {
  if (book.joining) return 'current'
  if (!storage || !book.slot) return 'unavailable'
  try {
    if (activeSlot(storage) !== book.slot) return 'changed'
    const previous = snapshots.get(book)
    if (storage.getItem(book.slot) === previous.text) return 'current'
    if (editing || !unchanged(previous, snapshot(book))) return 'changed'
    const latest = archive(storage)
    const state = snapshots.get(latest)
    if (latest.slot !== book.slot || !sameRun(previous, state)) return 'changed'
    for (const key of ['draft', 'ownDraft', 'sizedAt', 'bodies', 'knownBodies', 'hiddenForms', 'revision'])
      book[key] = latest[key]
    snapshots.set(book, state)
    return 'current'
  } catch {
    return 'unavailable'
  }
}
// A shelf edit must match the row the player saw. Merge it directly into
// the newest shelf so a stale window cannot erase other data or undo a rename.
export function editBody(storage, book, row, name) {
  if (book.problem) return book.problem
  if (book.joining) return 'The owner manages saved bodies.'
  const next = name === null ? null : validName(name, '')
  if (next === '') return 'Give this body a name.'
  try {
    const slot = book.slot
    if (!slot || slot !== activeSlot(storage)) return 'Your active run has changed. Refresh to continue.'
    const text = storage.getItem(slot)
    const record = decode(text)
    const bodies = entries(record?.bodies)
    const index = bodies.findIndex(o => o.id === row.id && signature(o.design) === signature(row.design))
    if (index < 0 || bodies[index].name !== row.name) {
      book.bodies = bodies
      book.knownBodies = new Set(bodies.map(o => o.id))
      return 'Your shelf changed in another tab. Check the updated list.'
    }
    if (next === null) bodies.splice(index, 1)
    else bodies[index].name = next
    const revision = Number(record.revision) || 0
    // The monument still needs its winning silhouette. Suppress its
    // shelf copy in both workshops until the owner explicitly saves it.
    const hidden = hiddenBodies(record)
    const sig = signature(row.design)
    if (next === null) hidden.add(sig)
    else hidden.delete(sig)
    const updated = { ...record, bodies, hiddenForms: [...hidden], revision: revision + 1 }
    delete updated.draftOffShelf
    const result = JSON.stringify(updated)
    if (storage.getItem(slot) !== text || slot !== activeSlot(storage))
      return 'Your shelf changed in another tab. Check the updated list.'
    storage.setItem(slot, result)
    book.hiddenForms = hidden
    book.bodies = bodies
    book.knownBodies = new Set(bodies.map(o => o.id))
    const previous = snapshots.get(book)
    if (previous.text === text) {
      book.revision = revision + 1
      previous.text = result
      previous.shelf = snapshot(book).shelf
    }
    return ''
  } catch {
    return 'Couldn’t update storage. Your saved body is unchanged.'
  }
}
export function storeArchive(storage, book) {
  if (book.joining) return true
  if (!storage || book.problem) return false
  try {
    const slot = book.slot
    if (!slot || slot !== activeSlot(storage)) return false
    const text = storage.getItem(slot)
    const previous = snapshots.get(book)
    const current = previous.text === text
    const now = snapshot(book)
    // Loading a second copy, hiding it and receiving a repeated status
    // packet are all reads. None should steal the writer's revision.
    if ((!current || !previous.upgrade) && unchanged(previous, now)) return true
    // A lesson and the gate it unlocked must land in the same save. Reject
    // races even when the storage event hasn't reached the other tab yet.
    if (!current && (now.pip !== previous.pip || now.draft !== previous.draft)) return false
    const old = decode(text)
    const rev = (Number(old.revision) || 0) + 1
    const progress = Math.max(book.progress, unlocked(old.progress))
    const same = progress === book.progress
    const { name, seed } = current || !old.identity ? book.identity : old.identity
    const hidden = current ? book.hiddenForms : hiddenBodies(old)
    const bodies = entries(old.bodies)
    const keys = new Map(bodies.map(b => [signature(b.design), b]))
    for (const b of book.bodies) {
      const k = signature(b.design)
      if (!keys.has(k)) {
        // A missing id that this tab previously loaded was deliberately
        // removed elsewhere. Only newly created bodies may be appended.
        if (!current && (book.knownBodies?.has(b.id) || hidden.has(k))) continue
        bodies.push(b)
        keys.set(k, b)
      } else if (current) keys.get(k).name = b.name
    }
    const active = same && current ? activeBody(book) : old.active
    const forms = winningForms(
      current ? { ...old.forms, ...book.identity.forms } : { ...book.identity.forms, ...old.forms },
      progress,
    )
    const record = {
      ...old,
      heartVersion: version,
      progress,
      inStep: old.inStep === true || book.identity.inStep === true,
      personality: current ? book.identity.personality : old.personality,
      examples: current ? book.identity.examples : old.examples,
      story: current ? book.identity.story : old.story,
      charged: progress === 4 && (book.charged || old.charged),
      fork: progress === 4 ? Math.max(validFork(book.fork), old.charged ? validFork(old.fork) : 0) : 0,
      bodies,
      hiddenForms: hidden.size ? [...hidden] : undefined,
      active,
      forms,
      identity: { ...old.identity, name, seed, lastSeenAt: Date.now() },
      draft: current ? book.draft : old.draft,
      ownDraft: (current ? book.ownDraft : old.ownDraft) || undefined,
      sizedAt: current ? book.sizedAt : old.sizedAt,
      revision: rev,
    }
    delete record.neural
    delete record.draftOffShelf
    // A tab with a stale session may contribute new bodies or a clear.
    // Never take over the active slot on a second hide/close callback.
    if (
      !current &&
      progress === old.progress &&
      !!old.inStep === record.inStep &&
      !!old.charged === record.charged &&
      validFork(old.fork) === record.fork &&
      bodies.length === old.bodies?.length &&
      Object.keys(forms).length === Object.keys(old.forms || {}).length
    )
      return true
    const result = JSON.stringify(record)
    // Recheck after validating and serializing the entire shelf. Another
    // window can finish a save or start a fresh run during that work.
    if (storage.getItem(slot) !== text || slot !== activeSlot(storage)) return false
    storage.setItem(slot, result)
    if (current) book.revision = rev
    book.hiddenForms = hidden
    book.bodies = bodies
    book.knownBodies = new Set(bodies.map(o => o.id))
    if (current) snapshots.set(book, snapshot(book, result))
    return true
  } catch {
    return false
  }
}
export function bodyName(book, task) {
  const special = {
    echo: 'Echo Walk',
    spark: 'Vault Spark',
    coil: 'Vault Coil',
    yard: 'Play Yard',
    deck: 'Island',
  }
  const title = special[task] ?? kit(task).title.replace(/^The /, '')
  const names = new Set(book.bodies.map(b => b.name.toLowerCase()))
  let name = title
  for (let n = 2; names.has(name.toLowerCase()); n++) name = title + ' ' + n
  return name
}

export function remember(app, info, who, win) {
  const { book } = app
  // Visitors never import a host's body, habits or unlocks into a solo run.
  if (book.joining || who.id !== 0) return
  // The same result can be observed on many status updates. Snapshot the
  // winner once, including during replays and either half of the vault.
  if (win && win.id === who.id && win !== book.lastWin) {
    book.lastWin = win
    if (!book.hiddenForms.has(signature(win.design))) keep(book, bodyName(book, win.task), win.design)
  }
  if (info.personalities?.[who.id])
    book.identity.personality = readPersonality(info.personalities[who.id], who.who.seed)
  if (info.stories?.[who.id]) book.identity.story = readStory(info.stories[who.id], book.identity.personality)
  if (info.examples?.[who.id])
    book.identity.examples = readExamples(info.examples[who.id], book.identity.personality, who.who.seed)
  book.identity.inStep = book.identity.inStep || !!who.inStep
  book.identity.name = who.who.name
  if (info.echoWalk || info.garden) {
    // Keep the current gate's draft, loadout and resume checkpoint intact.
    app.persist()
    return
  }
  book.identity.design = copy(who.design)
  book.replaying = info.stage < book.progress && !info.cleared
  if (!book.replaying) book.solo = copy(who.design)
  book.progress = Math.max(book.progress, info.progress)
  if (info.stage === 4 && info.charged && book.progress === 4) {
    book.charged = true
    book.fork = Math.max(validFork(book.fork), validFork(info.fork))
  }
  if (info.cleared && book.lastClear !== info.epoch && [0, 1, 3].includes(info.stage) && info.stage < book.progress) {
    const winner = info.people.find(p => p.id === info.deliveredBy)
    if (winner) {
      book.identity.forms[info.stage] = copy(winner.design)
      book.lastClear = info.epoch
    }
  }
  book.identity.progress = book.progress
  app.persist()
}
