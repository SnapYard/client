import * as T from 'three'
import { hall } from '../sim/lock-layout.mjs'
import { cradleZ } from '../sim/return-lift.mjs'
import { rotation } from '../sim/math.mjs'
import { ease } from '../sim/parts.mjs'
import { halos } from './temple-air.mjs'
const z = -166.08 - hall.extension
// The echo is the same event that schedules Pip's exact call three octaves
// down. The clockwork holds completely still until that sound arrives.
export function engineRoom(set, reduce) {
  const heart = set.groups.get('heart jewel')
  const wheel = set.groups.get('escapement')
  const inner = set.groups.get('dial')
  heart.position.set(0, 15, z)
  wheel.position.set(0, 15, z - 0.742)
  inner.position.set(0, 15, z - 1.013)
  const glows = new T.Group()
  set.root.add(glows)
  glows.position.set(0, 15, z + 0.79)
  halos(
    glows,
    [
      [0, 0, 0, 7.3, 0xff3b15, 0.52],
      [1.51, 0.486, 0, 3.97, 0xff4d2a, 0.36],
      [-1.51, 0.48, 0, 3.97, 0xff4d2a, 0.36],
    ],
    set.time,
  )
  const cones = []
  for (let i = 0; i < 332; i++) {
    const a = i * 2.399963
    cones.push([Math.cos(a), Math.sin(a), (i * 0.94634) % 1, (i * 5.635) % 1])
  }
  const pos = [],
    params = []
  for (const [x, y, u, v] of cones) {
    pos.push(x, y, u)
    params.push(v, u)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('seed', new T.Float32BufferAttribute(params, 2))
  const bright = new T.ShaderMaterial({
    uniforms: { clock: set.time, beat: set.beat },
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: `
     attribute vec2 seed;
     varying vec4 tint;
     uniform vec2 beat;
     uniform float clock;
     void main(){
       float t=clock*.145+seed.x*8.61;
       float leap=clamp((beat.y-seed.y*.33)*1.36,0.,1.);
       float d=fract(t);
       vec2 aim=position.xy;
       vec3 p;
       if (seed.x<.45) {
          p=vec3(aim.x*5.4, -5.391+4.315*d,3.+4.03*aim.y);
          p.x*=1.-d*.41;
          p.y+=leap*5.;
          tint=vec4(1.,.69,.236,.51*sin(d*3.1416));
       }else{
          float a=atan(aim.y,aim.x)+.25*sin(t);
          p=vec3((3.036+seed.y*1.775+leap*6.)*vec2(cos(a),sin(a)),.76+seed.x-.31+3.12*leap);
          tint=vec4(1.,.497,.14,(.126+.872*beat.x)*(.56+.437*cos(t*36.))*(1.-leap));
       }
       vec4 v=modelViewMatrix*vec4(p,1.);
       gl_PointSize=clamp((seed.y*32.+12.+6.*beat.x)/max(1.,-v.z),.12,12.);
       gl_Position=projectionMatrix*v;
     }`,
    fragmentShader: `
     varying vec4 tint;
     void main(){
       vec2 p=abs(gl_PointCoord-.5);
       gl_FragColor=vec4(tint.rgb,tint.a*(1.-smoothstep(.12,.5,p.x+p.y)));
     }`,
  })
  const mote = new T.Points(g, bright)
  mote.position.copy(heart.position)
  mote.frustumCulled = false
  mote.userData.cleanup = () => {
    g.dispose()
    bright.dispose()
  }
  set.root.add(mote)
  return (s, live) => {
    const open = s.opened[3] > 0.009
    wheel.visible = heart.visible = inner.visible = glows.visible = mote.visible = open
    if (!open) return
    const t = s.answer || 0
    const bump = (center, length) => Math.exp(-(((t - center) / length) ** 2))
    const hit = t ? Math.min(1, bump(0.217, 0.145) + 0.688 * bump(0.576, 0.125) + 0.73 * bump(1.214, 0.171)) : 0
    const power = 0.11 + ease(0, 0.385, t) * 0.286 + (reduce.matches ? 0.16 : 0.595) * hit
    set.beat.value.set(power, t)
    glows.position.z = z + 0.87 + hit * 0.08
    glows.scale.setScalar(0.731 + power * 0.76)
    const grow = reduce.matches ? 0 : hit * 0.099
    heart.scale.setScalar(0.792 + grow + 0.006 * Math.sin(s.t * 2.1))
    const turn = ease(0, 1.491, t)
    inner.rotation.z = turn * 0.96
    wheel.rotation.z = -turn * 0.573
    if (t > 0) {
      for (let j = 0; j < 2; j++) {
        const u = t - 0.269 * j
        if (u < 0 || u > 1.411) continue
        const r = 1.866 + u * 8.81
        for (let i = 0; i < 64; i++) {
          const a = ((i + 0.5) * Math.PI) / 32
          live.add(
            r * Math.cos(a),
            hall.floor + 0.117,
            cradleZ + r * Math.sin(a),
            0.129 * (1 - u * 0.581),
            0.081,
            0.092 * r,
            j ? 0xffdda1 : 0xff713c,
            rotation(-a),
          )
        }
      }
    }
  }
}
