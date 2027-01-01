import * as T from 'three'
// The crest travels horizontally out of a sluice while gravity accelerates it.
// The bands are parameterised by fall time, avoiding scrolling a texture at
// constant speed over a 20 meter high stream.
function sheet(parent, verts, corners, style, indices, shader) {
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(verts, 3))
  g.setAttribute('crest', new T.Float32BufferAttribute(corners, 4))
  g.setAttribute('params', new T.Float32BufferAttribute(style, 4))
  g.setIndex(indices)
  const material = new T.ShaderMaterial({ side: T.DoubleSide, ...shader })
  const mesh = new T.Mesh(g, material)
  mesh.frustumCulled = false
  mesh.userData.cleanup = () => {
    material.dispose()
    g.dispose()
  }
  parent.add(mesh)
  return mesh
}
export function spill(parent, marks, clock) {
  const p = [],
    rim = [],
    data = [],
    I = [],
    puff = [],
    drops = []
  const m = 38,
    n = 28
  for (const [name, x, y, z, width, base, angle] of marks) {
    if (name !== 'cascade') continue
    const start = p.length / 3
    const dx = -Math.sin(angle),
      dz = -Math.cos(angle)
    const seconds = Math.sqrt((y - base + 0.225) / 4.905)
    const spread = Math.min(2.085, (y - base) * 0.114)
    for (let j = 0; j <= n; j++)
      for (let k = 0; k <= m; k++) {
        const fraction = j / n,
          off = k / m - 0.5
        const arm = off * width * (1 + fraction * 0.058)
        const t = fraction * seconds
        const distance = spread * fraction - 0.62
        p.push(x + dx * distance + dz * arm, y + 0.082 - 4.905 * t * t, z + dz * distance - dx * arm)
        rim.push(k / m, fraction, t, width)
        data.push(dx, dz, x + z, off * width)
        if (k && j) {
          const a = start + j * (m + 1) + k
          I.push(a - m - 2, a - m - 1, a, a - m - 2, a, a - 1)
        }
      }
    const centerX = x + dx * (spread - 0.603),
      centerZ = z + dz * (spread - 0.603)
    for (let j = 0; j < 39; j++) {
      const s = Math.sin(47.86 * j) * width * 0.47,
        f = j * 0.623 + x
      puff.push(centerX + dz * s, base + 0.036, centerZ - dx * s)
      drops.push(Math.sin(f) * 0.5 + 0.5, Math.cos(f * 1.247) * 0.5 + 0.5, dx, dz)
    }
  }
  if (!I.length) return
  const river = sheet(parent, p, rim, data, I, {
    uniforms: { clock },
    transparent: true,
    depthWrite: false,
    vertexShader: `
   attribute vec4 crest;attribute vec4 params;
   uniform float clock;varying vec4 uvFall;varying float light;
   void main(){
     vec3 pos=position;
     float u=params.w;
     float v=crest.z-clock;
     float a=sin(u*6.+params.z+v*4.)*.115+sin(u*2.-v*11.)*.076+sin(v*16.+u*7.)*.036;
     pos.xz+=params.xy*a*(.25+crest.y);
     uvFall=vec4(crest.xyz,u+.21*params.z);
     light=a;
     gl_Position=projectionMatrix*modelViewMatrix*vec4(pos,1.);
   }`,
    fragmentShader: `
   varying vec4 uvFall;varying float light;uniform float clock;
   float hash(vec2 p) { return fract(sin(dot(p,vec2(41.77,112.151)))*1938.73); }
   float noise(vec2 p){
     vec2 k=floor(p),f=fract(p);
     f=f*f*(3.-2.*f);
     return mix(mix(hash(k),hash(k+vec2(1.,0.)),f.x),mix(hash(k+vec2(0.,1.)),hash(k+1.),f.x),f.y);
   }
   void main(){
     float edge=abs(uvFall.x-.5)*2.;
     float t=uvFall.z-clock;
     float s=uvFall.w+sin(t*7.)*.026;
     float bands=noise(vec2(8.*s,t*2.5));
     float mist=noise(vec2(21.*s+bands,t*9.13));
     float stripe=smoothstep(.54,.91,bands*.77+.38*mist);
     float foam=smoothstep(.74,1.07,uvFall.y+.25*mist)+1.-smoothstep(.04,.245,uvFall.y);
     vec3 pool=mix(vec3(.024,.425,.52),vec3(.271,.789,.86),smoothstep(.03,.66,bands));
     vec3 c=mix(pool,vec3(.766,.991,1.),clamp(.44*foam+stripe*.76+.16+light,0.,1.));
     gl_FragColor=vec4(c,(1.-smoothstep(.86,1.14,edge+(mist-.5)*.34))*(.77+.23*stripe));
     #include <colorspace_fragment>
   }`,
  })
  river.renderOrder = 1
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(puff, 3))
  g.setAttribute('spray', new T.Float32BufferAttribute(drops, 4))
  const mtl = new T.ShaderMaterial({
    uniforms: { clock },
    depthWrite: false,
    transparent: true,
    vertexShader: `
  attribute vec4 spray;uniform float clock;varying float opacity;
  void main(){
    float t=fract(clock*(.829+.381*spray.x)+spray.y);
    vec3 p=position;
    float fine=step(.75,spray.x);
    p.xz+=spray.zw*(t*(1.+spray.y*1.8)-.36);
    p.y+=4.*t*(1.-t)*(.17+.945*spray.y);
    opacity=(1.-t)*(.16+.2*fine);
    vec4 v=modelViewMatrix*vec4(p,1.);
    gl_Position=projectionMatrix*v;
    gl_PointSize=clamp((1.-fine*.912)*(364.+259.*spray.x)*(1.+t)/max(.15,-v.z),1.,113.);
  }`,
    fragmentShader: `varying float opacity;void main(){
   gl_FragColor=vec4(.782,.957,1.,opacity*(1.-smoothstep(.05,.5,distance(gl_PointCoord,vec2(.5)))));
  }`,
  })
  const spray = new T.Points(g, mtl)
  spray.renderOrder = 2
  spray.frustumCulled = false
  spray.userData.cleanup = () => {
    mtl.dispose()
    g.dispose()
  }
  parent.add(spray)
}
export function standards(parent, marks, clock) {
  const p = [],
    params = [],
    tint = [],
    indices = []
  for (const [name, x, y, z, w, h, col] of marks) {
    if (name !== 'flag') continue
    const rgb = new T.Color(col)
    const off = p.length / 3
    for (let j = 0; j <= 12; j++)
      for (let i = 0; i <= 10; i++) {
        const u = i / 10 - 0.5,
          v = j / 12
        p.push(x + w * u, y - h * v + 0.25 * w * v ** 5 * (1 - Math.abs(2 * u)), z)
        params.push(u, v, x, w)
        tint.push(rgb.r, rgb.g, rgb.b, 1)
        if (i && j) {
          const a = off + j * 11 + i
          indices.push(a - 12, a - 11, a, a - 12, a, a - 1)
        }
      }
  }
  if (!indices.length) return
  sheet(parent, p, params, tint, indices, {
    uniforms: { clock },
    vertexShader: `
    attribute vec4 crest;attribute vec4 params;varying vec2 cloth;varying vec3 c;
    uniform float clock;
    void main(){
     vec3 p=position;
     float wave=sin(crest.y*8.-clock*3.083+crest.x*1.243+crest.z);
     p.z+=crest.y*crest.w*(.223*wave+.169*sin(crest.x*7.-clock));
     p.x+=crest.y*crest.w*(.143*sin(crest.y*3.174-clock*2.17)+.27);
     c=params.rgb*(.91-.221*wave);
     cloth=crest.xy;
     gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    }`,
    fragmentShader: `
   varying vec2 cloth;varying vec3 c;
   void main(){
    float r=abs(cloth.x)+abs(cloth.y-.429)*1.83;
    bool gilt=(r<.37&&r>.215)||abs(cloth.x)>.438||cloth.y>.951;
    gl_FragColor=vec4(gilt?vec3(1.,.719,.225):c,1.);
    #include <colorspace_fragment>
   }`,
  })
}
