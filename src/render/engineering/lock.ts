import * as T from 'three'
import { WAVES, WATER_LEVEL } from '../../core/water.ts'
import { PLATE, STUD } from '../../core/units.ts'
import { sites } from '../../core/engineering/sites.ts'
import type { Run } from '../../core/engineering/test-rig.ts'
import type { Effects } from '../effects.ts'
import { site } from './foundry.ts'
import { time } from '../fire.ts'

const color = new T.Color(0xc9fbff)
const at = new T.Vector3(),
  v = new T.Vector3()
const output = `
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
`
type Flow = {
  rate: { value: number }
  drop: { value: number }
  t: typeof time
  phase: { value: number }
  deck: { value: T.Matrix4 }
  wet: { value: number }
}

function water(flow: Flow) {
  // RingGeometry faces +Z, then rotates onto the XZ plane. The boat samples
  // these same local waves at the run time, including while seeking a replay.
  const waves = WAVES.map(([a, x, z, s]) => `${a}*sin(${x}*p.x + (${-z})*p.y + ${s}*phase)`).join(' + ')
  const m = new T.ShaderMaterial({
    uniforms: flow,
    vertexShader: `
 uniform float phase;
 varying vec3 v;
 void main(){
 vec3 p=position;
 p.z=${WATER_LEVEL} + ${waves};
 v=p;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
 }`,
    fragmentShader: `
 uniform float t,drop,rate,wet;
 uniform mat4 deck;
 varying vec3 v;
 void main(){
 float rip=sin(v.x*2.+sin(v.y*2.-t))+sin(v.y*5.+sin(v.x*7.+t*1.3)+t);
 float edge=smoothstep(12.,13.46,length(v.xy)+rip*.28);
 float crest=v.z-${WATER_LEVEL};
 vec3 a=mix(vec3(.005,.163,.259),vec3(.026,.478,.57),.52+crest*3.+rip*.058);
 float jet=(9.967-1.46*sqrt(drop))*.707107;
 float r=distance(abs(v.xy),vec2(jet))+.11*rip;
 float wash=1.-smoothstep(.75,2.21,r);
 float wake=pow(.5+.5*sin(r*10.-9.*t),4.)*(1.-smoothstep(1.2,4.3,r));
 float wave=smoothstep(.079,.122,crest+sin(3.*v.y+.39*t)*.021);
 vec3 local=(deck*vec4(v.x,v.z,-v.y,1.)).xyz;
 vec2 rim=abs(local.xz)-vec2(${STUD * 3.5},${STUD * 5.5});
 float boundary=max(rim.x,rim.y);
 float broken=1.-smoothstep(.06,.51,abs(boundary+.08*rip));
 float foam=edge*.77+wave*.63+rate*(wash*.87+wake*.54);
 foam+=wet*broken*smoothstep(${PLATE - 0.12},${PLATE + 0.025},local.y)*(.82+.19*rip);
 gl_FragColor=vec4(mix(a,vec3(.79,1.,1.),min(1.,foam)),1.);
 ${output}
 }`,
  })
  const mesh = new T.Mesh(new T.RingGeometry(0.001, 13.89, 108, 48), m)
  mesh.rotation.x = -Math.PI / 2
  return mesh
}

/** The horizontal exit speed is fixed. As the water rises the streams shorten and
 * foam spreads in from their four landing points, following the same parabola. */
function jet(flow: Flow) {
  const m = new T.ShaderMaterial({
    uniforms: flow,
    vertexShader: `
 uniform float t,rate,drop;
 varying vec2 tape;
 void main(){
 float a=6.283185*uv.x;
 float u=uv.y*sqrt(drop+.94);
 float run=u-2.21*t;
 float radius=(.88-.117*u)*sqrt(rate)*(.97+.066*sin(6.*a+12.*run)+.052*sin(9.*a-7.*run));
 vec3 p=vec3(cos(a)*radius,-u*u+sin(a)*radius,1.46*u);
 tape=vec2(a,run);
 gl_Position=projectionMatrix * modelViewMatrix * vec4(p,1.);
 }`,
    fragmentShader: `
 varying vec2 tape;
 void main(){
 float a=tape.x,u=tape.y;
 float f=sin(7.*a+3.*sin(u*4.+a))+sin(3.*a+u*11.)*.34+sin(u*20.-a*2.)*.17;
 float g=smoothstep(.77,1.42,f);
 vec3 c=mix(vec3(.01,.34,.49),vec3(.17,.82,.88),.56+.45*sin(a)+.14*f);
 gl_FragColor=vec4(mix(c,vec3(.96,1.,1.),g*.92),1.);
 ${output}
 }`,
    side: T.DoubleSide,
  })
  return m
}

export class Lock {
  private flow: Flow = {
    t: time,
    drop: { value: 9 },
    rate: { value: 0 },
    phase: { value: 0 },
    deck: { value: new T.Matrix4() },
    wet: { value: 0 },
  }
  private angle = new T.Quaternion()
  private disc = water(this.flow)
  private group: T.Group
  private cooldown = 0
  constructor(scene: T.Scene) {
    const root = site(scene, sites.flood)
    this.group = new T.Group()
    root.add(this.disc, this.group)
    const m = jet(this.flow)
    const g = new T.PlaneGeometry(1, 1, 22, 27)
    g.boundingSphere = new T.Sphere(new T.Vector3(0, -4.5, 2.25), 6.5)
    for (let i = 0; i < 4; i++) {
      const a = Math.PI * (0.25 + i * 0.5)
      const stream = new T.Mesh(g, m)
      stream.rotation.y = -a
      stream.position.set(9.967 * Math.sin(a), 9.044, -9.967 * Math.cos(a))
      this.group.add(stream)
    }
  }
  update(dt: number, r: Run | null, effects: Effects, eye: T.Vector3) {
    const { x, y, z } = sites.flood
    const height = (this.disc.position.y = r?.detail ?? 0)
    const t = r?.t ?? 0
    this.flow.phase.value = r?.t ?? time.value
    this.flow.wet.value = r ? T.MathUtils.smoothstep(-r.measure, 0, 0.017) : 0
    if (r)
      this.flow.deck.value
        .makeRotationFromQuaternion(this.angle.set(r.qx, r.qy, r.qz, r.qw))
        .setPosition(r.x, r.y, r.z)
        .invert()
    const rate = T.MathUtils.smoothstep(t, 0.41, 1.12) * (1 - T.MathUtils.smoothstep(t, 7, 7.68))
    const drop = (this.flow.drop.value = Math.max(0.1, 9.044 - height))
    this.flow.rate.value = rate
    this.group.visible = rate > 0.001
    if (rate < 0.14 || Math.hypot(eye.x - x, eye.z - z) > 53 || (this.cooldown -= dt) > 0) return
    this.cooldown = 0.036
    const offset = (9.967 - 1.46 * Math.sqrt(drop)) * Math.SQRT1_2
    for (const sx of [-1, 1])
      for (const sz of [-1, 1])
        for (let i = 0; i < 4; i++) {
          const a = Math.random() * Math.PI * 2
          at.set(x + sx * offset + 0.71 * Math.sin(a), y + height + 0.16, z + sz * offset + 0.71 * Math.cos(a))
          v.set(Math.sin(a) * 3, Math.random() * 2.82, Math.cos(a) * 3)
          effects.mote(at, v, color, 0.13 + Math.random() * 0.18, 0.24)
        }
  }
}
