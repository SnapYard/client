// What a pull request could bring in that is easily overlooked in its diff, and harms whoever builds, publishes or plays.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, globSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { buildSite, strayIn } from '../relay/aws/site.ts'
import { HIDDEN } from '../scripts/pull-kinds.ts'

const root = fileURLToPath(new URL('../', import.meta.url)),
  bytes = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url)),
  read = (f: string) => bytes(f).toString('utf8'),
  files = (pattern: string) => globSync(pattern, { cwd: root }).map(f => f.replaceAll('\\', '/')),
  /** What Git keeps, or nothing in a copy without it, such as a download. */
  git = (...args: string[]) => {
    try {
      const said = execFileSync('git', args, {
        cwd: root,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
        maxBuffer: 2 ** 26,
      })
      return said || null
    } catch {
      return null
    }
  }

test('no file is a link: publishing would follow one in public/ to any file of that computer', t => {
  const listing = git('ls-files', '-s', '-z')
  if (!listing) return t.skip('not a copy made by Git')
  assert.deepEqual(strayIn(listing), [], 'put the file itself there')
})
test('a link and a repository inside this one are told from files', () => {
  const of = (...lines: string[]) => strayIn(lines.map(l => `${l}\0`).join(''))
  assert.deepEqual(of('100644 blob 1a2b\tREADME.md', '100755 blob 1a2b\ta b.sh'), [])
  assert.deepEqual(of('120000 blob 1a2b\tpublic/assets/x.json', '100644 blob 1a2b\ta', '160000 commit 1a2b\tmore'), [
    'public/assets/x.json',
    'more',
  ])
  assert.deepEqual(of('120000 1a2b 0\tpublic/keys'), ['public/keys'])
})
test('a commit with a link in it is not published', () => {
  const dir = mkdtempSync(join(tmpdir(), 'snapyard-link-')),
    run = (...args: string[]) => execFileSync('git', args, { cwd: dir, stdio: 'ignore' })
  try {
    symlinkSync('/etc/hosts', join(dir, 'hello.json'))
    run('init', '-q')
    run('add', '-A')
    run('-c', 'user.name=x', '-c', 'user.email=x@example.com', '-c', 'commit.gpgsign=false', 'commit', '-qm', 'x')
    assert.throws(() => buildSite(dir, join(dir, 'out'), {}), /links and not files.*hello\.json/)
    assert.ok(!existsSync(join(dir, 'out')))
  } finally {
    rmSync(dir, { recursive: true })
  }
})

test('no text has characters that cannot be seen, which can say one thing to a person and another to a program', t => {
  const listing = git('ls-files', '-z')
  if (!listing) return t.skip('not a copy made by Git')
  const bad = listing
    .split('\0')
    .filter(
      f =>
        /(\.(ts|mjs|js|json|py|md|css|html|yml|yaml|sh|txt|service)|\/CODEOWNERS)$/.test(f) &&
        existsSync(new URL(`../${f}`, import.meta.url)),
    )
    .flatMap(f =>
      read(f)
        .split('\n')
        .flatMap((l, i) => (HIDDEN.test(l) ? [`${f}:${i + 1}`] : [])),
    )
  assert.deepEqual(bad, [], String.raw`write such a character as \u200b, where the code needs one`)
})

test('public/ holds pages and files that we know, for whatever lies there is served to players as it is', () => {
  const known = [
      'favicon.ico',
      'fig.html',
      'icon-192.png',
      'icon-512.png',
      'manifest.json',
      'privacy.html',
      'terms.html',
    ],
    // The recordings in this folder are only on the computers of maintainers. Those that anybody may use are in open-sounds.
    there = files('public/**/*.*').filter(f => !f.startsWith('public/assets/sounds/')),
    // Git leaves this one out. The Finder makes it.
    bad = there.filter(
      f =>
        !f.endsWith('/.DS_Store') &&
        !(
          /^public\/assets\/([\w-]+\/)*[\w-]+\.(glb|light|hdr|json|webp|jpg)$/.test(f) ||
          /^public\/assets\/open-sounds\/[a-z0-9-]+\.(mp3|m4a)$/.test(f) ||
          known.includes(f.slice(7))
        ),
    )
  assert.ok(there.length > 300)
  assert.deepEqual(
    bad,
    [],
    'only models, light, skies, pictures and data go in public/assets/, and recordings in its open-sounds/',
  )
})
test('a picture is one, and does not say where it was taken', () => {
  const bad = files('{public,docs}/**/*.{webp,jpg,png}').filter(f => {
    const b = bytes(f),
      begins = b.toString('latin1', 0, 12),
      kind = f.endsWith('webp') ? /^RIFF[^]{4}WEBP$/ : f.endsWith('jpg') ? /^\xff\xd8\xff/ : /^\x89PNG/
    return !kind.test(begins) || /Exif\0\0|http:\/\/ns\.adobe\.com\/xap/.test(b.toString('latin1'))
  })
  assert.deepEqual(bad, [], 'save it again without what the camera or the program wrote into it')
})

test('the game asks nothing of the computer that it is built on', () => {
  // Publishing runs src/core in Node, for what it checks. src/places/disk.ts reads the files of islands/ there.
  const bad = files('src/**/*.ts').filter(
    f =>
      f !== 'src/places/disk.ts' &&
      /from\s*['"](node:|fs|os|path|child_process|http|https|net|vm)\b|import\(\s*(?!['"])|\brequire\(|\bprocess\s*[.[]|\beval\(|\bnew Function\b/.test(
        read(f),
      ),
  )
  assert.deepEqual(bad, [])
})

test('what GitHub runs for a pull request can read this repository, and do nothing else', () => {
  const flows = files('.github/workflows/*').filter(f => f !== '.github/workflows/.DS_Store')
  assert.ok(flows.length)
  for (const f of flows) {
    const text = read(f)
        .split('\n')
        .filter(l => !l.trim().startsWith('#'))
        .join('\n'),
      count = (r: RegExp) => [...text.matchAll(r)].length
    assert.doesNotMatch(
      text,
      /pull_request_target|workflow_run|issue_comment|repository_dispatch/,
      `${f}: this hands a stranger our rights`,
    )
    assert.match(text, /^permissions:\n {2}contents: read\n(?! )/m, `${f}: say this at the top, and no more`)
    assert.equal(count(/\bpermissions:/g), 1, `${f}: no job may ask for more`)
    assert.doesNotMatch(text, /\bsecrets\b|github\.token|GITHUB_TOKEN|self-hosted/, `${f}: nothing here needs a key`)
    // What a stranger names, such as a title or a branch, would be read as part of the command.
    assert.doesNotMatch(text, /github\.(event\.(?!_)|head_ref)/, `${f}: a stranger wrote that`)
    for (const [, action] of text.matchAll(/\buses:\s*(\S+)/g))
      assert.match(action, /^[\w.-]+\/[\w./-]+@[0-9a-f]{40}$/, `${f}: name the commit, for a tag can be moved`)
    assert.equal(count(/actions\/checkout@/g), count(/persist-credentials: false/g), `${f}: every checkout`)
    assert.equal(count(/runs-on:/g), count(/timeout-minutes:/g), `${f}: every job has a limit`)
  }
})
