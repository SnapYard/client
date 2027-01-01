import * as T from 'three'
import { bump } from '../sim/stride.mjs'
import { riseSeconds, stepSeconds } from '../sim/titan.mjs'
import { ease, clamp } from '../sim/parts.mjs'
const { sin, cos, PI } = Math
const direction = new T.Vector3()

// The waking and resting island share their eyelids, glances and breath.
// Only the focus changes as the builder moves from the lookout to the sea.
export class Watcher {
  constructor(root, set) {
    this.eyes = []
    this.chin = set.groups.get('chin')
    for (const s of [-1, 1]) {
      const socket = new T.Group(),
        yaw = s * (PI / 2 + 0.41)
      socket.position.set(10.891 * s, 4.027, -9.841)
      socket.rotation.y = yaw
      socket.translateZ(3.766)
      socket.position.y -= 1.93
      root.add(socket)
      const part = name => (s === -1 ? set.groups.get(name) : set.groups.get(name).clone())
      const bezel = part('lid'),
        lens = part('sclera'),
        iris = part('iris')
      const ball = new T.Group()
      const upper = part('blink'),
        lower = upper.clone()
      lower.rotation.z = PI
      socket.add(upper, lower)
      ball.add(lens, iris)
      socket.add(ball, bezel)
      this.eyes.push({ bezel, ball, iris, socket, s, upper, lower })
    }
  }
  look(t, welcome, target) {
    const phase = ((t - riseSeconds + 0.16) * 2 * PI) / stepSeconds
    const stride = ease(6.55, 9.01, t)
    const age = (t + 0.665) % 12.763
    const blink = Math.max(
      bump(0, 0.139, 0.445, age),
      bump(6.63, 6.785, 6.973, age),
      0.75 * bump(7.016, 7.133, 7.364, age),
    )
    const open = ease(2.66, 3.786, t) * (1 - 0.999 * blink)
    const wonder = bump(2.753, 3.841, 5.6, t)
    const gape = bump(2.83, 4.12, 6.38, t) * 0.064 + stride * (0.008 + 0.007 * sin(2 * phase - 0.59))
    this.chin.rotation.x = -gape
    this.chin.position.set(0, -5.31 + 5.31 * cos(gape) + 4.19 * sin(gape), -4.19 + 4.19 * cos(gape) - 5.31 * sin(gape))
    for (const { bezel, ball, iris, socket, s, upper, lower } of this.eyes) {
      let x = s * (1.029 + 0.687 * sin(0.94 * phase - 0.241) * stride)
      let y = 0.35 * stride * sin(phase * 2) - 0.238
      if (welcome > 0) {
        direction.copy(target)
        socket.worldToLocal(direction)
        x += welcome * (clamp(direction.x * 0.106, -1.456, 1.456) - x)
        y += welcome * (clamp(direction.y * 0.082 - 0.502, -0.577, 0.094) - y)
      }
      iris.position.set(x, y, 0.019)
      ball.visible = open > 0.003
      const shut = 1 - open
      upper.visible = lower.visible = shut > 0.001
      const a = 5.186 * shut,
        c = 3.22 * shut
      upper.scale.y = Math.max(0.01, a)
      lower.scale.y = Math.max(0.01, c)
      upper.position.set(0, 4.15 - a * 0.5, 2.337)
      lower.position.set(0, -4.15 + c * 0.5, 2.267)
      bezel.position.y = 4.384 + 0.637 * wonder - 1.37 * (1 - open) - 0.182 * stride * cos(phase * 2)
      bezel.position.z = -1.09
      bezel.rotation.z = s * (0.062 - 0.081 * wonder + 0.032 * sin(phase))
    }
  }
}
