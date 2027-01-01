import { WebGLRenderTarget, SRGBColorSpace } from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import type { YardJack } from '../../heart/facade.mjs'
import type { Stage } from './stage.ts'
import { finish } from './showroom/finish.ts'

/** Green Isle's display buffer has no depth attachment. Reuse the showroom
 * pass so the nearest brick is drawn and picked on the same side. */
export class HeartStand {
  private readonly image = new WebGLRenderTarget(1, 1, { samples: 2, colorSpace: SRGBColorSpace })
  private readonly finish = finish(this.image)
  private readonly screen = new FullScreenQuad(this.finish)
  draw(stage: Stage, bench: YardJack, clock: number) {
    if (stage.interrupted) return
    const r = stage.renderer,
      c = r.domElement
    if (!c.clientWidth || !c.clientHeight) return
    const scale = Math.min(1.6, devicePixelRatio, 1950 / Math.max(c.clientWidth, c.clientHeight))
    this.image.setSize(Math.max(1, Math.round(c.clientWidth * scale)), Math.max(1, Math.round(c.clientHeight * scale)))
    const previous = r.getRenderTarget()
    try {
      r.setRenderTarget(this.image)
      bench.draw(clock)
      this.finish.uniforms.clip.value.set(0.009, 160)
      r.setRenderTarget(null)
      this.screen.render(r)
    } finally {
      r.setRenderTarget(previous)
    }
  }
  dispose() {
    this.screen.dispose()
    this.finish.dispose()
    this.image.dispose()
  }
}
