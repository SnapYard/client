import { type Look, tidy } from '../core/look.ts'
import type { Settings } from '../ui/ui.ts'
import type { Stored } from './store.ts'

type Personal = Pick<Stored, 'settings' | 'look' | 'outfits'>
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
/** Our clothes, outfits and settings, which every tab shares: only what this tab has changed takes the place of what is stored. */
export class Mine {
  /** As they were when this tab opened, or last saved them. */
  private was: Personal
  constructor(now: Personal) {
    this.was = structuredClone(now)
  }
  /** What to store of them, over what is there. */
  over(all: Partial<Stored>, now: Personal): Personal {
    const { was } = this,
      changed = Object.entries(now.settings).filter(([k, v]) => !same(v, was.settings[k as keyof Settings])),
      text = (l: Look) => JSON.stringify(tidy(l)),
      added = [...now.outfits],
      gone: string[] = []
    // The same outfit can be there twice, so each stands for one.
    for (const l of was.outfits.map(text)) {
      const i = added.findIndex(o => text(o) === l)
      if (i < 0) gone.push(l)
      else added.splice(i, 1)
    }
    const others = (Array.isArray(all.outfits) ? all.outfits : was.outfits).filter(l => {
      const i = gone.indexOf(text(l))
      if (i >= 0) gone.splice(i, 1)
      return i < 0
    })
    return {
      settings: { ...now.settings, ...all.settings, ...Object.fromEntries(changed) },
      look: all.look && same(now.look, was.look) ? all.look : now.look,
      outfits: [...added, ...others],
    }
  }
  /** They are stored, if that worked. Otherwise they are still to be. */
  kept(now: Personal, worked: boolean) {
    if (worked) this.was = structuredClone(now)
    return worked
  }
}
