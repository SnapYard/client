import { addTo, box, none } from './part.ts'
import type { PartDef } from './types.ts'

/** Pieces for matches. */
export const FOR_MATCHES: PartDef[] = []
const part = addTo(FOR_MATCHES)

const ROUND = 0.42
part('golden-frog', 'Golden Frog', 'Special', 'frog', 4, 4, 8, 'siege', {
  game: true,
  studs: none,
  tint: 'Yellow',
  mass: 90,
  shapes: [box(3.7, 3.7, 0, 5), box(2.6, 2.6, 5, 8)],
})
part('boulder', 'Boulder', 'Special', 'boulder', 2, 2, 6, 'siege', {
  game: true,
  studs: none,
  tubes: none,
  tint: 'Dark Gray',
  mass: 480,
  volume: (4 / 3) * Math.PI * ROUND ** 3,
  shapes: [
    {
      kind: 'hull',
      link: 0,
      points: Array.from({ length: 60 }, (_, i) => {
        const y = 1 - (i + 0.5) / 30,
          r = Math.sqrt(1 - y * y),
          a = i * 2.39996
        return [Math.cos(a) * r * ROUND, y * ROUND, Math.sin(a) * r * ROUND]
      }).flat(),
    },
  ],
  p: { radius: ROUND },
})
