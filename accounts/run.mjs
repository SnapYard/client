// Runs the local Firebase, or a command beside it. Firebase needs Java: this finds Homebrew's if there is no other.
//   node run.mjs                  keeps it running, for `npm run dev:accounts`
//   node run.mjs node --test ...  runs that beside it, then stops
import { spawn, spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { delimiter } from 'node:path'
import { fileURLToPath } from 'node:url'

const cwd = fileURLToPath(new URL('.', import.meta.url)),
  windows = process.platform === 'win32',
  java = [
    process.env.JAVA_HOME && `${process.env.JAVA_HOME}/bin`,
    ...['/opt/homebrew', '/usr/local'].flatMap(p => [`${p}/opt/openjdk/bin`]),
  ].filter(p => p && existsSync(`${p}/${windows ? 'java.exe' : 'java'}`)),
  env = { ...process.env, PATH: [...java, process.env.PATH].join(delimiter) }
if (spawnSync('java', ['-version'], { env }).status !== 0) {
  console.error(
    'The local Firebase needs Java 25 or later. On a Mac: brew install openjdk. Elsewhere: https://adoptium.net',
  )
  process.exit(1)
}
// Windows' shell knows only double quotes.
const beside = process.argv
  .slice(2)
  .map(a => (windows ? `"${a}"` : `'${a}'`))
  .join(' ')
spawn(
  'npx',
  [
    'firebase',
    beside ? 'emulators:exec' : 'emulators:start',
    '--project',
    'demo-snapyard',
    ...(beside ? [windows ? `"${beside.replaceAll('"', '\\"')}"` : beside] : []),
  ],
  // There npx is a script, which only a shell can start.
  { cwd, env, stdio: 'inherit', shell: windows },
).on('exit', code => process.exit(code ?? 1))
