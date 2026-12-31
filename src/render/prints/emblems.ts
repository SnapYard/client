import type { Look } from '../../core/look.ts'
import { at, both, fill, ink, line, mix, oval, ring, star, type G } from './tools.ts'

/** Emblems, about 100 across. */
export const EMBLEM: Record<string, (g: G, c: string) => void> = {
  bolt: (g, c) => fill(g, c, 'M12 -56L-34 8L-5 6L-14 56L36 -14L6 -11Z'),
  star: (g, c) => {
    g.fillStyle = c
    star(g, 56, 24, 5)
  },
  lion: (g, c) => {
    g.fillStyle = c
    star(g, 58, 43, 12)
    const d = mix(c, '#000000', 0.62)
    oval(g, mix(c, '#ffffff', 0.32), 0, 4, 31, 33)
    both(g, 13, -4, () => fill(g, d, 'M-6 0L8 -6L7 3Z'))
    fill(g, d, 'M-10 9L10 9L0 19Z')
    line(g, d, 4, 'M0 18L0 24M-13 24Q-6 32 0 24Q6 32 13 24')
  },
  dragon: (g, c) => {
    fill(
      g,
      c,
      'M-50 34Q-56 -4 -22 -26L-34 -52L-6 -36L4 -56L14 -34Q42 -28 56 -6L48 8L30 4L38 18Q20 20 8 10Q-4 24 12 34Q28 42 40 34Q28 58 0 54Q-24 50 -24 28Q-38 38 -50 34Z',
    )
    oval(g, '#fff', 18, -14, 5)
  },
  skull: (g, c) => {
    fill(
      g,
      c,
      'M0 -52C34 -52 46 -28 44 -4C43 12 34 16 30 22L28 42Q0 52 -28 42L-30 22C-34 16 -43 12 -44 -4C-46 -28 -34 -52 0 -52Z',
    )
    g.save()
    g.globalCompositeOperation = 'destination-out'
    both(g, 18, -4, () => oval(g, '#000', 0, 0, 12, 14))
    fill(g, '#000', 'M0 12L-7 26L7 26Z')
    line(g, '#000', 4, 'M-9 34L-9 46M0 34L0 48M9 34L9 46')
    g.restore()
  },
  crown: (g, c) => {
    fill(g, c, 'M-50 30L-56 -30L-26 -4L0 -46L26 -4L56 -30L50 30Z')
    g.fillStyle = c
    g.fillRect(-50, 36, 100, 12)
    ;[
      [-56, -34],
      [0, -50],
      [56, -34],
    ].forEach(([x, y]) => oval(g, c, x, y, 7))
  },
  brick: (g, c) => {
    const d = mix(c, '#000000', 0.32)
    fill(g, d, 'M-56 -8L0 14L0 50L-56 26Z')
    fill(g, mix(c, '#000000', 0.12), 'M56 -8L0 14L0 50L56 26Z')
    fill(g, mix(c, '#ffffff', 0.2), 'M-56 -8L0 -30L56 -8L0 14Z')
    for (const [x, y] of [
      [-26, -9],
      [0, -19],
      [0, 1],
      [26, -9],
    ]) {
      oval(g, c, x, y, 12, 6)
      g.fillStyle = c
      g.fillRect(x - 12, y - 9, 24, 9)
      oval(g, mix(c, '#ffffff', 0.4), x, y - 9, 12, 6)
    }
  },
  wheel: (g, c) => {
    ring(g, c, 15, 0, 0, 46)
    ring(g, c, 5, 0, 0, 30)
    oval(g, c, 0, 0, 11)
    for (let i = 0; i < 5; i++) {
      const a = i * 1.2566
      line(g, c, 7, `M0 0L${Math.sin(a) * 30} ${-Math.cos(a) * 30}`)
    }
  },
  flame: (g, c) => {
    fill(
      g,
      c,
      'M4 -58C10 -30 44 -18 40 18C38 44 18 56 0 56C-20 56 -40 42 -40 14C-40 -4 -26 -12 -24 -30C-14 -24 -10 -16 -8 -8C2 -20 6 -38 4 -58Z',
    )
    fill(
      g,
      mix(c, '#fff2a0', 0.7),
      'M4 -4C8 12 22 18 20 34C18 48 8 52 0 52C-10 52 -20 44 -20 32C-20 22 -12 18 -10 8C-4 12 -2 14 -1 18C2 12 5 4 4 -4Z',
    )
  },
  moon: (g, c) => {
    fill(g, c, 'M16 -52A54 54 0 1 0 50 26A44 44 0 0 1 16 -52Z')
    g.fillStyle = c
    at(g, 32, -14, 1, 1, () => star(g, 17, 7, 5))
  },
  heart: (g, c) => fill(g, c, 'M0 52C-60 8 -58 -44 -26 -44C-8 -44 0 -28 0 -22C0 -28 8 -44 26 -44C58 -44 60 8 0 52Z'),
  anchor: (g, c) => {
    ring(g, c, 9, 0, -42, 10)
    line(g, c, 11, 'M0 -30L0 48M-24 -16L24 -16')
    line(g, c, 11, 'M-46 12Q-40 48 0 50Q40 48 46 12')
    fill(g, c, 'M-60 20L-46 -4L-32 20ZM60 20L46 -4L32 20Z')
  },
  paw: (g, c) => {
    fill(g, c, 'M0 2C22 2 38 24 34 40C30 54 12 46 0 46C-12 46 -30 54 -34 40C-38 24 -22 2 0 2Z')
    ;[
      [-42, -4, -0.4],
      [-17, -28, -0.12],
      [17, -28, 0.12],
      [42, -4, 0.4],
    ].forEach(([x, y, a]) => oval(g, c, x, y, 12, 17, a))
  },
  rocket: (g, c) => {
    fill(
      g,
      c,
      'M0 -58C24 -38 26 -4 20 24L-20 24C-26 -4 -24 -38 0 -58ZM-24 -2L-44 26L-42 44L-22 28ZM24 -2L44 26L42 44L22 28ZM-13 30L13 30L0 58Z',
    )
    g.save()
    g.globalCompositeOperation = 'destination-out'
    oval(g, '#000', 0, -17, 10)
    g.restore()
  },
  leaf: (g, c) => {
    fill(g, c, 'M-44 44C-60 -20 -10 -54 52 -52C56 8 24 54 -28 34Z')
    g.save()
    g.globalCompositeOperation = 'destination-out'
    line(g, '#000', 5, 'M-34 38Q0 0 34 -34M-10 14L-12 -14M8 -4L6 -28M-6 12L20 14M12 -8L34 -6')
    g.restore()
    line(g, c, 8, 'M-34 34L-52 56')
  },
  sun: (g, c) => {
    oval(g, c, 0, 0, 25)
    for (let i = 0; i < 12; i++) {
      g.save()
      g.rotate((i * Math.PI) / 6)
      fill(g, c, i % 2 ? 'M-6 -31L6 -31L0 -46Z' : 'M-9 -31L9 -31L0 -58Z')
      g.restore()
    }
  },
  worm: (g, c) => {
    line(g, c, 21, 'M-48 46C-50 -46 6 -58 26 -14')
    fill(g, c, 'M10 -22L46 -28L54 18L34 34L12 14Z')
    const d = mix(c, '#000000', 0.55)
    line(g, d, 4, 'M-58 24L-36 26M-56 2L-34 6M-48 -20L-28 -10M-30 -38L-17 -20M-8 -46L-6 -24')
    oval(g, '#ffd65a', 32, -8, 6)
    line(g, c, 7, 'M-62 54L-28 54M-14 54L56 54')
  },
  cross: (g, c) => fill(g, c, 'M-16 -56L16 -56L12 -12L56 -16L56 16L12 12L16 56L-16 56L-12 12L-56 16L-56 -16L-12 -12Z'),
}
/** Emblems with holes are cut out on their own sheet first, so what is under them shows through. */
export function drawEmblem(g: G, l: Look, x: number, y: number, size: number) {
  const f = EMBLEM[l.emblem[0]]
  if (!f) return
  const c = document.createElement('canvas'),
    n = 256
  c.width = c.height = n
  const s = c.getContext('2d')!
  s.translate(n / 2, n / 2)
  s.scale(n / 128, n / 128)
  f(s, ink(l, 'emblem'))
  g.drawImage(c, x - size * 0.64, y - size * 0.64, size * 1.28, size * 1.28)
}
