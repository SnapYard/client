/** What is done to the pictures and numbers of baked light once they are read, before a graphics card gets them. */

/**
 * A picture at twice the size: each texel that is kept is made of the four round it that are, the nearest most (9, 3, 3 and 1
 * parts of 16). `smooth` in blender/lightfile.py does the same, and must.
 */
export function smooth(
  small: Int16Array,
  some: Uint8Array,
  used: Uint8Array,
  w: number,
  h: number,
  off?: Int8Array,
  fine = 0,
) {
  const out = new Float32Array(w * h),
    half = w >> 1,
    high = h >> 1
  for (let y = 0, i = 0; y < h; y++) {
    const hy = y >> 1,
      ny = hy + (y & 1 ? 1 : -1),
      down = ny >= 0 && ny < high ? (ny - hy) * half : 0,
      rowBase = hy * half
    for (let x = 0; x < w; x++, i++) {
      if (!used[i]) continue
      const hx = x >> 1,
        near = rowBase + hx,
        nx = hx + (x & 1 ? 1 : -1),
        across = nx >= 0 && nx < half ? nx - hx : 0
      let sum = small[near] * 9,
        much = 9
      if (across && some[near + across]) {
        sum += small[near + across] * 3
        much += 3
      }
      if (down && some[near + down]) {
        sum += small[near + down] * 3
        much += 3
      }
      if (across && down && some[near + across + down]) {
        sum += small[near + across + down]
        much++
      }
      if (off) {
        // Match Float32Array(sum / much) rounding before adding off * fine.
        out[i] = sum / much
        const r = Math.round(out[i] + off[i] * fine)
        out[i] = r > 0 ? r : 0
      } else out[i] = sum / much
    }
  }
  return out
}

/** Gives the texels that touch known ones the average of those, a ring at a time, so that the edges of charts blend with nothing. */
export function rim1(data: Float32Array | Int16Array, used: Uint8Array, w: number, h: number, rings: number) {
  const near = new Int32Array([-w - 1, -w, -w + 1, -1, 1, w - 1, w, w + 1])
  for (let ring = 1; ring <= rings; ring++) {
    const next = ring + 1
    for (let y = 1; y < h - 1; y++) {
      const end = y * w + w - 1
      for (let i = y * w + 1; i < end; i++) {
        if (used[i]) continue
        let n = 0,
          s = 0
        for (let k = 0; k < 8; k++) {
          const j = i + near[k],
            u = used[j]
          if (u && u <= ring) {
            n++
            s += data[j]
          }
        }
        if (!n) continue
        data[i] = s / n
        used[i] = next
      }
    }
  }
}

export function rim3(data: Float32Array, used: Uint8Array, w: number, h: number, rings: number) {
  const near = new Int32Array([-w - 1, -w, -w + 1, -1, 1, w - 1, w, w + 1])
  for (let ring = 1; ring <= rings; ring++) {
    const next = ring + 1
    for (let y = 1; y < h - 1; y++) {
      const end = y * w + w - 1
      for (let i = y * w + 1; i < end; i++) {
        if (used[i]) continue
        let n = 0,
          s0 = 0,
          s1 = 0,
          s2 = 0
        for (let k = 0; k < 8; k++) {
          const j = i + near[k],
            u = used[j]
          if (u && u <= ring) {
            n++
            const q = j * 3
            s0 += data[q]
            s1 += data[q + 1]
            s2 += data[q + 2]
          }
        }
        if (!n) continue
        const p = i * 3
        data[p] = s0 / n
        data[p + 1] = s1 / n
        data[p + 2] = s2 / n
        used[i] = next
      }
    }
  }
}

/** Three numbers in one: nine bits each, and what they are all multiplied by. Graphics cards read it as it is (RGB9_E5). */
const f32 = new Float32Array(1),
  bits = new Uint32Array(f32.buffer),
  MIN_PACK = 2 ** -24,
  POW2 = Float64Array.from({ length: 33 }, (_, i) => 2 ** (24 - i))
export function pack(r: number, g: number, b: number) {
  const top = r > g ? (r > b ? r : b) : g > b ? g : b
  if (top < MIN_PACK) return 0
  f32[0] = top > 65408 ? 65408 : top
  // The power of two above the largest.
  let e = ((bits[0] >> 23) & 255) - 126
  if (e < -15) e = -15
  let k = POW2[e + 15]
  if (Math.round(f32[0] * k) > 511) {
    e++
    k *= 0.5
  }
  return ((e + 15) << 27) | (Math.round(b * k) << 18) | (Math.round(g * k) << 9) | Math.round(r * k)
}
export function unpack(v: number): [number, number, number] {
  const k = 2 ** ((v >>> 27) - 24)
  return [(v & 511) * k, ((v >>> 9) & 511) * k, ((v >>> 18) & 511) * k]
}

/** Packs float32 values to IEEE-754 float16 (matching THREE.DataUtils.toHalfFloat), usable inside a worker without importing Three. */
const halfBase = new Uint16Array(512),
  halfShift = new Uint8Array(512),
  halfF = new Float32Array(1),
  halfU = new Uint32Array(halfF.buffer)
for (let i = 0; i < 256; i++) {
  const e = i - 127
  if (e < -27) halfShift[i] = halfShift[i | 0x100] = 24
  else if (e < -14) {
    halfBase[i] = 0x0400 >> (-e - 14)
    halfShift[i] = halfShift[i | 0x100] = -e - 1
  } else if (e <= 15) {
    halfBase[i] = (e + 15) << 10
    halfShift[i] = halfShift[i | 0x100] = 13
  } else {
    halfBase[i] = 0x7c00
    halfShift[i] = halfShift[i | 0x100] = e < 128 ? 24 : 13
  }
  halfBase[i | 0x100] = halfBase[i] | 0x8000
}
export function toHalfFloats(src: Float32Array): Uint16Array {
  const n = src.length,
    out = new Uint16Array(n),
    u32 = new Uint32Array(src.buffer, src.byteOffset, n)
  for (let i = 0; i < n; i++) {
    const v = src[i]
    let f = u32[i]
    if (v > 65504 || v < -65504) {
      halfF[0] = v > 65504 ? 65504 : -65504
      f = halfU[0]
    }
    const e = (f >>> 23) & 0x1ff
    out[i] = halfBase[e] + ((f & 0x007fffff) >> halfShift[e])
  }
  return out
}
