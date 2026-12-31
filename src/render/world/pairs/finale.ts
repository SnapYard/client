import * as THREE from 'three'
import { sizeOf } from '../../../core/puzzles.ts'
import type { Progress } from '../../../core/solving.ts'
import { STUD } from '../../../core/units.ts'
import { eye, falling, lightOf, watchEye } from './look.ts'
import { BURST, CALM, GATHER, STEADY } from './timing.ts'

const f = (n: number) => n.toFixed(4)
/** Threads of light for each cell of every path. */
const THREADS = 3
type Middle = (cell: number) => [number, number]

/** What happens when the last pair is joined and all of the wall is right: light is drawn out of the paths and into the middle, goes out over the wall as a ring of gold, and leaves it brighter than it was. */
export class Finale {
  readonly meshes: [THREE.Mesh, THREE.Mesh<THREE.InstancedBufferGeometry>]
  private readonly wall: Progress
  private readonly middle: Middle
  private readonly t = { value: 0 }
  /** When the wall that the threads were made for was solved. */
  private made = -1

  constructor(wall: Progress, at: [number, number], out: number, middle: Middle) {
    this.wall = wall
    this.middle = middle
    const [w, h] = sizeOf(wall.spec).map(n => n * STUD),
      wave = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h).translate(w / 2, h / 2, out),
        falling({
          name: 'finale',
          uniforms: {
            uT: this.t,
            uEye: eye,
            uAt: { value: new THREE.Vector2(...at) },
            uFull: { value: new THREE.Vector2(w, h) },
          },
          vertexShader: `varying vec2 vAt; void main() { vAt = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
          fragmentShader: `uniform float uT, uEye; uniform vec2 uAt, uFull; varying vec2 vAt;
            void main() {
              vec2 p = vAt - uAt; float r = length(p), a = atan(p.y, p.x), t = uT - ${f(BURST)};
              const vec3 gold = vec3(1.0, 0.5, 0.09), pale = vec3(1.0, 0.72, 0.28);
              // The wall grows dusky while its light is drawn into the middle.
              float gather = smoothstep(${f(GATHER - 0.4)}, ${f(BURST - 0.2)}, uT), spent = smoothstep(0.0, 0.9, t);
              float turn = uT * 0.1, rays = pow(0.5 + 0.5 * cos(8.0 * (a + turn)), 6.0) + 0.5 * pow(0.5 - 0.5 * cos(8.0 * (a + turn)), 10.0);
              float sun = gather * gather * (1.0 - spent);
              vec3 light = sun * (pale * 0.62 * exp(-pow(r / 0.17, 2.0)) + gold * (0.26 * exp(-r / 0.3) + 0.34 * rays * exp(-r / (0.45 + 0.9 * spent))));
              // The ring: a fine bright line with gold behind it, and a little shade in front that sets it off.
              float spokes = pow(0.5 + 0.5 * cos(24.0 * a), 3.0), front = 2.75 * max(t, 0.0) - 0.05, ahead = front - r, born = smoothstep(0.0, 0.25, t);
              float line = born * exp(-pow(ahead / (ahead < 0.0 ? 0.03 : 0.065), 2.0)), band = born * smoothstep(-0.07, 0.03, ahead) * exp(-max(ahead, 0.0) / (0.12 + 0.62 * spokes));
              float shade = born * exp(-pow((ahead + 0.24) / 0.2, 2.0)), passed = smoothstep(-0.05, 0.3, ahead);
              light += vec3(1.0, 0.6, 0.15) * line * 0.85 + gold * band * 0.3;
              float dusk = 1.0 - 0.34 * gather * (1.0 - 0.6 * exp(-r / 0.5)) - 0.18 * shade;
              float dawn = ${f(STEADY)} + 0.34 * exp(-max(ahead, 0.0) / 1.7) * (1.0 - smoothstep(2.2, 4.4, t));
              // It thins out at the very edge of the frame, so that none shows.
              vec2 rim = smoothstep(0.0, 0.12, vAt) * smoothstep(0.0, 0.12, uFull - vAt);
              gl_FragColor = vec4(light * uEye * rim.x * rim.y, mix(1.0, mix(dusk, dawn, passed) - 0.75 * line - 0.3 * band, rim.x * rim.y));
            }`,
        }),
      )
    const strip = new THREE.PlaneGeometry(1, 1, 10, 1),
      g = new THREE.InstancedBufferGeometry()
    g.index = strip.index
    g.setAttribute('position', strip.attributes.position)
    const threads = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        name: 'threads',
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: { uT: this.t, uEye: eye, uAt: { value: new THREE.Vector3(...at, out + 0.03) } },
        vertexShader: `attribute vec3 from, hue; attribute vec4 seed; uniform float uT; uniform vec3 uAt; varying vec3 vHue; varying vec2 vAt;
          // Out of the wall a little, then round and inwards ever faster, as water goes down.
          vec3 way(float k) {
            float g = k * k * (0.3 + 0.7 * k); vec2 o = from.xy - uAt.xy; float a = 1.5 * g + 0.25 * (seed.z - 0.5) * sin(g * 3.1416), c = cos(a), s = sin(a);
            return vec3(uAt.xy + mat2(c, s, -s, c) * o * (1.0 - g), mix(from.z, uAt.z, g) + sin(min(g * 1.3, 1.0) * 3.1416) * (0.08 + 0.2 * seed.w));
          }
          void main() {
            float start = ${f(GATHER - 0.5)} + seed.x * 1.0, k = (uT - start) / (${f(BURST + 0.05)} - start);
            float u = position.x + 0.5, tail = 0.2 * smoothstep(0.0, 0.35, k), here = clamp(k - tail * (1.0 - u), 0.0, 1.0);
            vec3 at = way(here), on = way(here + 0.01) - way(here - 0.01);
            vec2 side = normalize(vec2(-on.y, on.x) + 1e-6);
            at.xy += side * position.y * (0.022 + 0.022 * seed.y) * (0.25 + 0.75 * u);
            vAt = vec2(u, position.y * 2.0);
            vHue = mix(hue, vec3(1.0, 0.72, 0.34), 0.7 * here * here) * smoothstep(0.0, 0.15, k) * (1.0 - smoothstep(0.72, 1.0, here)) * (0.6 + 0.5 * here);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.0);
          }`,
        fragmentShader: `uniform float uEye; varying vec3 vHue; varying vec2 vAt;
          void main() {
            float across = 1.0 - vAt.y * vAt.y, head = smoothstep(1.0, 0.93, vAt.x);
            gl_FragColor = vec4(vHue * uEye * across * across * head * vAt.x * vAt.x * (0.9 + 1.6 * smoothstep(0.75, 0.95, vAt.x)), 1.0);
          }`,
      }),
    )
    wave.renderOrder = 4
    threads.renderOrder = 5
    wave.onBeforeRender = watchEye
    this.meshes = [wave, threads]
    for (const m of this.meshes) {
      m.visible = false
      m.frustumCulled = false
    }
  }
  /** Starts the threads on the paths as they are now. */
  private spin() {
    const at: number[] = [],
      hue: number[] = [],
      seed: number[] = [],
      odd = (n: number, k: number) => (n * k) % 1
    let n = 1
    for (const p of this.wall.pairs)
      for (const c of p.way ?? p.ends)
        for (let i = 0; i < THREADS; i++, n++) {
          const [x, y] = this.middle(c)
          at.push(x + (odd(n, 0.7548) - 0.5) * 0.4, y + (odd(n, 0.5698) - 0.5) * 0.4, this.wall.proud[c] + 0.02)
          hue.push(...lightOf(p.color).toArray())
          seed.push(odd(n, 0.618), odd(n, 0.4142), odd(n, 0.3247), odd(n, 0.7321))
        }
    const g = this.meshes[1].geometry,
      put = (name: string, list: number[], size: number) =>
        g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(list), size))
    g.dispose()
    put('from', at, 3)
    put('hue', hue, 3)
    put('seed', seed, 4)
    g.instanceCount = n - 1
  }
  update(time: number) {
    const { solved, solvedAt } = this.wall,
      t = time - solvedAt,
      on = solved && t < CALM
    if (on && this.made !== solvedAt) {
      this.made = solvedAt
      this.spin()
    }
    this.t.value = Math.min(t, CALM)
    // What it leaves stays.
    this.meshes[0].visible = solved && t > GATHER - 0.4
    this.meshes[1].visible = on && t > GATHER - 0.5 && t < BURST + 0.1
  }
}
