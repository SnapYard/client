import * as THREE from 'three'

/** Soft round puffs that face the camera. Each of the `most` has its middle and its radius (`aAt`), and its color and how thick it is (`aTint`). */
export function puffs(most: number) {
  const g = new THREE.InstancedBufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
  g.setIndex([0, 1, 2, 0, 2, 3])
  for (const name of ['aAt', 'aTint'])
    g.setAttribute(
      name,
      new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4).setUsage(THREE.DynamicDrawUsage),
    )
  g.instanceCount = 0
  const m = new THREE.ShaderMaterial({
    name: 'smoke',
    transparent: true,
    depthWrite: false,
    vertexShader: `
      attribute vec4 aAt; attribute vec4 aTint; varying vec2 vAt; varying vec4 vTint;
      void main() {
        vAt = position.xy; vTint = aTint;
        vec4 p = viewMatrix * vec4(aAt.xyz, 1.0);
        // Close to the eye it thins out, rather than fill the view.
        vTint.a *= smoothstep(2.0, 9.0, -p.z);
        p.xy += position.xy * aAt.w;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      varying vec2 vAt; varying vec4 vTint;
      void main() {
        float r = dot(vAt, vAt);
        if (r > 1.0) discard;
        gl_FragColor = vec4(vTint.rgb, vTint.a * (1.0 - r) * (1.0 - r));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  return new THREE.Mesh(g, m)
}
