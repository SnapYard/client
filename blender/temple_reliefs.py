"""The pictures on the temple's walls: the sun, the barque, those who carry gifts to it, the reed marsh, and the worm under
the sand. Each fills a panel in a frame `T` of its own, x and y from its lower left corner."""
from temple_ornament import *


def frame(c, T, w, h, ground='lapis', edge=.1, deep=.1):
    """A sunk panel with a stepped edge of gold and pale stone. What is drawn in it stands on the ground at z = 0."""
    c.slab(T, 0, w, 0, h, -.02, 0, ground, 0)
    for k, (a, z, col) in enumerate(((0, deep, 'pale'), (edge * .75, deep * .55, 'gold'))):
        b = a + edge * (.75 if k == 0 else .35)
        for x0, x1, y0, y1 in ((a, w - a, a, b), (a, w - a, h - b, h - a), (a, b, b, h - b), (w - b, w - a, b, h - b)): c.slab(T, x0, x1, y0, y1, -.02, z, col, .012)


def water(c, T, x0, x1, y, rows=3, size=.13):
    for r in range(rows):
        n = max(2, round((x1 - x0) / (size * 2.2)))
        pts = [(x0 + (x1 - x0) * i / (2 * n), y + r * size * 1.35 + (size * .5 if i % 2 else 0)) for i in range(2 * n + 1)]
        c.ribbon(T, pts, size * .42, .03, ('teal', 'pale', 'sky')[r % 3])


def barque(c, T, s):
    """The sun's barge from the side, on its cushion of light, about 3.4 s long. Its middle is at 0, 0."""
    s = math.floor(s * 5) / 5
    P = lambda pts: [(x * s, y * s) for x, y in pts]
    hull = [(-1.35, .32), (-1.1, .1), (-.7, -.06), (.7, -.06), (1.1, .1), (1.35, .32), (1.2, .33), (.9, .24), (-.9, .24), (-1.2, .33)]
    c.relief(T, P(hull), .07 * s, 'pale', .015 * s)
    c.ribbon(T, P([(-1.08, .22), (-.8, .1), (.8, .1), (1.08, .22)]), .05 * s, .09 * s, 'gold')
    for side in (-1, 1):
        post = smooth_line([(side * x, y, 0) for x, y in ((1.24, .26), (1.5, .55), (1.62, .95), (1.5, 1.28), (1.28, 1.3))], 3)
        c.ribbon(T, [(p.x * s, p.y * s) for p in post], .1 * s, .08 * s, 'gold')
        c.lotus(T @ at(side * 1.26 * s, 1.3 * s, 0) @ rot('Z', side * 105), .3 * s, .03, ('gold', 'teal', 'pale'))
        c.relief(T, P([(side * .62, .24), (side * .72, .24), (side * .7, 1.0), (side * .64, 1.0)]), .06 * s, 'pale')
        c.relief(T, P([(side * .95, .24), (side * .985, .24), (side * .985, 1.25), (side * .95, 1.25)]), .04 * s, 'gold')
        c.relief(T, P([(side * .95, 1.2), (side * .95 - .34, 1.13), (side * .95 - .26, 1.02), (side * .95 - .34, .91), (side * .95, .9)]), .045 * s, 'teal', .008)
        for x in (.35, .75): c.relief(T, P([(side * x - .16, -.1), (side * x + .16, -.1), (side * x + .2, -.18), (side * x - .2, -.18)]), .05 * s, 'glow')
    c.relief(T, P([(-.9, 1.0), (.9, 1.0), (.62, 1.22), (.25, 1.3), (-.25, 1.3), (-.62, 1.22)]), .09 * s, 'teal', .015 * s)
    c.ribbon(T, P([(-.95, 1.02), (.95, 1.02)]), .05 * s, .11 * s, 'gold')
    c.relief(T, P([(-.16, .24), (.16, .24), (.16, .62), (.22, .62), (.12, .86), (-.12, .86), (-.22, .62), (-.16, .62)]), .06 * s, 'navy', .01)
    c.sun(T @ at(0, 1.72 * s, 0), .3 * s, 16, 0)


def bearer(c, T, s, gift=0, look=1):
    """Somebody who walks with a gift held up, `s` tall. `look` is 1 to face right."""
    s = round(s * 20) / 20
    P = lambda pts: [(look * x * s, y * s) for x, y in pts]
    if c.lod:
        for pts, col in (([(-.17, .02), (.19, .02), (.075, .5), (-.085, .5)], 'white'), ([(-.08, .5), (.3, .74), (.09, .78), (-.12, .76)], 'skin'), ([(-.1, .76), (.08, .8), (.06, .96), (-.1, .96)], 'dark')): c.relief(T, P(pts), .05, col)
        return
    c.relief(T, P([(.1, 0), (.24, 0), (.24, .025), (.15, .05), (.12, .3), (.04, .3)]), .03, 'skin')
    c.relief(T, P([(-.17, 0), (-.03, 0), (-.03, .025), (-.1, .05), (-.05, .3), (-.13, .3)]), .025, 'skin')
    c.relief(T, P([(-.17, .15), (.19, .15), (.075, .5), (-.085, .5)]), .05, 'white', .01)
    c.relief(T, P([(.05, .16), (.12, .16), (.05, .46), (.005, .46)]), .06, 'gold')
    c.relief(T, P([(-.08, .5), (.075, .5), (.13, .73), (.08, .78), (-.09, .78), (-.13, .73)]), .045, 'skin', .01)
    c.relief(T, P([(-.09, .485), (.08, .485), (.08, .525), (-.09, .525)]), .06, 'lapis')
    c.relief(T, P([(-.115, .72), (.115, .72), (.07, .8), (-.07, .8)]), .06, 'gold')
    head = T @ at(look * .015 * s, .875 * s, 0)
    c.relief(head, [(x * s, y * s) for x, y in disc(.072, 10)], .05, 'skin', .01)
    c.relief(head, [(look * x * s, y * s) for x, y in ((.05, .05), (.02, .1), (-.06, .095), (-.115, .03), (-.12, -.13), (-.045, -.13), (-.03, -.01), (.03, .035))], .07, 'dark')
    c.relief(head, [(look * x * s, y * s) for x, y in ((.075, .035), (-.1, .05), (-.1, .075), (.07, .062))], .08, 'gold')
    for dy, z in ((0, .06), (-.035, .035)):
        c.relief(T, P([(-.02, .7 + dy), (.05, .66 + dy), (.2, .66 + dy), (.3, .77 + dy), (.265, .8 + dy), (.185, .715 + dy), (.05, .735 + dy)]), z, 'skin')
    G = T @ at(look * .28 * s, .8 * s, .01)
    if gift % 3 == 0:
        c.relief(G, [(x * s, y * s) for x, y in ((-.12, 0), (.12, 0), (.15, .035), (-.15, .035))], .07, 'gold')
        c.sun(G @ at(0, .13 * s, 0), .075 * s, 12, .01)
    elif gift % 3 == 1:
        c.relief(G, [(x * s, y * s) for x, y in ((-.035, 0), (.035, 0), (.085, .07), (.08, .13), (.03, .18), (.055, .21), (-.055, .21), (-.03, .18), (-.08, .13), (-.085, .07))], .07, 'teal', .01)
        c.relief(G, [(x * s, y * s) for x, y in ((-.083, .085), (.083, .085), (.083, .115), (-.083, .115))], .085, 'gold')
    else: c.lotus(G @ at(0, .03 * s, 0), .24 * s, .02)


def reeds(c, T, w, h):
    """A marsh: papyrus and lotus on tall stalks out of the water, and two birds going up."""
    n = max(3, round(w / .3))
    for i in range(n):
        x = w * (i + .5) / n
        tall = h * (.46 + .2 * math.sin(i * 2.1 + 1) + .1 * math.cos(i * 3.7))
        lean = .12 * math.sin(i * 1.7)
        line = [(x + lean * f * f, .3 + (tall - .3) * f) for f in (0, .35, .7, 1)]
        c.ribbon(T, line, .045, .025, 'teal')
        top = T @ at(line[-1][0], line[-1][1], 0) @ rot('Z', -8 * lean / .12)
        if i % 2: c.lotus(top, .34, .01, ('gold', 'sky', 'pale'))
        else:
            for a in range(-4, 5): c.relief(top @ rot('Z', a * 13), leaf(.36, .06, 3), .035, 'gold' if a % 2 else 'sky', .004)
    water(c, T, .16, w - .16, .16, 2, .12)
    for x, y, k in ((w * .32, h * .8, 1), (w * .7, h * .87, -1)):
        B = T @ at(x, y, 0)
        F = lambda pts, col, z: c.relief(B, [(k * p * .55, q * .55) for p, q in pts], z, col, .008)
        F([(-.42, -.05), (-.15, -.1), (.15, -.06), (.3, .06), (.52, .1), (.34, .14), (.2, .06), (-.1, .06)], 'pale', .04)
        F([(-.12, .02), (.1, .03), (.02, .3), (-.28, .5), (-.2, .25)], 'teal', .06)
        F([(-.05, .03), (.08, .03), (.12, .24), (.02, .42), (-.02, .2)], 'gold', .05)
        F([(-.42, -.02), (-.15, -.06), (-.2, -.16), (-.58, -.2)], 'navy' if k > 0 else 'coral', .03)


def worm(c, T, w, h):
    """What sleeps under the sand: it leaps in a bow over the dunes, with the sun inside the bow."""
    for i in range(3):
        y = .18 + i * .19
        pts = [(.14 + (w - .28) * k / 12, y + .09 * math.sin(k * 1.05 + i * 2)) for k in range(13)]
        c.relief(T, [(.14, .12)] + pts + [(w - .14, .12)], .055 - i * .014, ('sand', 'pale', 'gold')[i], .008)
    cx, r, y0 = w / 2, min(w * .35, h * .46), .5
    n = 15
    for i in range(n):
        a = math.pi * (1 - (i + .5) / n)
        size = .27 * r * (1 - .35 * abs(i / (n - 1) - .72))
        S = T @ at(cx + r * math.cos(a), y0 + r * 1.18 * math.sin(a), 0) @ rot('Z', math.degrees(a) - 90)
        d = r * math.pi / n * .62
        c.relief(S, [(-d, -size), (d, -size * .94), (d * 1.15, 0), (d, size), (-d, size), (-d * .8, 0)], .07 + .012 * (i % 2), 'navy' if i % 3 else 'teal', .016)
        c.relief(S, [(-d * .5, size * .35), (d * .5, size * .35), (d * .5, size * .72), (-d * .5, size * .72)], .1, 'gold', .008)
    H = T @ at(cx + r * 1.0, y0 + .24, 0)
    for k in range(-2, 3): c.relief(H @ rot('Z', 180 + k * 24), leaf(.42 * r, .15 * r, 4), .1, 'pale' if k % 2 else 'gold', .012)
    c.sun(T @ at(cx, y0 + r * .52, 0), r * .34, 20)
    for x, y, q in ((.3, .86, .12), (w - .35, .8, .15), (w * .28, .94, .09), (w * .74, .93, .1)): star(c, T @ at(x if x > 1 or x == .3 else x, h * y, 0), q)


def star(c, T, r, col='gold', z=0, points=8):
    pts = [((r if i % 2 == 0 else r * .42) * math.sin(i * math.pi / points), (r if i % 2 == 0 else r * .42) * math.cos(i * math.pi / points)) for i in range(points * 2)]
    if c.lod: pts = pts[::2]
    b = bmesh.new()
    mid = b.verts.new((0, 0, z + r * .28))
    ring = [b.verts.new((x, y, z)) for x, y in pts]
    for i in range(len(ring)): b.faces.new((ring[i], ring[i - 1], mid)).smooth = False
    c.m.add(b, c.use(col), T, smooth=False)


def sunrise(c, T, s, z=0, reach=2.1):
    """The sun coming up out of a wide fan of rays and leaves, `reach` times s to each side."""
    for row, (n, long, wide, col, h) in enumerate(((21, 1, .2, 'gold', .05), (20, .78, .19, 'teal', .08), (15, .58, .17, 'pale', .11))) if not c.lod else ((0, (13, 1, .26, 'gold', .05)), (1, (12, .74, .26, 'teal', .08))):
        for i in range(n):
            f = 2 * (i + .5) / n - 1 if row == 1 else 2 * i / (n - 1) - 1
            a = f * 97
            far = s * long * (.95 + (reach - .95) * abs(math.sin(math.radians(a))) ** 2.2) * (1 if (i % 2 == 0 or row) else .86)
            c.relief(T @ rot('Z', -a) @ at(0, s * .18, 0), leaf(far - s * .18, s * wide * (1 if abs(f) < .5 else 1.15), 4 if not c.lod else 2, 2.2), z + s * h, col if row or i % 2 == 0 else 'lapis', .014 * s, z)
    for x in (-1, 1): c.lotus(T @ at(x * s * .42, -.1 * s, 0) @ rot('Z', -x * 62), s * .5, z + s * .1, ('gold', 'teal', 'pale'))
    c.sun(T @ at(0, s * .1, 0), s * .37, 24, z + s * .1, long=.3)


def picture(c, T, w, h, kind):
    """One of the wall's pictures in a frame of its own."""
    frame(c, T, w, h)
    if kind == 'sun':
        c.sun(T @ at(w / 2, h * .6, 0), min(w, h) * .275, 24)
        for x in (.14, .86):
            for y in (.42, .62, .8, .93): star(c, T @ at(w * (x + (.06 if y in (.62, .93) else 0) * (1 if x < .5 else -1)), h * y, 0), .085)
        for k in (-1, 0, 1): c.lotus(T @ at(w / 2 + k * w * .27, h * .12, 0), h * .17 * (1.15 if not k else 1), 0)
    elif kind == 'barque':
        s = w * .272
        water(c, T, .16, w - .16, h * .07, 3, .13)
        barque(c, T @ at(w / 2, h * .235, 0), s)
        for k in (-1, 1): star(c, T @ at(w / 2 + k * w * .36, h * .86, 0), .14)
        star(c, T @ at(w * .3, h * .93, 0), .09); star(c, T @ at(w * .7, h * .93, 0), .09)
    elif kind == 'gifts':
        half = h * .5
        for r, look in ((0, 1), (1, -1)):
            B = T @ at(0, .14 + r * (half - .05), 0)
            c.slab(B, .12, w - .12, 0, .07, 0, .05, 'gold')
            n = max(2, int(w / (half * .56)))
            for i in range(n): bearer(c, B @ at(w * (i + .5) / n - look * half * .05, .07, 0), half * .88, i + r, look)
    elif kind == 'reeds': reeds(c, T, w, h)
    elif kind == 'worm': worm(c, T, w, h)
