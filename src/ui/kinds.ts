import type { Island } from '../core/island.ts'

/** The islands by what you do there, told from what their files hold. */
export const KINDS: { name: string; of: (w: Island) => boolean; note?: string }[] = [
  {
    name: 'Explore and build',
    of: w => !w.match && !w.battle && !w.football && !w.engineering,
    note: 'Each island keeps its own builds. Your outfit comes with you.',
  },
  { name: 'Engineering', of: w => !!w.engineering },
  { name: 'Sports', of: w => !!w.football },
  { name: 'Fort battles', of: w => !!w.match },
  { name: 'Player against player', of: w => !!w.battle?.contest },
  { name: 'Hero battles', of: w => !!w.battle && !w.battle.contest },
]
export const kindOf = (w: Island) => KINDS.find(k => k.of(w))!.name
export const pictureOf = (w: Island) => `${import.meta.env.BASE_URL}assets/ui/world-${w.id}.jpg`
