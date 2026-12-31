// Raises VERSION in src/net/messages.ts if what a guest must know has changed since it was last raised, and writes
// tests/fixtures/version.json again. Whoever publishes runs it, once for each publish. Usage: npm run raise. Running it once more
// changes nothing. With --check it writes nothing: it ends with 1 and says what is wrong if there is something to raise, and that
// is how relay/aws/site.ts refuses to publish.
import { readFileSync, writeFileSync } from 'node:fs'
import { known, LIST, MESSAGES, raise, read, versionIn, wrong } from '../tests/version-list.ts'

const source = readFileSync(MESSAGES, 'utf8'),
  recorded = read(readFileSync(LIST, 'utf8')),
  now = known(),
  was = versionIn(source),
  why = wrong(now, was, recorded)
if (!why) console.log(`Nothing to do: VERSION ${was} has everything there is.`)
else if (process.argv.includes('--check')) {
  console.error(why)
  process.exitCode = 1
} else {
  const to = raise(now, source, recorded)
  writeFileSync(MESSAGES, to.source)
  writeFileSync(LIST, to.list)
  console.log(
    `VERSION is ${to.version}${to.version === was ? ', as it was' : `, and was ${was}`}. tests/fixtures/version.json is written again. Commit it with src/net/messages.ts.`,
  )
}
