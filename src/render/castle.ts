import * as THREE from 'three'
import type { Battle, Site } from '../core/battle.ts'
import type { Assets } from './assets.ts'
import type { Effects } from './effects.ts'

const _p = new THREE.Vector3(),
  _v = new THREE.Vector3(),
  FIRE = new THREE.Color(0xff7a1c),
  GOLD = new THREE.Color(0xffc94a),
  WATER = new THREE.Color(0x8fefff),
  GRAY = new THREE.Color(0xb9b2a4)
/** Flames that always face you: a flat shape whose edge is eaten away by rising noise. */
export const flames = () =>
  new THREE.ShaderMaterial({
    name: 'flames',
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { uT: { value: 0 }, uA: { value: 1 } },
    vertexShader:
      'varying vec2 vU; void main() { vU = uv; vec4 o = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0); vec3 s = vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), 1.0); vec3 right = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0])); vec3 at = o.xyz + right * position.x * s.x + vec3(0.0, position.y * s.y, 0.0); gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0); }',
    fragmentShader: `uniform float uT, uA; varying vec2 vU;
    float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
    float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
    void main() { vec2 p = vec2(vU.x * 2.0 - 1.0, vU.y); float a = n(vec2(p.x * 2.2, p.y * 2.6 - uT * 2.6)) * 0.6 + n(vec2(p.x * 5.0 + 7.0, p.y * 5.5 - uT * 4.4)) * 0.4;
      p.x += (a - 0.5) * 0.55 * p.y; float body = 1.0 - abs(p.x) / (0.78 * pow(1.0 - p.y, 0.62) * smoothstep(-0.12, 0.16, p.y) + 0.001); float f = body + (a - 0.62) * 1.5 * (0.25 + p.y); float on = smoothstep(0.02, 0.16, f) * smoothstep(1.0, 0.8, p.y);
      vec3 c = mix(vec3(1.0, 0.16, 0.02), vec3(1.0, 0.55, 0.08), smoothstep(0.1, 0.45, f)); c = mix(c, vec3(1.0, 0.82, 0.4), smoothstep(0.55, 1.05, f)); gl_FragColor = vec4(c * 1.25 * on * uA, on * 0.75 * uA); }`,
  })

export function fireGlow() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!,
    r = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  r.addColorStop(0, 'rgba(255,190,90,.75)')
  r.addColorStop(0.25, 'rgba(255,130,40,.28)')
  r.addColorStop(1, 'rgba(255,90,20,0)')
  g.fillStyle = r
  g.fillRect(0, 0, 128, 128)
  return new THREE.SpriteMaterial({
    name: 'beacon-glow',
    map: new THREE.CanvasTexture(c),
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  })
}

/** The parts of a castle that move, break or are bought: gate, beacon, ladders and defenses. */
export class CastleRenderer {
  private readonly gate: THREE.Group
  private readonly ladders: THREE.Group[]
  private readonly sites: {
    plot: THREE.Group
    made: THREE.Group
    turn: THREE.Object3D | null
    ring: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>
  }[]
  private readonly fire: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>
  private readonly glow: THREE.Sprite
  private readonly blazes: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>[]
  private shut = 0
  private readonly battle: Battle
  constructor(battle: Battle, assets: Assets, scene: THREE.Scene, skin: THREE.Material) {
    this.battle = battle
    const lamp = new THREE.MeshBasicMaterial({
      name: 'castle-glow',
      vertexColors: true,
      color: new THREE.Color(2.2, 2.2, 2.2),
    })
    const make = (name: string) => {
      const g = new THREE.Group()
      for (const p of assets.scenery.get(`castle-${name}@0`) ?? []) {
        const m = new THREE.Mesh(p.geometry, p.material === 'glow' ? lamp : skin)
        m.castShadow = p.material !== 'glow'
        m.receiveShadow = true
        g.add(m)
      }
      return g
    }
    const put = (name: string, at: THREE.Vector3) => {
      const g = make(name)
      g.position.copy(at)
      scene.add(g)
      return g
    }
    this.gate = put('portcullis', battle.gate!.pos)
    put('beacon', battle.beacon!.pos)
    this.ladders = battle.ladders.map(l => {
      const g = put('ladder', l.foot)
      g.visible = false
      return g
    })
    this.sites = battle.sites.map(s => {
      const plot = put('plot', s.pos),
        made = new THREE.Group()
      made.position.copy(s.pos)
      scene.add(made)
      let turn: THREE.Object3D | null = null
      if (s.kind === 'ballista') {
        turn = make('ballista-bow')
        turn.position.y = 1.1
        made.add(make('ballista-base'), turn)
      }
      if (s.kind === 'cauldron') {
        turn = make('cauldron-pot')
        turn.position.y = 1.5
        made.add(make('cauldron-base'), turn)
      }
      if (s.kind === 'stakes' || s.kind === 'font') made.add(make(s.kind))
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.98, 1.16, 40).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({
          name: 'site-ring',
          color: 0xffc94a,
          transparent: true,
          depthWrite: false,
          fog: false,
        }),
      )
      ring.position.copy(s.pos).y += 0.12
      scene.add(ring)
      return { plot, made, turn, ring }
    })
    const sheet = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0)
    this.fire = new THREE.Mesh(sheet, flames())
    this.fire.position.copy(battle.beacon!.pos).y += 2.6
    this.fire.renderOrder = 5
    this.fire.frustumCulled = false
    scene.add(this.fire)
    this.blazes = Array.from({ length: 9 }, () => {
      const m = new THREE.Mesh(sheet, flames())
      m.visible = false
      m.frustumCulled = false
      m.renderOrder = 5
      scene.add(m)
      return m
    })
    this.glow = new THREE.Sprite(fireGlow())
    this.glow.position.copy(this.fire.position).y += 1.8
    scene.add(this.glow)
  }
  update(dt: number, effects: Effects) {
    const { battle: b } = this,
      t = b.time,
      gate = b.gate!,
      beacon = b.beacon!,
      near = (k: number) => 1 - Math.exp(-k * dt)
    // Up while it is quiet, down with a clang when they come.
    const want = b.phase === 'wave' ? 1 : 0
    this.shut += (want - this.shut) * near(want ? 7 : 2.5)
    this.gate.visible = !gate.down
    const hit = b.on(gate, 'hurt') ? Math.sin(t * 90) * 0.05 : 0
    this.gate.position.set(gate.pos.x, gate.pos.y + (1 - this.shut) * 7.9, gate.pos.z + hit)
    this.gate.scale.y = 0.45 + this.shut * 0.55 // folded up into the room over the arch
    const life = beacon.health / beacon.max,
      big = beacon.down ? 0 : 0.45 + life * 0.55
    this.fire.visible = this.glow.visible = big > 0
    this.fire.scale.set(4.2 * big, 6.6 * big * (1 + Math.sin(t * 7) * 0.03), 1)
    this.fire.material.uniforms.uT.value = t
    this.glow.scale.setScalar(19 * big * (1 + Math.sin(t * 11) * 0.03 + Math.sin(t * 17) * 0.02))
    if (dt && big && Math.random() < 0.55)
      effects.mote(
        _p
          .copy(this.fire.position)
          .add(_v.set((Math.random() - 0.5) * 2, 1 + Math.random() * 3, (Math.random() - 0.5) * 2)),
        _v.set((Math.random() - 0.5) * 1.6, 3 + Math.random() * 3, (Math.random() - 0.5) * 1.6),
        Math.random() < 0.5 ? FIRE : GOLD,
        0.16,
        1.5,
      )
    if (dt && beacon.down && Math.random() < 0.5) effects.puff(this.fire.position, 1, 0.5, GRAY, 1.6, 2.5)
    b.ladders.forEach((l, i) => {
      const g = this.ladders[i],
        k = l.up * l.up
      g.visible = l.up > 0.01
      g.rotation.x = -(1 - k) * 1.35 - 0.1 * k
      g.position.set(l.foot.x, l.foot.y, l.foot.z + 0.1)
    })
    const me = b.of(b.me),
      buying = b.phase === 'rest'
    b.sites.forEach((s, i) => this.site(s, i, dt, effects, buying, me?.coins ?? 0))
    let n = 0
    for (const z of b.zones)
      if (z.kind === 'fire')
        for (let k = 0; k < 3; k++) {
          const m = this.blazes[n++]
          if (!m) break
          const a = k * 2.1 + z.id,
            fade = Math.min(1, (z.until - t) * 1.2, (t - z.born) * 6)
          m.visible = true
          m.position.set(z.at.x + Math.cos(a) * z.r * 0.5, z.at.y, z.at.z + Math.sin(a) * z.r * 0.4)
          m.scale.set(4.4, 3.4 * fade, 1)
          m.material.uniforms.uT.value = t + k * 3
          m.material.uniforms.uA.value = fade
        }
    for (; n < this.blazes.length; n++) this.blazes[n].visible = false
  }
  private site(s: Site, i: number, dt: number, effects: Effects, buying: boolean, purse: number) {
    const o = this.sites[i],
      { battle: b } = this,
      t = b.time,
      price = b.price(s),
      since = t - s.used,
      mends = s.kind === 'gate' || s.kind === 'beacon'
    o.plot.visible = !s.level && (!mends || (buying && price !== null))
    o.made.visible = s.level > 0
    const grow = s.kind === 'stakes' ? 1 : 0.92 + s.level * 0.12
    o.made.scale.setScalar(grow * (since < 0.35 && buying ? 0.7 + since * 0.86 : 1))
    if (s.kind === 'stakes') o.made.scale.y = 0.75 + s.level * 0.25
    o.ring.visible = buying && price !== null
    if (o.ring.visible) {
      const can = purse >= price!
      o.ring.material.color.setHex(can ? 0xffc94a : 0x9aa7b5)
      o.ring.material.opacity = can ? 0.65 + Math.sin(t * 4) * 0.3 : 0.45
      o.ring.scale.setScalar(s.level ? 1.5 : 1)
    }
    if (o.turn && s.kind === 'ballista') {
      o.turn.rotation.y +=
        Math.atan2(Math.sin(s.yaw - o.turn.rotation.y), Math.cos(s.yaw - o.turn.rotation.y)) * (1 - Math.exp(-7 * dt))
      o.turn.position.z = 0
      o.turn.children.forEach(c => {
        c.position.z = since < 0.4 && !buying ? 0.28 * (1 - since / 0.4) : 0
      })
    }
    if (o.turn && s.kind === 'cauldron') {
      const k = Math.max(0, 1 - Math.abs(since - 0.5) / 0.5)
      o.turn.rotation.x = buying ? 0 : -1.7 * k
      if (dt && !buying && since < 0.7)
        for (let n = 0; n < 7; n++)
          effects.mote(
            _p.set(s.pos.x + (Math.random() - 0.5) * 1.4, s.pos.y + 1.2, s.pos.z - 0.9),
            _v.set((Math.random() - 0.5) * 3, -9 - Math.random() * 6, -1.5 - Math.random() * 2),
            n % 2 ? FIRE : GOLD,
            0.8,
            0.6,
          )
      if (dt && s.level && Math.random() < 0.25)
        effects.mote(
          _p.set(s.pos.x + (Math.random() - 0.5), s.pos.y + 1.7, s.pos.z),
          _v.set(0, 1.5, 0),
          FIRE,
          0.22,
          0.6,
        )
    }
    if (dt && s.kind === 'font' && s.level && Math.random() < 0.12 + (since < 0.1 ? 0.5 : 0)) {
      const a = Math.random() * 6.283,
        r = since < 0.1 ? 4 : 1
      effects.mote(
        _p.set(s.pos.x + Math.cos(a) * r, s.pos.y + 0.6, s.pos.z + Math.sin(a) * r),
        _v.set(0, 1.2, 0),
        WATER,
        0.14,
        0.9,
      )
    }
  }
  built(s: Site, effects: Effects) {
    _p.copy(s.pos).y += 0.8
    effects.sparks(_p, 34)
    effects.puff(s.pos, 14, 2, GRAY, 0.7, 1.4)
  }
  /** The gate comes down in splinters. */
  smash(effects: Effects) {
    const g = this.battle.gate!.pos
    for (let i = 0; i < 8; i++) {
      _p.set(g.x - 3.5 + i, g.y + 1 + Math.random() * 5, g.z)
      effects.sparks(_p, 12)
      effects.puff(_p, 8, 3, GRAY, 1.3, 2.4)
    }
  }
  warm(on: boolean) {
    for (const o of [
      this.gate,
      ...this.ladders,
      this.fire,
      ...this.blazes,
      ...this.sites.flatMap(s => [s.plot, s.made, s.ring]),
    ])
      o.visible = on
  }
}
