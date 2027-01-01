// The card starts with the same quick sketch as the shelf. Replace it with a
// portrait from the actual jointed model, one at a time on the game renderer.
// No extra WebGL contexts, no readback in the game loop, no persistent images.
import * as T from 'three'
import { Animal } from './animal.mjs'
import { light, orbit } from './preview.mjs'
import { xyz } from '../sim/parts.mjs'
import { rotation } from '../sim/math.mjs'
const cache = new WeakMap()
const queue = []
let painting = false

// Project the individual bricks into camera space. A square bounding box
// would waste most of the card on a thin tail or an off-center wing.
function fit(model, camera, aspect) {
  const box = new T.Box3(),
    piece = new T.Box3()
  const local = new T.Matrix4(),
    view = new T.Matrix4()
  camera.updateMatrixWorld()
  model.group.updateMatrixWorld()
  model.group.traverse(mesh => {
    if (!mesh.isInstancedMesh || !mesh.visible) return
    view.multiplyMatrices(camera.matrixWorldInverse, mesh.matrixWorld)
    const geometry = mesh.geometry
    if (!geometry.boundingBox) geometry.computeBoundingBox()
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, local)
      box.union(piece.copy(geometry.boundingBox).applyMatrix4(local.premultiply(view)))
    }
  })
  if (box.isEmpty()) return false
  const extent = box.getSize(new T.Vector3()),
    center = box.getCenter(new T.Vector3())
  const size = Math.max(extent.y, extent.x / aspect) * 0.535
  camera.left = center.x - size * aspect
  camera.right = center.x + size * aspect
  camera.top = center.y + size
  camera.bottom = center.y - size
  camera.updateProjectionMatrix()
  return true
}

async function pose(renderer, design, who, width, height) {
  const scene = new T.Scene(),
    cam = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 200)
  light(scene)
  scene.background = null
  const model = new Animal(scene, { id: 0, who, design, inStep: who.inStep })
  const target = new T.WebGLRenderTarget(width, height, { samples: 2, colorSpace: T.SRGBColorSpace })
  const alpha = renderer.getClearAlpha(),
    color = renderer.getClearColor(new T.Color())
  const before = renderer.getRenderTarget()
  const data = new Uint8Array(width * height * 4)
  try {
    const origin = xyz(0, 0, 0)
    const time = 1.21 - (who.seed % 11) * 0.702
    model.sync(
      {
        p: origin,
        q: rotation(),
        feet: [],
        flap: 0.09,
        wingPower: 0,
        fold: 0.19,
        effort: 0,
        jaw: 0.09,
        look: 0.12,
        gait: 0,
        sleep: false,
      },
      time,
      'yard',
      null,
    )
    model.shade.mesh.visible = false
    orbit(cam, new T.Vector3(), 2.43, -0.31, 80)
    if (!fit(model, cam, width / height)) return
    try {
      renderer.setClearColor(0, 0)
      renderer.setRenderTarget(target)
      renderer.clear()
      renderer.render(scene, cam)
    } finally {
      renderer.setRenderTarget(before)
      renderer.setClearColor(color, alpha)
    }
    await renderer.readRenderTargetPixelsAsync(target, 0, 0, width, height, data)
    const image = new ImageData(width, height),
      line = width * 4
    for (let j = 0; j < height; j++)
      image.data.set(data.subarray((height - 1 - j) * line, (height - j) * line), j * line)
    return image
  } finally {
    model.dispose()
    target.dispose()
  }
}
const draw = (c, image) => {
  c.getContext('2d').putImageData(image, 0, 0)
  c.classList.add('pip-portrait')
}
async function next() {
  const job = queue.shift()
  if (!job) {
    painting = false
    return
  }
  const { canvas, design, stage, who } = job
  try {
    if (!canvas.isConnected || stage.interrupted) return
    const image = cache.get(design) || (await pose(stage.renderer, design, who, canvas.width, canvas.height))
    if (!image) return
    cache.set(design, image)
    if (canvas.isConnected) draw(canvas, image)
  } catch {
    // Context loss or unavailable asynchronous readback: keep the sketch.
  } finally {
    requestAnimationFrame(next)
  }
}
export function portrait(canvas, design, stage, who) {
  const old = cache.get(design)
  if (old) return draw(canvas, old)
  queue.push({ canvas, design, stage, who })
  if (!painting) {
    painting = true
    requestAnimationFrame(next)
  }
}
