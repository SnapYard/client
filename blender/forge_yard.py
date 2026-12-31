"""What the smiths of the dock work with, each on its own origin with its front to +z: `STANDS` in forge_dock_plan.py says where it is and
what of it is solid."""
from forge_kit import *
from forge_plan import *
from forge_floor import FLAT
from forge_things import anvil, hammer as mallet, skimmer, tongs


def hearth(c, k=0):
    """A forge: a table of brick with coals on it, a hood of riveted plate over that, and a flue that goes up into the rock."""
    w, d = 1.45, .95
    n = 7
    for j in range(4):
        for i in range(n if not c.lod else 1):
            m = n if not c.lod else 1
            u0, u1 = -w + 2 * w * i / m, -w + 2 * w * (i + 1) / m; y0, y1 = .06 + j * .24, .06 + (j + 1) * .24
            for T, a, b in ((at(0, 0, d - .04), u0, u1), (at(w - .04, 0, 0) @ rot('Y', 90), u0 * d / w, u1 * d / w), (at(-w + .04, 0, 0) @ rot('Y', -90), u0 * d / w, u1 * d / w)): c.slab(T, a + .012, b - .012, y0 + .012, y1 - .012, 0, .04, BRICKS[(i * 3 + j * 5 + k) % 4], .012)
    c.box(-w + .04, w - .04, 0, 1.03, -d, d - .04, 'mortar', 0)
    for a, b, p, q in ((-w - .06, w + .06, d - .26, d + .06), (-w - .06, w + .06, -d, -d + .2), (-w - .06, -w + .24, -d + .2, d - .26), (w - .24, w + .06, -d + .2, d - .26)): c.box(a, b, 1.03, 1.17, p, q, 'coping2', .03)
    c.box(-w - .08, w + .08, 1.06, 1.12, d + .05, d + .09, 'brass', .01)
    # Coals, hottest in the middle.
    c.flat([(x, 1.09, z) for x, z in ((-w + .24, -d + .2), (w - .24, -d + .2), (w - .24, d - .26), (-w + .24, d - .26))], 'embers', (0, 1, 0))
    rnd = random.Random(8 + k)
    for i in range(34 if not c.lod else 0):
        x, z, r = rnd.uniform(-w + .3, w - .3), rnd.uniform(-d + .26, d - .32), rnd.uniform(.07, .14); far = math.hypot(x, z * 1.2)
        c.turned(at(x, 1.1 + .08 * (1 - far), z) @ rot('X', rnd.random() * 90), [(0, -r * .7), (r, -r * .2), (r * .8, r * .5), (0, r * .8)], 5, 'hot' if far < .35 else 'ember' if far < .7 else rnd.choice(('embers', 'coal')), False)
    c.flame(at(0, 1.1, -.05), 1.05); c.flame(at(-.45, 1.08, .05), .62); c.flame(at(.42, 1.08, -.1), .7)
    for x, turn in ((.5, 12), (.72, -6)): c.bar([(x, 1.2, 0), (x + .1 * turn / 12, 1.24, d + .75)], .05, .05, 'gun', (1, 0, 0), .2); c.bar([(x - .02, 1.2, -.12), (x, 1.2, .24)], .07, .07, 'hot', (1, 0, 0), .2)
    # The brick behind the fire.
    c.box(-w, w, 1.17, 2.5, -d, -d + .1, 'mortar', 0)
    for j in range(6 if not c.lod else 0):
        for i in range(7):
            u0, u1 = max(-w, -w + 2 * w * (i - .5 * (j % 2)) / 6.5), min(w, -w + 2 * w * (i + 1 - .5 * (j % 2)) / 6.5)
            if u1 - u0 > .05: c.slab(at(0, 0, -d + .1), u0 + .01, u1 - .01, 1.18 + j * .22, 1.18 + (j + 1) * .22 - .02, 0, .035, BRICKS[(i * 5 + j * 3 + k) % 4], .012)
    # The hood on two posts, its brass hem, and the flue.
    for s in (-1, 1): c.bar([(s * w, 1.15, d - .1), (s * w, 2.55, d - .1)], .1, .1, 'iron2', (1, 0, 0), .2); c.bar([(s * w, 1.15, -d + .1), (s * w, 2.55, -d + .1)], .1, .1, 'iron2', (1, 0, 0), .2)
    ring = lambda x, y, z0, z1: [(-x, y, z0), (x, y, z0), (x, y, z1), (-x, y, z1)]
    c.skin([ring(w + .14, 2.5, -d, d + .1), ring(w + .14, 2.78, -d, d + .1), ring(.44, 4.1, -.72, .12), ring(.4, 7.6, -.68, .08)], 'plate', False)
    c.skin([ring(.36, 4.05, -.66, .06), ring(w + .06, 2.72, -d + .08, d + .02), ring(w + .06, 2.5, -d + .08, d + .02)], 'soot', False)
    c.bar([(-w - .17, 2.56, d + .13), (w + .17, 2.56, d + .13)], .08, .16, 'brass', (0, 0, 1), .2)
    for s in (-1, 1): c.bar([(s * (w + .17), 2.56, d + .13), (s * (w + .17), 2.56, -d)], .08, .16, 'brass', (1, 0, 0), .2)
    for y in (4.12, 5.7, 7.3): c.box(-.46, .46, y, y + .12, -.74, .14, 'brass', .02)
    if c.lod: return
    c.rivets(Matrix(), -w, 2.7, w, 2.7, .28, d + .11, .04, 'steel')
    # The bellows' wheel at its side.
    c.pipe([(w + .3, 0, -.4), (w + .3, .7, -.4), (w - .02, .7, -.4)], .13, 'copper', 10, .3, 'brass', 1.0); c.handwheel(at(w + .3, .42, -.27), .16, 'red', .14)
    tools = (tongs, skimmer, mallet, tongs)
    c.bar([(-w - .3, 1.75, -d + .3), (-w - .3, 1.75, d - .2)], .05, .05, 'brass', (0, 1, 0), .2)
    for i, tool in enumerate(tools): tool(c, at(-w - .34, 1.72, -.55 + i * .36) @ rot('Y', -90), .95)


def workbench(c):
    """A long bench with a vice at each end, a drill on a post, a lamp, and a ship's gear wheel under work."""
    w = 1.6
    c.box(-w, w, .84, .98, -.36, .8, 'wood2', .025); c.box(-w - .02, w + .02, .86, .95, .8, .85, 'iron2', .015)
    for x in (-w + .15, 0, w - .15):
        for z in (-.24, .66): c.box(x - .08, x + .08, 0, .84, z - .08, z + .08, 'iron2', .02)
    c.box(-w + .1, w - .1, .22, .28, -.3, .74, 'wood', .02)
    for x, h, col in ((-1.1, .34, 'red2'), (-.4, .28, 'verdi2'), (.7, .36, 'iron2')): c.box(x - .28, x + .28, .28, .28 + h, -.1, .5, col, .03); c.box(x - .3, x + .3, .28 + h - .06, .28 + h, -.12, .52, 'brass', .015)
    for x in (-1.25, 1.3):
        V = at(x, .98, .62); c.box(-.12, .12, 0, .22, -.12, .06, 'gun', .03, V); c.box(-.17, .17, .16, .32, -.08, 0, 'steel', .02, V); c.box(-.17, .17, .16, .32, .06, .14, 'steel', .02, V); c.rod(V @ Vector((0, .12, 0)), V @ Vector((0, .12, .34)), .03, 'steel'); c.rod(V @ Vector((-.15, .12, .32)), V @ Vector((.15, .12, .32)), .017, 'brass', 6)
    c.gear(at(-.35, 1.08, .24) @ rot('X', 90), .42, 20, .14, 'bronze2', 'brass', 6); c.gear(at(.32, 1.05, .45) @ rot('X', 80), .2, 12, .08, 'brass', 'brass', 4)
    # The drill: a post, an arm, a wheel to press it with.
    c.turned(at(.75, .98, -.05), [(.24, 0), (.24, .06), (.08, .12), (.07, 1.5), (.1, 1.52), (0, 1.6)], 14, 'red'); c.box(.55, .95, 2.1, 2.32, -.05, .5, 'red', .04); c.rod((.75, 1.3, .38), (.75, 2.45, .38), .05, 'steel'); c.turned(at(.75, 1.2, .38), [(0, 0), (.02, 0), (.05, .14), (0, .16)], 8, 'steel'); c.handwheel(at(.95, 2.2, .3) @ rot('Y', 90), .24, 'brass', .12)
    c.pipe([(-.9, .98, -.25), (-.9, 2.1, -.25), (-.4, 2.1, .1)], .03, 'brass', 7, .2, None); L = at(-.4, 1.95, .1); c.turned(L, [(.25, -.12), (.2, 0), (.07, .13), (0, .15)], 14, 'verdi'); c.turned(L, [(0, -.1), (.23, -.12)], 14, 'coping'); c.turned(L, [(0, -.12), (.07, -.08), (.07, .0), (0, .03)], 8, 'glow')
    c.box(-w, w, 1.5, 2.9, -.42, -.36, 'wood', .02)
    for y in (1.56, 2.82): c.box(-w - .03, w + .03, y - .05, y + .05, -.36, -.31, 'iron2', .015)
    for i, tool in enumerate((mallet, tongs, mallet, skimmer, tongs, mallet)): tool(c, at(-1.35 + i * .54, 2.7, -.28), 1 + .1 * (i % 2))


def hammer(c):
    """The steam hammer, three times as tall as a smith: two legs that lean together, a cylinder in brass bands between them, and the
    block that falls, over hot iron on its anvil."""
    c.box(-1.4, 1.4, 0, .3, -.75, .85, 'coping2', .05); c.box(-1.25, 1.25, .3, .46, -.6, .7, 'iron2', .03)
    for s in (-1, 1):
        c.skin([[(s * x, y, z) for x, z in ((a, -d), (b, -d), (b, d), (a, d))] for y, a, b, d in ((.46, 1.2, .72, .42), (1.6, 1.12, .74, .34), (2.9, .82, .5, .28), (3.5, .66, .3, .3))], 'red2', False)
        c.skin([[(s * x, y, z) for x, z in ((a + .06, -.1), (a - .04, -.1), (a - .04, .1), (a + .06, .1))] for y, a in ((.46, 1.2), (1.6, 1.12), (2.9, .82), (3.5, .66))], 'red', False)
        for y, x in ((.6, 1.0), (1.7, .95)): c.box(*sorted((s * (x - .3), s * (x + .24))), y, y + .12, -.46, .46, 'brass', .02)
        if not c.lod:
            for y, x in ((1.0, .95), (2.1, .82), (2.7, .72)): c.rivets(at(0, 0, .02), s * (x - .1), y, s * (x + .12), y, .2, .33, .05, 'steel')
    c.box(-.86, .86, 3.4, 3.62, -.42, .42, 'iron2', .03); c.box(-.88, .88, 3.46, 3.52, .4, .46, 'brass', .01)
    c.turned(at(0, 3.62, 0), [(.5, 0), (.5, .1), (.4, .14), (.4, 1.36), (.5, 1.4), (.5, 1.52), (.24, 1.64), (.12, 1.68), (.12, 1.9), (0, 1.9)], 20, 'verdi')
    for y in (.3, .74, 1.18): c.turned(at(0, 3.62, 0), [(.41, y), (.45, y + .02), (.45, y + .1), (.41, y + .12)], 20, 'brass', False)
    c.rod((0, 2.3, 0), (0, 3.45, 0), .1, 'steel', 12); c.box(-.34, .34, 1.75, 2.35, -.26, .26, 'gun', .05); c.box(-.36, .36, 2.18, 2.28, -.28, .28, 'brass', .015); c.box(-.24, .24, 1.6, 1.75, -.2, .2, 'steel', .02)
    c.box(-.5, .5, .46, .8, -.36, .36, 'iron', .05); c.box(-.36, .36, .8, 1.02, -.28, .28, 'gun', .04); c.box(-.26, .26, 1.02, 1.12, -.22, .22, 'steel', .02)
    c.box(-.16, .16, 1.12, 1.28, -.14, .5, 'hot', .03); c.box(-.15, .15, 1.13, 1.27, .5, .95, 'ember', .02)
    c.pipe([(.4, 4.6, -.1), (1.15, 4.6, -.1), (1.15, 4.6, -1.1)], .11, 'copper', 10, .35, 'brass', 1.2); c.pipe([(-.4, 4.0, 0), (-.95, 4.0, 0), (-.95, 5.4, 0), (-.95, 6.4, -.5)], .09, 'copper', 9, .3, 'brass', 1.2)
    c.bar([(.44, 3.9, .2), (.9, 3.7, .5), (1.05, 2.0, .6)], .05, .06, 'steel', (0, 0, 1), .2); c.ball(at(1.05, 1.95, .6), .08, 'brass', 8); c.gauge(at(-.1, 3.95, .42), .15, 30)


def plates(c):
    """Plates of iron on edge in a rack, some still red with the paint that they get before they go to a ship."""
    w = 1.95
    for x in (-w, -w / 3, w / 3, w):
        c.box(x - .07, x + .07, 0, 2.5, -.68, -.54, 'iron2', .02); c.box(x - .07, x + .07, 0, .16, -.54, .72, 'iron2', .02); c.bar([(x, .2, .62), (x, 2.4, -.5)], .1, .08, 'iron2', (1, 0, 0), .2)
        c.box(x - .1, x + .1, 2.46, 2.56, -.72, -.5, 'brass', .015)
    rnd = random.Random(6)
    for k, (z, h, a, b, col) in enumerate(((-.42, 2.1, -1.8, 1.7, 'gun'), (-.3, 1.75, -1.5, 1.85, 'red2'), (-.18, 1.95, -1.85, .5, 'plate'), (-.06, 1.4, -.9, 1.8, 'red'), (.06, 1.55, -1.7, 1.2, 'gun'), (.2, 1.0, -.2, 1.75, 'plate'), (.34, 1.1, -1.75, .1, 'red2'))):
        T = at(0, .17, z) @ rot('X', -6); c.box(a, b, 0, h, -.022, .022, col, .008, T)
        if not c.lod: c.rivets(T, a + .1, h - .1, b - .1, h - .1, .22, .022, .03, 'steel')


def ribs(c):
    """Frames of a ship, bent and drilled, leaning against the wall one before the other."""
    for k in range(5):
        T = at((k - 2) * .1, .05, -.62 + k * .2) @ rot('X', -7)
        line = [(-1.05, 2.15, 0), (-1.02, 1.3, 0), (-.85, .62, 0), (-.5, .18, 0), (0, .04, 0), (.5, .18, 0), (.85, .62, 0), (1.02, 1.3, 0), (1.05, 2.15, 0)]
        c.bar(line, .11, .2, ('iron2', 'red2', 'gun')[k % 3], (0, 0, 1), .2, T); c.bar([(x * .94, y * .96 + .09, z) for x, y, z in line], .16, .035, 'steel', (0, 0, 1), 0, T)
        if not c.lod: c.bar([(-1.0, 1.45, 0), (1.0, 1.45, 0)], .08, .1, 'iron2', (0, 0, 1), .2, T)


def blade(c, T, r):
    """One blade of a screw: a broad leaf, twisted from its root to its tip."""
    rows = []
    for t in (0, .15, .35, .55, .75, .9, 1):
        a, wide = math.radians(62 - 40 * t), r * (.12 + .34 * math.sin(math.pi * min(1, .12 + .8 * t)) ** .8) * (1 if t < .95 else .55)
        y, thick = r * (.16 + .84 * t), r * .05 * (1 - .75 * t)
        row = [(-wide, 0), (-wide * .5, thick), (wide * .4, thick), (wide, 0), (wide * .4, -thick), (-wide * .5, -thick)]
        rows.append([(u * math.cos(a) - v * math.sin(a) + r * .1 * math.sin(t * 2), y, u * math.sin(a) + v * math.cos(a)) for u, v in row])
    c.skin(rows, 'bronze2', True, T); c.flat([T @ Vector(p) for p in rows[-1]], 'bronze2', T.to_3x3() @ Vector((0, 1, 0)))


def screw(c, T, r, n=4):
    for k in range(n): blade(c, T @ rot('Z', k * 360 / n + 20), r)
    c.turned(T @ rot('X', 90), [(0, -r * .34), (r * .1, -r * .3), (r * .2, -r * .12), (r * .22, r * .16), (r * .18, r * .24), (0, r * .24)], 16, 'brass')


def screws(c):
    """Two spare screws of bronze on a stand of timber."""
    for x in (-1.45, 1.45, 0): c.box(x - .1, x + .1, 0, .2, -.5, .5, 'wood', .03)
    for z in (-.3, .3): c.box(-1.6, 1.6, .2, .36, z - .08, z + .08, 'wood2', .02)
    for x, r, turn in ((-.8, 1.05, 10), (.78, .95, 50)):
        T = at(x, .42 + r * .86, 0) @ rot('Z', turn); screw(c, T, r)
        for s in (-1, 1): c.bar([(x + s * .55, .36, .0), (x, .4 + r * .86, -.3)], .1, .1, 'wood', (0, 0, 1), .2)
    c.bar([(-1.5, .3, -.36), (-1.5, 2.3, -.42), (1.5, 2.3, -.42), (1.5, .3, -.36)], .1, .1, 'iron2', (0, 0, 1), .2)


def anchor(c):
    """A stocked anchor taller than a smith, stood up in a frame, with a length of its chain."""
    T = at(0, .12, 0) @ rot('X', -5)
    c.bar([(0, .1, 0), (0, 2.35, 0)], [.24, .17], [.24, .17], 'gun', (1, 0, 0), .3, T)
    arc = [(.98 * math.sin(a), .95 - .95 * math.cos(a), 0) for a in (math.radians(d) for d in range(-68, 69, 17))]
    c.bar(arc, [.1, .16, .2, .24, .26, .24, .2, .16, .1], [.12, .2, .26, .3, .32, .3, .26, .2, .12], 'gun', (0, 0, 1), .3, T)
    for s in (-1, 1): F = T @ at(s * .84, .56, 0) @ rot('Z', -s * 28); c.relief(F, [(-.08, -.26), (.08, -.26), (.2, .06), (0, .4), (-.2, .06)], .09, 'gun', .02, -.09)
    c.bar([(0, 2.05, -.75), (0, 2.05, .75)], .13, .13, 'wood2', (1, 0, 0), .3, T)
    for z in (-.55, .55): c.box(-.09, .09, 1.96, 2.14, z - .05, z + .05, 'brass', .015, T)
    c.m.torus(.2, .045, 14, 6, c.use('steel'), T @ at(0, 2.52, 0) @ rot('X', 90))
    for s in (-1, 1): c.box(s * .62 - .09, s * .62 + .09, 0, .3, -.5, .5, 'wood', .03)
    c.chain(T @ Vector((0, 2.42, .05)), (.35, .08, .62), .24, 'steel')


def coil(c, r=.78, n=4):
    """Chain cable laid down in rounds."""
    for j in range(n):
        q = r - .1 * j
        for k in range(2):
            q2 = q - k * .3
            if q2 < .2: continue
            m = max(6, round(q2 * math.tau / .27)) if not c.lod else 0
            for i in range(m):
                a = i / m * math.tau + j; c.link(at(q2 * math.cos(a), .09 + j * .14, q2 * math.sin(a)) @ rot('Y', -math.degrees(a)) @ rot('Z', 0) @ rot('X', 90) @ rot('Y', 90 * (i % 2) + 20), .36, ('gun', 'iron2')[j % 2])
    if c.lod: c.turned(Matrix(), [(r, 0), (r * .9, n * .14), (0, n * .14)], 8, 'gun')


def crates(c):
    """Stores: two chests with brass corners, a keg, and a coil of line."""
    for x, z, w, h, col, y in ((-.35, 0, .42, .62, 'wood2', 0), (.5, .02, .36, .5, 'wood', 0), (-.3, .02, .32, .42, 'red2', .62)):
        c.box(x - w, x + w, y, y + h, z - .34, z + .34, col, .025)
        for u in (x - w, x + w - .09): c.box(u - .01, u + .1, y - .0, y + h + .01, z - .35, z + .35, 'iron2', .01)
        c.box(x - .06, x + .06, y + h * .5, y + h * .72, z + .34, z + .38, 'brass', .01)
    c.turned(at(.52, .5, 0), [(.2, 0), (.25, .22), (.2, .46), (0, .46)], 14, 'wood'); c.turned(at(.52, .5, 0), [(.22, .08), (.245, .1), (.25, .15), (.23, .16)], 14, 'brass', False)


def post(c):
    """A post at the edge of the basin with two lamps, one over the water and one over the walk, high enough to walk under."""
    c.turned(Matrix(), [(.26, 0), (.26, .1), (.16, .18), (.14, .5), (.09, .56), (.075, 3.71), (.11, 3.75), (.11, 3.85), (0, 4.01)], 12, 'iron2')
    for y in (.52, 1.9, 3.71): c.turned(Matrix(), [(.08, y), (.125, y + .02), (.125, y + .09), (.08, y + .11)], 12, 'brass', False)
    for s in (-1, 1): c.pipe([(0, 3.26, 0), (0, 3.76, s * .28), (0, 3.76, s * .68)], .035, 'brass', 7, .25, None); c.lamp(at(0, 3.76, s * .66), .33, .05)
