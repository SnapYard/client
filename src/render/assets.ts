import * as THREE from 'three'
import { asset } from '../asset.ts'
import { partsAtBenches } from '../core/engineering/rig.ts'
import { PARTS } from '../core/catalog.ts'
import type { Look } from '../core/look.ts'
import { laterOf, modelsOf, type Island } from '../core/island.ts'
import { farFile } from '../core/models.ts'
import { fetchKept } from '../kept-store.ts'
import { enliven } from './alive.ts'
import { loadBaked, type BakedFiles } from './baked.ts'
import { Closet, packed } from './closet.ts'
import { atPoints, spread } from './copies.ts'
import { packLight, packs, unlit } from './late.ts'
import { whatCame } from './came.ts'
import { again, GUESS, Loading, type Some } from './loading.ts'
import { picture } from './picture.ts'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

export interface Piece {
  geometry: THREE.BufferGeometry
  material: string
}
export interface Assets {
  /** `${part}#${link}@${lod}` */
  parts: Map<string, Piece[]>
  /** Whether every catalog part is loaded. Only islands with free building need the entire catalog at boot. */
  partsReady: boolean
  /** Loads the remaining catalog parts. After a failure, asking again fetches only those still missing. */
  ensureParts(): Promise<void>
  scenery: Map<string, Piece[]>
  /**
   * The packs whose detailed models and light are still to come: those of destinations, which start as they look from afar.
   * One leaves this list once it is here.
   */
  later: Set<string>
  /**
   * The packs whose models are here and whose light did not come. They are drawn without it until it does, and then leave this
   * list. One that is all here at the start can be among them too.
   */
  owed: Set<string>
  /**
   * Fetches what is missing of such a pack: its models go into `scenery` and its light into `baked`. Its models do not wait for
   * light that fails: then the pack is `owed` that, and asking again fetches only the light. Asking while it is on its way changes
   * nothing, and after a failure asking again tries again.
   */
  ensurePack(pack: string): Promise<void>
  /** Light worked out beforehand, by the landmark it is for: the first of its models. Most worlds have none. */
  baked: Map<string, BakedFiles>
  /** The figure's body, by bone. */
  figure: Map<string, Piece[]>
  /** What it can wear, as `slot/item@bone`: what of it is here. */
  wardrobe: Map<string, Piece[]>
  /** Says what of that is here, and fetches the rest. */
  clothes: Closet
  sky: THREE.DataTexture
  sun: THREE.Vector3
  /** Color of direct sunlight, and how thick the air is. */
  light: number
  haze: number
  horizon: THREE.Color
  plastic: THREE.Texture
  water: THREE.Texture
}

/** What is written down beside a sky. */
interface Sky {
  sun: [number, number, number]
  horizon: [number, number, number]
}
const text = new TextDecoder()

/**
 * With `small`, what has a smaller copy comes in that size: for phones and low quality. `own` is what the player wears: clothes that
 * nobody has on at the start then come after it.
 */
export async function loadAssets(
  island: Island,
  progress: (done: number) => void,
  small = false,
  own?: Look,
): Promise<Assets> {
  const gltf = new GLTFLoader(),
    restricted = island.engineering
      ? partsAtBenches()
      : island.battle || island.football
        ? new Set(['brick-1x2'])
        : null,
    bootParts = restricted ? PARTS.filter(p => restricted.has(p.id)) : PARTS,
    loading = new Loading(progress),
    /** A file of models, by its path. */
    model = (path: string, some?: (e: Some) => void) => fetchKept(path, bytes => gltf.parseAsync(bytes, ''), some),
    glb = (name: string, guess: number) => loading.get(guess, some => model(`${name}.glb`, some))
  gltf.setMeshoptDecoder(MeshoptDecoder)
  const { map: sky_, light, haze, horizon } = island.sky,
    later = new Set(laterOf(island)),
    models = modelsOf(island).filter(m => !later.has(m))
  const texture = async (name: string) => {
    // Made from its bytes, by way of an address for them. Should a page be refused such addresses, from its own as ever.
    const t = await fetchKept(name, picture).catch(() => new THREE.TextureLoader().loadAsync(asset(name)))
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.anisotropy = 8
    t.colorSpace = THREE.NoColorSpace
    return t
  }
  const lit = models.filter(packLight),
    [dressed, spare] = packed(island, own)
  const [files, scenery, figure, wardrobe, sky, info, plastic, water, baked] = await Promise.all([
    whatCame(
      bootParts.map(p => p.id),
      id => glb(`parts/${id}`, GUESS.part),
      !!restricted, // these few are all needed: a workshop is built of them
    ),
    // A destination starts as it looks from afar: its pack comes when somebody is on the way there.
    Promise.all([...models.map(m => glb(m, GUESS.model)), ...[...later].map(m => glb(farFile(m), GUESS.far))]),
    glb('figure', GUESS.figure),
    Promise.all(dressed.map(kind => glb(`wardrobe/${kind}`, GUESS.clothes))),
    loading.get(GUESS.sky, some => fetchKept(`${sky_}.hdr`, bytes => new HDRLoader().createDataTexture(bytes), some)),
    loading.get(GUESS.small, some => fetchKept(`${sky_}.json`, bytes => JSON.parse(text.decode(bytes)) as Sky, some)),
    loading.get(GUESS.small, () => texture('plastic.webp')),
    loading.get(GUESS.small, () => texture('water.webp')),
    Promise.all(lit.map(m => loadBaked(packLight(m)!, small, get => loading.get(GUESS.light, get)).catch(unlit))),
  ])
  sky.mapping = THREE.EquirectangularReflectionMapping
  const nameOf = (node: THREE.Object3D) => (node.userData.name as string | undefined) ?? node.name
  /** What one model in a file is drawn from. */
  const piecesOf = (node: THREE.Object3D) => {
    const pieces: Piece[] = []
    let copies: THREE.BufferGeometry | undefined
    node.traverse(o => {
      if (o instanceof THREE.Mesh) pieces.push({ geometry: o.geometry, material: (o.material as THREE.Material).name })
      else if (o instanceof THREE.Points) copies = o.geometry
    })
    if (copies) for (const p of pieces) if (atPoints(p.material)) p.geometry = spread(p.geometry, copies)
    enliven(pieces, nameOf(node).endsWith('@1'))
    return pieces
  }
  /** What a file holds, by name. */
  const read = (root: THREE.Object3D) => new Map(root.children.map(node => [nameOf(node), piecesOf(node)]))
  const clothes = new Closet(spare, {
    fetch: kind => again(() => model(`wardrobe/${kind}.glb`)),
    nameOf,
    piecesOf,
  })
  for (const f of wardrobe) for (const [name, pieces] of read(f.scene)) clothes.models.set(name, pieces)
  const parts = new Map([...files.values()].flatMap(f => [...read(f.scene)]))
  const loaded = new Set(files.keys())
  let loadingAll: Promise<void> | null = null
  const lights = new Map(baked.flatMap(b => (b ? [[b.light.of[0].site, b]] : []))),
    owed = new Set(lit.filter((_, n) => !baked[n]))
  const shapes = new Map(scenery.flatMap(f => [...read(f.scene)])),
    ensurePack = packs(
      { scenery: shapes, baked: lights, later, owed },
      {
        fetchModels: async pack => (await again(() => model(`${pack}.glb`))).scene.children,
        fetchLight: light => loadBaked(light, small, get => again(get)),
        nameOf,
        piecesOf,
      },
    )
  const assets: Assets = {
    parts,
    partsReady: loaded.size === PARTS.length,
    ensureParts() {
      if (assets.partsReady) return Promise.resolve()
      loadingAll ??= Promise.allSettled(
        PARTS.filter(p => !loaded.has(p.id)).map(p =>
          again(() => model(`parts/${p.id}.glb`)).then(f => {
            for (const [k, v] of read(f.scene)) parts.set(k, v)
            loaded.add(p.id)
          }),
        ),
      ).then(() => {
        loadingAll = null
        assets.partsReady = loaded.size === PARTS.length
        if (!assets.partsReady) throw new Error('Some pieces did not load')
      })
      return loadingAll
    },
    scenery: shapes,
    later,
    owed,
    ensurePack,
    baked: lights,
    sky,
    plastic,
    water,
    sun: new THREE.Vector3(...info.sun).normalize(),
    horizon: new THREE.Color(...(horizon ?? info.horizon)),
    light: new THREE.Color(light).getHex(),
    haze,
    figure: read(figure.scene),
    wardrobe: clothes.models,
    clothes,
  }
  return assets
}

export function srgbLinear(hex: number) {
  return new THREE.Color(hex)
}
