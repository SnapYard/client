import { SIGNS } from '../../../core/puzzles/pairs.ts'

/** How far a place is from the edge of each sign, below 0 inside it. The signs fill a circle of 1, with y up. */
const SHAPES: Record<(typeof SIGNS)[number], string> = {
  disc: 'length(p) - 0.56',
  ring: 'abs(length(p) - 0.5) - 0.15',
  crescent: 'max(length(p) - 0.66, 0.52 - length(p - vec2(0.3, 0.12)))',
  'star-4': 'star(p, 0.82, 4.0, 2.35)',
  'star-6': 'star(p, 0.78, 6.0, 3.0)',
  'star-8': 'star(p, 0.8, 8.0, 3.0)',
  lozenge: '(abs(p.x) / 0.42 + abs(p.y) / 0.76 - 1.0) * 0.36',
  triangle: 'max(abs(p.x) * 0.87 + p.y * 0.5, -p.y) - 0.38',
  square: 'max(abs(p.x), abs(p.y)) - 0.5',
  cross: 'min(max(abs(p.x) - 0.17, abs(p.y) - 0.66), max(abs(p.y) - 0.17, abs(p.x) - 0.66))',
  bars: 'max(min(abs(p.x), abs(abs(p.x) - 0.42)) - 0.12, abs(p.y) - 0.55)',
  dots: 'length(vec2(abs(p.x) - 0.36, p.y)) - 0.26',
}
/** `signed(n, p)` for a shader: the shape of the sign with that place in the list. */
export const SIGNED = /* glsl */ `
  float star(vec2 p, float r, float n, float m) {
    float an = 3.14159 / n, en = 3.14159 / m; vec2 a = vec2(cos(an), sin(an)), e = vec2(cos(en), sin(en));
    float b = mod(atan(p.x, p.y), 2.0 * an) - an;
    p = length(p) * vec2(cos(b), abs(sin(b))) - r * a;
    p += e * clamp(-dot(p, e), 0.0, r * a.y / e.y);
    return length(p) * sign(p.x);
  }
  float signed_(int n, vec2 p) {
    ${SIGNS.map((s, n) => `if (n == ${n}) return ${SHAPES[s]};`).join('\n    ')}
    return 1.0;
  }`
