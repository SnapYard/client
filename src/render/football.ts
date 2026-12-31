import { Streamers } from './football/celebrate.ts'
import * as T from 'three'
import { KickGuide } from './football/kick.ts'
import { END, touchdown, SIDE, team, type Field } from '../core/football/field.ts'
import type { Sim } from '../core/sim.ts'
import type { Assets } from './assets.ts'
import type { Stage } from './stage.ts'
import { Film } from './football/replay.ts'
import { OnField } from './football/replay-camera.ts'
import { TeamFigures } from './football/athletes.ts'
import { YARD } from './football/scale.ts'
import { Chalk } from './football/chalk.ts'
import { SidelineCamera } from './football/camera.ts'
import { Sideline } from './football/sideline.ts'
import { Crowd } from './football/crowd.ts'
import { stands, instances } from './football/stands.ts'
import { screen, turf } from './football/paint.ts'

const reduced = matchMedia('(prefers-reduced-motion:reduce)')
export class Stadium {
  private readonly stage: Stage
  private readonly floor = new T.Group()
  readonly chalk = new Chalk()
  private readonly paper: Streamers
  private readonly kicks: KickGuide
  private readonly board: ReturnType<typeof stands>
  private readonly sideline: Sideline
  private readonly crowd: Crowd
  private readonly sim: Sim
  private readonly posts: T.Group[] = []
  private readonly painted: T.MeshStandardMaterial
  private readonly hardware = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.46 })
  readonly c: T.PerspectiveCamera
  readonly film = new Film()
  private readonly replay = new OnField()
  readonly shots = new SidelineCamera()
  private lastScreen = ''
  private readonly height: number
  private clock = 0
  tour = false
  readonly shirts: TeamFigures
  constructor(a: Assets, sim: Sim, stage: Stage) {
    this.sim = sim
    sim.football!.observe = s => this.film.record(s)
    this.stage = stage
    // Leave room for the players, shadows and stands on high-density displays.
    stage.pixelLimit = 2560 * 1440
    const scene = stage.scene,
      root = this.floor
    this.c = stage.camera
    this.height = sim.terrain.heightAt(0, 0) + 0.16
    root.position.y = this.height
    scene.add(root)
    const bowl = new T.Group()
    root.add(bowl)
    this.kicks = new KickGuide(scene)
    this.paper = new Streamers(scene)
    this.board = stands(a, bowl)
    this.crowd = new Crowd(a, root)
    const surface = turf()
    this.painted = new T.MeshStandardMaterial({ map: surface, roughness: 0.93 })
    const mat = new T.Mesh(new T.PlaneGeometry(60 * YARD, 120 * YARD).rotateX(-Math.PI / 2), this.painted)
    mat.receiveShadow = true
    root.add(mat)
    const surround = new T.Mesh(
      new T.PlaneGeometry(68, 129).rotateX(-Math.PI / 2),
      new T.MeshStandardMaterial({ color: 0x14344a, roughness: 0.92 }),
    )
    surround.position.y = -0.029
    root.add(surround)
    const corner: T.Matrix4[] = []
    for (const z of [-1, 1]) {
      const post = new T.Group()
      this.posts.push(post)
      instances(a, post, 'uprights', [new T.Matrix4().makeRotationY(z < 0 ? Math.PI : 0)], { goal: this.hardware })
      post.position.z = z * (50 + END) * YARD
      root.add(post)
      for (const x of [-1, 1])
        for (const y of [50, 50 + END])
          corner.push(new T.Matrix4().makeTranslation(x * (SIDE * YARD + 0.1), 0, z * y * YARD))
    }
    instances(a, root, 'pylon', corner, { pylon: this.hardware })
    this.chalk.root.position.y = this.height
    scene.add(this.chalk.root)
    const field = new T.Group()
    field.position.y = this.height
    scene.add(field)
    this.sideline = new Sideline(a, root, this.chalk.root, field)
    this.shirts = new TeamFigures(a, scene)
    // Broad white light from the stands, and a cooler lift under the brows of the helmets.
    scene.backgroundIntensity = 0.24
    scene.add(new T.HemisphereLight(0xe8f5ff, 0x969ece, 1.22))
    const fill = new T.DirectionalLight(0xc4e9ff, 1.03)
    fill.position.set(-0.45, 0.78, 0.44)
    scene.add(fill)
    for (const d of stage.csm.lights) d.intensity = 2.35
    document.fonts.ready.then(() => {
      this.lastScreen = ''
    })
  }
  get materials() {
    return [this.painted, this.hardware, ...this.shirts.materials]
  }
  prepare(s: Field, dt: number) {
    this.film.update(s, dt, reduced.matches)
  }
  update(real: Field, me: number, dt: number) {
    const shot = this.film.current
    const s = this.film.visible(real)
    const pace = shot ? dt * shot.speed : dt
    const still = reduced.matches
    if (this.c.fov !== 47 || this.c.view?.enabled) {
      this.c.fov = 47
      this.c.clearViewOffset()
      this.stage.csm.updateFrustums()
    }
    // Preserve turf depth precision all the way out to the far end of the island.
    this.stage.cut(this.tour && this.shots.angle === 0 ? 14 : 0.81)
    this.clock += still ? 0 : pace
    const poses = shot ? null : this.shots.update(this.c, s, me, this.height, dt, this.clock, this.tour)
    if (shot) {
      this.shots.cutFilm()
      this.replay.update(this.c, shot, this.height, dt)
    }
    this.floor.rotation.y = poses ? 0 : s.offense * Math.PI
    this.posts[s.offense === 0 ? 1 : 0].visible = s.phase === 'lobby' || s.phase === 'over'
    this.posts[s.offense].visible = true
    this.board.exterior.visible = !!poses && this.tour
    this.sideline.update(s, !poses && !shot, this.c, this.clock, pace, still)
    this.kicks.update(s, !shot && !poses, this.height)
    this.paper.update(s, this.height, pace, still || !!shot)
    this.shirts.update(this.sim, s, pace, this.height, poses, shot)
    this.chalk.update(s, me, this.clock, !poses && !shot && s.phase !== 'dead')
    const key = [
      ...s.points,
      s.clock.period,
      Math.ceil(s.clock.time),
      s.unit,
      s.down,
      s.spot,
      s.phase,
      s.result,
      Math.ceil(s.left),
    ].join()
    if (key !== this.lastScreen) {
      this.lastScreen = key
      screen(this.board.big.g, s, this.sim.football!.spec)
      this.board.big.map.needsUpdate = true
    }
    const scored = s.phase === 'dead' && touchdown(s)
    this.board.ribbon(this.clock, scored ? team(s.carrier) : -1)
    this.board.cull(this.crowd.cull(this.c, this.stage.canvas.height))
    this.crowd.update(pace, s, still)
  }
}
