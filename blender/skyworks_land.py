"""What stands about on Kestrel Rock outside the hall, each a model of its own on its own origin: masts with flags, lanterns, the wall
beside the way up, the crane on the quay, a sailplane under its awning, and the wind wheel."""
from skyworks_plan import *

BOX = lambda x0, x1, y0, y1, z0, z1: [round((x0 + x1) / 2, 3), round((y0 + y1) / 2, 3), round((z0 + z1) / 2, 3), round((x1 - x0) / 2, 3), round((y1 - y0) / 2, 3), round((z1 - z0) / 2, 3)]
# Name: how far each of its two models is seen, its size, and its solid boxes from its own origin.
SOLID = {
    'skyMast': ([80, 700], 9, [BOX(-.6, .6, 0, 1, -.6, .6), BOX(-.12, .12, 1, 12, -.12, .12)]),
    'skyLantern': ([50, 320], 2, [BOX(-.3, .3, 0, 3, -.3, .3)]),
    'skyWall': ([60, 260], 2, [BOX(-1.3, 1.3, -1.0, 1.2, -.3, .3)]),
    'skyHoist': ([80, 700], 8, [BOX(-.6, .6, 0, .5, -.6, .6), BOX(-.15, .15, .5, 11, -.15, .15)]),
    'skyCargo': ([50, 260], 3, [BOX(-2.4, 2.4, 0, 1.0, -2.2, -.9), BOX(-2.1, 2.3, 0, 1.0, -.3, 1.0)]),
    'skyPennants': ([70, 320], 6, [BOX(-.15, .15, 0, 5, -5.35, -5.05), BOX(-.15, .15, 0, 5, 5.05, 5.35)]),
    'skyCrane': ([80, 600], 8, [BOX(-1.4, 1.4, 0, 2.2, -1.4, 1.4), BOX(-.4, .4, 2.2, 8.5, -.4, .4)]),
    'skyGoods': ([50, 260], 3, [BOX(-2.1, 2.1, 0, 1.2, -1.5, 1.4)]),
    'skyAwning': ([70, 420], 8, [BOX(-5.3, 5.3, 0, 1.15, -3.0, 2.0), *(BOX(x - .12, x + .12, 0, 4, z - .12, z + .12) for x in (-5.8, 5.8) for z in (-3.6, 3.6))]),
    'skyWheel': ([110, 1300], 14, [BOX(-1.9, 1.9, 0, 3, -1.9, 1.9), BOX(-1.0, 1.0, 3, 15, -1.0, 1.0)]),
}


def makers():
    from skyworks_kit import Matrix, OAK, Vector, at, disc, place, rot
    from skyworks_craft import glider
    from skyworks_things import crate, drum, sandbags

    def skyMast(c):
        """A flagstaff with a long pennant and a brass bird."""
        c.turned(Matrix(), [(.75, 0), (.75, .3), (.55, .4), (.55, .8), (.62, .9), (.3, 1.0), (.16, 1.25), (.11, 7), (.07, 12), (0, 12.1)], 12, 'cream'); c.turned(Matrix(), [(.765, -.3), (.765, .1), (.75, .12)], 12, 'ash4', False)
        for y, r in ((1.3, .17), (6.9, .125)): c.turned(at(0, y, 0), [(r, 0), (r + .05, .03), (r + .05, .17), (r, .2)], 12, 'brass', False)
        c.ball(at(0, 12.2, 0), .16, 'brass', 10)
        if not c.lod: c.kestrel(at(0, 12.75, 0), .55, 0, thick=.6); c.kestrel(at(0, 12.75, 0) @ rot('Y', 180), .55, 0, thick=.6)
        c.bar([(0, 11.7, 0), (.6, 11.7, 0)], .04, .04, 'brass', (0, 0, 1), 0)
        tall = lambda u: 1.5 * (1 - .72 * u)
        flag = lambda a, b: (lambda u, v: (.12 + 4.6 * v, 11.6 - 1.5 / 2 + (.5 - (a + (b - a) * u)) * tall(v), .02 * math.sin(v * 9)))
        for a, b, v0, v1, col in ((0, 1, 0, .26, 'flagblue'), (0, .4, .26, 1, 'flagred'), (.4, .6, .26, 1, 'flagcream'), (.6, 1, .26, 1, 'flagred')): c.cloth(flag(a, b), 2 if not c.lod else 3, 14 if v0 else 5, col, span=(0, 1, v0, v1))

    def skyLantern(c):
        c.box(-.3, .3, -.5, .55, -.3, .3, 'ash', .04); c.box(-.36, .36, .55, .68, -.36, .36, 'step', .03)
        c.turned(at(0, .68, 0), [(.17, 0), (.1, .12), (.075, .3), (.065, 2.1), (.12, 2.18), (.05, 2.25)], 10, 'blue'); c.turned(at(0, 1.7, 0), [(.075, 0), (.11, .02), (.11, .12), (.075, .14)], 10, 'brass', False)
        c.lamp(at(0, 2.9, 0), .42)
        if not c.lod: [c.bar([(s * .06, 2.4, 0), (s * .42, 2.62, 0), (s * .36, 2.4, 0)], .035, .05, 'brass', (0, 0, 1)) for s in (-1, 1)]

    def skyWall(c):
        """Stones laid dry, with a coping, and a rail of brass on posts along it."""
        rows = 3
        if c.lod: c.box(-1.34, 1.34, -1.0, .72, -.24, .24, 'ash2', 0)
        else:
            c.box(-1.24, 1.24, -1.0, .6, -.18, .18, 'joint2', 0)
            for j in range(-4, rows):
                x = -1.3 - (.3 if j % 2 else 0)
                while x < 1.25:
                    w = c.rnd.uniform(.35, .8); a, b = max(-1.3, x), min(1.3, x + w); x += w
                    if b - a > .1: d = c.rnd.uniform(.21, .27); c.box(a + .012, b - .012, j * .2 + .01, j * .2 + .19, -d, d, c.rnd.choice(('ash', 'ash2', 'ash4', 'bed1', 'bed3')), .03)
        for i in range(3): a = -1.32 + i * .88; c.box(a + .012, a + .868, .6, .74, -.32, .32, 'step' if i % 2 else 'ash3', .04)
        for x in (-1.1, 0, 1.1): c.bar([(x, .74, 0), (x, 1.22, 0)], .08, .08, 'cream', (0, 0, 1), 0)
        c.bar([(-1.32, 1.24, 0), (1.32, 1.24, 0)], .09, .09, 'brass', (0, 1, 0), .3)

    def skyHoist(c):
        """A signal mast on the quay: a yard, stays, and two strings of flags that say one may land."""
        c.turned(Matrix(), [(.7, -.4), (.7, .3), (.4, .45), (.2, .6), (.13, 7), (.08, 11), (0, 11.1)], 12, 'cream'); c.ball(at(0, 11.2, 0), .18, 'brass', 10); c.turned(at(0, .6, 0), [(.21, 0), (.25, .03), (.25, .2), (.2, .24)], 12, 'brass', False)
        c.bar([(0, 8.4, -2.4), (0, 8.4, 2.4)], [.09, .09], [.09, .09], 'cream', (1, 0, 0), .2)
        for s in (-1, 1):
            c.bar([(0, 10.6, 0), (0, 8.45, s * 2.3)], .03, .03, 'steel', (1, 0, 0), 0); c.bar([(0, 8.4, s * 2.25), (0, .5, s * .7)], .035, .035, 'canvas2', (1, 0, 0), 0)
            for k in range(5):
                f = (k + .4) / 6; y, z = 8.3 - 7.8 * f, s * (2.25 - 1.55 * f); one, two = (('sailred', 'sail'), ('sailsun', 'sailnight'), ('sailblue', 'sail'), ('sail', 'sailred'), ('sailnight', 'sailsun'))[(k + (s > 0) * 2) % 5]
                for v0, v1, col in ((0, .5, one), (.5, 1, two)): c.cloth(lambda u, v: (.08 + 1.25 * (v0 + (v1 - v0) * v), y - .85 * u, z + .06 * math.sin(6 * (v0 + (v1 - v0) * v))), 2, 3, col, .012)
        c.lamp(at(.3, 6.2, 0), .5)

    def skyCargo(c):
        """What the last boat left: long timber on blocks, a stack of casks, a coil of rope and a cart with a roll of canvas."""
        for x in (-1.4, 1.2): c.box(x - .12, x + .12, 0, .2, -2.2, -.9, 'beam', .02)
        for k, (y, z) in enumerate(((.38, -1.95), (.38, -1.55), (.38, -1.15), (.72, -1.75), (.72, -1.35))): c.rod((-2.4 + .2 * (k % 2), y, z), (2.2 + .2 * (k % 3), y, z), .18, OAK[k], 8)
        for x, y, z in ((-1.7, .38, .2), (-.9, .38, .2), (-1.3, 1.05, .2)): c.turned(at(x, y, z - .5) @ rot('X', 90), [(0, 0), (.28, 0), (.37, .5), (.28, 1.0), (0, 1.0)], 12, 'oak3'); [c.turned(at(x, y, z - .5) @ rot('X', 90), [(r, h), (r + .015, h), (r + .015, h + .08), (r, h + .08)], 12, 'steel', False) for r, h in ((.315, .15), (.315, .77))]
        for k in range(3): c.m.torus(.45 - .03 * k, .07, 16, 5, c.use('canvas2'), at(.3, .07 + .13 * k, .6))
        c.box(1.1, 2.3, .55, .65, -.3, .9, 'oak2', .02); c.bar([(2.3, .6, .3), (3.2, .95, .3)], .08, .08, 'beam', (0, 0, 1), 0); c.rod((1.2, .9, .3), (2.2, .9, .3), .26, 'canvas', 12)
        for z in (-.4, 1.0): c.m.torus(.42, .05, 18, 5, c.use('signal'), at(1.6, .45, z) @ rot('X', 90)); [c.bar([at(1.6, .45, z) @ rot('Z', a) @ Vector((0, -.4, 0)), at(1.6, .45, z) @ rot('Z', a) @ Vector((0, .4, 0))], .05, .05, 'oak4', (0, 0, 1), 0) for a in (0, 60, 120)]

    def skyPennants(c):
        """Two poles across the way, a line between them, and small flags of canvas on it."""
        for s in (-1, 1): c.turned(at(0, -.4, s * 5.2), [(.14, 0), (.12, 2), (.08, 5.4), (0, 5.45)], 8, 'cream'); c.ball(at(0, 5.1, s * 5.2), .13, 'brass', 8); c.turned(at(0, 0, s * 5.2), [(.24, -.3), (.24, .3), (.14, .4)], 8, 'ash4')
        dip = lambda t: 4.9 - 1.0 * (1 - (2 * t - 1) ** 2)
        n = 15
        c.bar([(0, dip(i / n), -5.2 + 10.4 * i / n) for i in range(n + 1)], .03, .03, 'canvas2', (1, 0, 0), 0)
        for i in range(n):
            t = (i + .5) / n; z, y = -5.2 + 10.4 * t, dip(t)
            c.cloth(lambda u, v: (.05 * math.sin(u * 4 + i), y - .02 - .62 * u, z + (v - .5) * .5 * (1 - .96 * u)), 4, 2, ('sailred', 'sail', 'sailblue', 'sailsun')[i % 4], .012)

    def skyCrane(c):
        """For goods from the boats: a post that turns on a drum of stone, a jib of open iron, a counterweight."""
        c.turned(Matrix(), [(1.5, -.6), (1.5, .5), (1.35, .6), (1.25, 1.9), (1.45, 2.0), (1.45, 2.2), (0, 2.2)], 16, 'ash', False); c.turned(at(0, 2.2, 0), [(1.2, 0), (1.2, .2), (0, .2)], 18, 'brass', False)
        c.lattice((0, 2.4, 0), (0, 8.4, 0), .7, .16, 'blue', (1, 0, 0), .9, .08); c.lattice((0, 2.4, 0), (0, 8.4, 0), .7, .16, 'blue', (0, 0, 1), .9, .08)
        c.lattice((1.6, 7.6, 0), (-6.6, 9.3, 0), .7, .3, 'signal', (0, 1, 0), .9, .08); c.box(1.2, 2.4, 6.4, 7.7, -.5, .5, 'blue2', .05); c.box(1.15, 2.45, 7.0, 7.12, -.55, .55, 'brass', .01)
        c.bar([(0, 8.4, 0), (0, 10.2, 0)], .16, .16, 'blue', (0, 0, 1)); 
        for x, y in ((-6.4, 9.6), (1.9, 7.9)): c.bar([(0, 10.1, 0), (x, y, 0)], .05, .05, 'steel', (0, 0, 1), 0)
        c.chain((-6.3, 9.0, 0), (-6.3, 4.4, 0), .3, 'steel'); c.hook(at(-6.3, 4.4, 0), .6)
        if not c.lod: c.gear(at(0, 3.4, .55), .55, 18, .1, 'signal', 'brass', 5); c.handwheel(at(-.5, 3.2, .4), .3, 'brass', .3)
        for s in (-1, 1): c.bar([(-6.3, 3.85, 0), (-6.3 + s * .7, 3.0, 0)], .03, .03, 'canvas2', (0, 0, 1), 0)
        place(c, crate, -6.3, 2.0, 0, 8, w=.8, h=1.0, d=.6)

    def skyGoods(c):
        if c.lod: c.box(-2.0, 2.0, 0, 1.05, -1.3, .3, 'oak2'); return
        for x, y, z, t, w, h, d, k in ((-1.25, 0, -.6, 4, .8, 1.1, .7, 1), (.35, 0, -.75, -6, .65, .85, .6, 0), (-1.2, 1.1, -.55, -10, .55, .7, .5, 2)): place(c, crate, x, y, z, t, w=w, h=h, d=d, col=k)
        for x, z, col in ((1.5, -.6, 'signal'), (1.35, .4, 'aqua'), (.5, .7, 'signal')): place(c, drum, x, 0, z, col=col)
        place(c, sandbags, -.9, 0, .95, 10)

    def skyAwning(c):
        """A sailplane with its wings tied down, under striped canvas."""
        for x in (-5.8, 5.8):
            for z in (-3.6, 3.6): c.turned(at(x, 0, z), [(.13, -.4), (.11, 2), (.08, 4.0), (0, 4.05)], 8, 'cream'); c.ball(at(x, 4.1, z), .13, 'brass', 8)
        for s in (-1, 1): c.bar([(-5.8, 3.9, s * 3.6), (5.8, 3.9, s * 3.6)], .06, .06, 'oak4', (0, 1, 0), 0)
        n = 10
        for k in range(n):
            x0, x1 = -5.9 + 11.8 * k / n, -5.9 + 11.8 * (k + 1) / n
            for s in (-1, 1): c.cloth(lambda u, v: (x0 + (x1 - x0) * v, 5.1 - 1.2 * max(0, u) ** .8 - .12 * math.sin(math.pi * u), s * 3.7 * u), 6, 1, 'sail' if k % 2 else 'sailred', .02); c.cloth(lambda u, v: (x0 + (x1 - x0) * v, 3.9 - .5 * u * (1 - .5 * abs(2 * v - 1)), s * 3.72), 2, 2, 'sail' if k % 2 else 'sailred', .02)
        c.bar([(-5.9, 5.12, 0), (5.9, 5.12, 0)], .1, .1, 'oak4', (0, 1, 0), 0)
        for x in (-5.8, 5.8): c.bar([(x, 3.9, 0), (x, 5.1, 0)], .07, .07, 'cream', (0, 0, 1), 0)
        for x in (-5.8, 5.8): c.bar([(x, 3.9, -3.6), (x, 3.9, 3.6)], .06, .06, 'oak4', (0, 1, 0), 0)
        place(c, glider, 0, .75, .1, 0, 1.12, col='cream', tail='signal')
        c.box(-.5, .5, 0, .5, -.6, .7, 'beam', .03)
        for s in (-1, 1): c.bar([(s * 3.4, 0, 0), (s * 3.4, 1.05, .1)], .08, .08, 'oak3', (0, 0, 1), 0)

    def skyWheel(c):
        """A tower of open iron with a wheel of canvas sails nine meters across, that draws the rock's water."""
        for a, b, y0, y1 in ((1.7, .55, 0, 13.6),):
            for s in (-1, 1):
                for t in (-1, 1): c.bar([(s * a, y0 - .4, t * a), (s * b, y1, t * b)], .24, .24, 'blue', (0, 0, 1), .2); c.box(s * a - .4, s * a + .4, -.6, .3, t * a - .4, t * a + .4, 'ash', .05)
            n = 6
            for i in range(n):
                f, g = i / n, (i + 1) / n; r, q = a + (b - a) * f, a + (b - a) * g; u, v = y0 + (y1 - y0) * f + .1, y0 + (y1 - y0) * g + .1
                for T in (rot('Y', k * 90) for k in range(4)):
                    c.bar([T @ Vector((-r, u, r)), T @ Vector((q, v, q))], .08, .08, 'blue2', T.to_3x3() @ Vector((0, 0, 1)), 0); c.bar([T @ Vector((r, u, r)), T @ Vector((-q, v, q))], .08, .08, 'blue2', T.to_3x3() @ Vector((0, 0, 1)), 0); c.bar([T @ Vector((-q, v, q)), T @ Vector((q, v, q))], .12, .12, 'blue', T.to_3x3() @ Vector((0, 0, 1)), 0)
        c.turned(at(0, 13.6, 0), [(1.1, 0), (1.15, .2), (1.0, .3), (0, .3)], 14, 'brass', False); c.box(-.45, .45, 13.9, 14.8, -1.0, 1.1, 'signal', .08)
        W = at(0, 14.4, 1.5)
        c.rod(W @ Vector((0, 0, -.6)), W @ Vector((0, 0, .3)), .2, 'steel', 10); c.hub(W, .6, .5)
        for k in range(10):
            R = W @ rot('Z', k * 36)
            c.bar([R @ Vector((0, .3, 0)), R @ Vector((0, 4.9, 0))], .1, .12, 'oak4', (0, 0, 1), .2)
            pts = [[(-.05, 1.3, .02), (-.05, 4.75, .02)], [(1.0, 1.55, .32), (1.9, 4.45, .42)]]
            c.skin([[R @ Vector(p) for p in (*r, *((x, y, z - .02) for x, y, z in reversed(r)))] for r in pts], 'cream' if k % 2 else 'signal', False)
        for r in (2.0, 4.75): c.m.torus(r, .045, 30 if not c.lod else 14, 5 if not c.lod else 3, c.use('brass' if r < 3 else 'steel'), W @ rot('X', 90))
        c.bar([(0, 14.4, -.9), (0, 14.6, -4.6)], .1, .1, 'blue', (1, 0, 0), 0); c.skin([[(s * .03, y, z) for y, z in ((14.1, -3.2), (15.9, -4.9), (15.9, -6.1), (13.3, -6.1), (13.3, -4.9))] for s in (-1, 1)], 'signal', False)

    return {k: v for k, v in locals().items() if k in SOLID}
