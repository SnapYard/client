import '@fontsource/barlow-semi-condensed/latin-500.css'
import '@fontsource/barlow-semi-condensed/latin-600.css'
import '@fontsource/barlow-semi-condensed/latin-700.css'
import '@fontsource/lilita-one/latin-400.css'
import './guide.css'
import './sizes.css'
import { zipSync, strToU8 } from 'three/examples/jsm/libs/fflate.module.js'
import skill from '../../docs/skills/snapyard-contributor/SKILL.md?raw'
import manifest from '../../docs/skills/snapyard-contributor/agents/openai.yaml?raw'
import green from '../../islands/island.json'
import { copyText, el } from '../ui/dom.ts'

const get = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const all = (q: string) => [...document.querySelectorAll<HTMLElement>(q)]
const os = get<HTMLSelectElement>('os'),
  helper = get<HTMLSelectElement>('helper'),
  idea = get<HTMLTextAreaElement>('idea')
const skillPage = get<HTMLDialogElement>('skill')
const links = [
  [
    'https://openai.com/codex/',
    'https://developers.openai.com/codex/skills/',
    'In Codex, open the client folder as a project.',
  ],
  [
    'https://claude.com/product/claude-code',
    'https://code.claude.com/docs/en/skills',
    'Start Claude Code in the client folder. If you use the desktop app, pick the folder in the Code tab.',
  ],
  [
    'https://cursor.com/download',
    'https://cursor.com/docs/context/skills',
    'In Cursor choose File → Open Folder, select client and open the Agent chat.',
  ],
  [
    'https://code.visualstudio.com/download',
    'https://docs.github.com/en/copilot/concepts/customizations/agent-skills',
    'In VS Code choose File → Open Folder, select client and open Copilot Chat in Agent mode.',
  ],
  ['', '', 'Open the client folder in your coding assistant. It needs to be able to work with local files.'],
]
const external = (a: HTMLAnchorElement) => {
  a.target = '_blank'
  a.rel = 'noopener'
}
for (const a of document.querySelectorAll<HTMLAnchorElement>('a[data-doc],a[data-repo]')) {
  a.href = __SOURCE__ + (a.dataset.doc ? '/blob/main/' + a.dataset.doc : a.dataset.repo)
}
document.querySelector<HTMLAnchorElement>('a[data-discord]')!.href = __DISCORD__
for (const a of document.querySelectorAll<HTMLAnchorElement>('a[href^="https://"]')) external(a)
function chooseTools() {
  const linux = os.value === 'Linux'
  for (const item of all('.desktop,#desktop')) item.hidden = linux
  for (const item of all('.linux')) item.hidden = !linux
  const [download, docs, open] = links[helper.selectedIndex]
  const link = el('a', { href: download, textContent: 'Get ' + helper.value }),
    instructions = el('a', { href: docs, textContent: helper.value + ' skill instructions' })
  external(link)
  external(instructions)
  get('get-tool').replaceChildren(
    ...(download
      ? [link, ' or open it if you already use it. Sign in to your own account.']
      : ['Open an AI coding tool that can read and edit a folder on your computer.']),
  )
  get('open-tool').textContent = open
  for (const t of all('[data-tool]')) t.textContent = download ? helper.value : 'your coding assistant'
  get('unpack').textContent = linux
    ? 'Right-click the ZIP and extract it.'
    : os.value === 'Mac'
      ? 'Double-click it in Downloads to unzip it.'
      : 'Right-click it in Downloads and choose Extract All.'
  get('tool-skill').replaceChildren(
    ...(docs
      ? ['To install it for future sessions, follow the ', instructions, '.']
      : ['If your tool can’t use a skill, copy the text into the chat.']),
  )
}
os.value = /Mac|iPhone|iPad/.test(navigator.platform) ? 'Mac' : /Linux/.test(navigator.platform) ? 'Linux' : 'Windows'
os.onchange = helper.onchange = chooseTools
chooseTools()

// Package exactly the two files presented for review. Everything happens in this tab.
const folder = 'snapyard-contributor/'
const archive = zipSync(
  { [folder + 'SKILL.md']: strToU8(skill), [folder + 'agents/openai.yaml']: strToU8(manifest) },
  { mtime: new Date(2026, 0, 1) },
)
const url = URL.createObjectURL(new Blob([new Uint8Array(archive)], { type: 'application/zip' }))
for (const id of ['download', 'zip']) get<HTMLAnchorElement>(id).href = url
get('skill-text').textContent = skill
for (const b of all('[data-skill]')) b.onclick = () => skillPage.showModal()
get('close').onclick = () => skillPage.close()
get('copy-skill').onclick = async () => {
  const button = get('copy-skill')
  if (await copyText(skill)) {
    button.textContent = 'Copied'
    window.setTimeout(() => (button.textContent = 'Copy skill text'), 1800)
  } else {
    skillPage.querySelector('details')!.open = true
    selectText(get('skill-text'))
  }
}
function selectText(node: HTMLElement) {
  const range = document.createRange()
  range.selectNodeContents(node)
  const selection = window.getSelection()
  selection?.removeAllRanges()
  selection?.addRange(range)
}
const sample = 'Race the Roadster or soar over the lake'
let practice = true
const messages: Record<string, () => string> = {
  clone: () =>
    'I’m new to Git. Help me clone my Snapyard fork into this empty folder on Linux. Ask me for the HTTPS link to my fork. Check the folder is empty first. Create a working branch called my-first-change. Tell me where the client folder is. Keep my sign-in private.',
  start: () =>
    'Help me run my copy of Snapyard. Read AGENTS.md and CONTRIBUTING.md. Check whether I have Git, a GitHub account, Node.js and Blender, and which versions. Tell me what each is for and ask before you install anything. Check my folder and branch. Make sure I’m working in my fork on my own branch. Install missing dependencies, start the local game and give me the link. If a step fails, explain the first fix in plain words. Leave the game files unchanged.',
  edit: () =>
    practice
      ? `I’m practicing locally. In islands/island.json, change only Green Isle’s “about” text to “${sample}”. Keep the island ID and terrain unchanged. Show me the one-line difference and tell me where to look in the menu. Don’t commit or publish.`
      : `I’d like to try this in Snapyard.\n\n${idea.value.trim() || '[describe one change here]'}\n\nRead docs/skills/snapyard-contributor/SKILL.md and the project rules. Preserve my other edits. Find a working example we can reuse. Explain the smallest playable change, one thing that could go wrong and how you’ll test it. Wait for my go-ahead before editing. Then build it, playtest it, fix any failures in our change and repeat the same checks. Show me the result and the diff. Keep everything local.`,
  test: () =>
    practice
      ? 'Check that our only practice edit is the sentence in islands/island.json. Show me where it appears on the menu and how to start Green Isle. Leave everything local.'
      : 'Use the Snapyard contributor skill and docs/playtesting.md. Check our exact change in the game, including a likely mistake and a retry. Run the relevant simulation and browser scene. Inspect the pictures. Tell me what failed, what you fixed and what happened on the same test afterward. Before a pull request run npm run check and npm run build. List skipped checks and what I should try myself. Do not publish anything.',
  review: () =>
    'Help me review my real change. List the files I should include and flag anything unrelated or private. Draft a short commit summary and a pull request using .github/pull_request_template.md. Explain the benefit for players. Include only tests actually run. Leave personal checks for me. Don’t commit, push or submit.',
}
for (const box of all('.prompt')) {
  const msg = messages[box.dataset.message!],
    p = el('p', { textContent: msg() }),
    button = el('button', { textContent: 'Copy prompt' })
  box.append(el('header', {}, el('strong', { textContent: 'Ask your AI helper' }), button), p)
  let timer = 0
  button.onclick = async () => {
    window.clearTimeout(timer)
    if (await copyText(p.innerText)) button.textContent = 'Copied'
    else {
      selectText(p)
      button.textContent = 'Copy selected text'
    }
    timer = window.setTimeout(() => (button.textContent = 'Copy prompt'), 1900)
  }
}
idea.oninput = () => {
  document.querySelector('[data-message=edit] p')!.textContent = messages.edit()
}
function setMode(local: boolean) {
  practice = local
  for (const b of all('[data-mode]'))
    b.setAttribute('aria-pressed', String((b.dataset.mode === 'practice') === practice))
  for (const b of all('.practice')) b.hidden = !practice
  for (const b of all('.own')) b.hidden = practice
  document.querySelector('[data-message=edit] p')!.textContent = messages.edit()
  document.querySelector('[data-message=test] p')!.textContent = messages.test()
}
for (const b of all('[data-mode]')) b.onclick = () => setMode(b.dataset.mode === 'practice')
get('caption').textContent = green.about + '.'
for (const b of all('[data-view]'))
  b.onclick = () => {
    for (const x of all('[data-view]')) x.setAttribute('aria-pressed', String(b === x))
    get('caption').textContent = (b.dataset.view === 'after' ? sample : green.about) + '.'
  }

const sections = all('article section'),
  next = get<HTMLButtonElement>('next'),
  prev = get<HTMLButtonElement>('prev')
const labels = sections.map(s => s.querySelector('h2')!.textContent!)
const steps = labels.map((label, n) =>
  el(
    'button',
    { ariaLabel: `Step ${n + 1} · ${label}`, onclick: () => go(n) },
    el('b', { textContent: String(n + 1) }),
    el('span', { textContent: label }),
  ),
)
get('steps').append(...steps)
let step = 0
function show(n: number, scroll = true) {
  step = n
  sections.forEach((s, i) => {
    s.hidden = i !== n
    if (n === i) steps[i].setAttribute('aria-current', 'step')
    else steps[i].removeAttribute('aria-current')
  })
  prev.hidden = !n
  next.textContent = n === steps.length - 1 ? 'Back to game' : 'Next · ' + labels[n + 1]
  if (scroll) {
    const title = sections[n].querySelector('h2')!
    title.tabIndex = -1
    title.focus({ preventScroll: true })
    get('guide').scrollIntoView({ block: 'start' })
  }
}
function go(n: number) {
  if (n >= steps.length) {
    location.assign('./')
    return
  }
  history.pushState(null, '', '#' + sections[n].id)
  show(n)
}
function fromURL(first = false) {
  const n = sections.findIndex(s => '#' + s.id === location.hash)
  show(Math.max(0, n), n >= 0 || !first)
}
prev.onclick = () => go(Math.max(0, step - 1))
next.onclick = () => go(step + 1)
get('new-idea').onclick = () => {
  setMode(false)
  go(sections.findIndex(s => s.id === 'edit'))
  idea.focus()
}
window.onpopstate = () => fromURL()
fromURL(true)
