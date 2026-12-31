// The camera behind the player, run without a page: a real world and a real view, and a game with only what the view asks for.
import { registerHooks } from 'node:module'
import { Group, PerspectiveCamera, Vector3 } from 'three'
import { GLIDERS } from '../src/core/glider.ts'
import { Sim } from '../src/core/sim.ts'
import { buildPlane, FLYER_SPOT } from '../src/core/starter.ts'
import { Terrain } from '../src/core/terrain.ts'
import type { Worm } from '../src/core/worms.ts'
import { run } from './help.ts'
import RAPIER from './physics.ts'

Object.assign(globalThis, { matchMedia: () => ({ matches: false }), innerWidth: 1600, innerHeight: 900 })
const stub = `data:text/javascript,export const fray = null`
registerHooks({
  resolve: (s, c, next) => (s.endsWith('/page.ts') ? { url: stub, shortCircuit: true, format: 'module' } : next(s, c)),
})
const { View } = await import('../src/game/view.ts'),
  { Figure } = await import('../src/render/figure.ts')

/** A game that only walks about, and its view. `Seen` is the view to try. */
export function follow(sim: Sim, Seen: typeof View = View) {
  const no = () => {},
    camera = new PerspectiveCamera(58, 16 / 9),
    off = { on: false },
    game = {
      sim,
      stage: { camera, cut: no, csm: { updateFrustums: no } },
      figure: { root: new Group() },
      board: off,
      above: off,
      sling: off,
      plan: off,
      dressing: { mirror: null },
      workshop: null,
      playing: true,
      driver: { machine: null as unknown },
      matching: { manning: false },
      toolbox: { held: null as unknown },
      fly: null as Vector3 | null,
      eye: new Vector3(),
      yaw: sim.character.yaw,
      pitch: -0.24,
      zoom: 1,
      clock: 100,
    },
    view = new Seen(game as never),
    root = game.figure.root
  root.rotation.order = 'YXZ'
  /** One picture, in the order of Game.frame. */
  const frame = (dt: number) => {
      game.clock += dt
      sim.advance(dt)
      look(dt)
    },
    look = (dt: number) => {
      game.yaw += sim.character.turned
      sim.character.turned = 0
      Figure.prototype.stand.call({ root } as never, sim.character, sim)
      view.camera(dt)
    }
  /** Where the eye is from the figure's feet. */
  const away = () => game.eye.clone().sub(root.position)
  view.looked = -9
  look(1)
  return { sim, game, view, camera, frame, away, c: sim.character }
}
export type Followed = ReturnType<typeof follow>

function open(sim: Sim, at: Vector3, yaw: number) {
  const c = sim.character
  c.teleport(at)
  c.yaw = yaw
  c.vel.set(-Math.sin(yaw) * 8, 0, -Math.cos(yaw) * 8)
  run(sim, 0.1)
  // Opened by hand: so near to what it comes down on there is no room to open one.
  c.glider = GLIDERS.delta
  c.gliding = true
  sim.advance(1 / 120)
}
/** Each place to come down on, with the figure in the air above it and its glider out. */
export const OVER = {
  ground() {
    const sim = new Sim(RAPIER, new Terrain())
    open(sim, new Vector3(0, 3, 20), 0)
    return sim
  },
  worm(back = 12) {
    const sim = new Sim(RAPIER, new Terrain('desert')),
      { worms, terrain, character } = sim,
      soft = (w: Worm) =>
        [-0.9, -0.45, 0, 0.45, 0.9].every(a =>
          [15, 30, 45].every(d =>
            terrain.isSoft(w.head.x - Math.sin(w.yaw + a) * d, w.head.z - Math.cos(w.yaw + a) * d),
          ),
        )
    let w: Worm | undefined
    for (let n = 0; n < 90000 && !(w = worms.list.find(o => o.out >= 45 && soft(o))); n++)
      worms.step(1 / 120, [], character)
    const p = w!.at(w!.s - back, new Vector3())
    p.y += 9
    open(sim, p, w!.yaw)
    return sim
  },
  eagle() {
    const sim = new Sim(RAPIER, new Terrain()),
      e = sim.eagles.list[0]
    run(sim, 4)
    open(sim, new Vector3(0, 2.3, 2).applyQuaternion(e.quat).add(e.pos), e.yaw)
    return sim
  },
  plane() {
    const sim = new Sim(RAPIER, new Terrain()),
      { jack } = buildPlane(sim, ...FLYER_SPOT)
    run(sim, 0.5)
    sim.build.remove(jack)
    run(sim, 3)
    const wing = [...sim.build.parts.values()].find(p => p.def.id === 'wing-right')!,
      at = sim.build.worldPose(wing.links[0]).pos
    open(sim, new Vector3(at.x + 2.3, at.y + 1.3, at.z), Math.PI / 2)
    return sim
  },
}
