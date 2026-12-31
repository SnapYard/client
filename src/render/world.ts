import * as THREE from 'three'
import type { Sim } from '../core/sim.ts'
import { lightOf } from '../core/models.ts'
import { CHUNK_SIZE } from '../core/terrain.ts'
import { Gleams } from './world/gleams.ts'
import { WATER_STEP, waterMaterial, ocean } from './world/ocean.ts'
import { drawOffshore, nearest, offshore, type Shore } from './world/offshore.ts'
import { live } from './alive.ts'
import type { Assets } from './assets.ts'
import type { Terrain } from '../core/terrain.ts'
import { BakedAir, bakedStone } from './baked.ts'
import { lavaMaterial } from './lava.ts'
import { groundMaterial, plastic, roadMaterial } from './shaders.ts'
import { Finds } from './world/finds.ts'
import { ChannelLights } from './world/channel.ts'
import { Coast, type Own } from './world/coast.ts'
import { Doors } from './world/doors.ts'
import { Rigs } from './world/rigs.ts'
import { Eruption } from './world/eruption.ts'
import { Wildlife } from './world/wildlife.ts'
import { Beacons } from './world/beacons.ts'
import { Chimneys } from './world/chimneys.ts'
import { Funnels } from './world/funnels.ts'
import { Wake } from './world/wake.ts'
import { Clouds } from './world/clouds.ts'
import { beyond, drawLand, maps } from './world/ground.ts'
import { markings } from './world/markings.ts'
import { MoldFloors } from './world/molds.ts'
import { PairWalls } from './world/pairs.ts'
import { Plants, TURN } from './world/plants.ts'
import { OpenSand, sandMaterial } from './world/sand.ts'
import { Shafts } from './world/shafts.ts'
import { insideHall } from './engineering/portal.ts'
import { Studs } from './world/studs.ts'

const _projScreen = new THREE.Matrix4()
const _frustum = new THREE.Frustum()
const _camDir = new THREE.Vector3()

/** Terrain, road, sea or open sand, plants and clouds. */
export class WorldRenderer {
  readonly materials: THREE.Material[] = []
  private readonly time = { value: 0 }
  private readonly studs: Studs
  private readonly plants: Plants
  private readonly terrain: Terrain
  private opened: ReadonlySet<number>
  private readonly clouds: Clouds
  private readonly seenPos = new THREE.Vector3(1e9, 0, 0)
  private readonly seenDir = new THREE.Vector3(0, 0, -1)
  private seenFov = -1
  private seenAspect = -1
  private readonly studPos = new THREE.Vector3(1e9, 0, 0)
  private readonly studDir = new THREE.Vector3(0, 0, -1)
  private readonly sim: Sim
  private readonly summits: Eruption[] = []
  /** Each destination as the ground sees it, and the one the sea and the studs are shown: the nearest. */
  private readonly shores: Shore[]
  private readonly beside?: Shore
  private at = 0
  private readonly wildlife?: Wildlife
  private readonly wake?: Wake
  private readonly funnels?: Funnels
  private readonly chimneys?: Chimneys
  /** Baked light in the air around a landmark, if this world has any. */
  readonly air?: BakedAir
  readonly channel?: ChannelLights
  readonly finds?: Finds
  private readonly coast?: Coast
  /** The materials of the models that have baked light, by model. */
  private readonly own = new Map<string, Own>()
  private readonly doors: Doors
  private readonly rigs: Rigs
  private readonly pairs: PairWalls
  private readonly molds: MoldFloors
  private readonly shafts?: Shafts
  private readonly drawn: ((p: THREE.Vector3) => void)[] = []
  private readonly water: THREE.Mesh
  private readonly gleams: Gleams
  private readonly sand?: OpenSand
  private readonly exterior?: THREE.Group
  private readonly grounds?: THREE.Group

  get groundsVisible() {
    return this.grounds?.visible ?? true
  }

  constructor(sim: Sim, assets: Assets, scene: THREE.Scene) {
    this.sim = sim
    const t = sim.terrain,
      { color, height } = maps(t),
      paint = markings(t.island.vehicles.pit)
    const shores = (this.shores = t.offshore.map(o => offshore(o, this.time))),
      first = shores[0]
    // One slot, refilled as the camera moves, for what there is only one of.
    const remote = (this.beside = first && {
      ...first,
      color: { value: first.color.value },
      height: { value: first.height.value },
      uv: { value: first.uv.value },
      peak: { value: first.peak.value },
    })
    const ground = groundMaterial(color, assets.plastic, false, paint, first),
      lands = shores.map((s, n) => (n ? groundMaterial(color, assets.plastic, false, paint, s) : ground)),
      studs = groundMaterial(color, assets.plastic, true, paint, remote),
      { colors, heights } = t.island,
      road = roadMaterial(assets.plastic, colors.tarmac ? new THREE.Color(colors.tarmac).getHex() : undefined),
      gleams = (this.gleams = new Gleams(assets, t.coast, t.roofs)),
      sea = waterMaterial(assets.water, height, this.time, remote, t.roofs, gleams)
    const nature = plastic({
        name: 'nature',
        detail: assets.plastic,
        bakedColor: true,
        castFinish: true,
        gilt: true,
        roughness: 0.52,
        specular: 0.45,
      }),
      glow = new THREE.MeshStandardMaterial({
        name: 'beacon',
        color: 0xffe9a8,
        emissive: 0xffc860,
        emissiveIntensity: 3,
      })
    const lava = lavaMaterial()
    this.materials.push(ground, ...lands.slice(1), studs, road, sea, nature, glow, lava)

    const start = scene.children.length
    drawLand(scene, t, ground, road)
    const landEnd = scene.children.length

    if (heights.coast) {
      this.wake = new Wake(scene, assets.water, t.roofs)
      this.funnels = new Funnels(scene)
    }
    if (t.offshore.length) {
      t.offshore.forEach((o, n) => {
        for (let i = 0; i < Math.max(o.peaks.length, o.falls.length); i++)
          this.summits.push(new Eruption(scene, assets.water, o.peaks[i], o.falls[i]))
        this.drawn.push(drawOffshore(scene, o, lands[n], t.sand))
      })
      this.finds = new Finds(scene, assets, t.offshore, nature)
    }
    // The landmarks that have light of their own, each by the first of its models. The light of a destination comes later.
    const lit = t.coast.flatMap(site => {
      const light = lightOf(site.key)
      return light?.of[0].site === site.key ? [{ site, light }] : []
    })
    if (lit.length)
      this.air = new BakedAir(
        lit.map(l => l.site),
        site => assets.baked.get(site.key),
      )
    const sunny = lit.flatMap(({ site, light }) =>
      light.beams ? [{ site, beams: light.beams, dust: light.dust }] : [],
    )
    if (sunny.length) this.shafts = new Shafts(scene, assets.plastic, new THREE.Color(assets.light), assets.sun, sunny)
    this.materials.push(...this.stones(assets))
    // An island's own jetty is there with or without somewhere to sail to.
    if (t.coast.length) this.coast = new Coast(scene, assets, nature, glow, lava, t.coast, this.own)
    if (t.coast.length) this.chimneys = new Chimneys(scene, t.coast)
    new Beacons(scene, t.coast)
    this.materials.push(...(this.coast?.fresh() ?? []))
    if (t.piers.length) {
      this.wildlife = new Wildlife(scene, assets, nature)
      const rings = t.offshore.flatMap(o => (o.spec.people ?? []).flatMap(p => p.quest?.rings ?? []))
      this.channel = new ChannelLights(scene, assets, nature, rings.length, t.roofs)
    }
    this.doors = new Doors(
      scene,
      assets,
      t.doors,
      nature,
      glow,
      lava,
      sim.puzzles.hoists.list.map(h => h.rig),
    )
    this.rigs = new Rigs(scene, assets, sim.puzzles.hoists, nature)
    this.pairs = new PairWalls(scene, sim, assets.plastic)
    this.materials.push(...this.pairs.materials)
    this.molds = new MoldFloors(scene, sim)
    const seaStart = scene.children.length
    const plane = new THREE.PlaneGeometry(8000, 8000).rotateX(-Math.PI / 2)
    this.water = ocean(scene, sea, !!heights.coast)
    if (t.sand) {
      const loose = sandMaterial(t, assets.plastic)
      this.materials.push(loose)
      this.sand = new OpenSand(scene, t, loose)
    } else if (!heights.coast) this.materials.push(beyond(scene, t, colors.beyond!))
    const bed = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({ color: colors.floor }))
    bed.position.y = -7.6
    bed.updateMatrix()
    bed.matrixAutoUpdate = false
    scene.add(bed)

    this.studs = new Studs(scene, t, studs)
    this.plants = new Plants(scene, t, assets, nature, glow)
    this.terrain = t
    this.opened = t.opened
    this.plants.open(t.opened)
    if (t.island.engineering) {
      // Keep the baked landmark, its light shafts, sky and clouds independent of the land and sea.
      this.grounds = new THREE.Group()
      this.grounds.add(...scene.children.slice(start, landEnd), ...scene.children.slice(seaStart))
      scene.add(this.grounds)
    }
    // The pitch and stands fill the field camera. Only the flyover needs the island beneath it.
    if (t.island.football) {
      this.exterior = new THREE.Group()
      this.exterior.add(...scene.children.slice(start))
      scene.add(this.exterior)
    }
    // Keep the high stadium flyover below cloud level.
    this.clouds = new Clouds(scene, assets, t.island.football ? 720 : undefined)
    this.materials.push(this.clouds.material)
  }

  /** Makes the stone of every model whose light is here and that has none yet. What it gives back is new. */
  private stones(assets: Assets) {
    const made: THREE.Material[] = []
    for (const { of } of assets.baked.values())
      for (const [kind, { map, points }] of of) {
        if (this.own.has(kind)) continue
        const stone = bakedStone(assets.plastic, map, false),
          ornament = bakedStone(assets.plastic, points, true)
        this.own.set(kind, { stone, ornament, rock: () => bakedStone(assets.plastic, points, true, true) })
        made.push(stone, ornament)
      }
    return made
  }
  /** Whether somebody stands at a landmark whose detailed model has not come yet. */
  get lacking() {
    return !!this.coast?.lacking
  }
  /**
   * A pack that was left for later is here, or light that was owed: its landmarks, doors and things to find are made with them.
   * What it gives back are the new materials, which the stage has to adopt before the next picture.
   */
  landed(assets: Assets): THREE.Material[] {
    const made = this.stones(assets)
    this.coast?.landed(assets)
    this.doors.landed()
    this.rigs.landed()
    this.finds?.landed()
    made.push(...(this.coast?.fresh() ?? []))
    this.materials.push(...made)
    return made
  }

  update(time: number, dt: number, camera: THREE.PerspectiveCamera, indoors = false) {
    if (this.exterior) {
      this.exterior.visible = !indoors
      if (indoors) {
        this.clouds.update(dt)
        return
      }
    }
    this.time.value = time
    live(time)
    const pos = camera.position
    this.water.position.x = Math.round(pos.x / WATER_STEP) * WATER_STEP
    this.water.position.z = Math.round(pos.z / WATER_STEP) * WATER_STEP
    for (const draw of this.drawn) draw(pos)
    this.sand?.update(pos)
    for (const summit of this.summits) summit.update(time, pos)
    const here = this.beside && nearest(this.terrain.offshore, pos)
    if (this.beside && here !== undefined && here !== this.at) {
      const s = this.shores[(this.at = here)]
      this.beside.color.value = s.color.value
      this.beside.height.value = s.height.value
      this.beside.uv.value = s.uv.value
      this.beside.peak.value = s.peak.value
    }
    this.wildlife?.update(this.sim, time, pos)
    this.wake?.update(this.sim, time, pos)
    this.gleams.update(this.sim, time, pos)
    this.funnels?.update(this.sim, time, pos)
    this.chimneys?.update(time, pos)
    this.clouds.update(dt)

    camera.updateMatrixWorld()
    _projScreen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    _frustum.setFromProjectionMatrix(_projScreen, camera.coordinateSystem, camera.reversedDepth)
    if (this.grounds) this.grounds.visible = !insideHall(pos, _frustum)
    camera.getWorldDirection(_camDir)
    this.channel?.update(time, pos)
    this.finds?.update(time, pos, this.sim.character.pos, this.terrain)
    this.coast?.update(time, pos, _frustum, this.terrain.roofs)
    this.doors.update(pos, this.sim.time)
    this.rigs.update(pos, this.sim.time)
    this.pairs.update(time, pos)
    this.molds.update(time, pos)
    this.shafts?.update(time, pos)
    if (!this.groundsVisible) return

    if (this.opened !== this.terrain.opened) {
      this.opened = this.terrain.opened
      this.plants.open(this.opened)
      this.seenPos.x = 1e9
    }
    if (camera.aspect !== this.seenAspect) {
      this.seenAspect = camera.aspect
      this.seenPos.x = this.studPos.x = 1e9
    }
    if (pos.distanceToSquared(this.seenPos) > 4 || _camDir.dot(this.seenDir) < TURN || camera.fov !== this.seenFov) {
      this.seenPos.copy(pos)
      this.seenDir.copy(_camDir)
      this.seenFov = camera.fov
      this.plants.sort(pos, _frustum)
    }
    if (pos.distanceToSquared(this.studPos) > 0.64 || _camDir.dot(this.studDir) < 0.992) {
      this.studPos.copy(pos)
      this.studDir.copy(_camDir)
      this.studs.update(pos, _frustum, _camDir)
    }
  }
}
export { CHUNK_SIZE }
