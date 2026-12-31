import * as THREE from 'three'

/**
 * Hot specks that shine by themselves, in one draw call. Each of the `most` has its place and how far through its life it is (`aAt`), and
 * which way it flies and how big it is (`aWay`). They are born nearly white, cool through orange to a dull red, and have no edge.
 */
export function sparks(most: number) {
  const g = new THREE.InstancedBufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
  g.setIndex([0, 1, 2, 0, 2, 3])
  for (const name of ['aAt', 'aWay'])
    g.setAttribute(
      name,
      new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4).setUsage(THREE.DynamicDrawUsage),
    )
  g.instanceCount = 0
  const m = new THREE.ShaderMaterial({
    name: 'sparks',
    transparent: true,
    depthWrite: false,
    // They add light, and hide a little of what is behind them, or they would be lost against a bright sky.
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `
      attribute vec4 aAt; attribute vec4 aWay; varying vec2 vAt; varying float vLife; varying float vMuch;
      void main() {
        vAt = position.xy; vLife = aAt.w;
        vec4 p = viewMatrix * vec4(aAt.xyz, 1.0);
        vec2 way = (viewMatrix * vec4(aWay.xyz, 0.0)).xy;
        float fast = length(way), far = max(-p.z, 0.1);
        way = fast > 1e-4 ? way / fast : vec2(0.0, 1.0);
        // Never thinner than a point of the picture, or it would twinkle. What it is made wider by, it loses in light.
        float least = far * 0.0016, r = max(aWay.w, least);
        vMuch = min(1.0, aWay.w / least);
        p.xy += way * position.y * (r + min(fast * 0.011, r * 3.6)) + vec2(way.y, -way.x) * position.x * r;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      varying vec2 vAt; varying float vLife; varying float vMuch;
      void main() {
        float r = dot(vAt, vAt);
        if (r > 1.0) discard;
        float soft = (1.0 - r) * (1.0 - r), heart = soft * soft * soft;
        vec3 hot = mix(vec3(4.2, 2.0, 0.5), vec3(3.0, 0.62, 0.05), smoothstep(0.0, 0.3, vLife));
        hot = mix(hot, vec3(0.75, 0.07, 0.01), smoothstep(0.3, 0.9, vLife));
        float shows = vMuch * smoothstep(0.0, 0.05, vLife) * (1.0 - smoothstep(0.7, 1.0, vLife));
        gl_FragColor = vec4(hot * (0.35 * soft + heart) * shows, min(1.0, 1.5 * soft) * shows);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  return new THREE.Mesh(g, m)
}
