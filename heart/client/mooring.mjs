import * as T from 'three'
import { clamp } from '../sim/parts.mjs'

// A single mesh for the owner's boat, rendered only beside the waking island.
// No gameplay state is imported from the other scene.
export function receiveHull(view) {
  function receive(evt) {
    if (evt.source !== window.parent || evt.origin !== location.origin || evt.data?.name !== 'boat-at-pier') return
    const { x, z, xyz, paint, faces } = evt.data
    if (
      !Number.isFinite(x + z) ||
      Math.abs(x) > 56 ||
      z < 39 ||
      z > 110 ||
      !(xyz instanceof Float32Array) ||
      !(paint instanceof Uint8Array) ||
      !(faces instanceof Uint32Array) ||
      !xyz.length ||
      xyz.length % 3 ||
      xyz.length > 384000 ||
      paint.length !== xyz.length ||
      faces.length > 910000 ||
      faces.length % 3 ||
      !xyz.every(n => Math.abs(n) < 190) ||
      !faces.every(n => n < xyz.length / 3)
    )
      return
    view.harbor = { x, z, xyz, paint, faces }
    window.removeEventListener('message', receive)
  }
  window.addEventListener('message', receive)
}

export function afloat(root, model) {
  const { xyz, paint, faces } = model
  const surface = new T.BufferGeometry()
  surface.setAttribute('position', new T.BufferAttribute(xyz, 3))
  surface.setAttribute('color', new T.BufferAttribute(paint, 3, true))
  surface.setIndex(new T.BufferAttribute(faces, 1))
  surface.computeVertexNormals()
  surface.computeBoundingBox()
  const mat = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  const boat = new T.Mesh(surface, mat)
  boat.userData.cleanup = () => {
    surface.dispose()
    mat.dispose()
  }
  boat.name = 'Your boat · sea level'
  const dimensions = surface.boundingBox.getSize(new T.Vector3())
  const beam = Math.max(dimensions.x, dimensions.z)
  const clearance = clamp(beam * 0.07, 0.18, 0.41)
  const x = model.x,
    z = model.z
  root.add(boat)
  function bob(t) {
    boat.position.set(
      x + 0.29 * Math.sin(t * 0.55),
      clearance + 0.124 * Math.sin(t * 1.53),
      z + 0.21 * Math.cos(t * 0.68),
    )
    boat.rotation.set(0.024 * Math.sin(t * 1.28), 0.04 * Math.sin(t * 0.71), 0.036 * Math.cos(t * 1.65), 'YXZ')
  }
  return { bob, boat, beam }
}

// Follow the walking island from low over the waves. For the first few steps
// the actual boat and lifted pier give scale, then the camera follows behind.
const focus = new T.Vector3()
export function waterCamera(view, c, t) {
  const cam = view.camera,
    world = view.world,
    target = world.deck.position
  const dock = world.coast?.arrival
  const angle = c.yaw
  // At water level the neck and tail span more of the frame than on the
  // overhead orbit. Keep both ends clear of the edges on a narrow screen.
  const phone = Math.max(1, 1.36 / cam.aspect)
  const zoom = clamp(c.zoom, 0.78, 1.32)
  const hull = dock?.boat.position
  const x = hull?.x ?? 21,
    z = hull?.z ?? 85
  const away = Math.hypot(z - target.z, x - target.x)
  const height = dock?.boat.geometry.boundingBox.max.y ?? 9
  const lift = Math.max(0, -c.pitch - 0.075)
  const h = clamp(6 + height * 0.53 + lift * 91, 4, 118)
  const orbit = (202 + clamp((away - 90) * 0.5, 0, 53)) * phone * zoom
  cam.position.set(target.x + Math.sin(angle) * orbit, h + 0.2 * Math.sin(t * 1.4), target.z + Math.cos(angle) * orbit)
  focus.set(target.x, target.y * 0.598, target.z - 4)
  view.projection(clamp(48 / zoom ** 0.4, 44, 58), 0.17, 2400)
  cam.lookAt(focus)
}
