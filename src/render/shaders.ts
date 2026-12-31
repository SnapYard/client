import * as THREE from 'three'
import { PLATE, STUD, STUD_RADIUS } from '../core/units.ts'
import { GRID, HALF, TILE, YARD_HALF } from '../core/terrain.ts'

import type { Shore } from './world/offshore.ts'

type Shader = THREE.WebGLProgramParametersWithUniforms
const f = (n: number) => n.toFixed(5)
const vec = (v: THREE.Vector3) => `vec3(${f(v.x)}, ${f(v.y)}, ${f(v.z)})`

/** Replaces flat fog with haze that thickens near sea level and glows toward the sun. Call before creating materials. */
export function installHaze(sun: THREE.Vector3) {
  const c = THREE.ShaderChunk as Record<string, string>
  c.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vHaze;\n#endif'
  c.fog_vertex = '#ifdef USE_FOG\n vHaze = transpose(mat3(viewMatrix)) * mvPosition.xyz;\n#endif'
  c.fog_pars_fragment = `#ifdef USE_FOG
    uniform vec3 fogColor; uniform float fogDensity; varying vec3 vHaze;
    vec3 haze(vec3 color) {
      float d = length(vHaze); vec3 dir = vHaze / max(d, 1e-4);
      float y0 = cameraPosition.y, k = 0.018;
      float t = abs(dir.y) < 1e-3 ? d : (1.0 - exp(-k * d * dir.y)) / (k * dir.y);
      float amount = 1.0 - exp(-fogDensity * exp(-k * max(y0, 0.0)) * max(t, 0.0));
      float s = max(dot(dir, ${vec(sun)}), 0.0);
      vec3 air = fogColor + vec3(1.0, 0.72, 0.42) * (0.16 * pow(s, 5.0) + 0.3 * pow(s, 48.0));
      return mix(color, air, amount);
    }
  #endif`
  c.fog_fragment = '#ifdef USE_FOG\n gl_FragColor.rgb = haze(gl_FragColor.rgb);\n#endif'
}

export function patch(m: THREE.Material, key: string, edit: (s: Shader) => void) {
  // Runs after the shadow system's own hook, which is installed later.
  m.userData.edit = edit
  m.customProgramCacheKey = () => key
  return m
}
/** Combines our edits with whatever the cascaded shadows want to do to the shader. */
export function applyPatch(m: THREE.Material) {
  const edit = m.userData.edit as ((s: Shader) => void) | undefined,
    before = m.onBeforeCompile
  if (edit)
    m.onBeforeCompile = (s, r) => {
      before.call(m, s, r)
      edit(s)
    }
}

export const WORLD_VERTEX = /* glsl */ `
  vec4 wp = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    wp = instanceMatrix * wp;
  #endif
  vWorld = (modelMatrix * wp).xyz;
`

export interface PlasticOptions {
  detail: THREE.Texture
  wear?: number
  bakedColor?: boolean
  /** Single-pass castings. Vertex alpha selects the finish on each piece of the mold. */
  castFinish?: boolean
  /** For pieces: a vertex alpha below 1 marks an edge that is worn to the metal. */
  worn?: boolean
  /** For castings: what the fourth channel makes metal is polished gold, as the finish `gold` is on pieces. */
  gilt?: boolean
  roughness?: number
  metalness?: number
  color?: number
  name: string
  clear?: boolean
  specular?: number
  shine?: boolean
  phase?: THREE.Uniform<number>
}

/**
 * When clear plastic is drawn. Like fire (`FIRE_ORDER`) it leaves no depth, and the sea would paint it out: it comes after the sea, the
 * wake and the foam, and just before fire, which shines through it.
 */
export const CLEAR_ORDER = 4.4

/** Molded plastic: sharp clear-coat-like gloss, fine scratches, smudges and baked occlusion. */
export function plastic(o: PlasticOptions) {
  const m = new THREE.MeshPhysicalMaterial({
    name: o.name,
    color: o.color ?? 0xffffff,
    roughness: o.roughness ?? 0.207,
    metalness: o.metalness ?? 0,
    vertexColors: true,
    ior: 1.52,
    specularIntensity: o.specular ?? 1,
    ...(o.clear
      ? { transparent: true, opacity: 0.31, depthWrite: false, side: THREE.DoubleSide, roughness: 0.04 }
      : {}),
  })
  return patch(
    m,
    `plastic-${o.castFinish ? (o.gilt ? 2 : 1) : 0}-${o.bakedColor ? 1 : 0}-${o.clear ? 1 : 0}-${o.shine ? 1 : 0}-${o.phase ? 1 : 0}-${o.worn ? 1 : 0}`,
    s => {
      s.uniforms.uDetail = { value: o.detail }
      s.uniforms.uWear = { value: o.wear ?? 1 }
      s.vertexShader = s.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nvarying vec3 vLocal; varying vec3 vLocalN; varying float vAo; varying float vSeed; varying float vWorn;',
        )
        .replace(
          '#include <color_vertex>',
          o.bakedColor
            ? '#include <color_vertex>\n vAo = 1.0; vWorn = 0.0;'
            : `
        vColor = vec4(1.0); vAo = color.r;
        vWorn = ${o.worn ? 'clamp((1.0 - color.a) * 1.34, 0.0, 1.0)' : '0.0'};
        #ifdef USE_INSTANCING_COLOR
          vColor.rgb = instanceColor.rgb;
        #elif defined(USE_BATCHING_COLOR)
          vColor.rgb = getBatchingColor( getIndirectIndex( gl_DrawID ) ).rgb;
        #endif`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
        vLocal = position; vLocalN = normal; vSeed = 0.0;
        #ifdef USE_INSTANCING_COLOR
          vSeed = fract(dot(instanceColor.rgb, vec3(3.1, 5.3, 7.7)));
        #elif defined(USE_BATCHING_COLOR)
          vSeed = fract(dot(getBatchingColor( getIndirectIndex( gl_DrawID ) ).rgb, vec3(3.1, 5.3, 7.7)));
        #endif`,
        )
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
        uniform sampler2D uDetail; uniform float uWear; varying vec3 vLocal; varying vec3 vLocalN; varying float vAo; varying float vSeed; varying float vWorn;
        vec3 gDetail; float gWorn;`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
        vec3 an = abs(vLocalN); vec2 duv = an.y > 0.6 ? vLocal.xz : an.x > an.z ? vLocal.zy : vLocal.xy;
        gDetail = texture2D(uDetail, duv * 0.62 + vSeed * vec2(3.7, 1.9)).xyz - 0.5;
        gWorn = vWorn * smoothstep(-0.34, 0.12, gDetail.z + gDetail.x * 0.5);
        diffuseColor.rgb = mix(diffuseColor.rgb, max(diffuseColor.rgb * 1.5, vec3(0.3, 0.29, 0.28)), gWorn * 0.8);
        float roughnessFactor = clamp(roughness + gDetail.z * (0.3 * uWear), 0.045, 1.0);`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
        {
          vec3 dx = dFdx(vViewPosition), dy = dFdy(vViewPosition); vec2 ux = dFdx(duv), uy = dFdy(duv);
          vec3 t = dx * uy.y - dy * ux.y, b = dy * ux.x - dx * uy.x; float l = max(dot(t, t), dot(b, b));
          float near = smoothstep(26.0, 5.0, length(vViewPosition));
          if (l > 1e-14) normal = normalize(normal + (t * gDetail.x + b * gDetail.y) * inversesqrt(l) * (0.2 * uWear) * near);
        }`,
        )
        .replace(
          '#include <aomap_fragment>',
          `
        reflectedLight.indirectDiffuse *= vAo; reflectedLight.indirectSpecular *= mix(0.2, 1.0, vAo);
        reflectedLight.directDiffuse *= mix(0.55, 1.0, vAo); reflectedLight.directSpecular *= smoothstep(0.1, 0.8, vAo);
        // Light bleeding through the thin walls of colored ABS.
        reflectedLight.indirectDiffuse += diffuseColor.rgb * diffuseColor.rgb * 0.06 * vAo * airDim;`,
        )
      if (o.castFinish) {
        // Baked colors carry occlusion already. The opaque model can use the fourth channel
        // for the bright stones, polished rims and matte hides without splitting the draw.
        s.fragmentShader = s.fragmentShader
          .replace(
            '#include <color_fragment>',
            `#include <color_fragment>
            float enamel = 1.0 - smoothstep(0.15, 0.26, vColor.a);
            float alloy = smoothstep(0.22, 0.31, vColor.a) * (1.0 - smoothstep(0.45, 0.55, vColor.a));
            float hide = smoothstep(0.55, 0.64, vColor.a) * (1.0 - smoothstep(0.77, 0.92, vColor.a));
            diffuseColor.a = 1.0;`,
          )
          .replace(
            '#include <metalnessmap_fragment>',
            `#include <metalnessmap_fragment>
            roughnessFactor = clamp(roughnessFactor + hide * .19 - alloy * ${o.gilt ? '.25' : '.108'} - enamel * .13, .12, .82);
            metalnessFactor = max(metalnessFactor, alloy * ${o.gilt ? '.92' : '.63'});`,
          )
          .replace(
            '#include <emissivemap_fragment>',
            `#include <emissivemap_fragment>
            totalEmissiveRadiance += enamel * vColor.rgb * 1.32;`,
          )
      }
      if (o.shine)
        s.fragmentShader = s.fragmentShader.replace(
          '#include <emissivemap_fragment>',
          '#include <emissivemap_fragment>\n totalEmissiveRadiance += vColor.rgb * smoothstep(0.15, 1.2, max(vColor.g, vColor.b));',
        )
      if (o.phase) {
        // Two bright arcs circle each powered core in part space, even when the craft banks.
        s.uniforms.uPhase = o.phase
        s.fragmentShader =
          'uniform float uPhase;\n' +
          s.fragmentShader.replace(
            '#include <emissivemap_fragment>',
            `#include <emissivemap_fragment>
          vec2 coil = vLocal.xz * inversesqrt(max(dot(vLocal.xz, vLocal.xz), 0.0001));
          float a = uPhase + vLocal.y * 3.0;
          float arc = abs(dot(coil, vec2(cos(a), sin(a))));
          float live = smoothstep(0.12, 1.9, vColor.b);
          totalEmissiveRadiance += vec3(0.33, 1.58, 1.7) * live * smoothstep(0.74, 1.0, arc);`,
          )
      }
      if (o.clear)
        s.fragmentShader = s.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
        float rim = pow(max(1.0 - abs(dot(normalize(vViewPosition), normal)), 0.0), 3.0); diffuseColor.a = clamp(diffuseColor.a + rim * 0.55, 0.0, 1.0);
        #include <opaque_fragment>`,
        )
    },
  ) as THREE.MeshPhysicalMaterial
}

/** Ground: tile colors from a map; studs, seams and stacked plate edges drawn in the shader so they reach the horizon. */
export function groundMaterial(
  colors: THREE.Texture,
  detail: THREE.Texture,
  studs: boolean,
  paint: THREE.Texture | null,
  offshore?: Shore,
) {
  const m = new THREE.MeshStandardMaterial({ name: studs ? 'ground-studs' : 'ground', roughness: 0.42 })
  return patch(m, `ground-${studs}-${!!paint}-${!!offshore}`, s => {
    if (offshore)
      Object.assign(s.uniforms, {
        uVolcano: offshore.color,
        uCoast: offshore.uv,
        uPeak: offshore.peak,
        uFlow: offshore.time,
      })
    if (paint) s.uniforms.uPaint = { value: paint }
    s.uniforms.uColors = { value: colors }
    s.uniforms.uDetail = { value: detail }
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 vWorld; varying vec3 vWorldN; ${studs ? 'attribute vec3 offset;' : ''}`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\n vWorldN = normal;
        ${studs ? 'transformed.y *= smoothstep(20.0, 15.5, distance(offset, cameraPosition)); transformed += offset;' : ''}`,
      )
      .replace('#include <project_vertex>', `#include <project_vertex>\n${WORLD_VERTEX}`)
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        ${paint ? 'uniform sampler2D uPaint;' : ''}
        ${offshore ? 'uniform sampler2D uVolcano; uniform vec3 uCoast; uniform vec2 uPeak; uniform float uFlow;' : ''}
        uniform sampler2D uColors, uDetail; varying vec3 vWorld; varying vec3 vWorldN; float gAo; vec3 gBend;
        float line(float v, float w) { float d = abs(fract(v - 0.5) - 0.5), a = max(fwidth(v), 1e-5); return (1.0 - smoothstep(w, w + a * 1.2, d)) * min(1.0, w * 3.0 / a); }`,
      )
      .replace(
        '#include <color_fragment>',
        `
        vec3 wn = normalize(vWorldN); gAo = 1.0; gBend = vec3(0.0);
        vec2 at = (vWorld.xz - wn.xz * 0.05 + ${f(HALF)}) / ${f(TILE * GRID)};
        ${studs ? `at = ((floor(vWorld.xz / ${f(STUD)}) + 0.5) * ${f(STUD)} + ${f(HALF)}) / ${f(TILE * GRID)};` : ''}
        vec4 tile = texture2D(uColors, at);
        ${
          offshore
            ? `
        float heat=0.0;
        if (any(greaterThan(abs(at-0.5),vec2(0.5)))) {
          tile=texture2D(uVolcano, ((at-.5)*${f(GRID * TILE)}-uCoast.xy)*uCoast.z+.5);
          heat=1.0-tile.a;
          tile.a=1.0;
        }`
            : ''
        }
        diffuseColor.rgb = tile.rgb;
        ${
          paint
            ? `
        vec2 bayUV = (at - .5) * ${f((TILE * GRID) / (2 * YARD_HALF))};
        if(max(abs(bayUV.x),abs(bayUV.y))<.5 && tile.a>.5) diffuseColor.rgb=texture2D(uPaint,bayUV+.5).rgb;
        `
            : ''
        }
        ${
          studs
            ? ''
            : `
        if (wn.y > 0.5) {
          vec2 cell = vWorld.xz / ${f(STUD)}, p = (fract(cell) - 0.5) * ${f(STUD)}; float r = length(p), px = max(fwidth(cell.x), fwidth(cell.y)) * ${f(STUD)};
          float show = tile.a > 0.5 ? smoothstep(${f(STUD * 0.55)}, ${f(STUD * 0.12)}, px) : 0.0, R = ${f(STUD_RADIUS)};
          float edge = smoothstep(R - 0.016 - px, R - 0.004, r) * (1.0 - smoothstep(R, R + px + 0.004, r));
          gBend = vec3(p.x, 0.0, p.y) / max(r, 1e-3) * edge * show * 0.9;
          float foot = smoothstep(R - 0.002, R + px, r) * (1.0 - smoothstep(R, R + 0.07, r));
          float sunny = clamp(dot(p / max(r, 1e-3), vec2(-0.83, -0.55)), 0.0, 1.0);
          gAo = 1.0 - show * foot * (0.34 + 0.4 * sunny); gAo = mix(tile.a > 0.5 ? 0.93 : 1.0, gAo, max(show, 0.001));
          vec2 plate = vWorld.xz / ${f(TILE * 2)};
          gAo *= 1.0 - 0.42 * max(line(plate.x, 0.0035), line(plate.y, 0.0035));
        } else {
          float up = vWorld.y / ${f(PLATE)}, row = floor(up + 0.001), side = dot(vWorld.xz, abs(wn.zx)) / ${f(TILE * 2)} + mod(row, 2.0) * 0.5;
          gAo = 1.0 - 0.5 * max(line(up, 0.045), line(side, 0.004));
          diffuseColor.rgb *= 0.93 + 0.1 * fract(sin(row * 12.9 + floor(side) * 78.2) * 43758.5);
        }`
        }`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `
        vec3 grain = texture2D(uDetail, (wn.y > 0.5 ? vWorld.xz : vec2(vWorld.x + vWorld.z, vWorld.y)) * 0.31).xyz - 0.5;
        float roughnessFactor = clamp(roughness + grain.z * 0.34, 0.12, 1.0);
        ${offshore ? 'roughnessFactor = mix(roughnessFactor, .794, smoothstep(5., 15., vWorld.y) * (1.-smoothstep(.39,.5,length((vWorld.xz-uCoast.xy)*uCoast.z))));' : ''}`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `
        normal = normalize(normal + mat3(viewMatrix) * (gBend + vec3(grain.x, 0.0, grain.y) * 0.12 * smoothstep(40.0, 5.0, length(vViewPosition))));`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        ${
          offshore
            ? `
        if(heat>0.0){
          vec2 local=vWorld.xz-uCoast.xy;
          float fRiver=length(local-uPeak)*.7-vWorld.y*.66-uFlow*2.9;
          float strand=sin(fRiver*3.7+grain.g*4.0+sin(local.x*3.2+local.y*1.5));
          float stream=smoothstep(-.35,.8,strand)*.6+.5*heat;
          totalEmissiveRadiance+=vec3(2.7,.14+.63*stream*stream,.009)*stream*heat;
        }`
            : ''
        }`,
      )
      .replace(
        '#include <aomap_fragment>',
        'reflectedLight.indirectDiffuse *= gAo; reflectedLight.indirectSpecular *= gAo * 0.8; reflectedLight.directDiffuse *= mix(0.35, 1.0, gAo); reflectedLight.directSpecular *= gAo;',
      )
  }) as THREE.MeshStandardMaterial
}

export function roadMaterial(detail: THREE.Texture, color = 0x43474b) {
  const m = new THREE.MeshStandardMaterial({ name: 'road', color, roughness: 0.46 })
  m.defines = { USE_UV: '' }
  return patch(m, 'road', s => {
    s.uniforms.uDetail = { value: detail }
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D uDetail; float gAo;
        float band(float v, float c, float w) { float a = fwidth(v); return 1.0 - smoothstep(w, w + a, abs(v - c)); }
        float seam(float v, float w) { float d = abs(fract(v - 0.5) - 0.5), a = max(fwidth(v), 1e-5); return (1.0 - smoothstep(w, w + a * 1.2, d)) * min(1.0, w * 3.0 / a); }`,
      )
      .replace(
        '#include <color_fragment>',
        `
        float across = (vUv.x - 0.5) * 8.4, along = vUv.y; vec2 slab = vec2(across / 1.4, along / 2.8 + mod(floor(across / 1.4), 2.0) * 0.5);
        gAo = 1.0 - 0.55 * max(seam(slab.x, 0.005), seam(slab.y, 0.0026));
        diffuseColor.rgb *= 0.92 + 0.16 * fract(sin(dot(floor(slab), vec2(12.99, 78.23))) * 43758.5);
        float dash = band(across, 0.0, 0.075) * step(fract(along / 5.6), 0.5);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.85, 0.8), band(abs(across), 3.74, 0.07));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.95, 0.52, 0.01), dash);`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        'vec3 grain = texture2D(uDetail, vec2(across, along) * 0.31).xyz - 0.5; float roughnessFactor = clamp(roughness + grain.z * 0.4, 0.15, 1.0);',
      )
      .replace(
        '#include <aomap_fragment>',
        'reflectedLight.indirectDiffuse *= gAo; reflectedLight.directDiffuse *= gAo; reflectedLight.indirectSpecular *= gAo; reflectedLight.directSpecular *= gAo;',
      )
  }) as THREE.MeshStandardMaterial
}

/** Hologram used for parts that are not placed yet. */
export function ghostMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -4,
    uniforms: {
      uColor: { value: new THREE.Color() },
      uTime: { value: 0 },
      uOpacity: { value: 1 },
      uFill: { value: 0.3 },
      uOwn: { value: 0 },
    },
    vertexShader: `varying vec3 vN, vV, vW, vC; void main() {
      vec4 p = vec4(position, 1.0); vec3 n = normal; vC = vec3(1.0);
      #ifdef USE_INSTANCING
        p = instanceMatrix * p; n = mat3(instanceMatrix) * n;
      #endif
      #ifdef USE_INSTANCING_COLOR
        vC = instanceColor;
      #endif
      vec4 w = modelMatrix * p; vec4 v = viewMatrix * w; vN = normalize(normalMatrix * n); vV = -v.xyz; vW = w.xyz; gl_Position = projectionMatrix * v; }`,
    fragmentShader: `uniform vec3 uColor; uniform float uTime, uOpacity, uFill, uOwn; varying vec3 vN, vV, vW, vC;
      void main() {
        // Square on, rounding can take this past 1, and pow of a negative number is invalid: the glow then blacks out the screen.
        float facing = min(abs(dot(normalize(vN), normalize(vV))), 1.0), rim = pow(1.0 - facing, 2.2);
        float light = 0.62 + 0.38 * max(dot(normalize(vN), normalize(vec3(0.3, 0.8, 0.5))), 0.0);
        float sweep = smoothstep(0.93, 1.0, fract(vW.y * 0.7 - uTime * 0.55));
        gl_FragColor = vec4(mix(uColor, vC, uOwn) * (light + rim * 1.8 + sweep * 0.5), (uFill + rim * 0.75 + sweep * 0.16) * uOpacity);
      }`,
  })
}
