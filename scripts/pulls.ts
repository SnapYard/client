// The open pull requests at a glance, for maintainers. docs/maintaining.md says how it is used. It needs GitHub's `gh`, signed in.
//   npm run pulls               what each is, what not to miss in it, and which of them touch the same files. Changes nothing
//   npm run pulls -- label      the same, and puts the labels on GitHub that say so
//   npm run pulls -- fetch 12   writes number 12 into a new folder as plain files, for an agent to read
//   npm run pulls -- labels     makes the labels on GitHub. Once
// Run it from a copy of main, never from a pull request's own files. Nothing here checks one out or runs any of it.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import about from '../package.json' with { type: 'json' }
import { BY_HAND, type Changed, KINDS, plain, type Pull, shared, sort } from './pull-kinds.ts'

type Gh = (...args: string[]) => string
const REPO = /github\.com\/([^/]+\/[^/]+?)(\.git)?$/.exec(about.repository.url)![1],
  FIELDS = 'number,title,body,author,isDraft,headRefOid,changedFiles,mergeable,labels'
interface Shown {
  number: number
  title: string
  body: string
  author: { login: string }
  isDraft: boolean
  headRefOid: string
  changedFiles: number
  mergeable: string
  labels: { name: string }[]
}

function filesOf(gh: Gh, number: number) {
  // One line for each file, however many pages there are.
  const said = gh(
    'api',
    '--paginate',
    `repos/${REPO}/pulls/${number}/files?per_page=100`,
    '--jq',
    '.[] | {path: .filename, was: .previous_filename, status, added: .additions, removed: .deletions, patch} | tojson',
  )
  return said
    .split('\n')
    .filter(Boolean)
    .map(l => JSON.parse(l) as Changed)
}
const pullOf = (gh: Gh, p: Shown): Pull => ({
  number: p.number,
  title: p.title,
  body: p.body,
  head: p.headRefOid,
  count: p.changedFiles,
  files: filesOf(gh, p.number),
})

function list(gh: Gh, say: (line: string) => void, label: boolean) {
  const shown = JSON.parse(
      gh('pr', 'list', '-R', REPO, '--state', 'open', '--limit', '300', '--json', FIELDS),
    ) as Shown[],
    pulls = shown.map(p => pullOf(gh, p)),
    both = shared(pulls)
  if (!shown.length) say('No pull request is open.')
  for (const [i, p] of shown.entries()) {
    const { labels, notes } = sort(pulls[i]),
      lines = pulls[i].files.reduce((n, f) => n + f.added, 0),
      state = [p.isDraft && 'draft', p.mergeable === 'CONFLICTING' && 'conflicts with main'].filter(Boolean)
    say(`#${p.number} ${plain(p.title)} (${plain(p.author.login, 40)}${state.map(s => `, ${s}`).join('')})`)
    say(`    ${labels.join(', ') || 'no kind'}. ${p.changedFiles} files, ${lines} lines added`)
    for (const n of notes) say(`    ! ${plain(n, 300)}`)
    const same = [...both].filter(([, n]) => n.includes(p.number)),
      others = [...new Set(same.flatMap(([, n]) => n))].filter(n => n !== p.number)
    if (others.length)
      say(`    also changed by ${others.map(n => `#${n}`).join(', ')}: ${plain(same.map(([f]) => f).join(', '), 200)}`)
    if (!label) continue
    const has = p.labels.map(l => l.name),
      on = labels.filter(l => !has.includes(l)),
      off = has.filter(l => l in KINDS && !labels.includes(l))
    if (on.length || off.length)
      gh(
        ...['pr', 'edit', String(p.number), '-R', REPO],
        ...on.flatMap(l => ['--add-label', l]),
        ...off.flatMap(l => ['--remove-label', l]),
      )
  }
}

/** One pull request as files, so that whoever reads it needs neither GitHub nor a copy of its code. */
function fetchOne(gh: Gh, say: (line: string) => void, number: number) {
  const view = () =>
      JSON.parse(gh('pr', 'view', String(number), '-R', REPO, '--json', `${FIELDS},commits,comments,reviews`)) as Shown,
    shown = view(),
    pull = pullOf(gh, shown),
    patch = gh('pr', 'diff', String(number), '-R', REPO)
  if (view().headRefOid !== pull.head) throw new Error(`#${number} was changed while it was read. Fetch it again`)
  const { labels, notes } = sort(pull),
    dir = mkdtempSync(join(tmpdir(), `snapyard-pull-${number}-`))
  writeFileSync(join(dir, 'about.json'), JSON.stringify(shown, null, 2))
  writeFileSync(join(dir, 'change.patch'), patch)
  writeFileSync(
    join(dir, 'sorted.txt'),
    `#${number} at ${pull.head}\n${labels.join(', ')}\n${notes.map(n => `! ${plain(n, 300)}\n`).join('')}`,
  )
  say(`${dir}\nThe commit that was read: ${pull.head}`)
  say(`To merge that and nothing newer: gh pr merge ${number} -R ${REPO} --squash --match-head-commit ${pull.head}`)
  return dir
}

export function main(args: string[], gh: Gh, say: (line: string) => void = console.log) {
  const [what, which] = args
  if (what === 'fetch' && args.length === 2 && /^[1-9]\d{0,6}$/.test(which)) return fetchOne(gh, say, Number(which))
  if (args.length === 0 || (what === 'label' && args.length === 1)) list(gh, say, what === 'label')
  else if (what === 'labels' && args.length === 1)
    for (const [name, [color, description]] of Object.entries({ ...KINDS, ...BY_HAND }))
      gh('label', 'create', name, '-R', REPO, '--force', '--color', color, '--description', description)
  else throw new Error('Use: npm run pulls, or with -- label, -- fetch <number> or -- labels after it')
  return ''
}
if (import.meta.main)
  try {
    main(process.argv.slice(2), (...args) =>
      execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 2 ** 29, stdio: ['ignore', 'pipe', 'inherit'] }),
    )
  } catch (e) {
    console.error((e as Error).message)
    process.exitCode = 1
  }
