import { PLATE, STUD } from '../units.ts'
import { addTo, none, side } from './part.ts'
import type { AxleSpec, PartDef } from './types.ts'

/** Wheels and axles: pins point along +-x. */
export const WHEELS: PartDef[] = []
const part = addTo(WHEELS)

const axle = (id: string, name: string, tags: string, spec: AxleSpec, w = 4) => {
  const x = (w * STUD) / 2 + 0.05
  const pins = [side(x, -0.02, 0, [1, 0, 0], 'pin')]
  if (spec.springs !== 1) pins.push(side(-x, -0.02, 0, [-1, 0, 0], 'pin'))
  part(id, name, 'Wheels', 'axle', w, 2, 1, `axle hub holder mount ${tags}`, {
    axle: spec,
    mass: spec.springs ? 23 * spec.springs : 34,
    tint: 'Dark Gray',
    extra: pins,
    p: {
      steer: spec.steer ? 1 : 0,
      spring: spec.springs ?? 0,
      ...(spec.springs ? { springTop: -0.018, springBase: -0.223 } : {}),
    },
  })
}
const rigid = { travel: 0.07, sag: 0.022, damping: 0.55 }
const spring = { travel: 0.31, sag: 0.17, damping: 0.7 }
const sprung = { ...spring, springs: 2, bar: 0.6 } as const
const single = { ...spring, springs: 1 } as const
axle('axle', 'Axle 2×4', 'drive rear', { steer: false, ...rigid })
axle('axle-steer', 'Steering Axle 2×4', 'steer front turn', { steer: true, ...rigid })
axle('axle-sprung', 'Suspension Axle 2×4', 'drive rear suspension spring shock anti-roll offroad', {
  steer: false,
  ...sprung,
})
axle(
  'axle-sprung-steer',
  'Suspension Steering Axle 2×4',
  'steer turn front suspension spring shock anti-roll offroad',
  {
    steer: true,
    ...sprung,
  },
)
const mount = 'individual independent spring shock offroad'
axle('axle-single', 'Single Fixed Suspension 2×2', `${mount} fixed rear drive`, { ...single, steer: false }, 2)
axle('axle-single-steer', 'Single Steering Suspension 2×2', `${mount} steer front turn`, { ...single, steer: true }, 2)
axle('axle-narrow', 'Narrow Axle 2×2', 'drive small kart bike', { steer: false, ...rigid }, 2)
axle('axle-narrow-steer', 'Narrow Steering Axle 2×2', 'steer small kart bike', { steer: true, ...rigid }, 2)

const wheel = (
  id: string,
  name: string,
  tags: string,
  r: number,
  width: number,
  grip: number,
  mass: number,
  style: number,
) =>
  part(
    id,
    name,
    'Wheels',
    'wheel',
    Math.ceil(width / STUD),
    Math.ceil((r * 2) / STUD),
    Math.ceil((r * 2) / PLATE),
    `tire rim ${tags}`,
    {
      studs: none,
      tubes: none,
      mass,
      wheel: { radius: r, width, grip },
      tint: 'Light Gray',
      volume: Math.PI * r * r * width * 0.8,
      extra: [side(0, 0, 0, [-1, 0, 0], 'hub')],
      shapes: [{ kind: 'cylinder', axis: 'x', link: 0, radius: r, halfHeight: width / 2, pos: [width / 2, 0, 0] }],
      p: { r, width, style },
    },
  )
wheel('wheel-small', 'Small Wheel', 'kart trolley', 0.3, 0.24, 1.0, 9, 0)
wheel('wheel-road', 'Road Wheel', 'car street medium', 0.42, 0.32, 1.1, 18, 1)
wheel('wheel-slick', 'Racing Slick', 'wheel race fast sport f1 grip', 0.42, 0.46, 1.45, 20, 2)
wheel('wheel-offroad', 'Off-road Wheel', 'truck knobbly dirt large', 0.56, 0.42, 1.2, 32, 3)
wheel('wheel-monster', 'Monster Wheel', 'giant big huge truck', 0.84, 0.62, 1.25, 62, 4)
