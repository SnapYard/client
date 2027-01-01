// The game inside Discord, as an Activity: everybody who has it open in one voice channel plays in one world.
// Discord itself is stood in for: a page with the game in a frame, and a proxy that leads `/relay` to the relay as Discord's does.
import { createServer, request } from 'node:http'
import { connect } from 'node:net'
import { picture } from './help.mjs'

const GAME = 5191,
  FRONT = 5196,
  url = `http://localhost:${FRONT}`,
  /** What Discord puts in the address of the frame. */
  framed = (instance, platform = 'desktop') =>
    `/?instance_id=${instance}&frame_id=f-${Math.random().toString(36).slice(2)}&platform=${platform}&channel_id=3&guild_id=2`

/** Discord's part: the page around the frame, and its proxy. */
async function discord() {
  const { serve } = await import('../../relay/server.ts'),
    relay = await serve({ port: 0, origins: [url] }),
    relayed = path => /^\/relay(\/|\?|$)/.test(path),
    beyond = path => path.slice('/relay'.length) || '/',
    front = createServer((q, r) => {
      if (q.url.startsWith('/discord.html')) {
        const at = new URL(q.url, url).searchParams.get('at')
        r.writeHead(200, { 'content-type': 'text/html' })
        r.end(
          `<!doctype html><title>Discord</title><style>html,body,iframe{margin:0;width:100%;height:100%;border:0;display:block;background:#1e1f22}</style><iframe allow="autoplay; fullscreen" src="${at.replaceAll('&', '&amp;')}"></iframe>`,
        )
        return
      }
      const to = relayed(q.url),
        up = request(
          {
            host: to ? '127.0.0.1' : 'localhost',
            port: to ? relay.port : GAME,
            path: to ? beyond(q.url) : q.url,
            method: q.method,
            headers: q.headers,
          },
          a => {
            r.writeHead(a.statusCode, a.headers)
            a.pipe(r)
          },
        )
      up.on('error', () => r.destroy())
      q.pipe(up)
    })
  front.on('upgrade', (q, socket, head) => {
    if (!relayed(q.url)) return socket.destroy()
    const up = connect(relay.port, '127.0.0.1', () => {
      const lines = Object.entries(q.headers).map(([k, v]) => `${k}: ${v}\r\n`)
      up.write(`GET ${beyond(q.url)} HTTP/1.1\r\n${lines.join('')}\r\n`)
      up.write(head)
      socket.pipe(up)
      up.pipe(socket)
    })
    for (const s of [up, socket]) s.on('error', () => (up.destroy(), socket.destroy()))
  })
  await new Promise(done => front.listen(FRONT, done))
  return {
    relay,
    async stop() {
      front.closeAllConnections()
      await new Promise(done => front.close(done))
      await relay.stop()
    },
  }
}

export const SCENES = {
  async activity({ page, log }) {
    const say = (ok, what, s = '') => log(ok ? 'ok' : 'WRONG', what, JSON.stringify(s)),
      net = await discord(),
      wrong = [],
      contexts = [],
      /** Somebody opens the Activity. Gives the game's frame inside Discord's page. */
      opens = async (name, instance) => {
        const c = await page
          .context()
          .browser()
          .newContext({ viewport: { width: 960, height: 540 } })
        contexts.push(c)
        await c.addInitScript(n => localStorage.setItem('snapyard-name', n), name)
        const p = await c.newPage()
        p.on('pageerror', e => wrong.push(`${name}: ${e.message}`))
        await p.goto(`${url}/discord.html?at=${encodeURIComponent(framed(instance))}`)
        return { p, frame: p.mainFrame().childFrames()[0] }
      },
      on = (frame, island, others, hosting) =>
        frame.waitForFunction(
          ([island, others, hosting]) => {
            const g = window.game
            return (
              g?.sim.terrain.island.id === island &&
              !!g.together.host === hosting &&
              g.sim.others.size === others &&
              !document.querySelector('.go')?.disabled
            )
          },
          [island, others, hosting],
          { timeout: 60_000 },
        ),
      about = frame =>
        frame.evaluate(() => {
          const q = new URLSearchParams(location.search)
          return {
            inDiscord: document.body.classList.contains('in-discord'),
            party: q.get('party'),
            island: q.get('island'),
            discords: ['frame_id', 'instance_id', 'platform', 'channel_id'].every(k => q.get(k)),
            relay: [...performance.getEntriesByType('resource')].some(e => e.name.includes('relay.snapyard')),
          }
        })
    try {
      await page.close()
      const voice = `i-${Date.now()}-gc-2-3`
      // The first to open it leads, on Green Isle, without having chosen anything.
      const ada = await opens('Ada', voice)
      const told = ada.frame
        .waitForSelector('text=Everybody who opens Snapyard here plays with you', { timeout: 40_000 })
        .then(
          () => true,
          () => false,
        )
      await on(ada.frame, 'island', 0, true)
      const first = await about(ada.frame)
      say(
        first.inDiscord && first.discords && /^d[0-9a-f]{32}$/.test(first.party ?? ''),
        'the first one leads a party of the voice channel',
        first,
      )
      say(await told, 'and is told so')
      // Whoever opens it in the same voice channel is in the same world.
      const bo = await opens('Bo', voice)
      await Promise.all([on(ada.frame, 'island', 1, true), on(bo.frame, 'island', 1, false)])
      const second = await about(bo.frame)
      say(second.party === first.party, 'the second one is in the same party, with no link from anybody', second)
      // Nothing there hands out links, and the page of people says who is here.
      await ada.frame.evaluate(() => game.pause())
      const menu = await ada.frame.evaluate(() => {
        const shown = s => [...document.querySelectorAll(s)].some(e => e.getClientRects().length > 0)
        document.querySelector('.pals').click()
        return {
          people: document.querySelector('.pals').textContent,
          games: shown('.opens'),
          // Shown or not: the player is there already.
          invites: document.querySelectorAll('.discord, a[href*="discord.gg"]').length,
          screen: shown(".tools [title^='Full screen']"),
          page: document.querySelector('.together').textContent,
        }
      })
      say(
        menu.people.startsWith('Players') &&
          !menu.games &&
          !menu.screen &&
          !menu.invites &&
          /Players · 2 of/.test(menu.page) &&
          menu.page.includes('You lead') &&
          !/link|Leave party|Public/i.test(menu.page),
        'the menu has a page of players, and nothing to copy, list or leave',
        menu,
      )
      await picture(ada.p, 'activity-players')
      // The leader takes everybody to another island. Each page loads again, and still knows that it is inside Discord.
      // The page may be gone before it has answered.
      await ada.frame.evaluate(() => void game.travel('desert', true)).catch(() => {})
      await Promise.all([on(ada.frame, 'desert', 1, true), on(bo.frame, 'desert', 1, false)])
      const moved = [await about(ada.frame), await about(bo.frame)]
      say(
        moved.every(m => m.inDiscord && m.discords && m.party === first.party && m.island === 'desert'),
        'both follow the leader to another island, inside Discord as before',
        moved,
      )
      // The way home has nothing in its address, and leads back to the same people.
      await bo.frame.evaluate(() => void (location.href = location.pathname)).catch(() => {})
      await on(bo.frame, 'desert', 1, false)
      const home = await about(bo.frame)
      say(home.inDiscord && home.discords && home.party === first.party, 'the way home leads back to the party', home)
      await ada.frame.evaluate(() => document.querySelector('.go')?.click())
      await bo.frame.evaluate(() => document.querySelector('.go')?.click())
      await ada.p.waitForTimeout(1500)
      await picture(ada.p, 'activity-together')
      // Another voice channel is another party.
      const cy = await opens('Cy', `i-${Date.now()}-gc-2-9`)
      await on(cy.frame, 'island', 0, true)
      const third = await about(cy.frame)
      say(third.party !== first.party && third.inDiscord, 'another voice channel has a world of its own', third)
      say(net.relay.worlds.size === 2 && net.relay.parties.size === 2, 'two worlds and two parties on the relay', [
        net.relay.worlds.size,
        net.relay.parties.size,
      ])
      // The same address outside a frame is anybody's link, and is the plain game.
      const plain = await contexts[0].newPage()
      await plain.goto(url + framed(voice))
      await plain.waitForSelector('.go', { state: 'attached', timeout: 30_000 })
      const out = await plain.evaluate(() => ({
        inDiscord: document.body.classList.contains('in-discord'),
        party: new URLSearchParams(location.search).get('party'),
      }))
      say(!out.inDiscord && !out.party, 'outside a frame the same address is the plain game', out)
      say(
        ![first, second, ...moved, home, third].some(a => a.relay),
        'nothing inside the frame asked another host for the relay',
      )
      say(!wrong.length, 'no errors', wrong)
    } finally {
      for (const c of contexts) await c.close().catch(() => {})
      await net.stop()
    }
  },
}

SCENES.activity.online = true
SCENES.activity.long = 3
