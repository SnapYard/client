import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/** What a build is told of this computer: where its programs are, and nothing that opens an account anywhere. */
export function plainEnv(env: Record<string, string | undefined>) {
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(env))
    if (
      v !== undefined &&
      !/^(AWS|SNAPYARD|DISCORD|ELEVENLABS|GH|GITHUB|VITE)_|TOKEN|SECRET|PASSWORD|CREDENTIAL/i.test(k)
    )
      out[k] = v
  return out
}
/** `115 (d2ce78c)`: how many commits there have been, and which one this is. The game shows it. */
export function labelOf(root: string) {
  const git = (...a: string[]) => execFileSync('git', a, { cwd: root, encoding: 'utf8' }).trim()
  return `${git('rev-list', '--count', 'HEAD')} (${git('rev-parse', '--short=7', 'HEAD')})`
}
/** The recordings to take along: those that the list names and this folder has. Anything else that lies there stays. */
export const listed = (known: unknown, there: string[]) =>
  (Array.isArray(known) ? known : []).filter(
    (f): f is string => typeof f === 'string' && /^[\w-][\w.-]*$/.test(f) && there.includes(f),
  )
/**
 * The names in a tree of Git that are no plain files: links, which can lead to any file of the computer that builds, and whole
 * repositories of others. The build copies what a link leads to, so one in `public/` would put that file on the site.
 * Takes what `git ls-tree -r -z` or `git ls-files -s -z` says.
 */
export const strayIn = (listing: string) =>
  listing
    .split('\0')
    .filter(l => l && !/^100(644|755) /.test(l))
    .map(l => l.split('\t')[1])
/**
 * Builds the pages from what is committed, and from nothing else that happens to lie in the folder. The packages are fetched afresh
 * as the lock file names them, without running what they bring, so that nothing a branch once installed gets into the game. Of the
 * recordings, which are not committed, only those that the list knows come along. The build is told nothing of anybody's accounts.
 */
export function buildSite(root: string, out: string, vars: Record<string, string>, env = process.env) {
  const src = mkdtempSync(join(tmpdir(), 'snapyard-source-')),
    run = (cmd: string, args: string[], more: Record<string, string> = {}) =>
      execFileSync(cmd, args, { cwd: src, stdio: ['ignore', 'inherit', 'inherit'], env: { ...plainEnv(env), ...more } })
  try {
    const stray = strayIn(
      execFileSync('git', ['ls-tree', '-r', '-z', 'HEAD'], { cwd: root, encoding: 'utf8', maxBuffer: 2 ** 26 }),
    )
    if (stray.length) throw new Error(`These are links and not files, and must not be published: ${stray.join(', ')}`)
    const packed = join(src, '.source.tar')
    execFileSync('git', ['archive', '--format=tar', '-o', packed, 'HEAD'], { cwd: root })
    run('tar', ['-xf', packed])
    rmSync(packed)
    const from = join(root, 'public/assets/sounds'),
      to = join(src, 'public/assets/sounds'),
      known: unknown = JSON.parse(readFileSync(join(src, 'audio/sounds.json'), 'utf8'))
    mkdirSync(to, { recursive: true })
    for (const f of listed(known, existsSync(from) ? readdirSync(from) : [])) cpSync(join(from, f), join(to, f))
    run('npm', ['ci', '--ignore-scripts', '--no-audit', '--no-fund', '--silent'])
    // Stops here if a page from before this would misread a world of this one and VERSION does not say so yet. It writes nothing.
    run(process.execPath, ['scripts/raise-version.ts', '--check'])
    const told = { ...vars, SNAPYARD_BUILD: labelOf(root) }
    run('npx', ['tsc', '--noEmit'], told)
    run('npx', ['vite', 'build', '--logLevel', 'error', '--outDir', out, '--emptyOutDir'], told)
  } finally {
    rmSync(src, { recursive: true, force: true })
  }
}
