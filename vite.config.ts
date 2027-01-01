import { defineConfig } from 'vite'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { keeping, recorded } from './keeping.ts'
import { licenses } from './licenses.ts'
import { places } from './places.ts'
import { wardrobe } from './wardrobe.ts'
import about from './package.json' with { type: 'json' }

/**
 * How many commits there have been, and which one this is: `64 (f9af7c8)`. Not so while working on it, when it is neither.
 * Publishing builds from a copy of what is committed, which has no history of its own, and says which it is.
 */
function build() {
  const told = process.env.SNAPYARD_BUILD ?? ''
  if (/^\d{1,7} \([0-9a-f]{7}\)$/.test(told)) return told
  const git = (...a: string[]) =>
    execFileSync('git', a, { cwd: import.meta.dirname, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
  try {
    return `${git('rev-list', '--count', 'HEAD')} (${git('rev-parse', '--short=7', 'HEAD')})`
  } catch {
    return 'unknown'
  }
}

export default defineConfig(({ command }) => ({
  base: './',
  plugins: [licenses(), places(), wardrobe(), keeping()],
  // Where this version's source is, for the link that the license asks for, and where its players meet.
  define: {
    __BUILD__: JSON.stringify(command === 'serve' ? 'dev' : build()),
    __SOURCE__: JSON.stringify(about.repository.url.replace(/^git\+|\.git$/g, '')),
    __DISCORD__: JSON.stringify(about.discord),
    __RECORDED__: JSON.stringify(recorded()),
  },
  // Polling, because macOS file events have silently stopped arriving and left old code being served.
  server: {
    port: 5188,
    watch: { usePolling: true, interval: 400, ignored: ['**/shots/**', '**/dist/**', '**/blender/**'] },
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 4000,
    // Small fonts would be written into the style sheet. Inside Discord a page may only use what comes from its own host, and nobody says whether that lets those in.
    assetsInlineLimit: name => (/\.woff2?$/.test(name) ? false : undefined),
    rolldownOptions: {
      input: {
        heart: fileURLToPath(new URL('heart.html', import.meta.url)),
        game: fileURLToPath(new URL('index.html', import.meta.url)),
        connect: fileURLToPath(new URL('connect.html', import.meta.url)),
        contribute: fileURLToPath(new URL('contribute.html', import.meta.url)),
      },
    },
  },
}))
