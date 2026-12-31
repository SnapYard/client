import * as THREE from 'three'
import { BREATH, NO_ROOFS, stillness, type Roof } from '../../core/calm.ts'
import { HALF } from '../../core/terrain.ts'
import { SWELL, WATER_LEVEL, WAVES } from '../../core/water.ts'
import { patch, WORLD_VERTEX } from '../shaders.ts'
import { gleamsText, type Gleams } from './gleams.ts'
import type { Shore } from './offshore.ts'
import { roofsText, roofUniforms, shaded, unlit } from './roofs.ts'

export const WATER_STEP = 0.625
/** Single continuous grid. Each edge band spans more water out to the horizon.
 * The center snaps to a world-space lattice, so waves never swim with the camera. */
export function ocean(scene: THREE.Scene, material: THREE.Material, coast: boolean) {
  const n = coast ? 96 : 48
  const grid = new THREE.PlaneGeometry(2 * n, 2 * n, 2 * n, 2 * n).rotateX(-Math.PI / 2)
  const p = grid.getAttribute('position')
  const spacing = (v: number) => {
    const u = Math.abs(v)
    const d = !coast
      ? u * 3
      : u <= 58
        ? u * WATER_STEP
        : u < 92
          ? 58 * WATER_STEP + (u - 58) * (0.625 + 0.102 * (u - 58))
          : [248, 395, 860, 4600, 5100][u - 92]
    return Math.sign(v) * d
  }
  for (let i = 0; i < p.count; i++) p.setXYZ(i, spacing(Math.round(p.getX(i))), 0, spacing(Math.round(p.getZ(i))))
  const water = new THREE.Mesh(grid, material)
  water.position.y = WATER_LEVEL
  water.receiveShadow = true
  water.renderOrder = 2
  water.frustumCulled = false
  scene.add(water)
  return water
}

const f = (n: number) => n.toFixed(6)
/** Adds waves to the swell. The names are those of `surface`, and `scale` is how much of them there is. */
const rolling = (waves: typeof SWELL | typeof WAVES | typeof BREATH, scale: string) =>
  waves
    .map(
      ([a, x, z, w]) =>
        `phase=xz.x*(${f(x)})+xz.y*(${f(z)})+uTime*${f(w)};
  scale=${scale}*${f(a)};
  swell.y+=sin(phase)*scale;
  swell.x-=cos(phase)*scale*(${f(x)});
  swell.z-=cos(phase)*scale*(${f(z)});`,
    )
    .join('\n')

/** The same sum as `waterHeight`, but for the waves far from the eye, which are left out. tests/calm.test.ts holds the two together. */
const surface = (roofs: readonly Roof[]) => `
  vec2 xz=(modelMatrix*vec4(position,1.0)).xz;
  float fade=1.0-smoothstep(45.,180.,distance(xz,cameraPosition.xz));
  float offshore=smoothstep(30000.,65000.,dot(xz,xz))*fade;
  vec3 swell=vec3(0.);
  float phase; float scale;
  ${
    roofs.length
      ? `float calm=${stillness(roofs, 'xz.x', 'xz.y')};
  ${rolling(BREATH, 'calm*fade')}
  offshore*=1.0-calm;
  fade*=1.0-calm;`
      : ''
  }
  ${rolling(WAVES, 'fade')}
  ${rolling(SWELL, 'offshore')}
  transformed.y+=swell.y;
  vSwell=swell;
`

const optics = `
  vec2 xz=vWorld.xz;
  float farSea=length(vViewPosition);
  float detail=1.-smoothstep(16.,112.,farSea);
  vec3 r1=texture2D(uRipples, xz*vec2(.019,.029)+uTime*vec2(.005,.003)).xyz-.5;
  vec3 r2=texture2D(uRipples, xz.yx*.069-uTime*vec2(.015,.012)+r1.xy*.018).xyz-.5;
  vec3 r3=texture2D(uRipples, xz*.25+vec2(-.023,.035)*uTime+r2.xy*.024).xyz-.5;
  float d=max(vWorld.y-bed,0.);
  // A shallow, light-filled fringe, inky troughs in deep water and sunlit crests.
  float clear=exp(-d*.41);
  float peak=vSwell.y+r1.z*.36;
  vec3 color=mix(vec3(.002,.068,.174),vec3(.029,.66,.52),clear);
  color+=vec3(.0,.071,.085)*(.45+peak+r2.z);
  color+=vec3(.05,.28,.22)*smoothstep(.047,.38,peak);
  float lace=abs(r1.z+r2.z*.82+r3.z*.24);
  float caustic=pow(max(0.,1.-lace*5.),4.)*detail;
  color+=vec3(.35,.75,.63)*caustic*clear*.54;
  // Surf washes up against the sampled seabed and breaks into smaller bubbles.
  float wash=d+.28*r1.z+.3*r2.z+.13*r3.z;
  float push=sin(wash*8.+uTime*1.84+r1.z*3.);
  float edge=1.-smoothstep(.05,.47,wash+.12*push);
  float line=smoothstep(.56,.95,push)*(1.-smoothstep(.37,1.5,wash))*.65;
  float cap=smoothstep(.30,.43,peak+r2.z*.19);
  float bubbles=smoothstep(-.13,.08,r3.z+r2.z*.62+.12);
  gFoam=clamp((edge+line+cap)*bubbles,0.,1.);
  diffuseColor.rgb=mix(color, vec3(.8,.97,1.),gFoam);
  diffuseColor.a=clamp(1.-exp(-d*.86)+gFoam*.8,.19,.982);
`

// Reflect the island from the height and color maps used for the cliffs.
// Three samples around the summit keep this independent of the shadow map,
// with no mirrored world or second render pass on phones.
const reflected = (indoors: boolean) => `
  vec3 ray=reflect(normalize(vWorld-cameraPosition),normalize(vec3(slope.x,1.,slope.y)));
  ${indoors ? 'float shut=behind(vWorld,ray);' : ''}
  vec2 toward=uCoast.xy+uPeak-vWorld.xz;
  float span=dot(toward,ray.xz)/max(.01,dot(ray.xz,ray.xz));
  if(span>0. && span<370. && abs(span*ray.y)<95. && ray.y>-.06){
    vec2 closest=vWorld.xz+ray.xz*span-uCoast.xy;
    if(dot(closest,closest)<12544.){
      float occlusion=0.;
      vec3 tint=vec3(.022,.056,.094);
      for(int i=0;i<3;i++){
        float offset=-22.*float(i);
        vec2 uv=(closest+ray.xz*offset)*uCoast.z+.5;
        float elevation=texture2D(uShelf,uv).r;
        float hit=smoothstep(-2.,3.,elevation-max(0.,vWorld.y+(span+offset)*ray.y))*
                  smoothstep(.2,2.,elevation)*smoothstep(.01,8.,span+offset);
        if(hit>occlusion+.03){
          vec4 c=texture2D(uCliffs,uv);
          tint=mix(vec3(.021,.068,.114)+c.rgb*.23,vec3(.95,.257,.062),1.-c.a);
          occlusion=hit;
        }
      }
      float visibility=smoothstep(-.06,.012,ray.y)*(1.-smoothstep(117.,370.,span));
      ${indoors ? 'tint=mix(tint,vec3(.035,.04,.05),shut); occlusion=max(occlusion,shut*.8);' : ''}
      outgoingLight=mix(outgoingLight,tint,occlusion*visibility*(.23+.45*fresnel)*(1.-gFoam));
    }
  }
`

/**
 * Indoors the water is deep and nearly black, and what is seen of it is the room: its fires, its lamps and its lit walls, drawn
 * out toward the eye by the ripples, and the sky only through the way in. The room's light is the same that lights whatever moves in it.
 */
const indoors = (roofs: readonly Roof[], gleams: number) => `
  float under=${shaded(roofs, 'vWorld.x', 'vWorld.z')};
  if(under>0.){
    vec3 eye=normalize(cameraPosition-vWorld);
    vec2 lean=vSwell.xz+((r1.xy+r2.yx)*.16+r3.xy*.1*detail)/(1.+farSea*.02);
    vec3 dim=vec3(.0035,.0085,.011);
    float shine=pow(1.-clamp(eye.y,0.,1.),3.2);
    ${
      gleams
        ? `float sky=0.;
    vec3 room=mirrored(vWorld,eye,lean,sky);
    #ifdef AIR
      vec3 lit=airFrom(clamp((airLocal(vWorld-uAirAt)-uAirLow+vec3(0.,.4,0.))/(uAirHigh-uAirLow),0.,1.),vec3(0.,1.,0.)).rgb;
      dim+=lit*vec3(.012,.022,.024);
      dim=mix(dim,lit*.5+.02,gFoam*.7);
    #endif
    dim+=(room+vec3(.34,.44,.5)*sky)*mix(.07,.85,shine);`
        : 'dim+=vec3(.02,.03,.034)*shine;'
    }
    // The arch takes the sun off the water before its entrance. What daylight comes in with the sea is lost little by little.
    float day=1.-${unlit(roofs, 'vWorld.x', 'vWorld.z')};
    dim+=vec3(.006,.05,.062)*day*day*(.9+.5*(r2.z+r3.z));
    outgoingLight=mix(outgoingLight,dim,under);
  }
`

/** `roofs` are the terrain's. They keep the waves, the sky and the island out of the water under them. */
export function waterMaterial(
  ripples: THREE.Texture,
  heights: THREE.Texture,
  time: { value: number },
  v?: Shore,
  roofs: readonly Roof[] = NO_ROOFS,
  /** What shines in the water of the rooms. */
  gleams?: Gleams,
) {
  const m = new THREE.MeshPhysicalMaterial({ name: 'water', roughness: 0.108, ior: 1.333, transparent: true })
  const vars = 'varying vec3 vWorld, vSwell; uniform float uTime;'
  const waves = surface(roofs),
    lights = gleams?.most ?? 0
  return patch(m, `water-${!!v}-${lights}-${stillness(roofs, 'x', 'z')}`, s => {
    Object.assign(s.uniforms, { uRipples: { value: ripples }, uHeights: { value: heights }, uTime: time })
    if (roofs.length) Object.assign(s.uniforms, roofUniforms(roofs), lights ? gleams!.uniforms : {})
    if (v) Object.assign(s.uniforms, { uCliffs: v.color, uShelf: v.height, uCoast: v.uv, uPeak: v.peak })
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\n' + vars)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + waves)
      .replace('#include <project_vertex>', `#include <project_vertex>\n${WORLD_VERTEX}`)
    // After the baked light's own words, which it uses.
    if (lights)
      s.fragmentShader = s.fragmentShader.replace(
        '#include <envmap_physical_pars_fragment>',
        `#include <envmap_physical_pars_fragment>\n${gleamsText(roofs, lights)}`,
      )
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
      ${vars}
      uniform sampler2D uRipples, uHeights; float gFoam;
      ${v ? 'uniform sampler2D uCliffs, uShelf; uniform vec3 uCoast; uniform vec2 uPeak;' : ''}
      ${roofs.length ? roofsText(roofs.length) : ''}`,
      )
      .replace(
        '#include <color_fragment>',
        `
      float bed=-8.;
      vec2 c=vWorld.xz/${f(HALF * 2)};
      if (max(abs(c.x),abs(c.y))<.5) bed=texture2D(uHeights,c+.5).r;
      ${
        v
          ? `c=(vWorld.xz-uCoast.xy)*uCoast.z;
        if(max(abs(c.x),abs(c.y))<.5)bed=texture2D(uShelf,c+.5).r;`
          : ''
      }
      ${optics}`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        'float roughnessFactor=roughness+gFoam*.6+smoothstep(42.,240.,farSea)*.2;',
      )
      .replace(
        '#include <normal_fragment_maps>',
        `
      vec2 slope=vSwell.xz*1.36+((r1.xy+r2.yx)*.37+r3.xy*.24*detail)/(1.+farSea*.006);
      normal=normalize(mat3(viewMatrix)*vec3(slope.x,1.,slope.y));`,
      )
      .replace(
        '#include <opaque_fragment>',
        `
      float fresnel=pow(1.-clamp(dot(normalize(vViewPosition),normal),0.,1.),4.);
      ${v ? reflected(roofs.length > 0) : ''}
      ${roofs.length ? indoors(roofs, lights) : ''}
      diffuseColor.a=min(1.,diffuseColor.a+fresnel*.68);
      #include <opaque_fragment>`,
      )
  }) as THREE.MeshPhysicalMaterial
}
