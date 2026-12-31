import * as THREE from 'three'
import { PLACE } from '../../fire.ts'

/** How many pools of one floor can light what stands over them. */
const MOST = 16

/** The pools of the floor that is nearest: where each lies, how high, and what light it gives. The finishes of iron and clay read it, so that a crucible is lit by what it has poured. */
export const pools = {
  uPools: { value: 0 },
  /** From the world to the floor's own measures: across it, up it, and out of it. */
  uPoolFloor: { value: new THREE.Matrix4() },
  uPoolRects: { value: Array.from({ length: MOST }, () => new THREE.Vector4()) },
  /** The light, and then the height. */
  uPoolGlows: { value: Array.from({ length: MOST }, () => new THREE.Vector4()) },
}

/** Says that from now on these pools light what is over them. */
export function lightFrom(
  floor: THREE.Matrix4,
  rects: readonly THREE.Vector4[],
  tops: readonly number[],
  glows: readonly THREE.Color[],
) {
  const n = Math.min(MOST, rects.length)
  pools.uPools.value = n
  pools.uPoolFloor.value.copy(floor)
  for (let k = 0; k < n; k++) {
    const { r, g, b } = glows[k]
    pools.uPoolRects.value[k].copy(rects[k])
    pools.uPoolGlows.value[k].set(r, g, b, tops[k])
  }
}

/** For the points of a piece: the light that comes up to them from the pools. */
export const POOL_HEAD = /* glsl */ `
  uniform int uPools; uniform mat4 uPoolFloor; uniform vec4 uPoolRects[${MOST}], uPoolGlows[${MOST}]; varying vec3 vPool;`
export const POOL_LIGHT = /* glsl */ `
  vPool = vec3(0.0);
  if (uPools > 0) {
    ${PLACE}
    vec3 poolAt = (uPoolFloor * stands * vec4(position, 1.0)).xyz, poolN = normalize(mat3(uPoolFloor) * mat3(stands) * normal);
    // Most on what looks down, less on what stands upright, and hardly any on what looks up.
    float under = 0.04 + 0.96 * smoothstep(0.75, -0.7, poolN.z);
    for (int k = 0; k < uPools; k++) {
      float high = max(poolAt.z - uPoolGlows[k].w, 0.0) / 0.42, off = length(max(abs(poolAt.xy - uPoolRects[k].xy) - uPoolRects[k].zw, 0.0));
      vPool += uPoolGlows[k].rgb * under * exp(-off / 0.22) / (1.0 + high * high);
    }
  }`
