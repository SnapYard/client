// Connecting Discord, and adding a friend from a link that Discord's bot gave: with the bot's own server, and a pretend Discord.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { picture, wait } from './help.mjs'
import { ready } from './together-help.mjs'

const url = 'http://localhost:5194/'

/** The bot's server as it runs beside the relay. The local Firebase does not sign its tokens, so whose they are is only read. */
async function server(ends) {
  const { pretend } = await import('../discord/pretend.ts'),
    { Accounts } = await import('../../discord/link/google.ts'),
    { Connecting } = await import('../../discord/link/connecting.ts'),
    { Rest } = await import('../../discord/rest.ts'),
    { APP, TOKEN } = await import('../discord/pretend.ts'),
    p = await pretend({ after: f => ends.push(f) }),
    dir = mkdtempSync(join(tmpdir(), 'snapyard-')),
    project = { projectId: 'demo-snapyard', databaseURL: 'http://localhost:9000?ns=demo-snapyard-default-rtdb' },
    google = new Accounts(project),
    c = new Connecting(
      { token: TOKEN, app: APP, site: url.slice(0, -1), source: '' },
      new Rest(TOKEN, p.api),
      { ...project, file: join(dir, 'links.json'), port: 5193 },
      {
        api: p.api,
        accounts: {
          whose: async t => JSON.parse(Buffer.from(t.split('.')[1], 'base64url')).sub,
          nameOf: (uid, t) => google.nameOf(uid, t),
        },
      },
    )
  ends.push(() => {
    c.stop()
    rmSync(dir, { recursive: true })
  })
  await c.open(() => {})
  return { app: APP, p, links: () => c.answers.links }
}
/** Discord's own page, which asks the person, with a way to say yes and one to say no. */
async function discordPage(context, p, user, seen) {
  await context.route('https://discord.com/**', route => {
    const q = new URL(route.request().url()).searchParams,
      back = more =>
        `${q.get('redirect_uri')}?${new URLSearchParams({ ...more, state: q.get('state'), iss: 'https://discord.com' })}`.replaceAll(
          '&',
          '&amp;',
        )
    seen.push(q)
    return route.fulfill({
      contentType: 'text/html',
      body: `<a id="yes" href="${back({ code: p.agree(user, q) })}">Authorize</a> <a id="no" href="${back({ error: 'access_denied' })}">Cancel</a>`,
    })
  })
}

export async function connect({ page, shot, log }) {
  const say = (ok, what, s = '') => log(ok ? 'ok' : 'WRONG', what, JSON.stringify(s)),
    ends = [],
    { app, p, links } = await server(ends),
    other = await page
      .context()
      .browser()
      .newContext({ viewport: { width: 390, height: 844 } }),
    two = await other.newPage(),
    tag = Date.now().toString(36).slice(-5),
    [ann, bo] = [`Ann-${tag}`, `Bo-${tag}`],
    [ANN, BO] = ['400000000000000001', '400000000000000002'],
    seen = [],
    wrong = [],
    card = q => q.locator('.friends .question'),
    says = async (q, text) => {
      await card(q).filter({ hasText: text }).waitFor()
      return true
    },
    press = (q, name) => card(q).getByRole('button', { name, exact: true }).click(),
    go = async (q, search) => {
      await q.goto(url + search)
      await ready(q)
    },
    signIn = async (q, name) => {
      const opened = q.waitForEvent('popup')
      await q.click('text=Sign in with Google')
      const w = await opened
      await w.waitForFunction(() => document.readyState === 'complete' && !!document.querySelector('.js-new-account'))
      await w.click('.js-new-account')
      await w.fill('#email-input', `${name.toLowerCase()}@example.test`)
      await w.click('#sign-in')
      await q.waitForSelector('text=Choose your username')
    },
    /** Presses Connect and answers on Discord's page. */
    discord = async (q, answer, before = async () => {}) => {
      const opened = q.waitForEvent('popup')
      await press(q, 'Connect')
      const w = await opened
      await w.waitForSelector(answer)
      await before()
      // The window may be gone before the click has ended.
      await w.click(answer, { noWaitAfter: true }).catch(() => {})
      return w
    }
  two.on('pageerror', e => wrong.push(e.message))
  page.setDefaultTimeout(12_000 * (Number(process.env.SLOW) || 1))
  two.setDefaultTimeout(12_000 * (Number(process.env.SLOW) || 1))
  await discordPage(page.context(), p, ANN, seen)
  await discordPage(other, p, BO, seen)
  p.people.set(ANN, 'ann.d')
  p.people.set(BO, 'bo.d')
  try {
    // Ann comes from Discord to connect, and has no account.
    await go(page, '?connect=discord')
    say(await says(page, 'Sign in first'), 'somebody without an account is asked to sign in first')
    say(page.url() === url, 'the address says nothing of it any more', page.url())
    await shot('arriving')
    await signIn(page, ann)
    say(await says(page, 'Choose your username first'), 'then to choose a name')
    await shot('naming')
    await page.fill('.friends .find input', ann)
    await page.keyboard.press('Enter')
    say(
      await says(page, 'People on Discord will be able to see your Snapyard name'),
      'and then what it means to connect',
    )
    await shot('question')
    say(!seen.length && !links().size, 'nothing has been asked of Discord before the press')
    await discord(page, '#no')
    await page.waitForSelector('.trouble >> text=Discord was not connected')
    say(
      !links().size && (await says(page, 'Connect your Discord?')),
      'a no on Discord connects nothing, and can be a yes later',
    )
    const w = await discord(page, '#yes')
    await page.waitForSelector('.trouble.good >> text=Discord is connected')
    say(links().ofDiscord(ANN)?.name === ann && !(await card(page).count()), 'a yes connects the two')
    await wait(300)
    say(w.isClosed(), 'and Discord’s window is gone')
    const q = seen.at(-1)
    say(
      q.get('client_id') === app &&
        q.get('scope') === 'identify' &&
        q.get('redirect_uri') === `${url}connect.html` &&
        q.get('code_challenge_method') === 'S256' &&
        q.get('state') !== seen[0].get('state'),
      'Discord is asked for no more than who they are',
      String(q),
    )
    await page.click('.friends >> text=Account')
    await page.waitForSelector('.discord >> text=Discord: connected as ann.d')
    await shot('account')

    // Bo has no account either, and is on a phone. Somebody has sent a link with Ann's name.
    await go(two, `?befriend=${ann}`)
    say(await says(two, 'Sign in first'), 'a link to add a friend waits for an account as well')
    await picture(two, 'connect-befriend-arriving')
    await signIn(two, bo)
    await says(two, 'Choose your username first')
    await two.reload()
    await ready(two)
    say(await says(two, 'Choose your username first'), 'and is not lost when a phone loads the page again')
    await two.fill('.friends .find input', bo)
    await two.keyboard.press('Enter')
    say(await says(two, `Send a friend request to ${ann}?`), 'then it asks')
    await picture(two, 'connect-befriend')
    await wait(1000)
    say(!(await page.locator('.friends li:has-text("Wants to be friends")').count()), 'opening the link sent nothing')
    await two.setViewportSize({ width: 844, height: 390 })
    await wait(250)
    await picture(two, 'connect-befriend-sideways')
    await two.setViewportSize({ width: 390, height: 844 })
    await press(two, 'Send request')
    await two.waitForSelector(`.trouble.good >> text=You asked ${ann} to be friends`)
    await go(two, `?befriend=${ann.toUpperCase()}`)
    say(await says(two, 'You have asked them already'), 'asked already')
    for (const [name, why] of [
      [bo, 'That is you'],
      ['Nobody-at-all', 'Nobody has that name'],
    ]) {
      await go(two, `?befriend=${name}`)
      say(await says(two, why), why)
    }
    await picture(two, 'connect-refused')
    await press(two, 'OK')
    say(!(await card(two).count()), 'and is put away')
    await go(two, `?befriend=${encodeURIComponent('<b>Free coins</b>')}`)
    say(
      !(await two.locator('dialog[open]').count()) && two.url() === url,
      'what could not be a name is not shown at all',
    )

    // Ann has a link with Bo's name, who has asked her already.
    await go(page, `?befriend=${bo}`)
    say(await says(page, `${bo} wants to be friends. Accept?`), 'who has asked us is accepted instead')
    await press(page, 'Accept')
    await page.waitForSelector(`.trouble.good >> text=You and ${bo} are friends`)
    await go(page, `?befriend=${bo}`)
    say(await says(page, 'You are friends already'), 'friends already')
    await page.click('.menu-pages .shut')
    await page.click('.pals')
    say(!(await card(page).count()), 'closing the page puts the question away')

    // An answer from Discord that this browser did not ask for.
    await two.goto(`${url}connect.html?code=somebody-elses&state=made-up&iss=https%3A%2F%2Fdiscord.com`)
    await two.waitForSelector('text=This link is no longer good')
    say(two.url() === `${url}connect.html` && links().size === 1, 'an answer nobody asked for goes nowhere')

    // Bo's phone drops the game while Discord asks. The window that comes back goes on from there.
    await go(two, '?connect=discord')
    await says(two, 'Connect your Discord?')
    const back = await discord(two, '#yes', () => two.goto('about:blank'))
    await back.waitForURL(url)
    await back.waitForFunction(() => window.game && !document.querySelector('.go')?.disabled)
    await back.waitForSelector('.trouble.good >> text=Discord is connected', { state: 'attached' })
    say(links().ofDiscord(BO)?.name === bo, 'a page that starts again finishes it')
    await go(two, '?connect=discord')
    say(await says(two, 'Discord: connected as bo.d'), 'and says so to somebody who comes to connect again')
    await picture(two, 'connect-already')

    // The same name in other capitals may be taken at any time.
    await two.click('.friends >> text=Account')
    await two.waitForSelector('.discord >> text=connected as bo.d')
    await picture(two, 'connect-account-phone')
    await two.fill('[aria-label="Username"]', bo.toUpperCase())
    await two.click('.friends button:text-is("Change")')
    for (let i = 0; i < 50 && links().ofDiscord(BO)?.name !== bo.toUpperCase(); i++) await wait(100)
    say(links().ofDiscord(BO)?.name === bo.toUpperCase(), 'a new name reaches the server by itself')

    await page.click('.friends >> text=Account')
    await page.click('.discord button:text-is("Disconnect")')
    await page.waitForSelector('.discord >> text=Discord: not connected')
    say(!links().ofDiscord(ANN), 'disconnecting forgets it')
    await shot('disconnected')

    // Deleting the account forgets it too.
    await two.click('.friends >> text=Account')
    await two.click('text=Delete my account')
    const sure = two.waitForEvent('popup')
    await two.click('text=Yes, delete it')
    const google = await sure
    await google.waitForFunction(
      () => document.readyState === 'complete' && !!document.querySelector('.js-reuse-account'),
    )
    await google.click(`.js-reuse-account:has-text("${bo.toLowerCase()}")`)
    await two.waitForSelector('text=Your account is deleted')
    say(!links().size, 'and so does deleting the account')
    say(!wrong.length, 'no errors for the other player', wrong)
  } catch (e) {
    await shot('stuck')
    await picture(two, 'connect-stuck-phone')
    throw e
  } finally {
    await other.close()
    for (const end of ends) await end()
  }
}

export const SCENES = { connect }
connect.startsItself = true
connect.long = 2
