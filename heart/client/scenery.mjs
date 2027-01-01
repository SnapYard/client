import * as T from 'three'
import { mineral } from './mineral.mjs'

const pending = new Map()
const amount = new Map()
/** Seconds without a byte after which a download counts as cut off. Only silence counts: however slow the line is, what still comes is waited for. */
export const SILENCE = 20
// When anything last came, for all of the downloads together: on a slow line one file can wait until another is through.
let lastByte = 0
/**
 * Gives up when nothing has come for that long. It counts seconds in which the page was alive, not the clock: a computer that
 * slept, or a page that was busy, has not heard what may be there already.
 */
function patience(name) {
  const line = new AbortController()
  let heard = lastByte,
    silent = 0
  const clock = setInterval(() => {
    if (heard !== lastByte) {
      heard = lastByte
      silent = 0
    } else if (++silent >= SILENCE) line.abort(Error('Nothing more came of ' + name + ' scenery'))
  }, 1000)
  return { signal: line.signal, done: () => clearInterval(clock) }
}
export const received = name => amount.get(name) || 0
export function warm(name) {
  if (!name || pending.has(name) || navigator.connection?.saveData) return
  stream(name).catch(() => {})
}

// A warm request can become the active room while it is still loading.
// Share the retry with every reader so a brief disconnect never restarts a run.
export async function loadScene(name) {
  const url = new URL(`../art/${name}.binz`, import.meta.url)
  const pauses = [180, 540]
  for (let attempt = 0; ; attempt++) {
    let response
    const { signal, done } = patience(name)
    try {
      response = await fetch(url, attempt ? { cache: 'reload', signal } : { signal })
      lastByte++
      if (!response.ok) throw Error('Unable to open ' + name + ' scenery')
      return await unpack(name, response)
    } catch (error) {
      const code = response?.status
      const retry = !response || response.ok || code === 408 || code >= 500
      if (!retry || attempt >= pauses.length) throw error
      await new Promise(resolve => setTimeout(resolve, pauses[attempt]))
    } finally {
      done()
    }
  }
}

export async function unpack(name, response) {
  // Count the bytes on the wire. Keep the native gzip decoder off the
  // render thread, including when a friend's connection trickles in.
  const size = Number(response.headers.get('Content-Length'))
  const expected = Number(response.headers.get('X-Scene-Length'))
  let i = 0
  const chunks = response.body.pipeThrough(
    new TransformStream({
      transform(chunk, controller) {
        i += chunk.length
        lastByte++
        amount.set(name, size ? Math.min(0.96, i / size) : 0.18)
        controller.enqueue(chunk)
      },
    }),
  )
  // Fetch already removed HTTP compression. A CDN may have compressed the
  // .binz a second time, so inspect the actual file, not Content-Encoding.
  const file = await new Response(chunks).blob()
  const prefix = new Uint8Array(await file.slice(0, 2).arrayBuffer())
  const bytes =
    prefix[0] === 0x1f && prefix[1] === 0x8b
      ? await new Response(file.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
      : await file.arrayBuffer()
  if (expected > 0 && expected !== bytes.byteLength) throw Error('The island didn’t finish loading.')
  return bytes
}

export function stream(name) {
  if (pending.has(name)) {
    const scene = pending.get(name)
    pending.delete(name)
    pending.set(name, scene)
    return scene
  }
  amount.set(name, 0)
  const file = loadScene(name)
    .then(data => {
      amount.set(name, 1)
      return data
    })
    .catch(e => {
      if (pending.get(name) === file) {
        pending.delete(name)
        amount.delete(name)
      }
      throw e
    })
  pending.set(name, file)
  if (pending.size > 4) pending.delete(pending.keys().next().value)
  return file
}
export class Scenery {
  /** With `later` the pieces are left out: whoever asks for that puts them up by `next`, one at a time. */
  constructor(parent, buffer, later = false) {
    const bytes = new Uint8Array(buffer),
      len = new DataView(buffer).getUint32(0, true)
    const header = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + len)))
    if (header.version !== 3) throw Error('Please reload the island.')
    const start = 4 + len,
      N = header.vertices
    this.groups = new Map()
    this.geometries = []
    this.time = { value: 0 }
    this.beat = { value: new T.Vector2() }
    this.config = header.config
    this.marks = header.marks
    this.root = new T.Group()
    this.root.name = 'The Lost Heart · shell'
    parent.add(this.root)
    this.root.userData.cleanup = () => this.dispose()
    let at = start + 17 * N
    const indices = new Uint32Array(header.indices)
    let prev = 0
    for (let i = 0; i < indices.length; i++) {
      let v = 0,
        b,
        shift = 0
      do {
        b = bytes[at++]
        v |= (b & 127) << shift
        shift += 7
      } while (b & 128)
      prev += (v >>> 1) ^ -(v & 1)
      indices[i] = prev
    }
    this.planes = header.planes.map(([x, , z, w, d, nx, ny]) => {
      const size = nx * ny * 4
      const map = new T.DataTexture(bytes.slice(at, at + size), nx, ny)
      at += size
      map.magFilter = map.minFilter = T.LinearFilter
      map.needsUpdate = true
      return { map, region: new T.Vector4(x, z, w, d) }
    })
    if (at !== bytes.length) throw Error('Could not read the whole island scene.')
    this.materials = Array.from({ length: this.planes.length + 1 }, (_, i) => mineral(this, i))
    this.rest = this.pieces(header, bytes, indices, start)
    if (!later) while (this.next());
  }
  /** Puts up one more piece. Whether there was one. */
  next() {
    return !this.rest.next().done
  }
  *pieces(header, bytes, indices, start) {
    const N = header.vertices
    for (const { pos, length, origin, grid, first, count, name, floor = 0, movable = false } of header.chunks) {
      const g = new T.BufferGeometry(),
        coords = new Float32Array(length * 3),
        norm = new Int8Array(length * 3)
      const pigment = new Uint8Array(length * 4),
        radiance = new Uint8Array(length * 4)
      for (let i = 0; i < length; i++) {
        const a = start + pos + i
        for (let k = 0; k < 3; k++) {
          const lo = a + k * 2 * N
          const short = ((bytes[lo] | (bytes[lo + N] << 8)) << 16) >> 16
          coords[i * 3 + k] = short / grid + origin[k]
          norm[i * 3 + k] = bytes[a + (6 + k) * N]
          pigment[i * 4 + k] = bytes[a + (10 + k) * N]
        }
        pigment[i * 4 + 3] = bytes[a + 9 * N]
        for (let k = 0; k < 4; k++) radiance[i * 4 + k] = bytes[a + (13 + k) * N]
      }
      const index = new (length > 65535 ? Uint32Array : Uint16Array)(count)
      for (let i = 0; i < count; i++) index[i] = indices[first + i] - pos
      g.setIndex(new T.BufferAttribute(index, 1))
      g.setAttribute('position', new T.BufferAttribute(coords, 3))
      g.setAttribute('normal', new T.BufferAttribute(norm, 3, true))
      g.setAttribute('pigment', new T.BufferAttribute(pigment, 4, true))
      g.setAttribute('radiance', new T.BufferAttribute(radiance, 4, true))
      g.computeBoundingSphere()
      const mesh = new T.Mesh(g, this.materials[floor])
      mesh.receiveShadow = true
      mesh.castShadow = movable
      mesh.name = name
      this.root.add(mesh)
      this.groups.set(name, mesh)
      this.geometries.push(g)
      yield
    }
  }
  dispose() {
    for (const g of this.geometries) g.dispose()
    for (const m of this.materials) m.dispose()
    for (const f of this.planes) f.map.dispose()
  }
}
export function scenery(parent, name, ready) {
  const status = { active: true, set: null, name }
  const anchor = new T.Group()
  parent.add(anchor)
  anchor.userData.cleanup = () => {
    status.active = false
  }
  status.complete = stream(name).then(data => {
    if (!status.active) return null
    const set = (status.set = new Scenery(anchor, data))
    ready(set)
    return set
  })
  return status
}
