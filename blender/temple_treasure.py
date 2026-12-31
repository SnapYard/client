"""What stands in the temple: fire bowls on their tall stands, jars, tables, chests, hanging lamps, treasure, the flag masts and
needles outside, the stone door and the tablet it hides. Each stands on its own origin."""
from temple_statues import *


def tripod(c, tall=1.35):
    """A bowl of fire on three lion's legs, with a ring of petals. Its rim is at `tall`; fire comes separately."""
    for i in range(3):
        L = rot('Y', 30 + i * 120)
        line = [(0, .0, .44), (0, .1, .47), (0, .3, .38), (0, .62, .25), (0, tall - .42, .3), (0, tall - .2, .4)]
        c.bar([L @ p for p in smooth_line(line, 3)], .075, .085, 'gold', L.to_3x3() @ Vector((1, 0, 0)))
        c.turned(L @ at(0, 0, .48), [(.0, .12), (.07, .1), (.11, .05), (.1, 0)][::-1], 10, 'gold')
        c.ball(L @ at(0, tall - .2, .42), .06, 'teal', 10)
        c.bar([L @ Vector((0, .3, .37)), Vector((0, .3, 0))], .04, .04, 'gold', (0, 1, 0))
    c.turned(Matrix(), [(0, .24), (.09, .26), (.12, .32), (.07, .38), (.05, .5), (.045, tall - .5), (.12, tall - .42), (.05, tall - .36)], 16, 'lapis')
    c.turned(Matrix(), [(.21, .6), (.245, .61), (.245, .66), (.21, .67)], 24, 'gold')
    bowl = lambda y: .06 + .43 * max(0, min(1, (y - (tall - .4)) / .4)) ** .55
    c.turned(Matrix(), [(0, tall - .4)] + [(bowl(tall - .4 + k), tall - .4 + k) for k in (.02, .06, .13, .22, .33)] + [(.5, tall - .02), (.53, tall), (.52, tall + .04), (.45, tall + .035), (.36, tall - .05), (0, tall - .1)], 28, 'gold')
    c.petals(Matrix(), bowl, 12, tall - .36, tall - .05, .2, ('teal', 'pale'), .018)
    c.turned(Matrix(), [(.51, tall - .02), (.545, tall - .015), (.545, tall + .02), (.51, tall + .025)], 28, 'lapis')
    embers(c, tall, .32, 12)


def embers(c, y, r, n, size=1, heap=0):
    """Coals around a middle, every third of them glowing, heaped up by `heap`."""
    for i in range(n if not c.lod else 0):
        a, q = i * 2.4, math.sqrt(i / n)
        c.box(*(k * size for k in (-.07, .07, -.035, .035, -.05, .05)), 'dark' if i % 3 else 'glow', .012, at(r * q * math.cos(a), y + heap * (1 - q * q), r * q * math.sin(a)) @ rot('Y', i * 50) @ rot('X', i * 31))


def brazier(c):
    tripod(c)
    c.flame(at(0, 1.36, 0), 1)


def cauldron(c):
    """The great fire that stands outside: a pale stone lotus, 1.5 m to the rim, that burns twice as tall."""
    c.box(-.62, .62, 0, .16, -.62, .62, 'sand', .03)
    c.turned(Matrix(), [(.5, .16), (.54, .2), (.54, .27), (.46, .32)], 28, 'gold')
    stem = lambda y: .24 + .16 * max(0, (.75 - y) / .45) ** 2 + (.52 * ((y - .75) / .7) ** 1.5 if y > .75 else 0)
    c.turned(Matrix(), [(stem(y), y) for y in (.32, .4, .55, .75, .9, 1.1, 1.3, 1.45)] + [(.74, 1.5), (.62, 1.5), (.5, 1.38), (0, 1.33)], 28, 'pale')
    c.petals(Matrix(), stem, 12, .82, 1.46, .42, ('lapis',), .03, 0, .5)
    c.petals(Matrix(), stem, 12, .82, 1.3, .24, ('gold',), .05, 15, .5)
    c.petals(Matrix(), stem, 12, .34, .66, .16, ('teal', 'gold'), .02, 0, .4)
    c.turned(Matrix(), [(stem(.74), .7), (.31, .71), (.31, .8), (stem(.8), .81)], 24, 'gold')
    c.turned(Matrix(), [(.7, 1.45), (.77, 1.46), (.77, 1.53), (.62, 1.53), (.6, 1.49)], 32, 'gold')
    # A bed of dark coal fills the bowl, with a heap of embers on it.
    c.turned(Matrix(), [(.585, 1.46), (.4, 1.49), (.2, 1.54), (0, 1.56)], 20, 'dark')
    embers(c, 1.49, .53, 40, 1.35, .08)
    c.flame(at(0, 1.38, 0), 1.65)


def jar(c, kind=0):
    """An amphora of enamel or pale stone, bound with gold, 1.25 m tall."""
    main, band, second = (('teal', 'navy', 'pale'), ('pale', 'lapis', 'coral'), ('lapis', 'teal', 'pale'))[kind % 3]
    r = [(.0, .0), (.2, .0), (.21, .05), (.13, .1), (.12, .13), (.2, .22), (.31, .42), (.37, .62), (.36, .78), (.27, .92), (.15, 1.0), (.12, 1.1), (.16, 1.19), (.21, 1.22), (.2, 1.25), (.13, 1.23), (.1, 1.12), (0, 1.12)]
    c.turned(Matrix(), r, 28, main)

    def wide(y):
        for (a, p), (b, q) in zip(r[5:], r[6:]):
            if p <= y <= q: return a + (b - a) * (y - p) / (q - p)
        return .2
    for y0, y1, col, out in ((.585, .775, band, .012), (.56, .59, 'gold', .025), (.77, .8, 'gold', .025), (.965, .995, 'gold', .02)):
        c.turned(Matrix(), [(wide(y0) - .01, y0), (wide(y0) + out, y0 + .004), (wide((y0 + y1) / 2) + out, (y0 + y1) / 2), (wide(y1) + out, y1 - .004), (wide(y1) - .01, y1)], 28, col)
    c.turned(Matrix(), [(.12, .08), (.16, .1), (.16, .13), (.12, .15)], 20, 'gold'); c.turned(Matrix(), [(.17, 1.19), (.222, 1.2), (.222, 1.24), (.17, 1.255)], 24, 'gold')
    for i in range(9 if not c.lod else 0): c.lozenge(rot('Y', i * 40) @ at(0, .68, wide(.68) + .01), 0, 0, .1, .15, 0, second)
    c.petals(Matrix(), wide, 9, .22, .56, .19, ('gold', second), .014, 0, .4)
    c.petals(Matrix(), wide, 9, .8, .955, .12, (second,), .01, 20, .3)
    for x in (-1, 1): c.bar(smooth_line([(x * .12, 1.13, 0), (x * .26, 1.17, 0), (x * .36, 1.05, 0), (x * .36, .88, 0), (x * .33, .8, 0)], 3), .035, .045, 'gold')


def low_jar(c, kind=0):
    """A round, lidded jar half as tall."""
    main, second = (('coral', 'pale'), ('pale', 'teal'), ('lapis', 'gold'))[kind % 3]
    c.turned(Matrix(), [(0, 0), (.16, 0), (.17, .04), (.24, .12), (.3, .27), (.27, .42), (.17, .5), (.17, .53)], 24, main)
    for y, q in ((.02, .17), (.27, .295), (.5, .17)): c.turned(Matrix(), [(q - .02, y - .025), (q + .015, y - .015), (q + .015, y + .015), (q - .02, y + .025)], 24, 'gold')
    c.turned(Matrix(), [(.2, .53), (.21, .56), (.14, .62), (.04, .66), (.03, .69), (.05, .73), (0, .77)], 20, second)


def table(c):
    """An offering table: a slab with a gilded edge on four lotus legs, with a cloth, fruit in a dish, a jug and incense."""
    for x in (-.66, .66):
        for z in (-.27, .27):
            c.turned(at(x, 0, z), [(.09, 0), (.1, .06), (.05, .1), (.045, .5), (.05, .56), (.12, .74), (.12, .76)], 14, 'pale')
            c.petals(at(x, 0, z), lambda y: .045 + .075 * max(0, (y - .54) / .2) ** 1.5, 6, .54, .74, .06, ('teal', 'gold'), .012); c.turned(at(x, 0, z), [(.045, .5), (.065, .51), (.065, .55), (.045, .56)], 14, 'gold')
    c.box(-.85, .85, .76, .8, -.44, .44, 'gold', .01); c.box(-.82, .82, .79, .87, -.41, .41, 'lapis', .012); c.box(-.87, .87, .86, .9, -.46, .46, 'pale', .012)
    for q in (0, 180): c.band(rot('Y', q) @ at(0, 0, .41), -.8, .8, .785, .865, .0, .2)
    face = lambda u, v: ((v - .5) * .56, .915 - (max(0, abs(u - .5) - .43) * 5), (u - .5) * (1.03 if abs(u - .5) < .47 else 1.03))
    path = [(-.485, .62), (-.483, .8), (-.475, .912), (-.4, .915), (0, .914), (.4, .915), (.475, .912), (.483, .8), (.485, .62)]

    def runner_(u, v):
        k = max(0, min(.9999, u)) * (len(path) - 1); i = int(k); f = k - i
        z, y = path[i][0] + (path[i + 1][0] - path[i][0]) * f, path[i][1] + (path[i + 1][1] - path[i][1]) * f
        return ((v - .5) * .56, y, z + (.012 * math.sin(v * 19) * (1 if z > 0 else -1) if y < .88 else 0))
    c.cloth(runner_, 8, 8, 'wool', .012)
    for a, b in ((.03, .09), (.91, .97)): c.cloth(runner_, 8, 1, 'weft', .012, (0, 1, a, b), .003)
    D = at(0, .925, 0)
    c.turned(D, [(0, .0), (.1, .0), (.08, .05), (.14, .09), (.27, .14), (.28, .16), (.24, .15), (0, .11)], 24, 'gold')
    for i, (x, z, y, r, col) in enumerate(((-.12, .02, .2, .075, 'coral'), (.03, .1, .2, .075, 'gold'), (.1, -.05, .2, .08, 'coral'), (-.02, -.12, .19, .07, 'teal'), (0, 0, .3, .075, 'coral'), (-.17, -.11, .17, .05, 'lapis'), (.17, .08, .17, .05, 'lapis'))): c.ball(D @ at(x, y, z), r, col, 12)
    J = at(-.58, .9, .05)
    c.turned(J, [(0, 0), (.08, 0), (.1, .05), (.13, .16), (.1, .27), (.045, .33), (.04, .4), (.07, .45), (.05, .45), (0, .4)], 18, 'lapis')
    c.turned(J, [(.125, .13), (.142, .14), (.142, .19), (.125, .2)], 18, 'gold'); c.bar(smooth_line([J @ Vector(p) for p in ((.05, .43, 0), (.15, .42, 0), (.18, .3, 0), (.12, .22, 0))], 2), .022, .028, 'gold')
    N = at(.56, .9, .02)
    c.turned(N, [(0, 0), (.1, 0), (.09, .03), (.04, .06), (.045, .1), (.12, .17), (.13, .19), (.1, .18), (0, .14)], 18, 'gold'); c.flame(N @ at(0, .15, 0), .3)


def chest(c, open_=True):
    """A coffer of blue enamel and gold; the open one is full."""
    c.box(-.6, .6, .06, .52, -.36, .36, 'lapis', .015)
    for x in (-.52, .52):
        for z in (-.3, .3): c.turned(at(x, 0, z), [(.06, 0), (.08, .03), (.06, .08)], 10, 'gold')
    for y0, y1 in ((.05, .11), (.47, .54)): c.box(-.62, .62, y0, y1, -.38, .38, 'gold', .01)
    for x in (-.6, -.2, .2, .6): c.box(x - .035, x + .035, .06, .53, -.385, .385, 'gold', .01)
    for x in (-.4, 0, .4): c.lozenge(at(x, .29, .36), 0, 0, .2, .26)
    for x in (-1, 1): c.lozenge(at(x * .6, .29, 0) @ rot('Y', x * 90), 0, 0, .34, .28)
    L = at(0, .54, -.36) @ rot('X', -68 if open_ else 0) @ at(0, 0, .36)
    n = 8
    rows = [[(x, .02 + .2 * math.sin(i / n * math.pi), .37 * math.cos(i / n * math.pi)) for i in range(n + 1)] for x in (-.6, .6)]
    c.skin(rows, 'teal', T=L)
    for x in (-.57, -.19, .19, .57): c.skin([[(x + s, .02 + .222 * math.sin(i / n * math.pi), .392 * math.cos(i / n * math.pi)) for i in range(n + 1)] for s in (-.035, .035)], 'gold', T=L)
    c.box(-.62, .62, 0, .05, -.385, .385, 'gold', .008, L)
    c.relief(L @ at(0, .02, .385), disc(.08, 14), .03, 'gold', .01)
    if open_:
        c.box(-.57, .57, -.02, .0, -.34, .34, 'coral', .004, L); c.box(-.57, .57, .535, .55, -.33, .33, 'dark', .002)
    if open_: heap(c, Matrix(), .5, .28, .5, .2, 60)


def heap(c, T, rx, rz, y, high, n):
    """Gold coins and stones in a mound over a dark gold bed."""
    k = 9
    top = lambda q: high * max(0, 1 - q * q) ** .8
    c.skin([[(rx * q * math.cos(-a / 20 * math.tau), y + top(q), rz * q * math.sin(-a / 20 * math.tau)) for a in range(20)] for q in (1, .85, .65, .4, .15, .03)], 'gold', T=T)
    if c.lod: return
    for i in range(n):
        q, a = math.sqrt((i + .5) / n) * .96, i * 2.39996
        P = T @ at(rx * q * math.cos(a), y + top(q) + .008, rz * q * math.sin(a)) @ rot('Y', i * 77) @ rot('X', 32 * math.sin(i * 1.7)) @ rot('Z', 28 * math.cos(i * 2.3))
        if i % 9 == 4: c.turned(P, [(0, -.04), (.05, .0), (.03, .03), (0, .035)], 6, ('teal', 'coral', 'lapis')[i // 9 % 3], False)
        else: c.turned(P, [(.048, -.008), (.048, .008), (0, .009)], 8, 'gold', False)


def hoard(c):
    """A drift of treasure for a corner: coins, a crown, cups, a gilded disc and jars half buried."""
    heap(c, Matrix(), 1.25, .85, 0, .42, 190)
    heap(c, at(.75, 0, .35), .55, .45, 0, .22, 40)
    crown(c, at(-.25, .36, .15) @ rot('X', 14) @ rot('Z', 12), .5)
    for x, z, t, k in ((.55, -.1, 35, .7), (-.75, .25, -50, .6)):
        G = at(x, .2, z) @ rot('Z', t) @ Matrix.Scale(k, 4)
        c.turned(G, [(0, 0), (.15, 0), (.13, .03), (.04, .07), (.035, .2), (.12, .27), (.19, .4), (.2, .5), (.18, .5), (.1, .3), (0, .28)], 18, 'gold')
        c.turned(G, [(.17, .36), (.205, .38), (.21, .43), (.18, .45)], 18, 'teal')
    c.sun(at(.1, .72, -.5) @ rot('X', -20) @ rot('Z', 9), .42, 20)
    c.turned(at(.1, .72, -.5) @ rot('X', 70), [(.4, -.07), (.41, .0), (0, .0)][::-1], 24, 'gold')


def lamp(c, drop=2.2):
    """A lamp on three chains, hung from its origin: a gilded lotus bowl with light in it. Its light is `drop` below."""
    c.turned(Matrix(), [(0, 0), (.09, 0), (.1, -.05), (.03, -.1), (0, -.1)][::-1], 14, 'gold')
    y = -drop
    for i in range(3):
        a = rot('Y', i * 120)
        p, q = a @ Vector((0, y + .06, .33)), Vector((0, y + .85, 0))
        c.bar([p, q], .022, .022, 'gold')
        for k in range(6 if not c.lod else 0): c.ball(Matrix.Translation(p.lerp(q, (k + .5) / 6)), .026, 'gold', 6)
    c.bar([(0, y + .8, 0), (0, -.08, 0)], .03, .03, 'gold')
    for k in range(int((drop - 1.2) / .5)): c.turned(at(0, -.35 - k * .5, 0), [(0, -.06), (.05, 0), (0, .06)], 8, 'teal' if k % 2 else 'gold', False)
    c.ball(at(0, y + .84, 0), .07, 'teal', 12)
    bowl = lambda h: .05 + .3 * max(0, (h - (y - .22)) / .27) ** .6
    c.turned(Matrix(), [(0, y - .3), (.035, y - .27), (.02, y - .22)] + [(bowl(y - .22 + k), y - .22 + k) for k in (.02, .06, .13, .2, .27)] + [(.37, y + .06), (.37, y + .09), (.31, y + .08), (.2, y - .02), (0, y - .05)], 24, 'gold')
    c.petals(Matrix(), bowl, 9, y - .19, y + .04, .2, ('lapis', 'teal'), .014, 0, .5)
    c.turned(Matrix(), [(.24, y + .0), (.2, y + .09), (.11, y + .16), (0, y + .18)], 16, 'glow')
    tassel(c, at(0, y - .27, 0), .34)


def mast(c, tall=17):
    """A tall mast with a gilded lotus top and two long banners."""
    c.box(-.36, .36, 0, .5, -.36, .36, 'sand', .03); c.turned(Matrix(), [(.3, .5), (.32, .55), (.32, .68), (.24, .74)], 18, 'gold')
    c.turned(Matrix(), [(.2, .7), (.18, tall * .5), (.13, tall - .4)], 14, 'pale')
    for k in range(6): c.turned(at(0, 1.6 + k * (tall - 3) / 6, 0), [(.15, -.14), (.225, -.13), (.225, .13), (.15, .14)], 14, 'gold' if k % 2 else 'teal')
    cup = lambda y: .1 + .28 * max(0, (y - (tall - .45)) / .6) ** 1.6
    c.turned(Matrix(), [(cup(tall - .45 + k), tall - .45 + k) for k in (0, .2, .4, .6)] + [(0, tall + .15)], 16, 'pale')
    c.petals(Matrix(), cup, 8, tall - .43, tall + .22, .24, ('teal', 'gold'), .02)
    c.turned(Matrix(), [(0, tall + .1), (.16, tall + .25), (.1, tall + .5), (0, tall + 1.1)], 12, 'gold')
    for n, (y, long, high, col, line) in enumerate(((tall - 1.0, 5.2, 1.35, 'pennant', 'pennant2'), (tall - 2.75, 4.0, 1.05, 'pennant2', 'pennant'))):
        def face(u, v):
            # Wide at the pole, with a forked end. The wind lifts it, its own weight bends it, and folds run out along it.
            w, s = v - .5, max(0, u)
            reach = long * s * (1 - .3 * s * (1 - abs(2 * w)))
            fold = .34 * s ** .8 * math.sin(s * 7.2 + n * 1.7 + w * 1.1) + .09 * s ** .5 * math.sin(s * 15 + w * 3 + n)
            return (.13 + reach * .95, y - .62 * s ** 1.7 + .07 * s * math.sin(s * 7.2 + 1) + 2 * w * high / 2 * (1 - .42 * s), fold)
        # Sewn from strips side by side, so that nothing lies over anything else.
        for a, b, dye in ((0, .1, 'hem'), (.1, .42, col), (.42, .47, 'hem'), (.47, .53, line), (.53, .58, 'hem'), (.58, .9, col), (.9, 1, 'hem')): c.cloth(face, 27, 2, dye, .022, (.035, 1, a, b))
        c.cloth(face, 1, 6, 'hem', .03, (0, .035, 0, 1))


def needle(c):
    """An obelisk: pale stone, blue panels of signs up its faces, a gilded point. 9.6 m."""
    c.box(-1.1, 1.1, 0, .32, -1.1, 1.1, 'sand', .04); c.box(-.92, .92, .3, 1.15, -.92, .92, 'pale', .03)
    c.box(-.97, .97, 1.13, 1.28, -.97, .97, 'gold', .02)
    y0, y1, a, b = 1.28, 8.55, .66, .43
    for q in range(4):
        R = rot('Y', q * 90)
        c.band(R @ at(0, 0, .92), -.86, .86, .45, 1.0, 0, .34)
        # The face leans in: a frame whose y runs up the slope.
        F = R @ at(0, y0, a) @ rot('X', -math.degrees(math.atan((a - b) / (y1 - y0))))
        c.relief(F, [(-a, 0), (a, 0), (b, y1 - y0), (-b, y1 - y0)], .0, 'pale', 0, -.05)
        long = y1 - y0
        w = lambda y: (a + (b - a) * y / long) - .15
        c.relief(F, [(-w(.3), .3), (w(.3), .3), (w(long - .3), long - .3), (-w(long - .3), long - .3)], .02, 'gold', .008, -.01)
        c.relief(F, [(-w(.36) + .05, .36), (w(.36) - .05, .36), (w(long - .36) + -.05, long - .36), (-w(long - .36) + .05, long - .36)], .03, 'lapis', 0, -.01)
        if not c.lod:
            for i in range(9):
                y = .75 + i * .73
                k = w(y) - .07
                S = F @ at(0, y, .03)
                if i % 3 == 0: c.sun(S, k * .72, 16)
                elif i % 3 == 1: c.lotus(S @ at(0, -.18, 0), k * 1.5, 0)
                else: water(c, S, -k * .8, k * .8, -.2, 3, .11)
    c.box(-b - .05, b + .05, y1 - .02, y1 + .1, -b - .05, b + .05, 'gold', .015)
    c.skin([[(x * q, y, z * q) for x, z in ((1, 1), (1, -1), (-1, -1), (-1, 1))] for y, q in ((y1 + .08, .42), (y1 + 1.0, .015))], 'gold', False)


def door(c, w=3.5, h=5, d=.5):
    """The sliding stone: a hand's breadth of carving on tons of pale stone, with gilded straps and the sun across it."""
    c.box(-w / 2, w / 2, 0, h, -d / 2 + .1, d / 2 - .1, 'stone', .02)
    for turn in (0, 180):
        T = rot('Y', turn) @ at(0, 0, d / 2 - .1)
        e = w / 2
        for k, (g, t, z, col) in enumerate(((0, .2, .1, 'pale'), (.2, .07, .07, 'gold'))):
            for x0, x1, y0, y1 in ((-e + g, -e + g + t, g, h - g), (e - g - t, e - g, g, h - g), (-e + g + t, e - g - t, g, g + t), (-e + g + t, e - g - t, h - g - t, h - g)): c.slab(T, x0, x1, y0, y1, 0, z, col, .015)
        c.slab(T, -e + .27, e - .27, .27, h - .27, 0, .02, 'navy', 0)
        # Straps with great rivets, and the pictures between them.
        for y in (.95, 4.05):
            c.slab(T, -e + .02, e - .02, y - .15, y + .15, 0, .085, 'gold', .02); c.slab(T, -e + .25, e - .25, y - .075, y + .075, .08, .095, 'lapis', 0)
            for i in range(7): c.turned(T @ at(-e + .32 + i * (w - .64) / 6, y, .09) @ rot('X', 90), [(0, .05), (.035, .035), (.055, 0)][::-1], 10, 'gold')
        M = T @ at(0, 2.5, .02)
        c.sun(M, .84, 32, long=.33, heart='gold')
        for x in (-1, 1):
            for y in (-1, 1): c.lotus(M @ at(x * 1.12, y * 1.02, 0) @ rot('Z', x * (-45 if y > 0 else -135)) @ at(0, -.12, 0), .5, 0)
        c.frieze(T, -e + .27, e - .27, .33, .78, .02, 'teal'); c.frieze(T, -e + .27, e - .27, 4.24, 4.68, .02, 'teal')


def tablet(c):
    """What the temple keeps: a slab of blue with the sun over the dunes in gold, 1 m wide, 1.28 m tall, its middle at the origin."""
    outline = lambda k: [(x * k, y - (1 - k) * .0) for x, y in ((-.5, -.64), (.5, -.64), (.5, .3), (.42, .48), (.25, .6), (0, .64), (-.25, .6), (-.42, .48), (-.5, .3))]
    for turn in (0, 180):
        T = rot('Y', turn)
        c.relief(T, outline(1), .06, 'gold', .015); c.relief(T, [(x * .9, y * .92) for x, y in outline(1)], .075, 'lapis')
        P = T @ at(0, 0, .075)
        c.sun(P @ at(0, .2, 0), .2, 24, long=.35)
        for i, (y, col) in enumerate(((-.2, 'pale'), (-.33, 'teal'), (-.46, 'gold'))):
            pts = [(-.44 + .88 * k / 14, y + .045 * math.sin(k * .9 + i * 2.2)) for k in range(15)]
            c.relief(P, [(-.44, -.57)] + pts + [(.44, -.57)], .012 + i * .012, col, .004)
        for x in (-.31, .31): star(c, P @ at(x, .36, 0), .05); star(c, P @ at(x * 1.15, .1, 0), .035)


def pedestal(c, tall=.42):
    """What the tablet floats over: a lotus in stone and gold."""
    c.box(-.62, .62, 0, .1, -.62, .62, 'gold', .015); c.turned(Matrix(), [(.55, .08), (.56, .13), (.42, .17)], 32, 'lapis')
    cup = lambda y: .3 + .24 * max(0, (y - .14) / (tall - .14)) ** 1.7
    c.turned(Matrix(), [(cup(.14 + (tall - .14) * k / 5), .14 + (tall - .14) * k / 5) for k in range(6)] + [(.46, tall + .02), (0, tall)], 32, 'pale')
    c.petals(Matrix(), cup, 12, .15, tall - .01, .3, ('teal',), .03, 0, .5); c.petals(Matrix(), cup, 12, .15, tall - .08, .17, ('gold',), .045, 15, .5)
    c.turned(Matrix(), [(.36, tall), (.38, tall + .035), (.3, tall + .04)], 32, 'gold'); c.turned(Matrix(), [(.3, tall + .01), (0, tall + .05)], 24, 'glow')
