import { $ } from './input.mjs'
import { dialog } from './hud.mjs'

import { keep, signature } from './library.mjs'
import { bodyName, editBody } from './archive.mjs'

import { icon, partIcon } from './marks.mjs'
import { validName, UNIT } from '../sim/parts.mjs'
import { counts, limits, scaleNames } from '../sim/trials.mjs'

export function bodyShelf(app, { click, allowed, stats, restoreBody, newBody, getStage }) {
  const l = app.link
  function shelfAction(title, fn, kind = '', picture = '') {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = kind
    if (picture) b.innerHTML = icon(picture)
    b.append(title)
    b.onclick = fn
    return b
  }
  function editEntry(row, item, remove) {
    const action = remove ? 'Delete' : 'Rename'
    const form = document.createElement('form')
    form.className = 'shelfEdit'
    const label = document.createElement('label')
    const name = document.createElement('input')
    if (remove) {
      label.textContent = 'Delete “' + item.name + '” from My bodies? Your current build and Heart stay as they are.'
    } else {
      name.id = 'newBodyName'
      name.required = true
      name.maxLength = 24
      name.value = item.name
      label.htmlFor = name.id
      label.textContent = 'Body name'
    }
    const cancel = shelfAction('Cancel', () => bios(item.id, action))
    const submit = shelfAction(remove ? 'Delete body' : 'Save name', null, remove ? 'deleteBody' : 'primary')
    submit.type = 'submit'
    form.append(label)
    if (!remove) {
      form.append(name)
      name.oninput = () => (submit.disabled = !validName(name.value, ''))
    }
    form.append(cancel, submit)
    form.onsubmit = e => {
      e.preventDefault()
      if (submit.disabled) return
      const error = editBody(app.storage, app.book, item, remove ? null : name.value)
      stats()
      bios(
        item.id,
        action,
        error || (remove ? 'Deleted “' + item.name + '”.' : 'Saved “' + validName(name.value) + '”.'),
      )
    }
    form.onkeydown = e => {
      if (e.key === 'Escape' && !e.isComposing) {
        e.preventDefault()
        e.stopPropagation()
        cancel.click()
      }
    }
    row.replaceChildren(form)
    row.scrollIntoView({ block: 'nearest' })
    if (remove) cancel.focus()
    else {
      name.focus()
      name.select()
    }
  }
  function bios(focusId = '', focusAction = '', note = '') {
    const stage = getStage()
    const rows = document.createElement('div')
    rows.id = 'bodies'
    let focus
    const status = document.createElement('p')
    status.setAttribute('role', 'status')
    status.className = 'shelfStatus'
    status.textContent = note || 'Completing a task saves that body here. Use Save to keep an experiment.'
    if (!app.book.bodies.length) status.append(' No saved bodies left.')
    const fresh = shelfAction('New body', newBody, 'shelfNew', 'add')
    fresh.disabled = $('new').disabled
    rows.append(fresh)
    let editing = null
    for (const o of [...app.book.bodies].reverse()) {
      const row = document.createElement('div')
      row.className = 'shelfRow'
      row.setAttribute('role', 'group')
      row.setAttribute('aria-label', o.name)
      const b = document.createElement('button')
      b.className = 'archiveEntry'
      const err = limits(o.design, stage)
      const marks = document.createElement('div')
      const keys = Object.keys(counts(o.design)).filter(key => key !== 'heart' && key !== 'brick')
      marks.innerHTML = keys.slice(0, 5).map(partIcon).join('')
      const name = document.createElement('b')
      name.textContent = o.name
      const sub = document.createElement('small')
      sub.textContent = err || scaleNames[UNIT.indexOf(o.design.unit)] + ' · ' + o.design.cells.length + ' pieces'
      b.append(name, sub, marks)
      b.disabled = !!err
      b.onclick = () => restoreBody(o.design, o.name)
      row.append(b)
      for (const action of ['Rename', 'Delete']) {
        const remove = action === 'Delete'
        const control = shelfAction(
          action,
          () => {
            if (editing) editing.row.replaceChildren(...editing.buttons)
            editing = { row, buttons: [...row.children] }
            editEntry(row, o, remove)
          },
          remove ? 'shelfDelete' : 'shelfRename',
          remove ? 'trash' : 'rename',
        )
        control.setAttribute('aria-label', action + ' ' + o.name)
        if (focusId === o.id && focusAction === action) focus = control
        row.append(control)
      }
      rows.append(row)
    }
    dialog(app, 'My bodies', status, rows)
    if (focusId) (focus || rows.querySelector('button:not(:disabled)') || $('close')).focus()
  }
  function saveNamed() {
    const stage = getStage()
    const n = document.createElement('input')
    n.placeholder = 'Name this body'
    n.maxLength = 24
    const saved = app.book.bodies.find(b => signature(b.design) === signature(app.jack.design))
    const task = l.info.garden
      ? 'yard'
      : l.info.echoWalk
        ? 'echo'
        : stage === 5
          ? 'deck'
          : stage === 4
            ? l.info.charged
              ? 'coil'
              : 'spark'
            : stage
    n.value = saved?.name ?? bodyName(app.book, task)
    const ok = document.createElement('button')
    ok.className = 'primary saveNamed'
    ok.textContent = 'Save body'
    const issue = document.createElement('p')
    issue.setAttribute('role', 'alert')
    issue.hidden = true
    ok.onclick = () => {
      const name = validName(n.value, 'New body')
      const { book } = app
      const prior = saved?.name
      const s = keep(book, name, app.jack.design)
      const id = signature(s.design)
      const hidden = book.hiddenForms.delete(id)
      s.name = name
      if (!app.persist()) {
        if (saved) s.name = prior
        else book.bodies = book.bodies.filter(b => b !== s)
        if (hidden) book.hiddenForms.add(id)
        issue.textContent = 'Couldn’t save this body. Keep this tab open and check your storage.'
        issue.hidden = false
        return
      }
      $('modal').close()
      stats()
      app.toast('Saved ' + name)
    }
    n.onkeydown = e => {
      if (e.key === 'Enter') ok.click()
    }
    dialog(app, 'Save this body', n, ok, issue)
    n.focus()
    n.select()
  }
  click('shelf', () => {
    if (!app.visiting && allowed()) bios()
  })
  click('save', () => {
    if (!app.visiting && allowed()) saveNamed()
  })
}
