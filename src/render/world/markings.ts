import * as THREE from 'three'
import type { Island } from '../../core/island.ts'
import { GARAGE_CENTERS, GATE_X } from '../../core/pit.ts'
import { YARD_HALF } from '../../core/terrain.ts'
import { STUD } from '../../core/units.ts'

/** A stud is one pixel. The paint on a stud always matches the stripe underneath it. */
export function markings(pit: Island['vehicles']['pit']) {
  if (!pit) return null
  const desert = pit === 'outpost',
    bays = GARAGE_CENTERS[pit]
  const half = Math.round(YARD_HALF / STUD),
    side = 2 * half
  const data = new Uint8Array(side * side * 4)
  const ink = desert ? 0x533e32 : 0x27354a,
    cream = 0xfff3da,
    yellow = desert ? 0xff8023 : 0xffbc19,
    blue = desert ? 0x18878b : 0x205e99
  function paint(x: number, z: number) {
    const edge = Math.max(Math.abs(x), Math.abs(z))
    if (edge > 45) {
      if (edge < 46) return cream
      if (edge > 48 && edge < 49 && !(Math.floor((x + z) / 2) & 1)) return yellow
      return ink
    }
    // Lead-in arrows to the two service doors.
    const lane = Math.min(...bays.map(q => Math.abs(x - q)))
    if (z > 20 && lane < 8) {
      if (lane > 7 && z < 42) return blue
      if (z > 23 && (((z + lane) % 5) + 5) % 5 === 0 && lane < 4 && z < 32) return cream
      if (z >= 30 && z < 42) return lane > 5 ? yellow : ink
    }
    // Airfield parking pad and the split line along the straight.
    const wing = Math.abs(x - 28),
      span = Math.abs(z + 3)
    if (wing < 14 && span < 12) {
      if ((span > 11 && wing > 4) || (wing > 13 && span > 5)) return cream
      if (wing > 12 && span < 4) return blue
    }
    if (z < -16 && z > -44 && wing < 1 && Math.floor(-z / 4) % 2) return cream
    const across = Math.abs(x),
      along = Math.abs(z - 6)
    if (across < 11 && along < 14) {
      if (across > 9 && along < 13) return yellow
      if (along > 11 && along < 13 && across >= 5 && across < 10) return yellow
      if (across >= 8 || along >= 10) return ink
    }
    const laneX = desert ? across : Math.abs(x - GATE_X),
      edgeX = desert ? 8 : 14
    if (z <= -8 && laneX < edgeX + 2) {
      if (laneX >= edgeX) return cream
      if (z <= -12 && z > -16) return (Math.floor(x / 2) + Math.floor(z / 2)) & 1 ? cream : ink
      if (z < -20 && z > -43 && laneX < 6 && (z - laneX + 70) % 7 < 2) return yellow
    }
    const square = (Math.floor(x / 10) + Math.floor(z / 10)) & 1
    return desert ? (square ? 0xc29462 : 0xb88556) : square ? 0x77869a : 0x8290a1
  }
  for (let j = 0; j < side; j++)
    for (let i = 0; i < side; i++) {
      const hex = paint(i - half + 0.5, j - half + 0.5),
        at = 4 * (i + side * j)
      data[at] = hex >> 16
      data[at + 1] = hex >> 8
      data[at + 2] = hex
      data[at + 3] = 255
    }
  const map = new THREE.DataTexture(data, side, side)
  map.colorSpace = THREE.SRGBColorSpace
  map.magFilter = THREE.NearestFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.anisotropy = 4
  map.needsUpdate = true
  return map
}
