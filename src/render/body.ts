// The measurements of the figure, in meters. Whatever poses it, dresses it or takes its picture asks here, so that a change of
// its body is made here and in blender/figure_body.py, which models it. tests/body.test.ts holds the two together.
type Three = [x: number, y: number, z: number]
/** Something that changes with the height: the heights, from the lowest up, and what it is there. */
type Table = [y: number, value: number][]

export const BODY = {
  /** Where the arms turn, how far they are modeled leaning out, and how far down them the grip and the wrist are. */
  shoulder: [0.305, 1],
  splay: Math.PI / 18,
  reach: 0.47,
  wrist: 0.35,
  /** How far down the arms the elbows are. */
  elbow: 0.182,
  /** The middle of the open palm: how far down from the wrist, and how far in front of it. See figure/hands.ts. */
  palm: [0.125, 0.026],
  /** Where the legs turn, which is also the height of the hips. */
  hip: [0.108, 0.6],
  /** How high the knees and the ankles are, and how far ahead of an ankle its boot rolls over the toe, and behind it on the heel. */
  knee: 0.4,
  ankle: 0.152,
  toe: 0.175,
  heelEdge: 0.115,
  /** How far behind the middle of the leg the rim of a boot reaches. */
  heel: 0.14,
  waist: 0.745,
  neck: 1.13,
  crown: 1.535,
  /** Half the head's width and depth, how square it is seen from above, and how much broader the brow is. */
  head: [0.222, 0.196],
  square: 4.6,
  brow: 0.18,
  /** Half the chest's width and depth. The front is flat to `flat` of the width, and the sides to `side` of the depth. */
  width: [
    [0.745, 0.166],
    [0.79, 0.172],
    [0.985, 0.234],
    [1.035, 0.226],
    [1.09, 0.15],
  ] as Table,
  depth: [
    [0.745, 0.126],
    [0.79, 0.13],
    [0.985, 0.157],
    [1.035, 0.15],
    [1.09, 0.115],
  ] as Table,
  flat: 0.7,
  side: 0.54,
  /** The bar of a glider when both hands are on it. */
  bar: [0, 1.4, -0.25] as Three,
  /** Where a cape is held: how high, and how far behind the middle. */
  nape: [1.06, 0.17],
  /** Somebody who sits, in meters above the seat. Every machine is built around `crown`, players' own saved ones too: windshields, rims,
   * rails and roofs all go by it, so it stays what it is whatever the body looks like. The thighs rest on the seat with the legs turning
   * at `hip`, up under the hem of the body, and are drawn in to the length `leg`: the reach that footwells and hoods leave room for.
   * `back` is how high the back of the seat is. */
  sat: { crown: 1.235, hip: 0.235, leg: 0.55, back: 0.72 },
  /** Behind this no part of the body or its armor reaches, above the hips. */
  back: 0.2,
  /** Shirts are drawn for the chest of the tailor's dummy in blender/fitting.py: from which height to which it goes, half its width
   * at either end, and the height of the middle of the drawing. */
  dummy: { low: 0.7, high: 1.17, wide: [0.255, 0.2], middle: 0.935 },
}

const [SHOULDER, SHOULDERS] = BODY.shoulder,
  [HIP, HIPS] = BODY.hip,
  hand = (s: number): Three => [
    s * (SHOULDER + BODY.wrist * Math.sin(BODY.splay)),
    SHOULDERS - BODY.wrist * Math.cos(BODY.splay),
    0,
  ]
/** Where each piece of the figure turns, and what it hangs from. */
export const BONES: Record<string, { at: Three; on?: string }> = {
  hips: { at: [0, HIPS, 0] },
  legL: { at: [-HIP, HIPS, 0] },
  legR: { at: [HIP, HIPS, 0] },
  torso: { at: [0, BODY.waist, 0] },
  head: { at: [0, BODY.neck, 0] },
  armL: { at: [-SHOULDER, SHOULDERS, 0] },
  armR: { at: [SHOULDER, SHOULDERS, 0] },
  handL: { at: hand(-1), on: 'armL' },
  handR: { at: hand(1), on: 'armR' },
  wingL: { at: [-0.06, 0.97, 0.165], on: 'torso' },
  wingR: { at: [0.06, 0.97, 0.165], on: 'torso' },
  key: { at: [0, 0.9, 0.155], on: 'torso' },
  glider: { at: BODY.bar },
}
const SIDES = [
  ['L', -1],
  ['R', 1],
] as const
/** Where the limbs bend. Nothing is modeled on these: see figure/joints.ts, which shares out what is modeled on the legs and the arms.
 * A knee pad goes on `knee`, which turns half as far as the shin does, and the upper part of a boot on `shaft`, which gives a little at the
 * ankle. All of them are straight unless a pose bends them. The hands stay on the arms: a pose that bends an elbow moves the hand too. */
export const JOINTS: Record<string, { at: Three; on: string }> = Object.fromEntries(
  SIDES.flatMap(([side, s]): [string, { at: Three; on: string }][] => [
    [`knee${side}`, { at: [s * HIP, BODY.knee, 0], on: `leg${side}` }],
    [`shin${side}`, { at: [s * HIP, BODY.knee, 0], on: `leg${side}` }],
    [`shaft${side}`, { at: [s * HIP, BODY.ankle, 0], on: `shin${side}` }],
    [`boot${side}`, { at: [s * HIP, BODY.ankle, 0], on: `shin${side}` }],
    [
      `fore${side}`,
      {
        at: [s * (SHOULDER + BODY.elbow * Math.sin(BODY.splay)), SHOULDERS - BODY.elbow * Math.cos(BODY.splay), 0],
        on: `arm${side}`,
      },
    ],
  ]),
)

function between(table: Table, y: number) {
  const i = table.findIndex(([v]) => v >= y)
  if (i <= 0) return table[i < 0 ? table.length - 1 : 0][1]
  const [y0, v0] = table[i - 1],
    [y1, v1] = table[i]
  return v0 + ((v1 - v0) * (y - y0)) / (y1 - y0)
}
/** How far the side of the head is from its middle at a height, `a` from the front. `around` and `rounding` in figure_body.py. */
function skull(a: number, y: number) {
  const [w, d] = BODY.head,
    n = BODY.square,
    sin = Math.abs(Math.sin(a)),
    cos = Math.abs(Math.cos(a)),
    out = ((sin / w) ** n + (cos / d) ** n) ** (-1 / n),
    broad = BODY.brow * Math.max(-1, Math.min(1, (y - 1.315) / 0.22)),
    t = Math.min(1, Math.abs(y - 1.3115) / 0.2235)
  return out * (1 + broad * (0.6 + 0.4 * sin * sin)) * Math.max(0.012, (1 - t ** 3.4) ** (1 / 3.4))
}
type Flat = [x: number, z: number]
/** The point of a line that is `along` it from its start. */
function walk(line: Flat[], along: number): Flat {
  for (let i = 1; i < line.length; i++) {
    const [x, z] = line[i - 1],
      dx = line[i][0] - x,
      dz = line[i][1] - z,
      long = Math.hypot(dx, dz)
    if (along <= long || i === line.length - 1) return [x + (dx * along) / long, z + (dz * along) / long]
    along -= long
  }
  return line[0]
}
/** Prints lie on the body like a decal: `along` meters from the middle, measured on the surface, at a height. */
export function onFace(along: number, y: number): Flat {
  const line = Array.from({ length: 65 }, (_, i): Flat => {
    const a = (i / 64) * 1.9,
      r = skull(a, y)
    return [Math.sin(a) * r, -Math.cos(a) * r]
  })
  const [x, z] = walk(line, Math.abs(along))
  return [Math.sign(along) * x, z]
}
/** Where a point of a shirt's print is on the chest: `x` from its middle and `y` up from there, in meters on the dummy. The raised
 * details of shirts go by the same: `printed` in blender/wardrobe_chest.py. */
export function printed(x: number, y: number): Flat {
  const { low, high, wide, middle } = BODY.dummy,
    k = (y + middle - low) / (high - low),
    [first, last] = [BODY.width[0][0], BODY.width.at(-1)![0]],
    up = first + k * (last - first)
  return [(x * between(BODY.width, up)) / (wide[0] + (wide[1] - wide[0]) * k), up]
}
/** How far forward the surface of the chest is, `x` from its middle, as [x, z]. */
export function onChest(x: number, y: number): Flat {
  // The model stands a little within its measurements, and its corners are rounded by as much as `ROUND` to either side.
  const w = between(BODY.width, y) - 0.004,
    d = between(BODY.depth, y) - 0.003,
    corner: Flat = [w * BODY.flat, -d],
    [dx, dz] = [w - corner[0], d * (1 - BODY.side)],
    long = Math.hypot(dx, dz),
    ROUND = 0.013,
    turn = Array.from({ length: 5 }, (_, i): Flat => {
      const t = i / 4,
        a = (1 - t) ** 2,
        b = t * t
      return [corner[0] - a * ROUND + (b * ROUND * dx) / long, corner[1] + (b * ROUND * dz) / long]
    }),
    line: Flat[] = [...turn, [w, -d * BODY.side]],
    far = Math.min(Math.abs(x), w),
    i = line.findIndex(([v]) => v >= far)
  if (i <= 0) return [x, -d]
  const [x0, z0] = line[i - 1],
    [x1, z1] = line[i]
  return [Math.sign(x) * far, z0 + ((z1 - z0) * (far - x0)) / (x1 - x0)]
}
