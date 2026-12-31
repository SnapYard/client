import { execFile } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import type { Plugin } from 'vite'

const script = fileURLToPath(new URL('scripts/check-places.ts', import.meta.url))
/** What is wrong with the files in islands/, or nothing. A process of its own reads them as they are now. */
const faults = () =>
  new Promise<string>(done =>
    execFile(process.execPath, [script], (failed, out, err) => done(failed ? out.trim() || err.trim() : '')),
  )

/**
 * Stops a build while a file in islands/ is broken, so that no player is ever sent one. While somebody works on the game it
 * goes on, and says in the terminal and over the page which file and field are wrong.
 */
export function places(): Plugin {
  let wrong = '',
    turn = 0
  return {
    name: 'snapyard-places',
    async buildStart() {
      if (this.environment.config.command !== 'build') return
      const found = await faults()
      if (found) this.error(`These files in islands/ need mending:\n${found}`)
    },
    configureServer(server) {
      const tell = () => server.ws.send({ type: 'error', err: { message: wrong, stack: '', plugin: 'islands' } })
      const look = async () => {
        const mine = ++turn
        wrong = ''
        const found = await faults()
        if (mine !== turn || !found) return
        wrong = found
        server.config.logger.error(`These files in islands/ need mending:\n${wrong}`)
        tell()
      }
      const changed = (file: string) => {
        if (/\/islands\/.*\.json$/.test(file.replaceAll('\\', '/'))) void look()
      }
      server.watcher.on('add', changed).on('change', changed).on('unlink', changed)
      server.ws.on('connection', () => {
        if (wrong) tell()
      })
      void look()
    },
  }
}
