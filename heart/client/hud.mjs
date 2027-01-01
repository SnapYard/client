import { peer } from './peers.mjs'
import { $, show, text, active } from './input.mjs'
import { icon } from './marks.mjs'
import { moreBelow } from './more-below.mjs'
function para(content) {
  const p = document.createElement('p')
  p.textContent = content
  return p
}
function button(label, fn) {
  const b = document.createElement('button')
  b.textContent = label
  b.onclick = fn
  return b
}
// The last thing in the window, whatever it shows. Under the gate map only the list of gates scrolls.
let end
export function dialog(app, title, ...items) {
  app.input.clear()
  const panel = $('modal')
  text('dialogTitle', title)
  $('dialogContent').replaceChildren(...items.map(item => (typeof item === 'string' ? para(item) : item)))
  const content = $('dialogContent')
  ;(content.querySelector('.roomList') ?? content).append(end)
  if (!panel.open) panel.showModal()
  content.scrollTop = 0
}
export function stop(app, code) {
  if (app.failed) return
  app.failed = true
  app.ready = false
  app.input?.look?.release()
  app.input?.clear()
  if (app.school?.active) app.school.close()
  if ($('modal').open) $('modal').close()
  if (app.calls?.on) app.calls.toggle()
  const ended = code === 4001
  const newer = code === 'newer'
  const filled = code === 4004
  const loading = $('loading')
  const title = document.createElement('strong')
  title.textContent =
    code === 'storage'
      ? 'Save unavailable'
      : newer
        ? 'Newer save found'
        : ended
          ? 'Visit ended'
          : filled
            ? 'All four spots are taken'
            : code === 'scene'
              ? 'The room didn’t open'
              : 'Connection lost'
  const message =
    code === 'storage'
      ? app.book.problem
      : newer
        ? 'Your adventure changed in another tab. Load the latest save to continue here with your lessons and builds.'
        : ended
          ? 'The owner left the island. Your own Heart and saved bodies are unchanged.'
          : filled
            ? 'You can try again when a spot opens up.'
            : app.visiting
              ? 'Try again here or leave the visit.'
              : 'Try again here or go back to the pier.'
  const row = document.createElement('div')
  row.className = 'row'
  if (!ended) row.append(button(newer ? 'Load latest save' : 'Try again', () => location.reload()))
  row.append(
    app.visiting
      ? button('Leave visit', () => parent.postMessage('leave-visit', location.origin))
      : button('Back to the pier', () => parent.postMessage('back-to-water', location.origin)),
  )
  row.firstElementChild.classList.add('primary')
  loading.classList.add('exitCard')
  const emblem = loading.querySelector('.crest')
  loading.replaceChildren(...(emblem ? [emblem] : []), title, para(message), row)
  show('game', false)
  show('edit', false)
  show('toast', false)
  show('loading', true)
  row.firstElementChild.focus({ preventScroll: true })
}
function field(value) {
  const i = document.createElement('input')
  i.value = value
  i.readOnly = true
  i.onclick = () => i.select()
  return i
}
export function wire(app) {
  const link = app.link
  app.toast = (message, ms = 2600) => {
    text('toast', message)
    show('toast', true)
    clearTimeout(app.toastTime)
    app.toastTime = setTimeout(() => show('toast', false), ms)
  }
  $('close').onclick = () => $('modal').close()
  const corner = button('', () => $('modal').close())
  corner.id = 'closeTop'
  corner.setAttribute('aria-label', 'Close')
  corner.innerHTML = icon('close')
  $('modal').append(corner)
  end = moreBelow($('dialogContent'))
  $('sound').onclick = () => {
    const on = app.calls.toggle()
    active('sound', on)
    if (on) link.act('voice')
  }
  active('sound', true)
  $('invite').onclick = () => {
    const players = [0, ...link.info.visitors].map(
      id => peer(link, id) + (id === 0 ? ' (owner)' : id === link.id ? ' (you)' : ''),
    )
    const items = [
      players.join('  /  '),
      'Explore and point together. The owner can hand over the tools at the workbench. Only the owner teaches Pip, wakes him and saves progress.',
    ]
    if (link.joining) {
      items.push(
        'The owner brings everyone back to Green Isle.',
        button('Leave visit', () => parent.postMessage('leave-visit', location.origin)),
      )
    } else if (link.port.framed) {
      items.push('Friends in the same voice channel can join you here.')
    } else {
      const invite = button('Get invite link', async () => {
        invite.disabled = true
        const address = await link.port.invite()
        invite.disabled = false
        if (!address) {
          app.toast('Couldn’t open this game. Please try again.')
          return
        }
        const input = field(address)
        input.setAttribute('aria-label', 'Green Isle invite link')
        const copy = button('Copy link', async () => {
          input.select()
          try {
            if (navigator.clipboard) await navigator.clipboard.writeText(address)
            else if (!document.execCommand('copy')) throw Error()
            copy.textContent = 'Copied'
          } catch {
            copy.textContent = 'Select and copy above'
          }
        })
        invite.replaceWith(input, copy)
      })
      items.push('The same Green Isle link works here and back at the pier.', invite)
    }
    dialog(app, 'Your crew · ' + players.length + '/4', ...items)
  }
}
