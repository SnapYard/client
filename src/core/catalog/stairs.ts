import { PLATE, STUD } from '../units.ts'
import { addTo, box, cyl, prism, side } from './part.ts'
import type { PartDef, Shape } from './types.ts'

/** Stairs: they climb toward +z, two plates a step, which the figure can walk up. */
export const STAIRS: PartDef[] = []
const part = addTo(STAIRS)

/** A flight ends in a studded ledge level with its top step. The next flight, or a landing, sits on that and carries on evenly. */
const stairs = (id: string, name: string, w: number, steps: number, rail: boolean, tags = '') => {
  const d = steps + 1,
    z0 = -d / 2,
    h = steps * 2,
    shapes = [box(w, 1, 0, 2, 0, z0 + 0.5), box(w, 1, h - 2, h, 0, d / 2 - 0.5)]
  // Each step in between is open underneath, along a sloping back.
  for (let i = 1; i < steps; i++)
    shapes.push(
      prism(w, [
        [z0 + i, 2 * i - 2],
        [z0 + i + 1, 2 * i],
        [z0 + i + 1, 2 * i + 2],
        [z0 + i, 2 * i + 2],
      ]),
    )
  if (rail)
    for (const s of [-1, 1]) {
      const x = s * (w / 2 - 0.14)
      shapes.push({
        kind: 'hull',
        link: 0,
        points: (
          [
            [z0, 2],
            [z0, 7],
            [d / 2 - 1, h + 7],
            [d / 2 - 1, h],
          ] as const
        ).flatMap(([z, y]) => [-0.12, 0.12].flatMap(o => [(x + o) * STUD, y * PLATE, z * STUD])),
      })
    }
  part(
    id,
    name,
    'Stairs',
    'stairs',
    w,
    d,
    h,
    `staircase steps climb flight ${rail ? 'railing handrail banister' : ''} ${tags}`,
    {
      studs: (_x, z) => z === d - 1,
      tubes: (_x, z) => z === 0,
      shapes,
      density: 110,
      tint: 'Light Gray',
      volume: w * d * 2.6 * STUD * STUD * PLATE,
      p: { steps, rail: rail ? 1 : 0 },
      // Something can stand under the top end to hold it up.
      extra: Array.from({ length: w }, (_, i) =>
        side((i - (w - 1) / 2) * STUD, (h - 2) * PLATE, ((d - 1) / 2) * STUD, [0, -1, 0], 'tube'),
      ),
    },
  )
}
for (const w of [2, 4, 6]) stairs(`stairs-4x${w}`, `Stairs 4×${w}`, w, 3, false)
for (const w of [2, 4]) stairs(`stairs-7x${w}`, `Tall Stairs 7×${w}`, w, 6, false, 'long high')
for (const w of [4, 6]) stairs(`stairs-rail-4x${w}`, `Railed Stairs 4×${w}`, w, 3, true)
part('landing-4x4', 'Stair Landing 4×4', 'Stairs', 'landing', 4, 4, 2, 'staircase platform corner turn', {
  tint: 'Light Gray',
})
part('landing-6x6', 'Stair Landing 6×6', 'Stairs', 'landing', 6, 6, 2, 'staircase platform corner turn balcony', {
  tint: 'Light Gray',
})
/** Two treads on a round hub, an eighth of a turn between them. Stacks on itself: turn each one 45 degrees on from the last, E for right-handed and Q for left. */
for (const [id, name, hand, key] of [
  ['stairs-spiral', 'Spiral Stairs Right', -1, 'clockwise'],
  ['stairs-spiral-left', 'Spiral Stairs Left', 1, 'counterclockwise'],
] as const)
  part(id, name, 'Stairs', 'spiral', 1, 1, 4, `staircase steps winding round twist tower ${key}`, {
    tint: 'Light Gray',
    volume: 10 * STUD * STUD * PLATE,
    density: 110,
    p: { reach: 3.6, half: 12.5, hand },
    shapes: [
      cyl(0.49, 0, 4),
      ...[0, 1].map((n): Shape => ({
        kind: 'hull',
        link: 0,
        points: [2 * n + 1.2, 2 * n + 2].flatMap(y =>
          [
            [-0.28, 0],
            [0.28, 0],
            ...[-12.5, 0, 12.5]
              .map(a => ((a + hand * (n ? -11.25 : 11.25)) * Math.PI) / 180)
              .map(a => [Math.sin(a) * 3.6, -Math.cos(a) * 3.6]),
          ].flatMap(([x, z]) => [x * STUD, y * PLATE, z * STUD]),
        ),
      })),
    ],
  })
