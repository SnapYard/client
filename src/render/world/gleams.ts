import * as THREE from 'three'
import type { Roof } from '../../core/calm.ts'
import type { Part } from '../../core/build.ts'
import type { Sim } from '../../core/sim.ts'
import type { Site } from '../../core/terrain/sites.ts'
import type { Assets, Piece } from '../assets.ts'

/**
 * What shines in the water of a room: the lamps, the fires and the molten metal that stand around it, and the lit ports of a
 * ship that lies on it. Nobody lists them anywhere. They are read off the models, from whatever on them is made of light, so
 * a lantern that is moved or added in a model is in the water as well.
 */
/** The most lights that one room, and one ship, has in the water, and the most of both that there can be. */
const EACH = 24,
  SHIP = 22,
  ROOMS = 4,
  /** Meters that one sees on through the way out of an inner room. */
  THROUGH = 27
/** What is made of light, how bright it is and in what color. */
const BRIGHT: Record<string, readonly [number, number, number]> = {
  glow: [3, 1.85, 0.75],
  lamp: [3, 1.85, 0.75],
  flame: [2.6, 0.85, 0.16],
  lava: [1.9, 0.4, 0.045],
  coals: [3.4, 1.15, 0.16],
  ember: [3, 0.62, 0.08],
}
export interface Gleam {
  at: THREE.Vector3
  hue: readonly [number, number, number]
  /** The radius of a ball that is as bright, in meters. */
  size: number
}
const _a = new THREE.Vector3(),
  _b = new THREE.Vector3(),
  _c = new THREE.Vector3(),
  _m = new THREE.Vector3(),
  _q = new THREE.Quaternion()

/** The lights of a model, each made of all that shines within a cube `cell` meters wide. */
export function gleamsOf(pieces: readonly Piece[], cell: number, place?: THREE.Matrix4): Gleam[] {
  const all = new Map<string, { sum: THREE.Vector3; area: number; hue: Gleam['hue'] }>()
  for (const { geometry, material } of pieces) {
    const hue = Object.hasOwn(BRIGHT, material) ? BRIGHT[material] : undefined
    if (!hue) continue
    const p = geometry.getAttribute('position'),
      index = geometry.getIndex(),
      n = index ? index.count : p.count
    for (let i = 0; i < n; i += 3) {
      for (const [k, v] of [_a, _b, _c].entries()) {
        v.fromBufferAttribute(p, index ? index.getX(i + k) : i + k)
        if (place) v.applyMatrix4(place)
      }
      _m.copy(_a).add(_b).add(_c).divideScalar(3)
      const area = _b.sub(_a).cross(_c.sub(_a)).length() / 2,
        key = `${material} ${Math.floor(_m.x / cell)} ${Math.floor(_m.y / cell)} ${Math.floor(_m.z / cell)}`
      let c = all.get(key)
      if (!c) all.set(key, (c = { sum: new THREE.Vector3(), area: 0, hue }))
      c.sum.addScaledVector(_m, area)
      c.area += area
    }
  }
  return [...all.values()]
    .filter(c => c.area > 1e-4)
    .map(({ sum, area, hue }) => ({
      at: sum.divideScalar(area),
      hue,
      size: Math.min(1.5, Math.sqrt(area / (2 * Math.PI))),
    }))
}
const worth = (g: Gleam) => (g.hue[0] + g.hue[1]) * g.size ** 2

/** The lights in the water of every room of a world, and of the ship that is in one of them. */
export class Gleams {
  readonly uniforms
  /** How many lights there is room for. The shader is written for as many. */
  readonly most: number
  private readonly roofs: readonly Roof[]
  private readonly assets: Assets
  private readonly fixed: number
  private ship?: {
    seat: Part
    parts: number
    lights: Gleam[]
    half: [number, number]
    mid: [number, number]
    top: number
  }
  private next = 0

  constructor(assets: Assets, sites: readonly Site[], roofs: readonly Roof[]) {
    this.assets = assets
    this.roofs = roofs.slice(0, ROOMS)
    this.most = this.roofs.length ? this.roofs.length * EACH + SHIP : 0
    const at = Array.from({ length: this.most }, () => new THREE.Vector4()),
      hue = Array.from({ length: this.most }, () => new THREE.Vector4())
    this.uniforms = {
      uGleamAt: { value: at },
      uGleamHue: { value: hue },
      uGleams: { value: 0 },
      /** The middle of the ship, and half her length and breadth. Then the way her bow points, and how high she is. No height is no ship. */
      uShipAt: { value: new THREE.Vector4(0, 0, 1, 1) },
      uShipWay: { value: new THREE.Vector3(1, 0, 0) },
    }
    const place = new THREE.Matrix4(),
      found = this.roofs.map((): Gleam[] => [])
    if (this.roofs.length)
      for (const s of sites) {
        const pieces = assets.scenery.get(`${s.key}@1`) ?? assets.scenery.get(`${s.key}@0`) ?? []
        if (!pieces.some(p => Object.hasOwn(BRIGHT, p.material))) continue
        place.compose(_a.set(s.x, s.y, s.z), _q.setFromAxisAngle(_b.set(0, 1, 0), s.yaw), _c.setScalar(s.scale))
        for (const g of gleamsOf(pieces, 1.3, place)) {
          const n = this.roofs.findIndex(
            r =>
              Math.abs(g.at.x - r.x) < r.half[0] &&
              Math.abs(g.at.z - r.z) < r.half[1] &&
              g.at.y > 0 &&
              g.at.y < r.y + r.high,
          )
          if (n >= 0) found[n].push(g)
        }
      }
    let n = 0
    found.forEach((all, room) => {
      for (const g of all.sort((a, b) => worth(b) - worth(a)).slice(0, EACH)) {
        at[n].set(g.at.x, g.at.y, g.at.z, g.size)
        hue[n++].set(...g.hue, room)
      }
    })
    this.fixed = this.uniforms.uGleams.value = n
  }

  /** Follows the ship that lies nearest, if she is under a roof. */
  update(sim: Sim, time: number, eye: THREE.Vector3) {
    if (!this.most) return
    if (time > this.next || time < this.next - 1) {
      this.next = time + 0.4
      this.find(sim, eye)
    }
    const { ship, fixed, uniforms: u } = this,
      from = ship && (sim.build.parts.get(ship.seat.id) === ship.seat ? sim.build : sim.berths.build)
    u.uShipWay.value.z = 0
    u.uGleams.value = fixed
    if (!ship || !from!.parts.has(ship.seat.id)) return
    const { pos, quat } = from!.worldPose(ship.seat.links[0]),
      fore = _a.set(0, 0, -1).applyQuaternion(quat),
      flat = Math.hypot(fore.x, fore.z) || 1,
      [fx, fz] = [fore.x / flat, fore.z / flat]
    u.uShipWay.value.set(fx, fz, pos.y + ship.top)
    u.uShipAt.value.set(
      pos.x + fx * ship.mid[0] - fz * ship.mid[1],
      pos.z + fz * ship.mid[0] + fx * ship.mid[1],
      ...ship.half,
    )
    for (const [n, g] of ship.lights.entries()) {
      _b.copy(g.at).applyQuaternion(quat).add(pos)
      u.uGleamAt.value[fixed + n].set(_b.x, _b.y, _b.z, g.size)
      u.uGleamHue.value[fixed + n].set(...g.hue, -1)
    }
    u.uGleams.value = fixed + ship.lights.length
  }
  private find(sim: Sim, eye: THREE.Vector3) {
    let best: { seat: Part; parts: Iterable<Part>; size: number } | undefined,
      least = 60
    const see = (
      parts: Iterable<Part> & { size?: number; length?: number },
      seat: Part | null | undefined,
      build = sim.build,
    ) => {
      if (!seat) return
      const { pos } = build.worldPose(seat.links[0]),
        d = Math.hypot(pos.x - eye.x, pos.z - eye.z)
      if (
        d >= least ||
        !this.roofs.some(r => Math.abs(pos.x - r.x) < r.half[0] + 8 && Math.abs(pos.z - r.z) < r.half[1])
      )
        return
      least = d
      best = { seat, parts, size: parts.size ?? parts.length ?? 0 }
    }
    for (const m of sim.vehicles.machines) if (m.marine.some(p => p.def.marine === 'hull')) see(m.parts, m.seat)
    for (const b of sim.berths.list)
      if (b.ship && b.find.berth?.floor === undefined)
        see(
          b.ship,
          b.ship.find(p => p.def.seat),
          sim.berths.build,
        )
    if (!best) this.ship = undefined
    else if (best.seat !== this.ship?.seat || best.size !== this.ship.parts)
      this.ship = this.measure(best.seat, best.parts, best.size)
  }
  /** The lights of a ship and how big she is, from where her wheel is. */
  private measure(seat: Part, parts: Iterable<Part>, size: number) {
    const { pos, quat } = seat.links[0],
      back = quat.clone().invert(),
      lights: Gleam[] = [],
      box = new THREE.Box3()
    for (const p of parts)
      for (const l of p.links) {
        const at = l.pos.clone().sub(pos).applyQuaternion(back),
          turn = back.clone().multiply(l.quat),
          place = new THREE.Matrix4().compose(at, turn, new THREE.Vector3(1, 1, 1)),
          pieces =
            this.assets.parts.get(`${p.def.id}#${l.index}@1`) ?? this.assets.parts.get(`${p.def.id}#${l.index}@0`) ?? []
        lights.push(...gleamsOf(pieces, 0.8, place))
        if (p.def.marine === 'hull')
          for (const { geometry } of pieces) {
            geometry.computeBoundingBox()
            box.union(geometry.boundingBox!.clone().applyMatrix4(place))
          }
      }
    // Nearest the water first: those are what is seen beneath her.
    lights.sort((a, b) => a.at.y - b.at.y - (a.size - b.size) * 2)
    const low = lights.filter(g => g.at.y > box.min.y + 0.4)
    return {
      seat,
      parts: size,
      lights: low.slice(0, SHIP),
      half: [(box.max.z - box.min.z) / 2, (box.max.x - box.min.x) / 2] as [number, number],
      mid: [-(box.max.z + box.min.z) / 2, (box.max.x + box.min.x) / 2] as [number, number],
      top: box.max.y,
    }
  }
}

/** For the shader of the water: what of a room is seen in it, looked at along `ray` from `from`, whose ripples lean by `lean`. */
export const gleamsText = (roofs: readonly Roof[], most: number) => `
  uniform vec4 uGleamAt[${most}], uGleamHue[${most}]; uniform int uGleams;
  uniform vec4 uShipAt; uniform vec3 uShipWay;
  /** Which room this is in, and how far it is to its walls that way. */
  float roomAt(vec3 from, vec3 ray, out float far){
    far=20.;
    int at=-1;
    float best=-7.;
    // An arch stands some way out from its room, and the water in it mirrors that room too.
    for(int i=0;i<${roofs.length};i++){
      vec2 d=uRoofHalf[i]-abs(from.xz-uRoofAt[i].xz);
      if(min(d.x,d.y)>best){
        best=min(d.x,d.y); at=i;
        vec2 t=(uRoofHalf[i]-sign(ray.xz)*(from.xz-uRoofAt[i].xz))/max(abs(ray.xz),vec2(1e-3));
        far=clamp(min(min(t.x,t.y),(uRoofAt[i].y-from.y)/max(ray.y,.02)),.5,40.);
        // A room that opens into another is as deep as the two of them, that way.
        ${roofs.flatMap((r, i) => (r.inner ? [`if(i==${i} && t.${r.out[0] ? 'x' : 'y'}<=far && dot(ray.xz,vec2(${r.out.map(v => v.toFixed(1)).join()}))>0.) far=min(far+${THROUGH.toFixed(1)},(uRoofAt[i].y-from.y)/max(ray.y,.02));`] : [])).join(' ')}
      }
    }
    return at<0 ? -2. : float(at);
  }
  /** How far it is along a ray to the side of the ship, or -1. She is taken for an oval with upright sides. */
  float toShip(vec3 from, vec3 ray){
    if(uShipWay.z<=0.) return -1.;
    vec2 a=from.xz-uShipAt.xy, w=uShipWay.xy;
    vec2 p=vec2(dot(a,w),a.y*w.x-a.x*w.y)/uShipAt.zw, d=vec2(dot(ray.xz,w),ray.z*w.x-ray.x*w.y)/uShipAt.zw;
    float A=dot(d,d)+1e-6, B=dot(p,d), C=dot(p,p)-1.04;
    float D=B*B-A*C;
    if(D<0.) return -1.;
    float t=(-B-sqrt(D))/A;
    return t>0. && from.y+t*ray.y<uShipWay.z ? t : C<0. ? .01 : -1.;
  }
  vec3 mirrored(vec3 from, vec3 eye, vec2 lean, out float sky){
    vec3 ray=reflect(-eye,normalize(vec3(lean.x,1.,lean.y)));
    ray.y=max(ray.y,.02);
    float far, room=roomAt(from,ray,far), side=toShip(from,ray), open=1.;
    vec3 sum=vec3(0.);
    sky=0.;
    #ifdef AIR
      vec3 size=uAirHigh-uAirLow, base=airLocal(from-uAirAt)-uAirLow, way=airLocal(ray);
      if(uAirOn>0.){
        if(side>=0.){
          // Her iron, in what light falls on it.
          sum=airFrom(clamp((base+way*max(side-.6,.2))/size,0.,1.),-way).rgb*.12;
          open=0.;
        } else {
          // What is seen at the wall is what falls on a face that is turned to it close by. A little of the way there is in it too.
          vec4 wall=airFrom(clamp((base+way*max(far-1.2,.3))/size,0.,1.),way), near=airFrom(clamp((base+way*far*.5)/size,0.,1.),way);
          sum=(wall.rgb*.7+near.rgb*.3)*(1.-smoothstep(.1,.7,wall.a));
          // Dull stone hardly shows, and what glows does.
          sum*=mix(.32,1.,smoothstep(.12,.9,sum.r));
          sky=smoothstep(.12,.6,wall.a);
        }
      }
    #endif
    float breeze=1.;
    #ifdef AIR
      breeze+=breath(from,uAirTime);
    #endif
    for(int i=0;i<${most};i++){
      if(i>=uGleams) break;
      vec4 hue=uGleamHue[i];
      if(hue.w>=0. && (abs(hue.w-room)>.5 || open==0.)) continue;
      vec4 at=uGleamAt[i];
      vec3 to=at.xyz-from;
      float d=length(to);
      // The slope that the water would need here to throw this light into the eye, and how much of it leans that way.
      vec3 h=eye+to/d;
      vec2 off=h.xz/h.y-lean;
      float wide=at.w/(2.*d), rough=.0021, all=rough+wide*wide;
      sum+=hue.rgb*(wide*wide/all)*exp(-dot(off,off)/(2.*all));
    }
    // Many at one place are brighter than one, and keep their color.
    return sum*breeze/(1.+.34*max(sum.r,sum.g));
  }
`
