// The moving cut of each shin through y=0 drives the surface. A wake stays
// where it was struck while the next step travels forward.
import * as T from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'
import { Batch, block } from './mesh.mjs'
import { ease, clamp, mix } from '../sim/parts.mjs'
import { TAU, rotation, at } from '../sim/math.mjs'
import { footPose, swingSeconds, stepSeconds, tracks, riseSeconds } from '../sim/titan.mjs'
import { bump } from '../sim/stride.mjs'

const maps = () => Array.from({ length: 4 }, () => new T.Vector4())
const noise = (() => {
  let a = 5043
  const n = 128,
    data = new Uint8Array(n * n * 4)
  for (let i = 0; i < data.length; i++) {
    a = (Math.imul(1664525, a) + 1013904223) >>> 0
    data[i] = a >>> 24
  }
  const v = new T.DataTexture(data, n, n, T.RGBAFormat)
  v.magFilter = T.LinearFilter
  v.minFilter = T.LinearMipMapLinearFilter
  v.wrapS = v.wrapT = T.RepeatWrapping
  v.generateMipmaps = true
  v.needsUpdate = true
  return v
})()
const surface = {
  name: 'Rolling sea',
  uniforms: {
    color: { value: null },
    textureMatrix: { value: null },
    tDiffuse: { value: null },
    clock: { value: 0 },
    scatter: { value: null },
    foot: { value: maps() },
    ring: { value: maps() },
    shell: { value: new T.Vector4() },
    rise: { value: 0 },
  },
  vertexShader: `
    uniform mat4 textureMatrix;
    varying vec4 projected;
    varying vec3 sea;
    varying float crest;
    varying vec2 grade;
    uniform vec4 ring[4];
    uniform vec4 foot[4];
    uniform float clock;
    uniform float rise;
    uniform vec4 shell;
    void main(){
      projected=textureMatrix*vec4(position,1.);
      sea=(modelMatrix*vec4(position,1.)).xyz;
      vec2 p=sea.xz;
      float t=clock;
      float s=.37*sin(dot(p,vec2(.124,.101))+1.23*t)
              +.257*sin(dot(p,vec2(.045,-.18))-.81*t)
              +.098*sin(dot(p,vec2(.28,-.106))+1.69*t);
      grade=vec2(.124,.101)*.37*cos(dot(p,vec2(.124,.101))+1.23*t)
        +vec2(.045,-.18)*.257*cos(dot(p,vec2(.045,-.18))-.81*t)
        +vec2(.28,-.106)*.098*cos(dot(p,vec2(.28,-.106))+1.69*t);
      float h=0.;
      for(int i=0;i<4;i++){
        vec4 v=ring[i];
        vec2 radial=p-v.xy;
        float dist=max(.001,length(radial));
        float r=dist-v.z;
        float strength=v.w*exp(-r*r*.0128);
        float wave=strength*cos(r*.438);
        h+=wave;
        grade+=1.19*(radial/dist)*(-wave*r*.0256-.438*strength*sin(r*.438));
        vec2 fd=p-foot[i].xy;
        float nearD=max(.001,length(fd));
        float d=nearD-8.65;
        float bow=foot[i].w*.838*exp(-d*d*.047);
        h+=bow;
        grade-=1.375*bow*(fd/nearD)*d*.094;
      }
      float hull=length((p-shell.xy)*vec2(1.32,.96))-(60.+rise*43.);
      float collar=shell.w*1.266*exp(-hull*hull*.005);
      h+=collar*cos(hull*.34);
      grade-=1.06*collar*(.34*sin(hull*.34)+.01*hull*cos(hull*.34))*normalize((p-shell.xy)*vec2(1.7424,.9216)+.0001);
      sea.y+=s+1.5*h;
      crest=h;
      gl_Position=projectionMatrix*viewMatrix*vec4(sea,1.);
    }`,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform sampler2D scatter;
    uniform vec4 foot[4];
    uniform vec4 shell;
    uniform float clock;
    varying vec4 projected;
    varying vec3 sea;
    varying float crest;
    varying vec2 grade;
    void main(){
      vec3 eye=normalize(cameraPosition-sea);
      float dist=length(cameraPosition-sea);
      vec2 p=sea.xz;
      vec2 slide=clock*vec2(-.46,.16);
      vec3 a=texture2D(scatter,(p+slide)*vec2(.00095,.0028)).xyz-.5;
      vec3 b=texture2D(scatter,(p-slide.yx)*vec2(.00283,.0076)).xyz-.5;
      vec3 c=texture2D(scatter,(p+slide*2.)*vec2(.0083,.0131)).xyz-.5;
      vec3 n=normalize(vec3(-grade.x,1.,-grade.y));
      n=normalize(n+vec3(a.x*.15+b.x*.085+c.x*.068,0.,a.y*.113+b.y*.114+c.y*.075));
      float noise=a.z+b.z*.7+c.z*.43;
      float f=pow(1.-max(0.,dot(n,eye)),3.);
      float shadow=0.;
      float froth=crest*.765;
      vec2 sp=(p-shell.xy);
      float under=length((sp-vec2(-.385,.371)*shell.z)*vec2(1.35,1.));
      float umbra=(1.-smoothstep(34.,84.,under));
      float fringe=length(max(abs(sp)-vec2(38.,54.),vec2(0.)));
      froth+=shell.w*(1.-smoothstep(3.,11.,fringe))*.63;
      for(int i=0;i<4;i++){
        vec2 offset=(foot[i].xy-p)*vec2(1.,.878);
        float d=length(offset);
        float h=foot[i].w;
        shadow+=foot[i].z*(1.-smoothstep(3.,23.,d));
        froth+=h*(1.-smoothstep(5.,16.,d))*.73;
      }
      vec3 shallow=vec3(.027,.512,.573);
      vec3 deep=vec3(.011,.156,.302);
      vec3 base=mix(deep,shallow,clamp(.48+noise*.284+.18*sin(dot(p,vec2(.025,.021)))-.41*f,0.,1.));
      base*=1.-.42*umbra-min(.41,.38*shadow);
      vec2 uv=projected.xy/projected.w;
      vec2 ripple=n.xz*vec2(.197,.263)+vec2(a.z,b.z)*.02;
      vec3 bounce=texture2D(tDiffuse,clamp(uv+ripple,vec2(.001),vec2(.999))).rgb;
      vec3 seaColor=mix(base,bounce*vec3(.6,.936,1.),min(.85,.214+f*.75));
      vec3 sun=normalize(vec3(.42,.76,-.33));
      float glitter=pow(max(0.,dot(n,normalize(eye+sun))),162.);
      float sparkle=pow(max(0.,dot(n,normalize(eye+normalize(vec3(-.81,.434,.16))))),296.);
      seaColor+=vec3(1.,.97,.83)*(glitter*.51+sparkle*.56);
      float foam=smoothstep(.384,.838,froth+noise*.582);
      float lather=smoothstep(.32,.58,froth*.803+noise*.342);
      seaColor=mix(seaColor,vec3(.338,.966,1.),lather*.67);
      seaColor=mix(seaColor,vec3(.89,1.,1.),foam*.914);
      float mist=smoothstep(233.,1270.,dist);
      gl_FragColor=vec4(mix(seaColor,vec3(.69,.877,.946),mist),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
}
function grid() {
  const g = new T.PlaneGeometry(2, 2, 108, 108)
  const a = g.attributes.position
  // A uniform, world-aligned center keeps the water under the feet
  // stationary when the outer ring recentres beneath the walking rig.
  const lane = x => {
    const n = Math.round(x * 54)
    return n * 2.75 + Math.sign(n) * 1940 * Math.pow(Math.max(0, Math.abs(n) - 40) / 14, 4.7)
  }
  for (let i = 0; i < a.count; i++) a.setXYZ(i, lane(a.getX(i)), lane(a.getY(i)), 0)
  return g
}
const firmament = new T.SphereGeometry(1, 32, 16)
const atmosphere = new T.ShaderMaterial({
  uniforms: { noiseTex: { value: noise }, time: { value: 0 } },
  side: T.BackSide,
  depthWrite: false,
  fog: false,
  vertexShader: `varying vec3 ray;
    void main(){
      ray=position;
      vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
      gl_Position=p.xyww;
    }`,
  fragmentShader: `varying vec3 ray;
    uniform sampler2D noiseTex;
    uniform float time;
    float cloud(vec2 p){
      return texture2D(noiseTex,p*.00661).x;
    }
    void main(){
      vec3 r=normalize(ray);
      float haze=smoothstep(-.015,.415,r.y);
      vec3 high=mix(vec3(.078,.415,.827),vec3(.039,.187,.52),smoothstep(.4,.98,r.y));
      vec3 col=mix(vec3(.705,.88,.954),high,pow(haze,.482));
      col+=vec3(1.,.82,.46)*.31*pow(max(0.,dot(r,normalize(vec3(-.86,.23,.325)))),19.);
      // Shallow banks of trade-wind cloud. Their brighter edge faces the sun.
      vec2 uv=r.xz/(max(.003,r.y)+.054)*1.586+vec2(time*.014,-time*.009);
      vec3 n=texture2D(noiseTex,uv*.0083).xyz;
      vec3 j=texture2D(noiseTex,uv*.0193-.0179*n.xy).xyz;
      float d=dot(n,vec3(.44,.11,.1))+dot(j,vec3(.15,.07,.09))+cloud(uv*11.2)*.04;
      float w=smoothstep(.541,.731,d)*smoothstep(.004,.21,r.y);
      vec3 warm=mix(vec3(.847,.927,.975),vec3(1.,.956,.856),clamp(n.x-.165,0.,1.));
      col=mix(col,warm,.804*w);
      float horizon=pow(max(0.,dot(r,normalize(vec3(-.65,.35,.122)))),6.);
      col+=vec3(.74,.57,.31)*horizon*.16;
      gl_FragColor=vec4(col,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
})
const spray = new T.MeshBasicMaterial({ color: 0xffffff })
const splashGeo = new T.IcosahedronGeometry(0.5, 0)
const rand = i => {
  const x = Math.sin(i * 42.179 + 29.87) * 38343.17
  return x - Math.floor(x)
}
const jets = Array.from({ length: 212 }, (_, j) => ({
  angle: TAU * rand(j * 5),
  delay: rand(j * 5 + 1),
  speed: rand(j * 5 + 2),
  size: rand(j * 5 + 3),
  wind: rand(j * 5 + 4),
}))
// Find the first contact of the leading edge on descent, rather than
// triggering a generic effect at the instant the body's animation loops.
const cycles = tracks.map(([, , offset], i) => {
  const base = riseSeconds - 0.16 + (1 + offset) * stepSeconds
  const sole = sec => {
    const f = footPose(base + sec, i)
    let low = { y: Infinity }
    for (const x of [-9.095, 9.095])
      for (const z of [-12.565, 9.325]) {
        const edge = at(f.p, f.q, x, -5.6, z)
        if (edge.y < low.y) low = edge
      }
    return { f, low }
  }
  const cross = (lo, hi, falling) => {
    for (let j = 0; j < 20; j++) {
      const mid = (lo + hi) * 0.5
      if (sole(mid).low.y < 0 !== falling) lo = mid
      else hi = mid
    }
    return (lo + hi) * 0.5
  }
  const entry = cross(0.484 * swingSeconds, swingSeconds, true)
  const { f } = sole(entry)
  const back = (f.p.z - f.to.z) / (f.from.z - f.to.z)
  // Cache the pose at which every droplet detaches. Its velocity after
  // that point is independent of the next step and the frame rate.
  const exit = cross(0, 0.475 * swingSeconds, false)
  const streams = jets.slice(0, 137).map(j => {
    const dt = exit + j.delay * (entry - exit)
    const plant = sole(dt).f
    const x = Math.sin(j.angle) * 9.04
    const local = at(plant.p, plant.q, x, -5.506, -1.57 + 10.86 * Math.cos(j.angle))
    return {
      j,
      dt,
      x: local.x,
      y: local.y,
      z: local.z - plant.p.z,
      lag: (plant.p.z - plant.to.z) / (plant.from.z - plant.to.z),
    }
  })
  return { entry, exit, back, shift: f.p.x - f.to.x, streams }
})
export class Sea {
  constructor(parent, deck, frames) {
    this.splashes = []
    const sky = new T.Mesh(firmament, atmosphere)
    sky.frustumCulled = false
    sky.renderOrder = -100
    parent.add(sky)
    const small = matchMedia('(pointer:coarse)').matches
    const water = (this.water = new Reflector(grid(), {
      shader: surface,
      textureWidth: small ? 384 : 640,
      textureHeight: small ? 240 : 384,
      clipBias: 0.00001,
      multisample: 0,
    }))
    water.rotation.x = -Math.PI * 0.5
    water.frustumCulled = false
    parent.add(water)
    this.u = water.material.uniforms
    this.u.scatter.value = noise
    const drops = (this.drops = new Batch(parent, 1408, splashGeo, spray, true))
    const scope = this
    const render = water.onBeforeRender
    water.onBeforeRender = function (...args) {
      // A half-resolution reflection only needs the large exterior.
      const details = scope.detail?.visible
      const was = details ? frames.map(m => m.visible) : null
      const on = deck.visible,
        shape = frames.map(m => m.geometry)
      try {
        deck.visible = false
        if (details) {
          scope.detail.visible = false
          for (const [i, m] of frames.entries()) m.visible = i !== 13 && i !== 14
        }
        for (const m of frames) m.geometry = block
        drops.mesh.visible = false
        return render.apply(this, args)
      } finally {
        deck.visible = on
        if (details) {
          scope.detail.visible = true
          for (let i = 0; i < frames.length; i++) frames[i].visible = was[i]
        }
        for (let i = 0; i < frames.length; i++) frames[i].geometry = shape[i]
        drops.mesh.visible = true
      }
    }
  }
  sync(rig, t, worldTime) {
    const u = this.u,
      drops = this.drops
    const root = rig[0].p
    this.water.position.z = Math.round(root.z / 2.75) * 2.75
    u.clock.value = worldTime
    atmosphere.uniforms.time.value = worldTime
    u.shell.value.set(root.x, root.z, root.y, 0.35 * (1 - ease(2, 7, t)) + 0.72 * bump(0.73, 2.44, 6.87, t))
    u.rise.value = ease(1.21, 6.76, t)
    for (let i = 0; i < 4; i++) {
      const f = rig[i * 3 + 3],
        shin = rig[i * 3 + 2]
      const { entry, exit, streams, back, shift } = cycles[i]
      const knee = at(shin.p, shin.q, 0, 14.5, 0)
      const a = f.p,
        b = knee
      const k = clamp(-a.y / Math.max(0.01, b.y - a.y), 0, 1)
      const x = mix(a.x, b.x, k),
        z = mix(a.z, b.z, k)
      const time = f.elapsed
      const wet = 1 - ease(0.3, 5.71, a.y)
      const up = 1 - ease(2.5, 10.2, a.y)
      const advancing = f.cycle >= 0 ? bump(entry - 0.124, entry + 0.235, entry + 1.174, time) : 0
      const intensity = wet * mix(0.48, 1, ease(1, 3, t)) + advancing
      u.foot.value[i].set(x, z, 0.52 + 0.48 * up, intensity)
      const age = f.cycle < 0 ? -1 : time - entry
      if (age >= 0 && age < 0.22 && this.splashes[i]?.cycle !== f.cycle)
        this.splashes[i] = { cycle: f.cycle, time: t - age, x, z }
      const strikeX = f.to.x + shift
      const strikeZ = mix(f.to.z, f.from.z, back) + 2.7
      const impact = age < 0 ? 0 : 1.29 * ease(0, 0.209, age) * (1 - ease(0.482, 4.81, age))
      u.ring.value[i].set(strikeX, strikeZ, 8 + Math.max(0, age) * 13.6, impact)
      // A short, dense curtain at contact, then larger, slower drops
      // punching outwards above it. The planted leg does not drag the wake.
      if (age > -0.027 && age < 2.279) {
        for (const j of jets) {
          const sec = age - j.delay * 0.396 + 0.028
          if (sec <= 0) continue
          const v = 11 + j.speed * 22
          const y = v * sec - 18.6 * sec * sec
          if (y < -0.1) continue
          const r = 8.1 + sec * (8 + 14 * j.wind)
          const size = (0.36 + j.size ** 1.67 * 2.06) * (1 - 0.72 * ease(0.151, 1.68, sec))
          const c = j.wind > 0.48 ? 0xf4ffff : j.wind > 0.14 ? 0xaff6fb : 0x51cdd8
          const s = Math.sin(j.angle),
            d = Math.cos(j.angle)
          const z = strikeZ + (f.to.z - strikeZ) * j.delay * 0.64
          drops.add(
            strikeX + s * r,
            y,
            z + d * r * 0.976 - sec * 3.86,
            size,
            size * (1 + v * 0.037),
            size * 0.856,
            c,
            rotation(j.angle, Math.atan2(8 + 14 * j.wind, v - 37.2 * sec), 0),
          )
        }
        for (let k = 0; k < 69; k++) {
          const j = jets[k]
          const sec = age - j.delay * 0.192
          if (sec < 0 || sec > 0.911) continue
          const q = 4 * sec * (0.911 - sec)
          const a = (k * TAU) / 69
          const r = 8.38 + sec * (9 + 6 * j.wind)
          const h = q * (4.735 + 8 * j.speed)
          drops.add(
            strikeX + r * Math.sin(a),
            0.32 * h,
            strikeZ - 3.111 * sec + Math.cos(a) * r,
            2.884,
            h,
            2.31,
            k % 4 === 0 ? 0xf5ffff : 0xa3eff1,
            rotation(a, 0.317 + sec * 0.71),
          )
        }
      }
      if (f.cycle >= 0 && time > exit - 0.05 && time < entry + 1.5) {
        for (const { j, dt, x, y, z, lag } of streams) {
          const elapsed = time - dt
          if (elapsed < 0 || elapsed > 1.59) continue
          const h = y + (2.19 + 6.59 * j.speed) * elapsed - 16.23 * elapsed * elapsed
          if (h < -0.06) continue
          const size = 0.41 + j.size * 0.884
          const d = Math.max(0.14, 1 - elapsed * 0.63)
          const stream = mix(f.to.z, f.from.z, lag) + z - elapsed * (6.26 + 4.413 * j.wind)
          drops.add(
            x + Math.sin(j.angle) * elapsed * 1.65,
            h,
            stream,
            size * d,
            size * (1.8 + 2.69 * elapsed),
            size * 0.76 * d,
            j.size > 0.632 ? 0xe8ffff : 0x89e5f2,
            rotation(0, -0.25 - 0.29 * elapsed),
          )
        }
      }
    }
    // Water drains from the edge that actually rises first.
    if (t > 0.74 && t < 5.5)
      for (let i = 0; i < jets.length; i++) {
        const j = jets[i]
        for (const side of [-1, 1]) {
          const z = (j.wind - 0.5) * 105
          const source = at(root, rig[0].q, side * 43.74, -8.81, z)
          const age = t - 2.21 - z * 0.015 - j.delay * 1.64
          const y = source.y - 17 * age * age
          if (age < 0 || y <= 0 || age > 1.58) continue
          const w = 1.623 * j.size + 0.22
          drops.add(
            source.x + side * age * 3.28,
            y,
            source.z,
            w,
            Math.min(y * 2, 1.2 + age * 5.47),
            0.89,
            0xa7eff7,
            rotation(0, 0, side * 0.085),
          )
        }
      }
    // The brow and chin leave the water before the broad part of the
    // shell. Draining arcs mark that movement in the first two seconds.
    if (t > 1.33 && t < 4.66) {
      const head = rig[14]
      for (const j of jets) {
        const d = t - 1.676 - j.delay * 1.409
        if (d <= 0 || d >= 1.53) continue
        const edge = j.speed > 0.55
        const source = at(
          head.p,
          head.q,
          edge ? (j.size > 0.5 ? 12.98 : -12.98) : (j.wind - 0.5) * 21.09,
          edge ? -2 : -7.35,
          edge ? (j.wind - 0.5) * 19 - 4.6 : -16.53,
        )
        const y = source.y - 19.184 * d * d
        if (y < 0.2) continue
        const s = 0.38 + 1.06 * j.size
        drops.add(
          source.x * (1 + 0.11 * d),
          y,
          source.z + 3.29 * d,
          s * 0.74,
          Math.min(2 * y, s * (1.18 + d * 4.556)),
          s,
          0xbeeff4,
          rotation(0, -0.172),
        )
      }
    }
    drops.finish()
  }
}
