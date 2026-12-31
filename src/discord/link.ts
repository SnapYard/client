import { Common, DiscordSDK, Events } from '@discord/embedded-app-sdk'

/** Where the first page of this visit found Discord. */
const PARENT = 'snapyard-discord'

const within = <T>(p: Promise<T>, ms: number): Promise<T | null> =>
  Promise.race([p.catch(() => null), new Promise<null>(done => setTimeout(() => done(null), ms))])

export interface Link {
  /** How the connection stands. */
  readonly state: string
  /** Whether Discord draws with the graphics card, where it says. */
  readonly hardware: string
  /** How warm a phone says it is. */
  readonly heat: string
  /** Asks Discord to open an address in the player's own browser. False if Discord cannot be asked. */
  open(url: string): Promise<boolean>
}

/** What there is when the page was built without an application's number: Discord is never spoken to. */
const NONE: Link = { state: 'off', hardware: 'unknown', heat: 'unknown', open: async () => false }

/**
 * Connects to Discord, which takes its loading picture away as soon as it hears from us. `application` is the number of the application
 * on Discord's developer pages.
 */
export function connect(mobile: boolean, application: string): Link {
  if (!/^\d{17,20}$/.test(application)) return NONE
  const sdk = new DiscordSDK(application, { disableConsoleLogOverride: true }),
    now = { state: 'waiting', hardware: 'unknown', heat: 'unknown' },
    // Going to another island loads the page again. Discord does not answer a second greeting, and the page is
    // then its own referrer, where the SDK looks for Discord. The connection from before still takes commands.
    again = document.referrer.startsWith(location.origin)
  let known: string | null = null
  try {
    if (again) known = sessionStorage.getItem(PARENT)
    else sessionStorage.setItem(PARENT, sdk.sourceOrigin)
  } catch {
    // Without a store there is nothing to remember it in.
  }
  if (again) Object.assign(sdk, { sourceOrigin: known ?? '*' })
  const settle = async () => {
    const answered = again
      ? await within(sdk.commands.getPlatformBehaviors(), 4000)
      : await within(
          sdk.ready().then(() => true),
          20_000,
        )
    now.state = `${again ? 'loaded again, ' : ''}${answered ? 'answers' : 'silent'}`
    if (!answered) return
    if (!mobile) {
      const h = again ? null : await sdk.commands.encourageHardwareAcceleration().catch(() => null)
      if (h) now.hardware = h.enabled ? 'on' : 'off'
      return
    }
    const { LANDSCAPE } = Common.OrientationLockStateTypeObject
    await sdk.commands.setOrientationLockState({ lock_state: LANDSCAPE }).catch(() => null)
    await sdk
      .subscribe(Events.THERMAL_STATE_UPDATE, ({ thermal_state: t }) => {
        now.heat = ['nominal', 'fair', 'serious', 'critical'][t] ?? 'unknown'
      })
      .catch(() => null)
  }
  void settle()
  return {
    get state() {
      return now.state
    },
    get hardware() {
      return now.hardware
    },
    get heat() {
      return now.heat
    },
    open: async url => {
      if (!now.state.endsWith('answers')) return false
      return sdk.commands.openExternalLink({ url }).then(
        () => true,
        () => false,
      )
    },
  }
}
