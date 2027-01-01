import * as T from 'three'
import { windLine } from '../sim/paths.mjs'

// Anchor each current to the source used by the flight sim. A tapered strip
// curls up through its ring. Its edge is built in view space, so a turn in
// the wind never presents a paper-thin line to the chase camera.
function weave() {
  const geo = new T.BufferGeometry()
  const pos = [],
    uv = [],
    flow = [],
    style = [],
    indices = []
  for (const [k, p] of windLine.entries()) {
    for (let i = 0; i < 18; i++) {
      const long = i % 3 === 0
      const n = long ? 17 : 9
      const start = pos.length / 3
      const seed = i * 0.618034 + k * 0.314
      const offset = i * 2.39996 + 1.24 * k
      const turns = 0.279 + (i % 5) * 0.025
      const radius = 1.56 + (i % 7) * 0.174
      const width = long ? 0.236 : 0.126
      const length = long ? 2.48 + (i % 4) * 0.34 : 0.83 + (i % 5) * 0.17
      for (let step = 0; step <= n; step++) {
        for (const side of [-1, 1]) {
          pos.push(p.x, p.y, p.z)
          uv.push(step / n, side)
          flow.push(seed, offset, turns, radius)
          style.push(width, length, (i % 3) * 0.5)
        }
        if (step > 0) {
          const j = start + step * 2
          indices.push(j - 2, j - 1, j, j, j - 1, j + 1)
        }
      }
    }
  }
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setAttribute('flow', new T.Float32BufferAttribute(flow, 4))
  geo.setAttribute('style', new T.Float32BufferAttribute(style, 3))
  geo.setIndex(indices)
  return geo
}

const stream = weave()
const material = new T.ShaderMaterial({
  uniforms: { clock: { value: 0 } },
  transparent: true,
  depthWrite: false,
  side: T.DoubleSide,
  forceSinglePass: true,
  vertexShader: `
    uniform float clock;
    attribute vec4 flow;
    attribute vec3 style;
    varying vec4 paint;
    void main(){
      float age=fract(clock*flow.z+flow.x);
      float rise=-6.63+age*12.8-(1.-uv.x)*style.y;
      float f=clamp((rise+6.63)/10.1,0.,1.);
      float theta=flow.y+clock*.34+rise*(.272+style.z*.096)+.212*sin(rise+.62*clock);
      vec2 radial=vec2(cos(theta),sin(theta));
      float width=flow.w*(1.17-.3*f+.059*sin(rise*1.1+flow.y));
      vec3 pos=position+vec3(radial.x*width,rise,radial.y*width);
      float speed=.272+style.z*.096+.212*cos(rise+.62*clock);
      vec3 along=vec3(-radial.y*width*speed,1.,radial.x*width*speed);
      vec4 view=modelViewMatrix*vec4(pos,1.);
      vec2 axis=(modelViewMatrix*vec4(along,0.)).xy;
      float stroke=style.x*pow(max(0.,sin(uv.x*3.14159265)),.57)*(.52+.88*uv.x);
      view.xy+=stroke*uv.y*vec2(axis.y,-axis.x)/max(.001,length(axis));
      gl_Position=projectionMatrix*view;
      float life=smoothstep(0.,.21,age)*(1.-smoothstep(.78,1.,age));
      float altitude=smoothstep(-6.6,-3.9,rise)*(1.-smoothstep(1.95,4.1,rise));
      float depth=smoothstep(1.8,5.62,-view.z);
      paint=vec4(uv,life*altitude*depth,style.z);
    }
  `,
  fragmentShader: `
    varying vec4 paint;
    void main(){
      float v=abs(paint.y);
      float center=1.-smoothstep(.12,.41,v);
      float haze=1.-smoothstep(.0,1.,v);
      vec3 sun=mix(vec3(1.,.402,.023),vec3(1.,.94,.51),center*(.48+.52*paint.w));
      gl_FragColor=vec4(sun,paint.z*(.64+.36*paint.x)*(.64*center+.32*haze));
      #include <colorspace_fragment>
    }
  `,
})
export function thermalRibbons(parent) {
  const ribbons = new T.Mesh(stream, material)
  ribbons.frustumCulled = false
  parent.add(ribbons)
  let time = 0
  ribbons.onBeforeRender = () => {
    material.uniforms.clock.value = time
    material.uniformsNeedUpdate = true
  }
  return (s, on) => {
    time = s.t
    ribbons.visible = on
  }
}
