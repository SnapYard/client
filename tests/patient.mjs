// Plays without a graphics card, where one picture can take seconds: draw seldom, small and plain, and wait longer.
export async function patient(browser) {
  const open = browser.newContext.bind(browser)
  browser.newContext = async options => {
    const context = await open({ ...options, deviceScaleFactor: 0.4 })
    context.setDefaultTimeout(120_000)
    context.on('page', page => {
      const until = page.waitForFunction.bind(page)
      page.waitForFunction = (f, arg, o = {}) => until(f, arg, { ...o, timeout: 4 * (o.timeout ?? 30_000) })
    })
    await context.addInitScript(() => {
      if (!location.protocol.startsWith('http')) return
      // The world goes on at its usual pace between pictures.
      let game
      Object.defineProperty(window, 'game', {
        configurable: true,
        get: () => game,
        set(g) {
          game = g
          const { stage } = g,
            draw = stage.render.bind(stage)
          let next = 0
          stage.setQuality('low')
          stage.render = dt => {
            stage.camera.updateMatrixWorld()
            if (dt && performance.now() < next) return
            draw(dt)
            next = performance.now() + 3000
          }
        },
      })
    })
    return context
  }
}
/** Slows every page down, as a busy computer would, without keeping this one busy. */
export function hamper(browser, times) {
  const open = browser.newContext.bind(browser)
  browser.newContext = async options => {
    const context = await open(options)
    context.setDefaultTimeout(30_000 * times)
    context.on('page', page => {
      for (const name of ['waitForFunction', 'waitForSelector']) {
        const until = page[name].bind(page),
          at = name === 'waitForFunction' ? 2 : 1
        page[name] = (...a) => {
          a[at] = { ...a[at], timeout: times * (a[at]?.timeout ?? 30_000) }
          return until(...a)
        }
      }
      void context
        .newCDPSession(page)
        .then(s => s.send('Emulation.setCPUThrottlingRate', { rate: times }))
        .catch(() => {})
    })
    return context
  }
}
