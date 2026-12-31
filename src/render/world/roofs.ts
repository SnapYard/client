import * as THREE from 'three'
import type { Roof } from '../../core/calm.ts'

/** Meters past a room's walls that its roof still counts: less than a wall is thick, so it shows only at an opening. */
const EAVES = 1.5
/** Meters of wall, pier and tower that stand outside a room and hide the island behind them just as it does. */
const WALLS = 6.3

const f = (n: number) => n.toFixed(6)
/** Meters outside an entrance where its arch begins to shade the water, and how far in the last of the daylight reaches. */
const ARCH = -9,
  SHADE = -2,
  DAYLIGHT = 14
/**
 * How far from the open sky water is, from 0 to 1, as an expression in `x` and `z`: nothing at `from` meters in from an entrance,
 * and all of it at `to`. A room that is entered from another is as dark as it gets.
 */
const inward = (roofs: readonly Roof[], x: string, z: string, from: number, to: number) =>
  roofs.reduce((all, r) => {
    const [ox, oz] = r.out,
      dx = `(${x}-(${f(r.x)}))`,
      dz = `(${z}-(${f(r.z)}))`,
      along = `(${dx}*(${f(ox)})+${dz}*(${f(oz)}))`,
      side = `(${f(ox ? r.half[1] : r.half[0])}-abs(${ox ? dz : dx}))`,
      [a, b] = r.inner ? [-EAVES, 0] : [from, to]
    return `max(${all},smoothstep(${f(a)},${f(b)},${f(r.reach)}-${along})*smoothstep(${f(-EAVES)},0.,${f(r.reach)}+${along})*smoothstep(${f(-EAVES)},0.,${side}))`
  }, '0.')
/** Out of the sun: from before the front of an arch to within it. */
export const shaded = (roofs: readonly Roof[], x: string, z: string) => inward(roofs, x, z, ARCH, SHADE)
/** Out of the daylight. */
export const unlit = (roofs: readonly Roof[], x: string, z: string) => inward(roofs, x, z, ARCH, DAYLIGHT)
/** What the shader text below asks for: the middle of each roof at its full height, and half its size. */
export const roofUniforms = (roofs: readonly Roof[]) => ({
  uRoofAt: { value: roofs.map(r => new THREE.Vector3(r.x, r.y + r.high, r.z)) },
  uRoofHalf: { value: roofs.map(r => new THREE.Vector2(...r.half)) },
})
// Water under a roof mirrors neither the sky nor the island. `behind` says whether a building stands between this water and what it would mirror.
export const roofsText = (count: number) => `
  uniform vec3 uRoofAt[${count}]; uniform vec2 uRoofHalf[${count}];
  float behind(vec3 from, vec3 ray){
    vec2 dir=ray.xz+vec2(1e-5);
    float hit=0.;
    for(int i=0;i<${count};i++){
      vec2 wide=uRoofHalf[i]+${f(WALLS)};
      vec2 a=(uRoofAt[i].xz-wide-from.xz)/dir, b=(uRoofAt[i].xz+wide-from.xz)/dir;
      vec2 lo=min(a,b), hi=max(a,b);
      float t0=max(max(lo.x,lo.y),0.), t1=min(hi.x,hi.y);
      if(uRoofHalf[i].x>0. && t1>t0 && from.y+t0*ray.y<uRoofAt[i].y) hit=1.;
    }
    return hit;
  }
`
