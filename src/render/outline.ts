import * as THREE from 'three'

const uniforms = {
  uWide: { value: new THREE.Vector2() },
  uColor: { value: new THREE.Color(0xff3a1e).multiplyScalar(1.7) },
}
let last: unknown = null,
  since = 0

/** A bright edge around whoever is picked: their own shape again, a few pixels bigger and inside out. */
export const outline = () =>
  new THREE.ShaderMaterial({
    name: 'outline',
    side: THREE.BackSide,
    uniforms,
    vertexShader: `
      #include <common>
      #include <batching_pars_vertex>
      uniform vec2 uWide;
      void main() {
        #include <batching_vertex>
        mat4 at = modelViewMatrix;
        #ifdef USE_BATCHING
          at = modelViewMatrix * batchingMatrix;
        #endif
        vec4 v = at * vec4(position, 1.0);
        vec2 n = (mat3(at) * normal).xy;
        gl_Position = projectionMatrix * v;
        // Behind the figure itself, so that only its edge shows and no lines run across it.
        vec4 back = projectionMatrix * (v + vec4(normalize(v.xyz) * 0.14, 0.0));
        gl_Position.z = back.z / back.w * gl_Position.w;
        gl_Position.xy += n / max(length(n), 1e-3) * uWide * gl_Position.w;
      }`,
    fragmentShader: 'uniform vec3 uColor; void main() { gl_FragColor = vec4(uColor, 1.0); }',
  })
/** How wide the edge is this frame. It is wider for a moment on somebody new. */
export function edge(who: unknown, dt: number) {
  since = who === last ? since + dt : 0
  last = who
  const px = Math.max(2.6, innerHeight / 330) + 5 * Math.exp(-since * 9)
  uniforms.uWide.value.set((2 * px) / innerWidth, (2 * px) / innerHeight)
}
