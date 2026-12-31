import * as T from 'three'
import { spillway } from '../../core/engineering/canyon.ts'
import { NO_ROOFS } from '../../core/calm.ts'
import { waterHeight } from '../../core/water.ts'
import type { Effects } from '../effects.ts'

const foam = new T.Color(0xc7fbff)
const pos = new T.Vector3(),
  velocity = new T.Vector3()

// A cross-section starts at the lip with horizontal velocity. Travel time
// drives both the parabolic fall and the streaks carried down the sheet.
function sheet(t: { value: number }) {
  const g = new T.PlaneGeometry(1, 1, 47, 27)
  g.boundingSphere = new T.Sphere(new T.Vector3(0, -4.5, 2.4), 6.48)
  return new T.Mesh(
    g,
    new T.ShaderMaterial({
      uniforms: { t },
      side: T.DoubleSide,
      vertexShader: `
      uniform float t;
      varying vec4 fall;
      void main(){
        float time=uv.y*1.435;
        float phase=time-t+modelMatrix[3].x*.321;
        float band=uv.x*30.+.317*sin(phase*11.+uv.x*6.);
        float wave=.68*sin(band*2.+3.2*phase)+.32*sin(band*4.+phase*7.);
        float rim=smoothstep(.32,.5,abs(uv.x-.5));
        vec3 p=vec3((uv.x-.5)*(3.106+.14*wave*uv.y+.2*uv.y),-4.905*time*time,
          2.433*time+(.054+time*.108)*wave+.046*sin(phase*27.+uv.x*4.));
        fall=vec4(band+wave,phase,rim,uv.y);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }
    `,
      fragmentShader: `
      varying vec4 fall;
      void main(){
        float a=fall.x, v=fall.y;
        float y=fall.w;
        float ripple=sin(a*1.4+v*8.)+.61*sin(a*3.+v*13.)+.26*sin(a*6.-v*21.);
        float sparkle=smoothstep(.85,1.7,ripple);
        float edge=fall.z*.77+smoothstep(.67,.94,y)*.83+sparkle*.83;
        float top=1.-smoothstep(.03,.16,y);
        vec3 c=mix(vec3(.011,.248,.392),vec3(.056,.664,.784),.57+.23*ripple);
        c=mix(c,vec3(.836,.99,1.),clamp(edge+.31*top,0.,1.));
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    }),
  )
}

export class Spillway {
  private root = new T.Group()
  private t = { value: 0 }
  private next = 0
  constructor(scene: T.Scene) {
    const stream = sheet(this.t)
    for (const s of [-1, 1]) {
      const fall = stream.clone()
      fall.position.set(s * 2.142, -2.269, 1.083)
      this.root.add(fall)
    }
    this.root.position.copy(spillway)
    scene.add(this.root)
  }
  update(t: number, dt: number, eye: T.Vector3, e: Effects, visible: boolean) {
    const { x, z } = spillway
    const distance = (eye.x - x) ** 2 + (eye.z - z) ** 2
    this.root.visible = visible && distance < 149 ** 2
    if (!this.root.visible) return
    this.t.value = t
    if (distance > 62 ** 2 || (this.next -= dt) > 0) return
    this.next = 0.063
    for (const s of [-1, 1]) {
      for (let i = 0; i < 6; i++) {
        const q = x + 2.142 * s + (Math.random() - 0.5) * 3.146
        const r = z + 4.37 + Math.random() * 0.548
        pos.set(q, waterHeight(q, r, t, NO_ROOFS) + 0.077, r)
        velocity.set(2.1 * (Math.random() - 0.5), 0.43 + Math.random() * 2.474, 0.68 + Math.random() * 2.49)
        e.mote(pos, velocity, foam, 0.124 + 0.236 * Math.random(), 0.317)
      }
      e.puff(pos, 1, 1.39, foam, 0.454, 0.77)
      e.splash(pos, t, 'ripple')
    }
  }
}
