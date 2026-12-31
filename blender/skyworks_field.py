"""What makes a crag into an airfield, beside skyworks_land.py: steps cut for the way up, bollards with rings for boats and for whatever flies,
whitewashed stones along the runway, a wind sock, stores under a sheet, and the blocks that lie where they fell. Each is a model of its own on
its own origin, but for the steps, which stand at the heights of the land under them."""
from skyworks_plan import *
from skyworks_rock import hash2

BOX = lambda x0, x1, y0, y1, z0, z1: [round(v, 3) for v in ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2)]
# The way up in the destination's meters: how many plates high the land is in each row of its tiles from the west, and where they begin.
RISE, WEST, TREAD, PLATE = (8, 9, 10, 11, 13, 15, 17, 19, 21, 22, 23, 24, 24, 24, 24, 24, 24, 24, 24, 25, 26, 28, 30, 32, 34, 36, 38, 39, 40), -42.0, .7, .14
STAIR_X, HALF_WIDE, OVER = -31.5, 3.1, .22  # its middle, half its width, and how far a step stands over the land, so that no stud shows
STEPS = tuple((WEST + TREAD * i - STAIR_X, WEST + TREAD * (i + 1) - STAIR_X, n * PLATE + OVER) for i, n in enumerate(RISE))
# Blocks that fell: x, z, the size, how far it is turned. The large ones are solid.
FALLEN = {'skyScree': ((-.9, -.3, 1.0, 20), (.75, -.5, .8, 55), (.1, .75, .55, 80), (1.55, .3, .4, 10), (-1.7, .7, .36, 40), (-.3, 1.5, .26, 0)), 'skyScreeTall': ((0, -.4, 1.35, 35), (-1.3, .55, .62, 70), (1.25, .5, .7, 15), (.35, 1.35, .38, 50), (-.6, 1.6, .28, 5))}
high = lambda s: .92 * s
FIELD = {
    'skyStair': ([70, 420], 11, [BOX(a, b, y - 1.0, y, -HALF_WIDE, HALF_WIDE) for a, b, y in STEPS]),
    'skyBollard': ([50, 260], 2, [BOX(-.42, .42, 0, .34, -.42, .42), BOX(-.2, .2, .34, 1.0, -.2, .2)]),
    'skyMark': ([60, 420], 1, [BOX(-.34, .34, 0, .56, -.34, .34)]),
    'skySock': ([90, 700], 8, [BOX(-.45, .45, 0, .5, -.45, .45), BOX(-.12, .12, .5, 7.4, -.12, .12)]),
    'skyStores': ([50, 260], 3, [BOX(-2.2, .7, 0, 1.45, -.95, .85), BOX(.8, 2.25, 0, 1.05, -.75, .5)]),
    **{k: ([50, 320], 3, [BOX(x - .62 * s, x + .62 * s, -.4, high(s), z - .62 * s, z + .62 * s) for x, z, s, _ in rows if s > .5]) for k, rows in FALLEN.items()},
}


def makers():
    from skyworks_kit import Matrix, OAK, Vector, at, place, rot
    from skyworks_growth import thrift, tuft
    from skyworks_things import crate, drum

    def skyStair(c):
        """Broad steps of the rock's own stone, each of a few slabs, worn in the middle where everybody walks."""
        for i, (a, b, y) in enumerate(STEPS):
            if c.lod: c.box(a, b, y - 1.0, y, -HALF_WIDE, HALF_WIDE, 'ash2' if i % 2 else 'ash', 0); continue
            c.box(a + .02, b + .02, y - 1.0, y - .05, -HALF_WIDE + .03, HALF_WIDE - .03, 'joint2', 0)
            z, k = -HALF_WIDE, 0
            while z < HALF_WIDE - .05:
                w = .7 + .9 * hash2(i, k, 5); e = HALF_WIDE if HALF_WIDE - z - w < .5 else z + w
                worn = .022 * max(0, 1 - ((z + e) / 2 / 1.5) ** 2)
                col = ('ash', 'ash2', 'pavé', 'ash4', 'bed3', 'ash2')[int(6 * hash2(i, k, 6))]
                c.box(a - .035 + .03 * hash2(i, k, 7), b - .012, y - .3, y - worn, z + .012, e - .012, col, .035); z = e; k += 1
            # Grass in the corners, where nobody treads.
            for s in (-1, 1):
                if hash2(i, s, 8) < .45: place(c, tuft, b - .1, y - .02, s * (HALF_WIDE - .16), 90 * (i % 4), .45)

    def skyBollard(c):
        """A block of stone, an iron post with a cap, and a ring as wide as an arm that lies against it."""
        c.box(-.42, .42, -.5, .34, -.42, .42, 'ash4', .05)
        c.turned(at(0, .34, 0), [(.24, 0), (.24, .06), (.17, .1), (.16, .44), (.27, .5), (.28, .6), (.2, .68), (0, .7)], 14, 'blue3')
        if c.lod: return
        c.turned(at(0, .52, 0), [(.165, 0), (.2, .02), (.2, .07), (.165, .09)], 14, 'brass', False)
        c.m.torus(.27, .035, 20, 6, c.use('steel'), at(0, .42, .4) @ rot('X', 74)); c.box(-.06, .06, .34, .6, .16, .3, 'steel', .015)
        for k in range(3): c.m.torus(.27 - .02 * k, .045, 16, 5, c.use('canvas2'), at(.0, .4 + .075 * k, 0))
        for s in (-1, 1): c.rivet(at(s * .3, .34, .3) @ rot('X', -90), 0, 0, 0, .05, 'brass')

    def skyMark(c):
        """A stone that is painted white with a band of red, so that the runway's edge is seen from the air."""
        ring = lambda y, r, k: [(r * (1 + .1 * hash2(i, k, 21)) * math.cos(i * math.tau / 8 + .2), y, r * (1 + .1 * hash2(i, k, 22)) * math.sin(i * math.tau / 8 + .2)) for i in range(8)]
        for lines, col in (((ring(-.4, .34, 0), ring(.2, .33, 1)), 'guano'), ((ring(.2, .335, 1), ring(.38, .3, 2)), 'signal'), ((ring(.38, .3, 2), ring(.52, .2, 3), ring(.56, .05, 4)), 'guano')): c.skin(list(lines), col, False)

    def skySock(c):
        """A sock of canvas in five bands on a tall staff. It blows along +x."""
        c.box(-.45, .45, -.5, .32, -.45, .45, 'ash4', .05); c.box(-.34, .34, .32, .5, -.34, .34, 'step', .03)
        c.turned(at(0, .5, 0), [(.16, 0), (.12, .2), (.09, 3), (.065, 6.8), (0, 6.9)], 10, 'cream'); c.ball(at(0, 7.45, 0), .13, 'brass', 8)
        for y in (.72, 3.4): c.turned(at(0, y, 0), [(.12, 0), (.16, .02), (.16, .12), (.12, .14)], 10, 'brass', False)
        c.bar([(0, 7.3, 0), (0, 6.6, 0)], .07, .07, 'steel', (0, 0, 1), 0)
        c.m.torus(.5, .035, 20 if not c.lod else 8, 5 if not c.lod else 3, c.use('brass'), at(.62, 6.85, 0) @ rot('Z', 90))
        if not c.lod: [c.bar([(0, 6.95, 0), (.62, 6.85 + .5 * math.sin(a), .5 * math.cos(a))], .025, .025, 'steel', (0, 1, .1), 0) for a in (.6, 2.5, 4.7)]
        def tube(f0, f1):
            def face(u, v): f = f0 + (f1 - f0) * u; r = .5 - .24 * f; return .62 + 3.0 * f, 6.85 - .5 * f * f + r * math.sin(math.tau * v), r * math.cos(math.tau * v)
            return face
        for k in range(5): c.cloth(tube(k / 5, (k + 1) / 5), 2, 12, 'sailred' if k % 2 == 0 else 'sail', .012)

    def skyStores(c):
        """What has come up from the quay and not gone in yet: crates under a sheet that is roped down, two drums, and oars."""
        for x, z, w, h in ((-1.5, -.1, .62, 1.12), (-.1, -.15, .66, .98)): place(c, crate, x, 0, z, 3, w=w, h=h, d=.66, col=1)
        def sheet(u, v):
            x = -2.22 + 2.95 * v; top = 1.3 + .07 * math.sin(v * 9) - .12 * v
            s = (u - .5) * 2; edge = min(1, abs(s) / .62); down = max(0, abs(s) - .62) / .38
            return x, top - .05 * edge * edge - .88 * down ** .9 + .04 * math.sin(v * 21) * down, -.08 + math.copysign(.76 * edge + .13 * down + .05 * math.sin(v * 17 + 1) * down, s)
        c.cloth(sheet, 14, 18, 'sailsun', .02)
        if c.lod: c.box(.8, 2.2, 0, 1.0, -.7, .4, 'signal', 0); return
        for v in (.2, .52, .85): c.bar([Vector(sheet(i / 14, v)) + Vector((0, .02, 0)) for i in range(15)], .035, .035, 'canvas', (1, 0, 0), 0)
        for x, z, col in ((1.2, -.35, 'signal'), (1.9, -.2, 'blue2')): place(c, drum, x, 0, z, 30, col=col)
        c.bar([(2.0, 0, .42), (.95, 1.75, -.72)], .06, .06, 'oak4', (0, 0, 1), 0); c.bar([(2.2, 0, .3), (1.25, 1.7, -.74)], .06, .06, 'oak4', (0, 0, 1), 0)
        for k in range(3): c.m.torus(.34 - .03 * k, .055, 16, 5, c.use('canvas2'), at(1.2, .06 + .1 * k, .72))
        for x, t in ((-2.3, 0), (.75, 90)): place(c, tuft, x, -.03, .8, t, .7)

    def slab(c, s, own):
        """One block as it lies in the layers it was laid down in, tipped over."""
        y, n = 0, 4 if s > .5 and not c.lod else 2
        for i in range(n):
            t = s * (.92 / n) * (.7 + .6 * hash2(i, own, 31)); r = s * (.62 if i % 2 == 0 else .55) * (1 - .1 * i / n)
            ring = lambda h, k: [(r * k * (1 + .22 * (hash2(j, i, own + 32) - .5)) * math.cos(j * math.tau / 7 + own), h, r * k * (1 + .22 * (hash2(j, i, own + 33) - .5)) * math.sin(j * math.tau / 7 + own)) for j in range(7)]
            c.skin([ring(y - (.3 if not i else 0), 1), ring(y + t * .8, 1.02), ring(y + t, .93)], ('bed3', 'bed2', 'bed0', 'bed1')[(i + own) % 4], False); y += t

    def scree(c, rows):
        for k, (x, z, s, t) in enumerate(rows):
            if c.lod and s < .5: continue
            place(c, slab, x, -.06, z, t, s=s, own=k)
        if c.lod: return
        for k in range(9): a, r = k * 2.4, .9 + .17 * k; place(c, slab, r * math.cos(a), -.05, r * math.sin(a), 0, s=.13 + .05 * (k % 3), own=k + 9)
        for k, (x, z, _, t) in enumerate(rows): place(c, tuft, x + .5, -.03, z + .55, 90 * (k % 4), .8 + .2 * (k % 2))
        place(c, thrift, rows[1][0] + .5, -.02, rows[1][1] + .8, 0, .9)

    def skyScree(c): scree(c, FALLEN['skyScree'])

    def skyScreeTall(c): scree(c, FALLEN['skyScreeTall'])

    return {k: v for k, v in locals().items() if k in FIELD}
