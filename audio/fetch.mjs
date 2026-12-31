// Fetches the music and recorded sounds into public/assets/sounds, and the raw recordings into audio/takes.
// They are in a private repository, because the terms they were made under do not allow giving them away. See CREDITS.md.
import { execFileSync } from 'node:child_process'
import { cpSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const FROM = process.env.SNAPYARD_AUDIO ?? 'https://github.com/SnapYard/audio.git',
  at = p => fileURLToPath(new URL(`../${p}`, import.meta.url)),
  dir = mkdtempSync(join(tmpdir(), 'snapyard-audio-'))
try {
  execFileSync('git', ['clone', '-q', '--depth', '1', FROM, dir], { stdio: 'inherit' })
  cpSync(join(dir, 'sounds'), at('public/assets/sounds'), { recursive: true })
  cpSync(join(dir, 'takes'), at('audio/takes'), { recursive: true })
  console.log('The recordings are in place')
} catch {
  console.error('Could not fetch the recordings. Only maintainers can; the game runs without them.')
  process.exitCode = 1
} finally {
  rmSync(dir, { recursive: true, force: true })
}
