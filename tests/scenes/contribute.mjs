import { access, readFile } from 'node:fs/promises'
import { unzipSync, strFromU8 } from 'three/examples/jsm/libs/fflate.module.js'
import about from '../../package.json' with { type: 'json' }
import { picture } from './help.mjs'

/** What the foot of the page leads to, in the order it is read. */
const FOOT = [
  ['Contributor guide', 'CONTRIBUTING.md'],
  ['Make an island', 'docs/adding-an-island.md'],
  ['Make a destination', 'docs/adding-a-destination.md'],
  ['Add a piece', 'docs/adding-a-piece.md'],
  ['Add something to wear', 'docs/adding-an-outfit.md'],
  ['Add a character', 'docs/the-figure.md'],
  ['Change the engine', 'docs/changing-the-engine.md'],
  ['Project rules for AI', 'AGENTS.md'],
  ['Source code', ''],
  ['Ask on Discord', about.discord],
]
/** What is wrong with how the links at the foot of the page lie: cut off, broken over two lines or on top of each other. */
const lies = page =>
  page.evaluate(() => {
    const links = [...document.querySelectorAll('footer a')].map(a => ({
        name: a.textContent,
        lines: a.getClientRects().length,
        box: a.getBoundingClientRect(),
      })),
      foot = document.querySelector('footer').getBoundingClientRect(),
      over = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
    return links.flatMap(({ name, lines, box }, i) => [
      ...(box.width && box.left >= 0 && box.right <= innerWidth && box.bottom <= foot.bottom
        ? []
        : [`${name} is cut off`]),
      ...(lines === 1 && box.height < 40 ? [] : [`${name} is broken`]),
      ...links.slice(i + 1).flatMap(b => (over(box, b.box) ? [`${name} is on ${b.name}`] : [])),
    ])
  })

/** Follow the link from the real menu. No sign-in, clone or submission is needed to try the guide. */
export async function contribute({ page, log }) {
  const say = (ok, what) => log(ok ? 'ok' : 'WRONG', what)
  const other = page.context().waitForEvent('page')
  await page.click('.opening .contribute')
  const guide = await other
  guide.setDefaultTimeout(5000)
  const errors = []
  guide.on('pageerror', e => errors.push(e.message))
  const shot = async n => {
    await guide.evaluate(() => document.fonts.ready)
    await picture(guide, `contribute-${n}`)
  }
  await guide.locator('[aria-current=step]').waitFor()
  say(
    guide.url().endsWith('/contribute.html') && (await page.isVisible('.opening')),
    'Contribute opens separately and keeps the game open',
  )
  await guide.setViewportSize({ width: 1440, height: 960 })
  await shot('start')
  const source = JSON.parse(await readFile(new URL('../../package.json', import.meta.url), 'utf8')).homepage.replace(
      '#readme',
      '',
    ),
    foot = await guide
      .locator('footer a')
      .evaluateAll(all => all.map(a => [a.textContent, a.href, a.target, a.rel].join()))
  say(
    foot.join('\n') ===
      FOOT.map(([name, to]) =>
        [name, to.startsWith('https:') ? to : source + (to && '/blob/main/' + to), '_blank', 'noopener'].join(),
      ).join('\n'),
    'the foot of the page leads to every guide ' + foot.length,
  )
  const lost = []
  for (const doc of await guide.locator('a[data-doc]').evaluateAll(all => all.map(a => a.dataset.doc.split('#')[0])))
    await access(new URL('../../' + doc, import.meta.url)).catch(() => lost.push(doc))
  say(!lost.length, 'every guide it links to is in the project ' + lost.join())
  const download = guide.waitForEvent('download')
  await guide.click('#download')
  const file = await download
  const packed = unzipSync(await readFile(await file.path()))
  const names = ['SKILL.md', 'agents/openai.yaml']
  say(
    file.suggestedFilename() === 'snapyard-contributor.zip' && Object.keys(packed).length === names.length,
    'a single two-file skill downloads',
  )
  for (const path of names) {
    const key = 'snapyard-contributor/' + path
    say(
      strFromU8(packed[key]) === (await readFile(new URL('../../docs/skills/' + key, import.meta.url), 'utf8')),
      path + ' matches the source',
    )
  }
  await guide.click('.welcome [data-skill]')
  await guide.locator('#skill summary').click()
  say(
    (await guide.innerText('#skill-text')) === strFromU8(packed['snapyard-contributor/SKILL.md']),
    'can read the same skill before installing',
  )
  await shot('skill')
  await guide.keyboard.press('Escape')
  await guide.selectOption('#os', 'Linux')
  await guide.selectOption('#helper', 'Claude Code')
  await guide.click('#next')
  say(
    (await guide.isVisible('[data-message="clone"]')) &&
      !(await guide.isVisible('#copy .desktop')) &&
      (await guide.innerText('#open-tool')).includes('Claude Code'),
    'Linux and the selected AI helper carry over',
  )
  await guide.click('#prev')
  await guide.selectOption('#os', 'Windows')
  await guide.selectOption('#helper', 'Codex')
  await guide.click('#next')
  say(
    (await guide.isVisible('#copy .desktop')) && !(await guide.isVisible('#copy .linux')),
    'Windows has the GitHub Desktop path',
  )
  await guide.click('#next')
  const c = guide.context()
  await c.grantPermissions(['clipboard-write', 'clipboard-read'], { origin: new URL(guide.url()).origin })
  await guide.click('#play .prompt button')
  say((await guide.evaluate(() => navigator.clipboard.readText())).includes('AGENTS.md'), 'can copy a setup prompt')
  await guide.click('#next')
  await guide.click('[data-view="after"]')
  const practiceTest = await guide.textContent('[data-message=test] p')
  say(
    (await guide.innerText('#edit .prompt p')).includes((await guide.innerText('#caption')).slice(0, -1)),
    'practice preview agrees with the edit prompt',
  )
  await shot('edit')
  await guide.click('[data-mode="own"]')
  await guide.fill('#idea', 'Find a flying machine by typing aircraft')
  say((await guide.innerText('#edit .prompt p')).includes('typing aircraft'), 'can personalize the change')
  await guide.click('#next')
  const ownTest = await guide.innerText('[data-message=test] p')
  say(ownTest !== practiceTest, 'a real change gets its own playtest prompt')
  await guide.click('[data-message=test] button')
  say((await guide.evaluate(() => navigator.clipboard.readText())) === ownTest, 'copies the current playtest prompt')
  await guide.click('#prev')
  await guide.click('[data-mode="practice"]')
  say(
    (await guide.textContent('[data-message=test] p')) === practiceTest,
    'going back to practice restores the local check',
  )
  await guide.click('[data-mode="own"]')
  await guide.click('#next')
  await guide.click('#next')
  say(
    (await guide.isVisible('#share')) && !(await guide.isVisible('#share .practice')),
    'real changes lead to pull request steps',
  )
  await guide.goBack()
  say(await guide.isVisible('#check'), 'browser Back works')
  await guide.click('#steps button:first-child')
  await guide.evaluate(() => window.scrollTo(0, 0))
  for (const w of [320, 390, 768, 1280]) {
    await guide.setViewportSize({ width: w, height: w < 500 ? 844 : 940 })
    await guide.evaluate(() => window.scrollTo(0, 0))
    if (w === 390) await shot('phone')
    const issues = []
    for (const b of await guide.locator('#steps button').all()) {
      await b.click()
      const bad = await guide.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)
      if (bad) issues.push(await b.textContent())
    }
    say(!issues.length, 'all six steps fit at ' + w + 'px ' + issues.join())
    await guide.click('#steps button:first-child')
    const bad = await lies(guide)
    say(!bad.length, 'the links at the foot of the page fit at ' + w + 'px ' + bad.join())
    await guide.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    await shot('foot-' + w)
  }
  say(!errors.length, 'guide runs without errors ' + errors.join())
  await guide.close()
}

export const SCENES = { contribute }
