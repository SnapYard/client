import * as T from 'three'
// Same stone across a room. No per-brick texture fetches, no browser ray baking.
// RG holds two seamless grain scales. B is a fine roughness map.
let patina
function texture() {
  if (patina) return patina
  let seed = 3429875
  const rand = () => {
    seed = (1664525 * seed + 1013904223) >>> 0
    return seed / 4294967296
  }
  const n = 256,
    buf = new Uint8Array(n * n * 4)
  const layers = [4, 8, 16, 32, 64, 128, 256].map(k => ({
    k,
    data: Float32Array.from({ length: k * k }, rand),
  }))
  function noise({ k, data }, x, y) {
    const a = (x * k) / n,
      b = (y * k) / n,
      i = Math.floor(a),
      j = Math.floor(b),
      u = a - i,
      v = b - j
    const at = (i, j) => data[(j % k) * k + (i % k)]
    const p = u * u * (3 - 2 * u),
      q = v * v * (3 - 2 * v)
    return (at(i, j) * (1 - p) + at(i + 1, j) * p) * (1 - q) + (at(i, j + 1) * (1 - p) + at(i + 1, j + 1) * p) * q
  }
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const [a, b, c, d, e, f, g] = layers.map(layer => noise(layer, x, y))
      const k = (y * n + x) * 4
      buf[k] = 255 * (0.31 * a + 0.23 * b + 0.17 * c + 0.13 * d + 0.09 * e + 0.05 * f + 0.02 * g)
      buf[k + 1] = 255 * (0.12 * c + 0.2 * d + 0.25 * e + 0.25 * f + 0.18 * g)
      buf[k + 2] = 255 * g
      buf[k + 3] = 255
    }
  const t = (patina = new T.DataTexture(buf, n, n))
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.generateMipmaps = true
  t.magFilter = T.LinearFilter
  t.minFilter = T.LinearMipmapLinearFilter
  t.needsUpdate = true
  return t
}
const vertex = `
 attribute vec4 pigment;
 attribute vec4 radiance;
 varying vec3 anchored;
 varying vec3 positionRoom;
 varying vec3 normalRoom;
 varying vec4 surfaceMark;
 varying vec4 incident;
 uniform float clockSea;
`
const fragment = `
 #include <shadowmask_pars_fragment>
 varying vec3 anchored;
 varying vec3 positionRoom;
 varying vec3 normalRoom;
 varying vec4 surfaceMark;
 varying vec4 incident;
 uniform vec3 sourceDir;
 uniform float clockSea;
 uniform sampler2D grainMap;
 uniform sampler2D floorLight;
 uniform vec2 echoBeat;
 uniform vec4 lightArea;
 vec3 finishMineral(vec3 base,vec3 p,vec3 nn,float mode,vec4 env){
  vec3 N=normalize(nn);
  vec3 V=normalize(cameraPosition-p);
  float nv=clamp(dot(N,V),0.,1.);
  float facing=pow(1.-nv,4.);
  vec2 uv=abs(N.y)>.6?anchored.xz:(abs(N.x)>.65?anchored.zy:anchored.xy);
  vec3 grain=texture2D(grainMap,uv*.23).rgb-.5;
  float grit=grain.x*.45+grain.y*.16+grain.z*.065;
  vec3 detailLight=env.rgb*env.rgb*4.229;
  float shade=getShadowMask();
  float glint=max(0.,dot(N,normalize(sourceDir+V)));
  float back=max(0.,dot(N,normalize(vec3(.54,.6,-.38)+V)));
  float edge=pow(smoothstep(.0,1.,dot(N,normalize(vec3(.15,.31,1.)+V))),4.);
  float glossy=.035;
  float sharp=24.;
  vec3 sheen=vec3(.97,.84,.69);
  float rim=.065;
  if(mode<.5){
    base*=1.+grit;
    base+=smoothstep(.092,.22,-grain.x)*vec3(-.023,.002,.006);
  }else if(mode<1.5){
    // Satin brass has a wide warm highlight and a much narrower white catch.
    base*=.95+grit*.37;
    vec3 R=reflect(-V,N);
    float ribbon=pow(max(0.,1.-abs(R.y-.28)),5.);
    base*=.76+.24*R.y+ribbon*.49;
    glossy=.85;sharp=48.;
    sheen=mix(base,vec3(1.,.84,.6),.4);
    rim=.26;
  }else if(mode<2.5){
    base*=1.+grit*.35;
    glossy=.28;sharp=76.;rim=.24;
  }else if(mode<3.5){
    return base*(1.4+.08*sin(clockSea*2.+p.y))+.055*base.g;
  }else if(mode<4.5){
    base*=1.+grit*.5;
    base+=vec3(.038,.046,.006)*max(0.,dot(-sourceDir,N));
    glossy=.14;sharp=14.;
  }else if(mode<5.5){
    base*=1.+grit*1.8;
    glossy=.012;
  }else if(mode<6.5){
    base*=1.+grit*.37+(texture2D(grainMap,uv*vec2(.18,1.75)).x-.5)*.31;
    glossy=.06;
  }else if(mode<7.5) {
    base*=1.+grit*.15;
  }else{
    base*=1.32;glossy=1.;sharp=136.;rim=.48;
  }
  float highlights=(pow(glint,sharp)+pow(back,sharp*.53)*.51)*glossy+rim*facing;
  if(mode>.5&&mode<1.5)highlights+=.22*edge*edge+pow(glint,160.)*.61;
  vec3 total=max(vec3(0.),base)*detailLight+sheen*highlights*env.a;
  #ifdef IN_THE_VAULT
   if(p.z< -205. && echoBeat.x>0.){
     vec3 fromCore=p-vec3(0.,15.,-211.36);
     float r=length(fromCore);
     float touch=pow(max(0.,1.-r*.104),2.);
     float shock=exp(-3.5*abs(r-echoBeat.y*9.1));
     total+=vec3(1.,.117,.027)*(.31+base.r*1.97)*(1.13*touch*echoBeat.x+.42*shock*echoBeat.x);
     if(base.r>.249&&base.g<.104) total+=vec3(.372,.027,.035)*clamp(6.-r,0.,1.)*( .58+echoBeat.x );
   }
   float blueWindow=smoothstep(3.,15.,abs(p.x));
   float t=clockSea*.524;
   vec2 q=vec2((p.x+p.y*.49)*.81,p.z*.68+p.y*.311);
   q+=vec2(sin(q.y*1.64+t)+sin(q.x*.94+t*1.64),sin(q.x*1.5-t*1.34)+sin(q.y-t))*.332;
   float ripple=sin(q.x*3.274+sin(q.y*3.919+t*1.57))+cos(q.y*2.413+cos(q.x*2.6-t));
   float edgeRay=pow(1.-min(1.,abs(ripple)),6.);
   total+=vec3(.114,.65,.79)*edgeRay*(.015+blueWindow*.242)*(.17+.83*max(0.,N.y+abs(N.x*.716)))*min(1.,detailLight.b);
  #endif
  total*=mix(.53,1.,shade);
  return total/(1.+max(vec3(0.),total-.79)*.61);
 }
`
const plug = `
 float matCode=floor(surfaceMark.a*255.+.5);
 vec4 irradiated=incident;
 if(matCode>15.5){
   irradiated=texture2D(floorLight,clamp((anchored.xz-lightArea.xy)/lightArea.zw,0.,1.));
 }
 vec3 outgoingLight=finishMineral(pow(surfaceMark.rgb,vec3(2.2)),positionRoom,normalRoom,mod(matCode,16.),irradiated);
`
export function mineral(set, plane) {
  const m = new T.MeshLambertMaterial()
  if (set.config.tide) m.defines = { IN_THE_VAULT: 1 }
  const entry = set.planes[plane - 1]
  const values = {
    clockSea: set.time,
    echoBeat: set.beat,
    grainMap: { value: texture() },
    floorLight: { value: entry?.map ?? texture() },
    lightArea: { value: entry?.region ?? new T.Vector4(0, 0, 1, 1) },
    sourceDir: { value: new T.Vector3(...set.config.sun).normalize() },
  }
  m.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, values)
    shader.vertexShader =
      vertex +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
    #include <begin_vertex>
    surfaceMark=pigment;
    incident=radiance;
    normalRoom=normalize(mat3(modelMatrix)*normal);
    positionRoom=(modelMatrix*vec4(position,1.)).xyz;
    anchored=position;
    if(abs(pigment.w*255.-4.)<.25){
      float wind=sin(clockSea*1.25+positionRoom.z*.76+positionRoom.x*.5);
      transformed.x+=.022*wind*min(1.,abs(positionRoom.y*.26))+.01*sin(positionRoom.y*4.+clockSea*1.7);
    }
   `,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', fragment + '\nvoid main() {')
      .replace(/vec3 outgoingLight = [^;]+;/, plug)
  }
  m.customProgramCacheKey = () => (set.config.tide ? 'mineral-2-sea' : 'mineral-2')
  return m
}
