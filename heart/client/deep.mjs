import * as T from 'three'

// A window has a shallow real rim and instruments, then a view down into
// moving sun shafts at two different depths. The fish are meshes. Their
// swimming motion is displaced along the spine, not a shifted texture.
function geometry(attributes, index) {
  const g = new T.BufferGeometry()
  for (const [name, data, n = 3] of attributes) g.setAttribute(name, new T.Float32BufferAttribute(data, n))
  g.setIndex(index)
  return g
}

export function deepWater(set) {
  const windows = set.marks.filter(p => p[0] === 'porthole')
  if (!windows.length) return
  const root = set.root,
    clock = set.time
  const pos = [],
    bits = [],
    index = []
  const fish = [],
    shape = [],
    school = [],
    swimIndex = [],
    colors = []
  const addFish = (x, y, z, r, ry, j, i, manta) => {
    const add = (u, v, w, c) => {
      const id = fish.length / 3
      fish.push(x, y, z)
      const k = manta ? 1.11 : 0.188 + (j % 5) * 0.029
      // In the shallow glass, vertical relief gives small real parallax.
      shape.push(k * u, k * v, 0.104 * w, manta ? 1 : 0)
      school.push(ry, r, i, j)
      colors.push(...new T.Color(c).toArray())
      return id
    }
    const tri = (a, b, c) => swimIndex.push(a, b, c)
    const teal = manta ? 0x072841 : 0x0a5168,
      dark = manta ? 0x04233a : 0x063551
    const tip = add(0.655, 0.086, 0.28, teal),
      bottom = add(0.074, -0.213, 0.107, dark),
      tail = add(-0.596, 0.046, 0.128, dark),
      back = add(0.034, 0.313, 0.075, teal),
      center = add(0, 0.064, 0.826, teal)
    tri(tip, bottom, center)
    tri(bottom, tail, center)
    tri(center, tail, back)
    tri(back, tip, center)
    if (manta) {
      for (const s of [-1, 1]) {
        const mid = add(-0.112, 0.33 * s, 0.195 * s, teal)
        const outer = add(-0.186, 0.865 * s, 0.326 * s, dark)
        const face = add(0.271, 0.292 * s, 0.173 * s, 0x0b3a56)
        const end = add(0.682, 0.203 * s, 0.116 * s, 0x0c3650)
        tri(mid, face, outer)
        tri(mid, face, center)
        tri(tail, mid, outer)
        tri(tail, center, mid)
        tri(tip, face, center)
        tri(tip, face, end)
      }
      tri(add(-0.361, 0.093, 0.158, dark), add(-0.331, -0.052, 0.131, dark), add(-1.694, -0.236, 0.12, teal))
    } else {
      tri(tail, add(-0.91, 0.339, 0.14, teal), add(-0.926, -0.233, 0.147, dark))
      tri(back, add(-0.357, 0.347, 0.143, teal), tail)
      if (j % 3 === 0) tri(tip, add(0.197, 0.214, 0.781, 0x92dbd5), add(0.22, 0.166, 0.789, 0x4bb9c2))
    }
  }
  for (const [i, [, x, y, z, r, ry]] of windows.entries()) {
    const start = pos.length / 3
    for (const f of [-1, 1])
      for (const q of [-1, 1]) {
        pos.push(x + q * r * Math.cos(ry), y + f * r, z - q * r * Math.sin(ry))
        bits.push(q, f, i, ry)
      }
    index.push(start, start + 1, start + 2, start + 1, start + 3, start + 2)
    for (let j = 0; j < 21; j++) addFish(x, y, z, r, ry, j, i, j === 20)
  }
  function mount(g, vertexShader, fragmentShader) {
    const material = new T.ShaderMaterial({
      uniforms: { clock },
      side: T.DoubleSide,
      vertexShader,
      fragmentShader,
    })
    const mesh = new T.Mesh(g, material)
    root.add(mesh)
    mesh.userData.cleanup = () => {
      g.dispose()
      material.dispose()
    }
  }
  mount(
    geometry(
      [
        ['position', pos],
        ['pane', bits, 4],
      ],
      index,
    ),
    `
   varying vec2 disk;
   varying vec2 deep;
   varying float seed;
   attribute vec4 pane;
   void main(){
    disk=pane.xy;
    seed=3.942*pane.z;
    vec3 v=normalize(position-cameraPosition);
    deep=disk-.61*vec2(dot(vec3(cos(pane.w),0.,-sin(pane.w)),v),v.y);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
   }
 `,
    `
   varying vec2 disk;
   varying vec2 deep;
   varying float seed;
   uniform float clock;
   void main(){
    float q=dot(disk,disk);
    if(q>1.)discard;
    float t=clock*.239+seed;
    float u=deep.x+.287*deep.y+.066*sin(t+.513*deep.y);
    float k=.55+.45*sin(u*6.13+t);
    float j=sin(u*37.92+4.15*sin(t+u*12.7));
    float a=pow(.51+.485*sin(u*23.13+2.*t+.64*j),5.);
    float glow=.54+.5*deep.y;
    vec3 c=mix(vec3(.013,.074,.146),vec3(.029,.539,.605),clamp(glow*.924,0.,1.));
    c+=vec3(.17,.412,.297)*(k*.55+a*.35+.097*j)*glow*glow;
    for(int i=0;i<3;i++){
      vec2 p=deep*vec2(5.31,2.84)+vec2(sin(t+float(i)*4.+deep.y)*.166,-t*1.13)+float(i)*42.7;
      float d=dot(floor(p),vec2(11.2461,13.5318));
      vec2 o=fract(vec2(251.618,781.8)*sin(d))*.671+.164;
      c+=vec3(.54,.844,.839)*.229*(1.-smoothstep(.003,.026,length(fract(p)-o)));
    }
    c*=1.-.51*smoothstep(.64,1.,q);
    gl_FragColor=vec4(c,1.);
    #include <colorspace_fragment>
   }
 `,
  )
  mount(
    geometry(
      [
        ['position', fish],
        ['shape', shape, 4],
        ['groupData', school, 4],
        ['pigment', colors],
      ],
      swimIndex,
    ),
    `
   uniform float clock;
   attribute vec4 shape;
   attribute vec4 groupData;
   attribute vec3 pigment;
   varying vec2 pin;
   varying vec3 tone;
   void main(){
     float ry=groupData.x,r=groupData.y,id=groupData.z,j=groupData.w;
     float t=clock+.84*id;
     float side=mod(id,2.)<1.?1.:-1.;
     float dx=mod(t*.88+id*4.6+sin(j*12.11)*2.61+1.713*cos(j*4.911),3.54*r)-1.77*r;
     float y=.866*sin(j*9.473)+r*(.26*sin(id+1.35*j)+.178*sin(.617*t+dx*.624));
     vec3 p=shape.xyz;
     if(shape.w>.5){
       dx=r*(1.86-mod(.152*t+id*2.44+1.31,3.72));
       y=r*.21+r*.238*sin(t*.267);
       side=-side;
       p.y+=.356*sin(t*2.27+1.817*p.x)*abs(p.y)+.14*sin(-1.64*t+.65*p.x)*max(0.,-p.x);
       p.z+=.051*cos(t*2.27+1.817*p.x)*abs(p.y);
     }else p.y+=.057*sin(7.*t+j*8.)*max(0.,-p.x*4.);
     pin=vec2((dx+p.x)*side,y+p.y)/r;
     vec3 q=position+(p.z+.153)*vec3(sin(ry),0.,cos(ry))+r*vec3(cos(ry)*pin.x,pin.y,-sin(ry)*pin.x);
     tone=pigment+vec3(.009,.047,.072)*(.66+.41*sin(j*6.22));
     gl_Position=projectionMatrix*viewMatrix*vec4(q,1.);
   }
 `,
    `
   varying vec2 pin;
   varying vec3 tone;
   void main(){
    if(dot(pin,pin)>.961)discard;
    gl_FragColor=vec4(tone,1.);
    #include <colorspace_fragment>
   }
 `,
  )
}
