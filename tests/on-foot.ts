// Somebody on foot as the game draws them, without the game: the figure's own bones over ground of any shape.
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { startLook } from '../src/core/look.ts'
import type { Assets, Piece } from '../src/render/assets.ts'
import { BODY } from '../src/render/body.ts'
import { Prints } from '../src/render/dress.ts'
import { Figure } from '../src/render/figure.ts'

const bytes = readFileSync(new URL('../public/assets/figure.glb', import.meta.url)),
  { scene } = await new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length) as ArrayBuffer, ''),
  figure = new Map(
    scene.children.map((o): [string, Piece[]] => {
      const pieces: Piece[] = []
      o.traverse(m => {
        if (m instanceof THREE.Mesh) pieces.push({ geometry: m.geometry, material: m.material.name })
      })
      return [(o.userData.name as string | undefined) ?? o.name, pieces]
    }),
  )
const pen: unknown = new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true }),
  element = () => ({ width: 1, height: 1, style: {}, getContext: () => pen, addEventListener() {} })
Object.assign(globalThis, {
  document: { createElement: element, createElementNS: element },
  Path2D: class {},
  Image: class {
    addEventListener() {}
  },
})

/** Somebody on foot over ground of any shape, `size` times as tall as usual. From below its top, the ground is not found. */
export function walker(level: (z: number) => number = () => 0, size = 1) {
  const f = new Figure(
      { figure, wardrobe: new Map(), plastic: new THREE.Texture() } as unknown as Assets,
      new THREE.Scene(),
      new Prints(),
    ),
    pos = new THREE.Vector3(),
    person = {
      seat: null,
      perch: null,
      roost: null,
      pos,
      prev: pos,
      vel: new THREE.Vector3(),
      normal: new THREE.Vector3(0, 1, 0),
      yaw: 0,
      bank: 0,
      nose: 0,
      landed: 0,
      grounded: true,
      gliding: false,
      swimming: false,
      flying: false,
    },
    sim = {
      alpha: 1,
      time: 0,
      emotes: { playing: new Map() },
      build: {
        parts: { get: () => null },
        figures: new Set(),
        rapier: {
          Ray: class {
            origin = { x: 0, y: 0, z: 0 }
          },
        },
      },
      physics: {
        castRay: ({ origin: o }: { origin: { y: number; z: number } }, most: number) => {
          if (o.y < level(o.z) - 1e-6) return null
          const timeOfImpact = Math.max(0, o.y - level(o.z))
          return timeOfImpact > most ? null : { timeOfImpact, collider: { parent: () => null } }
        },
      },
    }
  f.wear(startLook())
  f.root.scale.setScalar(size)
  return { f, pos, person, frame: (dt = 1 / 60) => f.update(person as never, sim as never, dt, 0, false, 0) }
}
/** Along the sole of a boot as it is drawn, from the heel to the toe. */
export const sole = (f: Figure, side: 'L' | 'R') =>
  [-BODY.heelEdge, -0.05, 0, 0.06, 0.12, BODY.toe].map(ahead =>
    f.bone[`boot${side}`].localToWorld(new THREE.Vector3(0, -BODY.ankle, -ahead)),
  )
