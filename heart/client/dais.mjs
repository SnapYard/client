import * as T from 'three'
import { Batch, round } from './mesh.mjs'
import { scenery } from './scenery.mjs'
import { shade } from './sculpt.mjs'

// Keep the room's actual light and color behind the bench. A single,
// deliberately low resolution exposure remains still while the player orbits.
function workshop(view, scene) {
  const r = view.renderer,
    prev = r.getRenderTarget()
  const target = new T.WebGLRenderTarget(256, Math.max(64, Math.min(512, Math.round((256 * view.h) / view.w))), {
    minFilter: T.LinearMipmapLinearFilter,
    generateMipmaps: true,
  })
  const center = new T.Vector2(0.5, 0.5),
    aspect = new T.Vector2(1, 1)
  try {
    r.setRenderTarget(target)
    r.render(view.scene, view.camera)
  } finally {
    r.setRenderTarget(prev)
  }
  const material = new T.ShaderMaterial({
    uniforms: { room: { value: target.texture }, focus: { value: center }, aspect: { value: aspect } },
    depthTest: false,
    depthWrite: false,
    vertexShader: `varying vec2 st;
    void main(){st=uv;gl_Position=vec4(position.xy,0.99999,1.0);}`,
    fragmentShader: `varying vec2 st;
     uniform sampler2D room;
     uniform vec2 focus,aspect;
     void main(){
       vec2 q=(st-focus)*aspect;
       vec2 base=q*.74+.5;
       vec3 c=texture2D(room,base,1.95).rgb*.2;
       // The focus plane is the Heart. Lights behind it are wide and soft.
       for(int i=0;i<8;i++){
         float angle=float(i)*.785398;
         c+=texture2D(room,base+vec2(cos(angle),sin(angle))*.022,1.84).rgb*.1;
       }
       float rad=smoothstep(.07,.70,length(q));
       vec3 wash=mix(vec3(.034,.119,.137),vec3(.004,.018,.028),rad);
       vec3 light=vec3(.004,.041,.048)*max(0.,1.-3.8*length(q+vec2(-.12,.27)));
       gl_FragColor=vec4(wash+light+c*vec3(.25,.233,.214)*(.69-.41*rad),1.);
       #include <colorspace_fragment>
     }`,
  })
  const backdrop = new T.Mesh(new T.PlaneGeometry(2, 2), material)
  scene.add(backdrop)
  backdrop.frustumCulled = false
  backdrop.renderOrder = -1000
  backdrop.userData.cleanup = () => {
    target.dispose()
    material.dispose()
    backdrop.geometry.dispose()
  }
  return rect => {
    center.set((rect.x + rect.width * 0.5) / view.w, 1 - (rect.y + rect.height * 0.5) / view.h)
    aspect.set(view.w / Math.max(1, rect.width), view.h / Math.max(1, rect.height))
  }
}

/** The turntable with the spindle that the Heart sits on: the same one on the workbench and out in the room. Its middle is that of the Heart. */
export class Pedestal {
  constructor(parent) {
    const body = (this.group = new T.Group())
    parent.add(body)
    this.platform = new T.Group()
    body.add(this.platform)
    this.stand = new Batch(body, 9, round, undefined, true)
    this.shadows = shade(body, 40)
    this.stand.mesh.castShadow = this.stand.mesh.receiveShadow = true
    this.art = scenery(this.platform, 'dais', set => {
      for (const mesh of set.groups.values()) mesh.castShadow = true
    })
    this.art.complete.catch(() => {
      body.visible = false
      this.unavailable = true
    })
  }
  /** `times` is how many times larger than it is to show it. */
  fit({ legs, u }, design, { drop, scale, wide }, times = 1) {
    this.group.scale.setScalar(u * times)
    const reach = b => b.n - b.y - 0.5
    this.platform.position.y = -drop
    this.platform.scale.set(wide, scale, wide)
    const cap = design.cells.filter(c => !c.x && !c.z)
    if (!cap.some(c => c.kind === 'leg')) {
      const top = Math.max(...cap.map(b => 0.5 - b.y))
      const length = drop - top
      if (length > 0.125) {
        const disk = (y, d, h, c) => this.stand.add(0, y, 0, d, h, d, c)
        disk(-drop + length * 0.5, 0.219, length, 0xf3bd60)
        disk(-drop + length * 0.22, 0.325, length * 0.44, 0x235469)
        disk(-drop + length * 0.432, 0.362, 0.038, 0xffc65a)
        disk(-drop + 0.058, 0.613, 0.083, 0xb27a32)
        disk(-top - 0.061, 0.526, 0.1, 0xa3733c)
        disk(-top - 0.018, 0.748, 0.06, 0x193e51)
      }
    }
    this.stand.finish()
    const cast = (x, z, size) => this.shadows.add(x, -drop + 0.039 * scale, z, size, 0.01, size, 0x0d1c26)
    cast(0, 0, wide * 2.69)
    for (const l of legs)
      if (reach(l) > drop - 0.28 && Math.hypot(l.x, l.z) + 0.55 < 2.09 * wide && this.shadows.n < 39)
        cast(l.x, l.z, 1.15)
    this.shadows.finish()
  }
  get ready() {
    return !!this.art.set
  }
  sync(t) {
    if (this.art.set) this.art.set.time.value = t
  }
}

export class FittingStage extends Pedestal {
  constructor(view, scene) {
    const screen = workshop(view, scene)
    super(scene)
    this.screen = screen
    const rim = new T.DirectionalLight(0xffe3a8, 0.81)
    rim.position.set(-1.8, 1.3, 1.8)
    scene.add(rim)
  }
  sync(t, pitch, rect) {
    super.sync(t)
    this.screen(rect)
    this.group.visible = !this.unavailable && pitch < 0.01
  }
}
