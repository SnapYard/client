import * as THREE from 'three'
import { fetchKept } from '../kept-store.ts'
import { again } from './loading.ts'
import { picture } from './picture.ts'

/**
 * The surface of weathered stone, for faces made of the material `rock`: sand, flakes, seams and pits from a small picture
 * (blender/textures.py), laid on from three sides in the model's own meters. It is gone 30 m off, where it would only shimmer.
 */
const flat = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1)
flat.needsUpdate = true
const picture_ = { value: flat as THREE.Texture },
  shown = { value: 1 }
let asked = false

/** Says whether it is drawn at all: not at low quality, and not on a phone or a tablet. */
export function grain(on: boolean) {
  shown.value = on ? 1 : 0
}

/** Fetches the picture when the first rock is made. Until it comes, and if it never does, stone is smooth. */
function fetch_() {
  if (asked || typeof document === 'undefined') return
  asked = true
  again(() => fetchKept('stone.webp', picture)).then(
    t => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping
      t.anisotropy = 8
      t.colorSpace = THREE.NoColorSpace
      picture_.value = t
    },
    () => (asked = false),
  )
}

/**
 * How much of the color of the light in the shade rock keeps, and what stands in for the rest. Under a blue sky that light is three
 * times as blue as it is red, and buff stone under it comes out green (hue 82). An eye there makes allowance for the sky, and sees buff.
 */
const KEPT = 0.25,
  SHADE = [1.1, 0.985, 0.85]

/**
 * How much of the blue of the haze is taken off rock nearby: a fifth of it over a dark bed, as from a boat at 100 m, is enough to turn the
 * bed blue. It keeps its brightness, so that near and far still part, and from some 300 m on the haze is as blue as everywhere.
 */
const CLEAR = 0.8

/** How much is left of the light between the beds, where hardly any comes, and what the lit ground adds to a face that sees it. */
const DARK = 0.4,
  GROUND = [1.3, 1.17, 0.96]

/** The kinds of bed: what the color of the stone is multiplied by. */
const PALE = [1.02, 1.03, 1.03],
  OCHRE = [1.07, 0.98, 0.78],
  RUST = [1.2, 0.82, 0.57],
  BROWN = [1.08, 0.92, 0.74]
/** The beds from the sea up: the height of the foot of each in meters, how bright it is, and its kind. No two stretches are alike. */
const BEDS: [foot: number, bright: number, kind: number[]][] = [
  [0, 1, OCHRE],
  [3.6, 1.31, PALE],
  [7.6, 0.8, OCHRE],
  [9.8, 0.57, RUST],
  [11.5, 1.41, PALE],
  [16.4, 0.86, OCHRE],
  [19.4, 0.5, BROWN],
  [21.6, 1.45, PALE],
  [28, 0.93, OCHRE],
  [31.8, 0.6, RUST],
  [34.2, 1.31, PALE],
  [40.5, 0.72, OCHRE],
  [45, 1.48, PALE],
  [51.6, 0.6, RUST],
  [54.2, 1, OCHRE],
  [60, 1.45, PALE],
  [66, 0.55, BROWN],
  [68.6, 1.52, PALE],
  [75.6, 0.8, OCHRE],
  [79, 1.57, PALE],
]
/**
 * From the sea level beds on level joints look like stacked slabs. So with distance the color lets go of the joints: the beds roll this many
 * meters up and down across them, and weather has run down the faces in dark streaks, which take this much of the light at most.
 */
const ROLL = 2.4,
  STREAK = 0.4

/** How many meters of beds the strip below holds, and how many dots. */
const TALL = 96,
  DOTS = 1024

/**
 * The color of the beds by height, as a strip one dot wide, at half its strength. As a picture it costs one look, and the card
 * itself smooths it with distance, so that thin layers never shimmer.
 */
function strip() {
  const data = new Uint8Array(DOTS * 4),
    chance = (n: number) => Math.abs(Math.sin(n * 127.1) * 43758.5453) % 1,
    ease = THREE.MathUtils.smoothstep,
    // Layers within the beds, each a little its own.
    layer = (y: number) =>
      chance(Math.floor(y)) + (chance(Math.floor(y) + 1) - chance(Math.floor(y))) * ease(y % 1, 0.3, 0.7)
  for (let i = 0; i < DOTS; i++) {
    const y = ((i + 0.5) / DOTS) * TALL,
      own = 0.76 + 0.3 * layer(y * 0.9 + 40) + 0.16 * layer(y * 2.7 + 9)
    let c = [0, 0, 0]
    for (const [foot, bright, kind] of BEDS) {
      const t = foot ? ease(y, foot - 0.3, foot + 0.3) : 1
      c = c.map((v, k) => v + (kind[k] * bright - v) * t)
    }
    data.set([...c.map(v => Math.min(255, Math.round(v * own * 127.5))), 255], i * 4)
  }
  const t = new THREE.DataTexture(data, 1, DOTS)
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.needsUpdate = true
  return t
}
let beds: THREE.Texture | undefined

/** Makes baked stone rock: to be called when the rest of its shader is written. */
export function weather(s: THREE.WebGLProgramParametersWithUniforms) {
  fetch_()
  s.uniforms.uGrain = picture_
  s.uniforms.uGrainOn = shown
  s.uniforms.uBeds = { value: (beds ??= strip()) }
  s.vertexShader = s.vertexShader
    .replace(
      '#include <common>',
      `#include <common>
      varying vec3 vEast, vUp, vSouth; varying vec4 vBed; varying vec2 vWeather;
      float chance(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float patches(vec2 p) {
        vec2 i = floor(p), f = smoothstep(0.0, 1.0, p - i);
        return mix(mix(chance(i), chance(i + vec2(1, 0)), f.x), mix(chance(i + vec2(0, 1)), chance(i + 1.0), f.x), f.y);
      }`,
    )
    .replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      vec3 spot = position, looks = normal;
      #ifdef USE_INSTANCING
        spot = (instanceMatrix * vec4(position, 1.0)).xyz; looks = normalize(mat3(instanceMatrix) * normal);
      #endif
      // Light that comes from the ground is as red as it is blue, and that of the sky is not.
      float light = dot(vFallen, vec3(0.2126, 0.7152, 0.0722)), ground = smoothstep(0.45, 0.85, vFallen.r / max(vFallen.b, 0.001));
      vFallen = mix(light * vec3(${SHADE.join(', ')}), vFallen, ${KEPT});
      // Darker still where little light comes, between the beds; but where a face sees the lit ground, that lights it, and most from below.
      vFallen *= ${DARK} + ${1.08 - DARK} * smoothstep(0.1, 0.8, light);
      vFallen += vec3(${GROUND.join(', ')}) * (ground * smoothstep(0.1, 0.4, light) * (1.0 - smoothstep(0.5, 0.9, light)) * (0.62 - 0.38 * looks.y) / (1.0 + max(spot.y - 6.0, 0.0) * 0.08));
      // The beds dip to the west and roll. Then stains, the foot that the sea wets, and what the sun has bleached.
      float stain = patches(vec2((spot.x + spot.z * 0.6) * 0.09 + 7.0, spot.y * 0.13 + spot.z * 0.05 + 3.0));
      vBed.x = spot.y - 0.075 * clamp(spot.x + 17.0, -40.0, 40.0) * clamp((spot.y - 6.0) / 16.0, 0.0, 1.0) + 0.6 * sin(spot.x * 0.11 + spot.z * 0.07) + 0.4 * sin(spot.z * 0.19 - spot.x * 0.05);
      vWeather.x = vBed.x + ${ROLL.toFixed(2)} * (2.0 * patches(vec2(spot.x * 0.052 + spot.y * 0.02 + 11.0, spot.z * 0.06 + 5.0)) + 0.8 * patches(vec2(spot.x * 0.13 + 3.0, spot.z * 0.14 - spot.y * 0.03 + 21.0)) - 1.4) + 0.05 * (spot.x + spot.z + 60.0);
      // Streaks begin at some height and run out farther down, and hardly any are on what looks up.
      vWeather.y = smoothstep(0.35, 0.75, patches(vec2((spot.x - spot.z) * 0.11 + 40.0, spot.y * 0.075))) * (1.0 - smoothstep(0.3, 0.7, abs(looks.y)));
      vBed.y = 0.75 * smoothstep(0.6, 0.85, stain);
      vBed.z = 1.0 - smoothstep(1.0, 6.0, spot.y + 1.5 * (stain - 0.5));
      vBed.w = min(1.0, 0.5 * smoothstep(30.0, 85.0, spot.y) + 0.6 * smoothstep(0.5, 0.95, looks.y));
      // The model's own three ways as the camera sees them.
      mat3 stands = mat3(modelViewMatrix);
      #ifdef USE_INSTANCING
        stands = stands * mat3(instanceMatrix);
      #endif
      vEast = normalize(stands[0]); vUp = normalize(stands[1]); vSouth = normalize(stands[2]);`,
    )
  s.fragmentShader = s.fragmentShader
    .replace(
      '#include <fog_fragment>',
      `#ifdef USE_FOG
        vec3 bare = gl_FragColor.rgb, hazed = haze(bare);
        float thick = 1.0 - (haze(bare + 1.0) - hazed).g;
        vec3 air = hazed - bare * (1.0 - thick);
        air = mix(air, vec3(dot(air, vec3(0.2126, 0.7152, 0.0722))), ${CLEAR} * (1.0 - smoothstep(0.25, 0.5, thick)));
        gl_FragColor.rgb = bare * (1.0 - thick) + air;
      #endif`,
    )
    .replace(
      '#include <common>',
      '#include <common>\nuniform sampler2D uGrain; uniform float uGrainOn; uniform sampler2D uBeds; varying vec3 vEast, vUp, vSouth; varying vec4 vBed; varying vec2 vWeather;',
    )
    .replace(
      '#include <emissivemap_fragment>',
      `{
        // Bed on bed: the strip, stained here and there, and each block's own shade drawn stronger. What grows on it stays green.
        float far = smoothstep(25.0, 120.0, length(vViewPosition));
        vec3 stone = diffuseColor.rgb, bed = 2.0 * texture2D(uBeds, vec2(0.5, vBed.x / ${TALL}.0)).rgb;
        bed = mix(bed, 2.0 * texture2D(uBeds, vec2(0.5, vWeather.x / ${TALL}.0)).rgb, far);
        bed = mix(bed, vec3(${RUST.map(v => (v * 0.75).toFixed(3)).join(', ')}), vBed.y);
        bed = mix(bed, bed * vec3(0.56, 0.6, 0.62), vBed.z) * (1.0 + 0.12 * vBed.w);
        bed *= clamp(sqrt(dot(stone, vec3(0.2126, 0.7152, 0.0722)) / 0.33), 0.5, 1.5);
        // The haze takes from the difference between beds, so from the sea it is drawn stronger: in brightness, and a little in color.
        float bright = dot(bed, vec3(0.2126, 0.7152, 0.0722));
        bed = (bed + 0.3 * far * (bed - bright * vec3(1.05, 0.99, 0.88))) * (1.0 + 0.8 * far * (bright - 0.86));
        float along = vLocal.x + 1.13 * vLocal.z + 0.35 * sin(vLocal.y * 0.4);
        bed *= 1.0 - ${STREAK} * far * vWeather.y * smoothstep(-0.2, 0.9, 0.5 * sin(along * 1.31) + 0.5 * sin(along * 0.53 + 1.7) + 0.4 * sin(along * 3.17 + 0.6));
        // Pale stone in full sun must still have a color.
        bed /= 1.0 + 1.5 * max(0.0, dot(stone * bed, vec3(0.2126, 0.7152, 0.0722)) - 0.44);
        diffuseColor.rgb = stone * mix(vec3(1.0), bed, smoothstep(0.05, 0.16, (stone.r - stone.g) / max(stone.r, 0.001)));
        float close = uGrainOn * smoothstep(30.0, 9.0, length(vViewPosition));
        // Asked for before the branch, for in it nothing can be told from the dots beside this one.
        vec3 at = vLocal * 0.47, px = dFdx(at), py = dFdy(at);
        if (close > 0.0) {
          vec3 k = abs(vLocalN); k = pow(k, vec3(6.0)); k /= k.x + k.y + k.z;
          vec3 lean = vec3(0.0); float light = 0.0;
          if (k.x > 0.04) { vec3 g = textureGrad(uGrain, at.zy, px.zy, py.zy).rgb - 0.5; lean += k.x * vec3(0.0, g.y, g.x); light += k.x * g.z; }
          if (k.y > 0.04) { vec3 g = textureGrad(uGrain, at.xz, px.xz, py.xz).rgb - 0.5; lean += k.y * vec3(g.x, 0.0, g.y); light += k.y * g.z; }
          if (k.z > 0.04) { vec3 g = textureGrad(uGrain, at.xy + 0.37, px.xy, py.xy).rgb - 0.5; lean += k.z * vec3(g.x, g.y, 0.0); light += k.z * g.z; }
          // The same again, broad: it breaks up the repeat. And small, for the sand that shows from two paces.
          vec2 b = k.x > k.z ? at.zy : at.xy, bx = k.x > k.z ? px.zy : px.xy, by = k.x > k.z ? py.zy : py.xy;
          if (k.y > 0.5) { b = at.xz; bx = px.xz; by = py.xz; }
          float broad = textureGrad(uGrain, b.yx * vec2(0.19, 0.23) + 0.21, bx.yx * 0.21, by.yx * 0.21).b - 0.5;
          vec3 sand = textureGrad(uGrain, b * 3.7 + 0.63, bx * 3.7, by * 3.7).rgb - 0.5;
          // In the shade there is no sun to show how it leans: what leans up has more of the sky, and the sky is brighter on one hand.
          float value = 1.0 + close * (0.9 * light + 0.7 * broad + 0.55 * sand.z + 0.95 * (lean.y + 0.35 * sand.y) + 0.35 * (lean.x + lean.z));
          diffuseColor.rgb *= max(value, 0.3);
          // From close by weathered stone is paler and grayer than its layers are from the sea, most of all where salt has dried on it.
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3333))) * vec3(1.2, 1.12, 1.0), close * clamp(0.5 + 1.8 * broad + 0.8 * light, 0.15, 0.75));
          normal = normalize(normal + (vEast * lean.x + vUp * (lean.y + 0.3 * sand.y) + vSouth * lean.z) * (2.1 * close));
        }
      }
      #include <emissivemap_fragment>`,
    )
}
