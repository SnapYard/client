import * as THREE from 'three'
import { time } from './fire.ts'
import { patch } from './shaders.ts'

/**
 * Lava in a model: whatever is made of the material `lava` runs, in the colors of the rivers on the ground (groundMaterial in
 * shaders.ts). A model has no map to say where lava runs, so its points do, in their color: red is how far down the stream a
 * point lies, 40 meters from 0 to 1, green how hot it is, blue how far it is across, 16 meters from 0 to 1 with the middle at a
 * half, and the fourth how fast it runs, 1 for a fall and 0 for what only glows. What falls is drawn out in strands, and what
 * lies still has a crust with bright cracks in it.
 */
export function lavaMaterial() {
  const m = new THREE.MeshStandardMaterial({ name: 'lava', roughness: 0.7, metalness: 1, vertexColors: true })
  return patch(m, 'lava', s => {
    s.uniforms.uTime = time
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime; float gHot;
        float lavaHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float lavaNoise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(lavaHash(i), lavaHash(i + vec2(1, 0)), f.x), mix(lavaHash(i + vec2(0, 1)), lavaHash(i + vec2(1, 1)), f.x), f.y);
        }`,
      )
      .replace(
        '#include <color_fragment>',
        `
        float down = vColor.r * 40.0, across = (vColor.b - 0.5) * 16.0, heat = vColor.g, fast = vColor.a;
        // The skin that has cooled is carried along, slower than what runs under it.
        float run = down - uTime * (0.1 + 3.4 * fast), late = down - uTime * (0.05 + 2.3 * fast);
        across += 0.35 * (lavaNoise(vec2(across * 0.9, run * 0.5)) - 0.5);
        float drawn = mix(1.0, 0.3, smoothstep(0.1, 0.6, fast));
        float body = lavaNoise(vec2(across * 1.9 + 7.0, run * 0.9 * drawn)) * 0.6 + lavaNoise(vec2(across * 5.3, run * 2.3 * drawn)) * 0.4;
        float skin = lavaNoise(vec2(across * 1.4 + 31.0, late * 1.1 * drawn)) * 0.62 + lavaNoise(vec2(across * 3.7 + 3.0, late * 2.6 * drawn)) * 0.38;
        float cracks = 1.0 - smoothstep(0.02, 0.2, abs(skin - 0.5));
        // How much of it the skin covers: little where it is hot.
        float shut = smoothstep(0.36, 0.72, skin + (0.76 - heat) * 0.8) * (1.0 - 0.6 * cracks * (1.0 - fast));
        gHot = heat * (0.5 + 0.85 * body) * (1.0 - 0.82 * shut) * (1.0 + 0.08 * sin(uTime * 1.7 + down * 0.3) + 0.05 * sin(uTime * 2.9 + across));
        diffuseColor.rgb = vec3(0.03, 0.007, 0.003);`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += vec3(2.3, 0.12 + 0.44 * gHot * gHot, 0.008 + 0.03 * gHot * gHot * gHot) * gHot;`,
      )
  })
}
