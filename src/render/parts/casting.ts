import * as THREE from 'three'
import type { Assets } from '../assets.ts'
import { patch, plastic, type PlasticOptions } from '../shaders.ts'
import { POOL_HEAD, POOL_LIGHT, pools } from '../world/molds/glow.ts'

/**
 * The finishes of a foundry. `cast` is metal in the color of the piece, rough from the sand and ground bright where it stands up. `molten` is the same metal while it runs:
 * its light is all it has, brighter where its model is hotter, with a crust that drifts on it. `forged` and `clay` are
 * iron and fired clay that catch that light, as far as their models say (`blender/parts_casting.py`). `sand` is what it is
 * poured in.
 */
type Shader = THREE.WebGLProgramParametersWithUniforms

/** The light that a color of metal has when it is hot: the same hue, clear and strong. Metal that is all but black hardly shines. */
const HUE = `
  vec3 hotHue(vec3 c) {
    float most = max(max(c.r, c.g), max(c.b, 0.004));
    return c / most * smoothstep(0.0, 0.12, most);
  }`

/** One of these on top of what every finish of the pieces does. */
function finish(o: PlasticOptions, key: string, more: (s: Shader) => void) {
  const m = plastic({ worn: true, ...o }),
    edit = m.userData.edit as (s: Shader) => void
  patch(m, `casting-${key}`, s => {
    edit(s)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${HUE}`)
    more(s)
  })
  return m
}
/** Its own color, whatever the piece's is, and the light of the metal in that one. Over a mold that is full, the light of that as well. */
const warmed = (s: Shader) => {
  Object.assign(s.uniforms, pools)
  s.vertexShader = s.vertexShader
    .replace('#include <common>', `#include <common>\nvarying float vWarm;${POOL_HEAD}`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>\n vWarm = color.g;${POOL_LIGHT}`)
  s.fragmentShader = s.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying float vWarm; varying vec3 vPool;')
    .replace('#include <color_fragment>', '')
    .replace(
      '#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n totalEmissiveRadiance += hotHue(vColor.rgb) * vWarm * 1.15 + vPool * (diffuseColor.rgb * 3.0 + 0.04) * mix(0.5, 1.0, vAo);',
    )
}
/** Tilts the surface by a pattern on it, as the finishes of the pieces do with their scratches. */
const TILT = `
  vec3 tilt(vec2 at, vec2 by) {
    vec3 dx = dFdx(vViewPosition), dy = dFdy(vViewPosition); vec2 ux = dFdx(at), uy = dFdy(at);
    vec3 t = dx * uy.y - dy * ux.y, b = dy * ux.x - dx * uy.x; float l = max(dot(t, t), dot(b, b));
    return l > 1e-14 ? (t * by.x + b * by.y) * inversesqrt(l) : vec3(0.0);
  }`
/**
 * Metal that has cooled in sand: rough, clouded and dark where it lies low. What stands up has been ground flat, and is bright,
 * with the lines of the grinding in it. The third channel of the model's color says which is which.
 */
const skinned = (s: Shader) => {
  s.vertexShader = s.vertexShader
    .replace('#include <common>', '#include <common>\nvarying float vGround;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\n vGround = color.b;')
  s.fragmentShader = s.fragmentShader
    .replace('#include <common>', `#include <common>\nvarying float vGround;\n${TILT}`)
    .replace(
      '#include <metalnessmap_fragment>',
      `#include <metalnessmap_fragment>
      float cloud = texture2D(uDetail, vLocal.xz * 0.21 + vSeed * 3.1).z - 0.5,
        close = smoothstep(14.0, 3.0, length(vViewPosition));
      vec3 grain = texture2D(uDetail, duv * 2.6 + vSeed).xyz - 0.5, lines = texture2D(uDetail, vec2(duv.x * 5.5, duv.y * 0.3)).xyz - 0.5;
      diffuseColor.rgb *= mix((1.0 + 0.45 * cloud + 0.3 * grain.z * close) * mix(0.72, 1.0, smoothstep(0.4, 0.95, vAo)), 1.24 + 0.4 * lines.z, vGround);
      diffuseColor.rgb = mix(diffuseColor.rgb, sqrt(diffuseColor.rgb), 0.05 * vGround + 0.22 * gWorn);
      metalnessFactor = mix(0.4, 0.76, vGround);
      roughnessFactor = clamp(mix(0.5 + 0.3 * grain.z, 0.24 + 0.26 * lines.z - 0.1 * cloud, vGround) - gWorn * 0.1, 0.16, 1.0);`,
    )
    .replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      normal = normalize(normal + close * mix(tilt(duv, grain.xy) * 0.75, tilt(duv, vec2(lines.x, 0.0)) * 0.3, vGround));`,
    )
}
/** Sand, a little damp: every grain its own shade, and never as dark in a corner as something solid is. */
const grainy = (s: Shader) => {
  s.fragmentShader = s.fragmentShader
    .replace('#include <common>', `#include <common>\n${TILT}`)
    .replace(
      '#include <metalnessmap_fragment>',
      `#include <metalnessmap_fragment>
      vec3 grit = texture2D(uDetail, vLocal.xz * 6.3).xyz - 0.5, lump = texture2D(uDetail, vLocal.xz * 1.1 + 0.4).xyz - 0.5;
      diffuseColor.rgb *= (1.0 + 1.2 * grit.z + 0.45 * lump.z) * mix(1.8, 1.0, vAo);`,
    )
    .replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      normal = normalize(normal + smoothstep(12.0, 2.0, length(vViewPosition)) * (tilt(duv, grit.xy) * 0.7 + tilt(duv, lump.xy) * 0.35));`,
    )
}
/** Seconds from one drop off a lip to the next, and which part of them it hangs there. */
const DROP = 3.6,
  HANG = 0.88,
  /** Where it hangs: how far to either side of the middle, and how high. As in the model. */
  LIP = [0.596, 0.652]
const running = (time: THREE.Uniform<number>) => (s: Shader) => {
  s.uniforms.uHot = time
  // The second channel of the model's color: 0 on what lies still, a half on what creeps over a lip, and 1 on the drop below it.
  s.vertexShader = s.vertexShader
    .replace('#include <common>', '#include <common>\nuniform float uHot; varying float vRun;')
    .replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      vRun = color.g;
      if (vRun > 0.75) {
        vec3 stands = vec3(0.0);
        #ifdef USE_BATCHING
          stands = batchingMatrix[3].xyz;
        #elif defined( USE_INSTANCING )
          stands = instanceMatrix[3].xyz;
        #endif
        vec3 lip = vec3(sign(position.x) * ${LIP[0]}, ${LIP[1]}, sign(position.z) * ${LIP[0]});
        float t = fract(uHot / ${DROP.toFixed(2)} + dot(stands.xz, vec2(0.37, 0.61)) + (position.x > 0.0 ? 0.43 : 0.0)),
          falls = max(0.0, t - ${HANG}) * ${DROP.toFixed(2)}, down = 4.9 * falls * falls;
        vec3 from = (position - lip) * smoothstep(0.0, 0.75, t) * step(down, lip.y - 0.02);
        from.y *= 1.0 + min(1.2, falls * 5.0);
        transformed = lip + from - vec3(0.0, down, 0.0);
      }`,
    )
  s.fragmentShader = s.fragmentShader
    .replace(
      '#include <common>',
      `#include <common>
      uniform float uHot; varying float vRun;
      vec2 spot(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
      // How far it is to the nearest seam between two plates of crust, and which plate this is.
      vec2 crust(vec2 p) {
        vec2 c = floor(p), f = p - c; float a = 9.0, b = 9.0, id = 0.0;
        for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
          vec2 g = vec2(float(i), float(j)), o = spot(c + g);
          o = 0.5 + 0.38 * sin(uHot * 0.35 + 6.2831 * o); float d = length(g + o - f);
          if (d < a) { b = a; a = d; id = spot(c + g + 7.0).x; } else if (d < b) b = d;
        }
        return vec2(b - a, id);
      }`,
    )
    .replace(
      '#include <color_fragment>',
      '#include <color_fragment>\n vec3 hot = hotHue(diffuseColor.rgb); diffuseColor.rgb *= 0.16;',
    )
    .replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      {
        // On a lip the crust goes with the metal: out, and then down.
        vec2 at = vRun > 0.25 ? vec2((vLocal.x - vLocal.z) * 6.0, (length(vLocal.xz) - vLocal.y) * 11.0 - uHot * 0.45) : vLocal.xz * 7.5 + vLocal.y * vec2(5.0, 3.0);
        at += 0.35 * vec2(sin(at.y * 1.3 + uHot * 0.21), cos(at.x * 1.1 - uHot * 0.17));
        vec2 k = crust(at);
        float seam = 1.0 - smoothstep(0.02, 0.17, k.x),
          drift = 0.5 + 0.25 * (sin(at.x * 0.9 + uHot * 0.4) + sin(at.y * 1.2 - uHot * 0.31)),
          // Cold metal is a skin of plates with light between them. Hot metal has broken it up.
          skin = smoothstep(0.22, 0.8, vAo + (k.y - 0.5) * 0.3), core = smoothstep(0.5, 1.05, vAo + (drift - 0.5) * 0.35);
        float glow = max(mix(0.05 + 0.05 * k.y, 0.8, skin), seam * mix(0.55, 0.95, skin));
        totalEmissiveRadiance += hot * (glow + 0.6 * core) + hot.gbr * hot.r * 0.08 * core;
      }`,
    )
}

export function castingMaterials(a: Assets) {
  const make = (name: string, key: string, o: Partial<PlasticOptions>, more: (s: Shader) => void) =>
      finish({ name, detail: a.plastic, ...o }, key, more),
    time = new THREE.Uniform(0)
  return {
    cast: make('cast', 'cast', { metalness: 0.6, roughness: 0.4 }, skinned),
    forged: make('forged', 'warmed', { color: 0x4c5057, metalness: 0.66, roughness: 0.42, wear: 1.5 }, warmed),
    clay: make('clay', 'warmed', { color: 0x4d4138, roughness: 0.82, wear: 1.8, specular: 0.5 }, warmed),
    sand: make('sand', 'sand', { color: 0xf2d8a6, roughness: 0.93, specular: 0.3 }, grainy),
    molten: Object.assign(make('molten', 'molten', { roughness: 0.55, wear: 0.4, specular: 0.3 }, running(time)), {
      time,
    }),
  }
}
