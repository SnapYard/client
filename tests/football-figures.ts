// The players and the ball of Blitz Bay as they are drawn, without a browser: for tests that measure a pose.
import { readFileSync } from 'node:fs'
import { BoxGeometry, Matrix4, Quaternion, Scene, Texture, Vector3, type Mesh, type Object3D } from 'three'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import type { Field } from '../src/core/football/field.ts'
import { afterWhistle, automaticReplay, rest } from '../src/core/football/moments.ts'
import type { Sim } from '../src/core/sim.ts'
import type { Assets } from '../src/render/assets.ts'
import { TeamFigures } from '../src/render/football/athletes.ts'

const pen: unknown = new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true }),
  element = () => ({ width: 1, height: 1, style: {}, getContext: () => pen, addEventListener() {} })
Object.assign(globalThis, {
  document: { createElement: element, createElementNS: element },
  Path2D: class {},
  Image: class {
    addEventListener() {}
  },
})
const box = [{ geometry: new BoxGeometry(), material: 'main' }]
class Boxes extends Map<string, typeof box> {
  override get() {
    return box
  }
}
const parts = new Boxes([['torso', box]]),
  assets = { figure: parts, wardrobe: parts, scenery: parts, plastic: new Texture() } as unknown as Assets,
  none = new Vector3()
export const sim = {
  alpha: 1,
  time: 0,
  emotes: { playing: new Map() },
  bodyPose: (_: unknown, p: Vector3, q: Quaternion) => (p.set(0, 0, 0), q.identity()),
  build: { parts: new Map() },
  character: {
    ...{ seat: null, perch: null, roost: null, pos: none, prev: none, vel: none, normal: new Vector3(0, 1, 0) },
    ...{ yaw: 0, bank: 0, nose: 0, landed: 0, grounded: true, gliding: false, swimming: false },
  },
} as unknown as Sim
export function figures() {
  const teams = new TeamFigures(assets, new Scene())
  for (const p of teams.players) p.dress()
  return teams
}
/** One frame of the game's own view, on turf that lies this high. */
export const TURF = 1,
  STEP = 1 / 60

/** The field as the view shows it. The film of a replay comes later, so the dead ball starts at once. */
export const seen = (s: Field) => (automaticReplay(s) ? { ...s, left: Math.max(0, rest(s) - afterWhistle(s)) } : s)
/** Where a player's arms and the ball are in the player's own space, and where the player is. */
export function where(teams: TeamFigures, i: number) {
  const { root, bone } = teams.players[i].fig
  root.updateMatrixWorld(true)
  const own = new Matrix4().copy(root.matrixWorld).invert(),
    arms = [bone.armL, bone.armR].map(arm => {
      const turn = new Quaternion()
      new Matrix4().multiplyMatrices(own, arm.matrixWorld).decompose(new Vector3(), turn, new Vector3())
      return turn
    })
  return { arms, ball: teams.ball.position.clone().applyMatrix4(own), at: root.position.clone() }
}
export type Where = ReturnType<typeof where>
/** How far the arm turns that turns the furthest between two of these, in degrees. */
export const turned = (a: Where, b: Where) =>
  Math.max(...a.arms.map((arm, n) => (arm.angleTo(b.arms[n]) * 180) / Math.PI))

async function model(file: string) {
  const bytes = readFileSync(new URL(`../public/assets/${file}.glb`, import.meta.url)),
    { scene } = await new GLTFLoader()
      .setMeshoptDecoder(MeshoptDecoder)
      .parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length) as ArrayBuffer, '')
  for (const o of scene.children) o.position.set(0, 0, 0)
  scene.updateMatrixWorld(true)
  return new Map(scene.children.map(o => [(o.userData.name as string | undefined) ?? o.name, o]))
}
/** Every corner of a model, in the space of its joint. */
function corners(o: Object3D) {
  const out: Vector3[] = []
  o.traverse(m => {
    const at = (m as Mesh).geometry?.attributes.position
    for (let n = 0; n < (at?.count ?? 0); n++)
      out.push(new Vector3().fromBufferAttribute(at, n).applyMatrix4(m.matrixWorld))
  })
  return out
}
/** The real ball and open hands, which the figures above only have boxes for. */
export async function shapes() {
  const [stadium, figure] = await Promise.all([model('stadium'), model('figure')])
  return {
    ball: corners(stadium.get('pigskin')!),
    hands: (['handL~open', 'handR~open'] as const).map(name => corners(figure.get(name)!)),
  }
}
/** How high the lowest corner of something is drawn above the turf. */
export function lowest(points: Vector3[], o: Object3D) {
  o.updateWorldMatrix(true, false)
  const e = o.matrixWorld.elements
  return Math.min(...points.map(p => e[1] * p.x + e[5] * p.y + e[9] * p.z + e[13])) - TURF
}
