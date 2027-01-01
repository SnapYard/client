import * as T from 'three'
import { candles, motes } from './temple-air.mjs'
import { spill, standards } from './spill.mjs'
import { lantern } from '../sim/headland.mjs'

export function hangGardens(set) {
  const { root, time, marks } = set
  spill(root, marks, time)
  standards(root, marks, time)
  const embers = candles(root, marks, time)
  motes(root, [0, 0.22, 1, 47, 6.8, 113], embers, time)
  light(root, time)
  birds(root, time)
}
// The lens rotates inside the lantern. Its beam skims just above the trees.
// A separate billboard catches the lens as it passes the line of sight.
function light(root, clock) {
  const { x, z, floor } = lantern
  const geo = new T.CylinderGeometry(4.47, 0.74, 71, 18, 1, true)
  geo.rotateZ(-Math.PI * 0.5)
  geo.translate(36.24, 0, 0)
  const mat = new T.ShaderMaterial({
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    uniforms: { clock },
    vertexShader: `
    uniform float clock;
    varying float reach;
    void main(){
      float a=clock*.711;
      vec3 p=position;
      reach=p.x/72.;
      p.xz=mat2(cos(a),sin(a),-sin(a),cos(a))*p.xz;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    }`,
    fragmentShader: `varying float reach;
    void main(){gl_FragColor=vec4(1.,.845,.567,.182*pow(max(0.,1.-reach),2.7));}
   `,
  })
  const ray = new T.Mesh(geo, mat)
  ray.position.set(x, floor + 20.53, z)
  ray.frustumCulled = false
  const plane = new T.PlaneGeometry(1, 1)
  const lens = new T.ShaderMaterial({
    uniforms: { clock },
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: `uniform float clock; varying vec2 offset; varying float lift;
 void main(){
   float a=clock*.711;
   vec3 local=normalize(cameraPosition-(modelMatrix*vec4(0.,0.,0.,1.)).xyz);
   float direct=pow(max(0.,dot(local.xz,vec2(cos(a),sin(a)))),8.);
   lift=.32+.68*direct;
   vec4 v=modelViewMatrix*vec4(0.,0.,0.,1.);
   v.z+=3.02;
   offset=position.xy*2.;
   v.xy+=offset*(7.4+direct*8.4);
   gl_Position=projectionMatrix*v;
 }`,
    fragmentShader: `varying float lift; varying vec2 offset;
 void main(){
 float halo=pow(clamp(1.-length(offset),0.,1.),1.8);
 float flash=exp(-abs(offset.y)*82.-abs(offset.x)*2.);
 gl_FragColor=vec4(1.,.702,.38,lift*(halo+.38*flash));}`,
  })
  const shine = new T.Mesh(plane, lens)
  shine.position.copy(ray.position)
  shine.renderOrder = 3
  shine.frustumCulled = false
  ray.userData.cleanup = () => {
    geo.dispose()
    mat.dispose()
    plane.dispose()
    lens.dispose()
  }
  root.add(ray, shine)
}
function birds(root, clock) {
  const pos = [],
    colors = [],
    info = []
  const pal = [new T.Color(0xededde), new T.Color(0x334759), new T.Color(0xec922e), new T.Color(0x8b9ca6)]
  for (let i = 0; i < 15; i++) {
    const side = i < 7 ? -1 : 1,
      j = i % 7
    const tri = (a, b, c, col) => {
      for (const v of [a, b, c]) {
        pos.push(...v)
        colors.push(...pal[col].toArray())
        info.push(
          i * 0.217 + side * 1.628,
          side * (37.66 + Math.sin(i * 7) * 11 + 1.45 * j),
          13.1 + (i % 5) * 3.91 + side * 4,
          i,
        )
      }
    }
    for (const s of [-1, 1]) {
      tri([0, 0.142, -0.419], [s * 0.143, -0.105, -0.08], [0, 0.053, 0.739], 0)
      tri([0, 0.142, -0.419], [s * 0.136, -0.096, -0.155], [0, -0.051, -0.635], 2)
      tri([0, 0, 0.299], [0, 0.1, 0.632], [s * 0.257, 0.14, 0.755], 3)
      tri([s * 0.037, 0, -0.191], [s * 0.794, 0.074, -0.249], [s * 0.661, 0, 0.196], 0)
      tri([s * 0.037, 0, -0.191], [s * 0.661, 0, 0.196], [s * 0.044, 0, 0.259], 0)
      tri([s * 0.794, 0.074, -0.249], [s * 1.232, 0.045, 0.021], [s * 0.661, 0, 0.196], 0)
      tri([s * 1.232, 0.045, 0.021], [s * 1.619, -0.071, 0.284], [s * 0.661, 0, 0.196], 1)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('feather', new T.Float32BufferAttribute(colors, 3))
  g.setAttribute('arc', new T.Float32BufferAttribute(info, 4))
  const m = new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: { clock },
    vertexShader: `uniform float clock;attribute vec3 feather;attribute vec4 arc;varying vec3 f;
 void main(){
    vec3 p=position;
    float t=clock+4.2*arc.w, a=arc.x+clock*(.251+.028*sin(arc.w*17.24));
    float bank=.19*cos(.785*t)-.18;
    float wave=sin(9.84*t)*smoothstep(-.12,.65,cos(1.21*t));
    float wing=p.x;
    p.y+=wave*max(0.,abs(wing)-.255)*.495+bank*wing;
    p.x*=1.-.166*abs(wave);
    vec3 center=vec3(arc.y*cos(a),arc.z+3.51*sin(a*3.)+.243*wave,64.*sin(a));
    vec2 along=normalize(vec2(-arc.y*sin(a),64.*cos(a)));
    p.xz=mat2(along.y,-along.x,-along.x,-along.y)*p.xz;
    f=feather*(.84+.16*wave);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(p+center,1.);
 }`,
    fragmentShader: `varying vec3 f;void main(){
    gl_FragColor=vec4(f,1.);
    #include <colorspace_fragment>
 }`,
  })
  const flock = new T.Mesh(g, m)
  flock.frustumCulled = false
  flock.userData.cleanup = () => {
    m.dispose()
    g.dispose()
  }
  root.add(flock)
}
