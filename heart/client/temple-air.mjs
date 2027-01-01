import * as T from 'three'
// Small local volumes rather than a full-frame bloom or fog pass. Opaque
// leaves and arches still occlude them. One batch for all fires in a gallery.
const tau = Math.PI * 2
const lit = s => new T.Color(s)
function surface(parent, geometry, options) {
  const m = new T.ShaderMaterial(options)
  const mesh = new T.Mesh(geometry, m)
  mesh.frustumCulled = false
  mesh.userData.cleanup = () => {
    geometry.dispose()
    m.dispose()
  }
  parent.add(mesh)
  return mesh
}
function geometry(sets, index = null) {
  const g = new T.BufferGeometry()
  for (const [name, items, n = 3] of sets) g.setAttribute(name, new T.Float32BufferAttribute(items, n))
  if (index) g.setIndex(index)
  return g
}
export function candles(parent, marks, clock) {
  const pos = [],
    params = [],
    refs = [],
    indices = [],
    glow = [],
    sparks = []
  for (const [tag, x, y, z, scale, color] of marks)
    if (tag === 'flame') {
      const rgb = lit(color),
        blue = rgb.b > rgb.r
      const seed = pos.length * 0.173
      for (let j = 0; j < 5; j++) {
        const side = j === 0 ? 0 : 0.198,
          a = j * 2.399
        const X = x + scale * side * Math.cos(a),
          Z = z + scale * side * Math.sin(a)
        const h = scale * (j === 0 ? 1.25 : 0.54 + 0.21 * Math.cos(j * 9 + seed)),
          width = scale * (j === 0 ? 0.326 : 0.144)
        const start = pos.length / 3
        for (let k = 0; k <= 6; k++) {
          const u = k / 6
          const radius = width * Math.pow(1 - u, 0.72) * (0.806 + 0.537 * Math.sin(Math.min(u * 4.1, Math.PI)))
          for (let i = 0; i < 8; i++) {
            const theta = (tau * i) / 8
            pos.push(X + Math.cos(theta) * radius, y + u * h, Z + Math.sin(theta) * radius)
            params.push(u, seed + j * 1.7, scale)
            refs.push(blue ? 0.028 : 1, blue ? 0.91 : 0.35, blue ? 0.88 : 0.033)
            if (k) {
              const l = start + (k - 1) * 8 + i,
                r = start + (k - 1) * 8 + ((i + 1) % 8)
              indices.push(l, l + 8, r, l + 8, r + 8, r)
            }
          }
        }
      }
      glow.push([x, y + 0.53 * scale, z, 2.82 * scale, blue ? 0x2bf6fa : 0xff9024, 0.42])
      glow.push([x, y + 0.25 * scale, z, 1.96 * scale, blue ? 0x98fffb : 0xffc956, 0.375])
      for (let j = 0; j < 11; j++) sparks.push([x, y + 0.364 * scale, z, scale, blue])
    } else if (tag === 'halo') glow.push([x, y, z, scale, color, arguments[1]?.halo || 0.305])
  if (pos.length) {
    surface(
      parent,
      geometry(
        [
          ['position', pos],
          ['flicker', params],
          ['tint', refs],
        ],
        indices,
      ),
      {
        uniforms: { clock },
        vertexShader: `
       attribute vec3 flicker;attribute vec3 tint;uniform float clock;
       varying vec3 col;varying float tip;
       void main(){
        float f=flicker.x,t=clock*6.+flicker.y-f*3.85;
        vec3 p=position;
        p+=f*flicker.z*vec3(.105*sin(t*1.33)+.069*sin(t*2.93),.157*cos(t)+.132*sin(t*2.1),.09*sin(t));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        col=tint;tip=f;
       }`,
        fragmentShader: `varying vec3 col;varying float tip;
       void main(){
        vec3 c=mix(vec3(1.,.996,.639),col,smoothstep(.04,.986,tip));
        gl_FragColor=vec4(c*1.22,1.-smoothstep(.41,1.,tip)*.76);
        #include <colorspace_fragment>
       }`,
        side: T.DoubleSide,
        transparent: true,
        depthWrite: false,
      },
    ).renderOrder = 3
  }
  if (glow.length) halos(parent, glow, clock)
  return sparks
}
export function halos(parent, rows, clock) {
  const p = [],
    corner = [],
    tint = [],
    indices = []
  for (const [x, y, z, w, c, g] of rows) {
    const h = p.length / 3,
      col = lit(c)
    for (const a of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      p.push(x, y, z)
      corner.push(a[0], a[1], w)
      tint.push(col.r, col.g, col.b, g)
    }
    indices.push(h, h + 1, h + 2, h, h + 2, h + 3)
  }
  const mesh = surface(
    parent,
    geometry(
      [
        ['position', p],
        ['corner', corner],
        ['tint', tint, 4],
      ],
      indices,
    ),
    {
      uniforms: { clock },
      vertexShader: `
    uniform float clock;attribute vec3 corner;attribute vec4 tint;
    varying vec2 screen; varying vec4 glow;
    void main(){
      vec4 p=modelViewMatrix*vec4(position,1.);
      p.xy+=corner.xy*corner.z*(1.+.032*sin(clock*9.+position.z*12.));
      gl_Position=projectionMatrix*p;
      screen=corner.xy;
      glow=tint;
      glow.w*=smoothstep(.19,1.32,-p.z)*(1.-smoothstep(48.,89.,-p.z));
    }`,
      fragmentShader: `
    varying vec2 screen; varying vec4 glow;
    void main(){
      float d=length(screen);
      float f=max(0.,1.-d);
      gl_FragColor=vec4(glow.rgb,glow.a*f*f*f*(.87+exp(-d*14.)));
    }`,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    },
  )
  mesh.renderOrder = 5
  return mesh
}
export function beams(parent, marks, clock) {
  const p = [],
    rays = [],
    col = [],
    indices = []
  for (const [tag, x, y, z, dx, dy, dz, w, c, amount] of marks) {
    if (tag !== 'shaft') continue
    const start = p.length / 3
    for (const f of [0, 1])
      for (const s of [-1, 1]) {
        p.push(x + f * dx, y + f * dy, z + f * dz)
        rays.push(s, f, w, amount)
        const rgb = lit(c)
        col.push(rgb.r, rgb.g, rgb.b)
      }
    indices.push(start, start + 1, start + 2, start + 1, start + 3, start + 2)
  }
  if (!p.length) return
  const mesh = surface(
    parent,
    geometry(
      [
        ['position', p],
        ['ray', rays, 4],
        ['tint', col],
      ],
      indices,
    ),
    {
      uniforms: { clock },
      vertexShader: `
   uniform float clock;attribute vec4 ray;attribute vec3 tint;
   varying vec3 shaft;varying vec3 color;
   void main(){
     vec4 q=modelViewMatrix*vec4(position,1.);
     q.x+=ray.x*ray.z*(.63+ray.y*.71);
     gl_Position=projectionMatrix*q;
     shaft=vec3(ray.xy,ray.w*smoothstep(0.,2.4,-q.z));
     color=tint;
   }`,
      fragmentShader: `
   uniform float clock;
   varying vec3 shaft;varying vec3 color;
   void main(){
     float u=shaft.x;
     float penumbra=pow(max(0.,1.-u*u),3.)*smoothstep(0.,.174,shaft.y)*(1.-smoothstep(.42,1.,shaft.y));
     float dust=.873+.094*cos(u*16.+.58*clock)+.043*sin(u*47.-clock*.41);
     gl_FragColor=vec4(color,dust*penumbra*shaft.z);
   }`,
      side: T.DoubleSide,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    },
  )
  mesh.renderOrder = 4
}
export function motes(parent, area, sparks, clock) {
  const [x, y, z, w, h, d] = area
  let seed = 921
  const rand = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const pos = [],
    params = []
  for (let i = 0; i < Math.min(700, w * d * 0.82); i++) {
    pos.push(x + w * (rand() - 0.5), y + h * rand(), z + d * (rand() - 0.5))
    params.push(rand() * 10, 0.63 + rand() * 0.658, 0)
  }
  for (const [x, y, z, s, blue] of sparks) {
    pos.push(x, y, z)
    params.push(rand() * 10, s, blue ? 2 : 1)
  }
  const material = new T.ShaderMaterial({
    uniforms: { clock },
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: `
   attribute vec3 drift;varying vec4 glow;uniform float clock;
   void main(){
     float t=clock*.685+drift.x;
     vec3 p=position;
     if(drift.z>.5){
       float f=fract(t*1.15);
       p+=drift.y*vec3(.288*sin(t*5.25+drift.x*8.),1.99*f,.36*cos(t*4.));
       glow=vec4(drift.z>1.5?vec3(.38,1.,.954):vec3(1.,.67,.18),1.-f);
     }else{
       p+=vec3(sin(t*.59),.72*cos(t*.694),.684*sin(t));
       glow=vec4(.997,.924,.64,.205+.145*sin(t*4.));
     }
     vec4 q=modelViewMatrix*vec4(p,1.);
     glow.a*=smoothstep(.36,2.,-q.z)*(1.-smoothstep(15.,42.,-q.z));
     gl_Position=projectionMatrix*q;
     gl_PointSize=clamp(18.*drift.y/max(.65,-q.z),1.,6.);
   }`,
    fragmentShader: `varying vec4 glow;void main(){
    gl_FragColor=vec4(glow.rgb,glow.a*(1.-smoothstep(.17,.5,length(gl_PointCoord-.5))));
   }`,
  })
  const g = geometry([
    ['position', pos],
    ['drift', params],
  ])
  const points = new T.Points(g, material)
  points.renderOrder = 6
  points.frustumCulled = false
  points.userData.cleanup = () => {
    g.dispose()
    material.dispose()
  }
  parent.add(points)
}
