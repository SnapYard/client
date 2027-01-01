import * as T from 'three'
import { span } from '../sim/span.mjs'
import { clamp, ease } from '../sim/parts.mjs'
import { rotation, TAU } from '../sim/math.mjs'

// A shallow, lit pool under the bridge. The two wake centers follow
// the actual fall and the moving Heart. No extra reflection camera.
const pond = new T.PlaneGeometry(34, 31)
const water = new T.ShaderMaterial({
  uniforms: { now: { value: 0 }, impact: { value: new T.Vector4() }, body: { value: new T.Vector2() } },
  vertexShader: `
    varying vec3 pos;
    void main(){
      vec4 world=modelMatrix*vec4(position,1.);
      pos=world.xyz;
      gl_Position=projectionMatrix*viewMatrix*world;
    }
  `,
  fragmentShader: `
    uniform float now;
    uniform vec4 impact;
    uniform vec2 body;
    varying vec3 pos;
    float rim(float d,float radius,float width){
      return 1.-smoothstep(.25,1.,abs(d-radius)/width);
    }
    void main(){
      vec2 p=pos.xz;
      float t=now;
      vec2 q=p*vec2(2.1,4.4);
      float wave=sin(q.x+sin(q.y-t*.94)*.79+t*.73)+cos(q.y+sin(q.x*.63+t*.3)+t*.86);
      float crest=cos(1.55*q.y+wave*1.91+.7*sin(1.7*q.x-1.2*t)+t);
      float depth=1.-.61*smoothstep(1.,6.2,abs(p.x));
      float shine=smoothstep(.61,1.,crest*.58+wave*.288);
      vec3 viewDir=normalize(cameraPosition-pos);
      float sky=pow(1.-abs(viewDir.y),2.);
      vec3 color=mix(vec3(.009,.065,.112),vec3(.02,.288,.368),depth*(.76+wave*.085));
      color+=vec3(.07,.209,.22)*(sky+shine*.68);
      if(impact.w>0.){
        float age=impact.z;
        vec2 uv=(p-impact.xy)/impact.w;
        vec2 local=(p-body)/impact.w;
        float dist=length(uv)+.092*wave;
        float k=age*4.85;
        float foam=(rim(dist,1.11+k,.27)+.61*rim(dist,.54+.83*k,.17))*(1.-smoothstep(.19,1.29,age));
        float row=length(local*vec2(1.31,.79));
        float eddy=sin(row*5.-19.*t+wave*.63);
        float feather=smoothstep(.21,.68,age)*(1.-smoothstep(1.26,1.94,age));
        float froth=feather*smoothstep(.62,1.,eddy)*(.64+crest*.38)*(1.-smoothstep(1.48,3.64,row));
        color*=.52+.48*smoothstep(.31,2.23,row);
        color+=vec3(.097,.39,.42)*(foam+froth+(.25+.19*wave)*(1.-smoothstep(0.,2.,row)));
        color=mix(color,vec3(.67,.99,1.),clamp(foam*.68+froth*.69,0.,1.));
      }
      gl_FragColor=vec4(color,1.);
      #include <colorspace_fragment>
    }
  `,
})

export function basin(parent) {
  const sheet = new T.Mesh(pond, water)
  sheet.position.set(0, span.water, -96)
  sheet.rotation.x = -Math.PI / 2
  const contact = new T.Vector4(),
    heart = new T.Vector2()
  let clock = 0
  // Share the shader across stage reloads and comparison views.
  sheet.onBeforeRender = () => {
    water.uniforms.now.value = clock
    water.uniforms.impact.value.copy(contact)
    water.uniforms.body.value.copy(heart)
    water.uniformsNeedUpdate = true
  }
  parent.add(sheet)
  return (b, s) => {
    clock = s.t
    const hit = s.span?.splash
    if (!hit) {
      contact.w = 0
      return
    }
    const { x, z, at, unit } = hit
    const p = s.players.find(m => m.id === s.span.id)?.pet.p || hit
    const t = Math.max(0, clock - at)
    contact.set(x, z, t, unit)
    heart.set(p.x, p.z)
    // Keep the center open so even the smallest scout is visible.
    // Tilt short fans out from the water and let the drops fall back.
    for (let i = 0; i < 42; i++) {
      const f = (t - (i % 5) * 0.014) / (0.37 + 0.049 * (i % 7))
      if (f < 0 || f > 1) continue
      const theta = 2.39996 * i
      const r = unit * (1.25 + f * (1.64 + 0.46 * (i % 6)))
      const size = unit * (0.144 + (i % 4) * 0.047) * (1 - f * f)
      const fan = 4 * f * (1 - f)
      const h = unit * fan * (0.58 + 0.56 * (i % 6)) * (0.86 + 0.23 * Math.sin(theta))
      b.add(
        x + Math.cos(theta) * r,
        span.water + h,
        z + Math.sin(theta) * r,
        size,
        size * (2.64 - 2 * f),
        size,
        i % 4 ? 0xd8fffb : 0x7ee8f7,
        rotation(Math.PI / 2 - theta, 0.44 + 1.86 * f, 0.31 * i),
      )
    }
    // Left and right blades kick up little wakes in alternating arcs.
    for (let k = 0; k < 5; k++) {
      const side = k % 2 ? 1 : -1
      const since = t - 0.37 - 0.235 * k
      for (let j = 0; j < 8; j++) {
        const u = clamp((since - 0.01 * j) / (0.33 + (j % 4) * 0.051), 0, 1)
        if (u <= 0 || u >= 1) continue
        const h = 3.9 * u * (1 - u) * (0.24 + 0.2 * (j % 5))
        const size = (0.13 + 0.129 * Math.cos(j * 0.82) ** 2) * unit * (1 - u * 0.91)
        const fade = ease(0.0, 0.2, u)
        b.add(
          p.x + unit * (0.73 * Math.sin(j * 2.3) - 1.55 * u),
          span.water + unit * h,
          p.z + unit * side * (1.87 + 0.32 * (j % 3) + u * 1.23),
          size * (1.64 - 0.66 * fade),
          size * 1.43,
          size,
          j % 3 === 1 ? 0x8debfb : 0xd1fff6,
          rotation(j, side * u * TAU, j * 2.3),
        )
      }
    }
  }
}
