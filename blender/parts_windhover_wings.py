"""The wings, the tail and the fin of the Windhover. All of them are made of feathers of metal, laid like a kestrel's: slate
in front, chestnut coverts, dark flight feathers, and cream below with bars. The left wing is the right one mirrored.
The solid shapes are in src/core/catalog/windhover.ts and follow the same tables.
"""
from parts_windhover_dress import bracket, coverts, crest, CREAM, fin_coverts, mast_collar, RUSSET, SLATE
from parts_windhover_shapes import *

UP, ACROSS = Vector((0, 1, 0)), Vector((1, 0, 0))


def hand(m, d, name):
    """The drawing of the right wing, or its mirror image."""
    s = d['p']['hand']
    return Moved(m, place(name, s), s < 0), s


def on_wing(x0, x1, c0, c1, up, out, over=0):
    """The spine of a feather that lies on a wing's skin: from (x0, c0) to (x1, c1), `out` from the skin, and `over` higher at its end."""
    def spine(u):
        x, c = mix(x0, x1, u), mix(c0, c1, u)
        p = wing(x, c, up)
        across = (wing(x + .05, c, up) - wing(x - .05, c, up)).normalized()
        along = wing(x + (x1 - x0) * .02, c + .02, up) - wing(x - (x1 - x0) * .02, c - .02, up)
        n = across.cross(along).normalized()
        n = n if n.y * up > 0 else -n
        along.normalize()
        # Square to the way it lies, so that a feather that leans outwards keeps its breadth.
        a = along.cross(n).normalized()
        a = a if a.x > 0 else -a
        return p + n * (out + over * u), a, n
    return spine


def wing_core(R, x0, x1, D, back=.97):
    """The dark body of a wing between its plates."""
    n = 5 if D else 2
    cs = (0, .03, .1, .25, .45, .7, back) if D else (0, .1, .4, back)
    rows = []
    for i in range(n + 1):
        x = mix(x0, x1, i / n)
        top = [wing(x, c, 1) - UP * (.01 if c else 0) for c in cs]
        low = [wing(x, c, -1) + UP * .01 for c in reversed(cs[1:])]
        rows.append([p + Vector((0, 0, .012 if j == 0 else 0)) for j, p in enumerate(top + low)])
    skin(R, rows, 'dark')


SKIN = lambda up: (lambda t, v: wing(t, v, up))


def wing_skin(R, xs, D, front=.42, under=.6):
    """The plates of the front of a wing, above and below, and the brass of its leading edge."""
    pairs = list(zip(xs, xs[1:])) if D else [(xs[0], xs[-1])]
    for a, b in pairs:
        n = 3 if D else 2
        plate(R, SKIN(1), (a, b), (.055, .2), n, 3 if D else 1, 'plastic', .012, ref=UPWARD)
        plate(R, SKIN(1), (a, b), (.2, front), n, 2 if D else 1, 'plastic', .012, ref=UPWARD)
        plate(R, SKIN(-1), (a, b), (.05, .24), n, 3 if D else 1, 'panel', .012, ref=DOWNWARD)
        plate(R, SKIN(-1), (a, b), (.24, under), n, 3 if D else 1, 'panel', .012, ref=DOWNWARD)
    a, b = xs[0], xs[-1]
    n = 8 if D else 2
    for up, ref, to in ((1, UPWARD, .055), (-1, DOWNWARD, .05)):
        plate(R, lambda t, v: wing(t, v * v * to, up), (a, b), (0, 1), n, 4 if D else 2, 'gold', .02, .0, .0, 0, ref=lambda p: ref(p) + Vector((0, 0, -.6)))
    # A round nose over the seam between them.
    tuber(R, [wing(mix(a, b, i / n), 0, 1) + Vector((0, 0, .006)) for i in range(n + 1)], [.012 + .085 * rib(mix(a, b, i / n))[3] for i in range(n + 1)], 'gold', 8 if D else 4)
    if D:
        for up, ref, cs in ((1, UPWARD, (.085, .185, .215, .39)), (-1, DOWNWARD, (.08, .225, .255))):
            spots = [(x + e, c) for x in xs[1:-1] for e in (-.12, .12) for c in (.12, .16, .26, .33)]
            k = round((b - a) * 1.5)
            spots += [(mix(a, b, (i + .5) / k), c) for i in range(k) for c in cs]
            rivets(R, places(SKIN(up), spots, ref), .0135, .008, 'gold', 4)


FLIGHT = [(0, .66, 'plastic'), (.66, .9, 'dark'), (.9, 1, 'panel')]
BELOW = [(0, .2, 'panel'), (.2, .27, 'russet'), (.27, .44, 'panel'), (.44, .52, 'russet'), (.52, .7, 'panel'), (.7, 1, 'dark')]
COVERT = [(0, .55, 'russet'), (.55, .7, 'dark'), (.7, 1, 'russet')]


def plumage(R, xs, lean, D, rows=((.36, .66), (.53, .83)), reach=1.1):
    """Rows of feathers over the back of a wing. `xs` are the places between them and `lean(x)` how far each leans out."""
    n = len(xs) - 1
    for i in range(n):
        x, w = (xs[i] + xs[i + 1]) / 2, (xs[i + 1] - xs[i]) * STUD / 2
        k = lean(x)
        out = 1 if i % 2 else 0
        # From the last row forwards, each lies over the one behind it.
        feather(R, on_wing(x - k * .2, x + k, .6, reach, 1, .006), lambda u: w * 1.1, FLIGHT, FLIGHT, D, .012, .012, .008)
        feather(R, on_wing(x - k * .2, x + k, .57, reach - .02, -1, .006), lambda u: w * 1.1, BELOW, BELOW, D, .012, .008, .006, quill='russet')
    for j, (a, b) in enumerate(reversed(rows)):
        m_ = n if j else n + 1  # every other row is half a feather over
        for i in range(m_):
            lo, hi = xs[0], xs[-1]
            step = (hi - lo) / n
            x = lo + step * (i + .5 - (0 if j else .5))
            w = step * STUD * .56
            if m_ > n and i in (0, m_ - 1):
                x += step * (.25 if i == 0 else -.25)
                w *= .5
            k = lean(x) * .5
            feather(R, on_wing(x - k * .2, x + k, a, b, 1, .022 + .008 * j, .012), lambda u: w * 1.06, COVERT if j == 0 else [(0, 1, 'russet')], COVERT, D, .014, .014, .008,
                    quill='gold', rows=6 if D else 2)


def seats(R, d, name, s, D):
    """A boss under each group of studs and sockets that lies on a wing."""
    px, py, pz = PLACES[name]
    groups = {}
    for c in d['connectors']:
        if abs(c['dir'][1]) < .5:
            continue
        x, y, z = c['pos'][0] * s / STUD + px, c['pos'][1], c['pos'][2] / STUD + pz
        groups.setdefault((round(y, 3), c['dir'][1] > 0), []).append((x, z))
    for (y, up), spots in groups.items():
        # Neighbors share a boss.
        left = set(spots)
        while left:
            todo, one = [left.pop()], []
            while todo:
                q = todo.pop()
                one.append(q)
                near = {r for r in left if abs(r[0] - q[0]) + abs(r[1] - q[1]) < 1.1 and (not up or r[0] == q[0])}
                left -= near
                todo += near
            x0, x1 = min(q[0] for q in one) - .5, max(q[0] for q in one) + .5
            z0, z1 = min(q[1] for q in one) - .5, max(q[1] for q in one) + .5
            yy = y + py * PLATE
            x, z, w, l = (x0 + x1) / 2 * STUD, (z0 + z1) / 2 * STUD, (x1 - x0) * STUD - .006, (z1 - z0) * STUD - .006
            if up:
                boss(R, x, yy, z, w, l, D)
            else:
                bracket(R, x, yy, z, w / 2, l / 2, D)


def rib_band(R, x, D, wide=.12, mat='gold', out=.022):
    """A brass hoop around a wing."""
    for up, ref in ((1, UPWARD), (-1, DOWNWARD)):
        plate(R, SKIN(up), (x - wide, x + wide), (0, .97), 1, 10 if D else 3, mat, out, .03, .005, 0, ref=ref)


def windhover_wing(m, d, D):
    """The inner wing: it rises steeply from the hull to the engine, as a gull's does."""
    R, s = hand(m, d, 'wing')
    x0, x1 = 2.03, 7.99
    wing_core(R, x0, x1, D)
    wing_skin(R, (x0, 4.05, 6.05, x1), D)
    plumage(R, [mix(2.25, 7.85, i / 7) for i in range(8)], lambda x: 0, D)
    # The root: a fillet of plate that runs into the hull.
    rib_band(R, 2.2, D, .17, 'gold', .03)
    rib_band(R, 7.85, D, .12)
    seats(R, d, 'wing', s, D)
    side_studs(m, d, D)


def windhover_outer(m, d, D):
    """The outer wing, swept back, with a light at the wrist: green on the right and red on the left."""
    R, s = hand(m, d, 'outer')
    x0, x1 = 11.01, 16.97
    wing_core(R, x0, x1, D)
    wing_skin(R, (x0, 13.05, 15.05, x1), D)
    plumage(R, [mix(11.15, 16.3, i / 7) for i in range(8)], lambda x: .1 + .5 * smooth((x - 11) / 6), D)
    rib_band(R, 11.15, D, .12)
    rib_band(R, 16.85, D, .1)
    T = places(SKIN(1), [(16.0, .03)], lambda p: Vector((0, .3, -1)), .01)[0]
    n = 14 if D else 7
    R.lathe([(.055, -.02), (.055, .015), (.042, .024)], n, 'gold', T)
    R.lathe([(.042, .01), (.036, .045), (.018, .062), (0, .066)], n, 'go' if s > 0 else 'brake', T)
    seats(R, d, 'outer', s, D)
    side_studs(m, d, D)


# ---- the tip
#        where it starts (x, z), the angle out from straight aft, its length and half its breadth, in studs
PRIMARY = [((17.25, 4.25), 12, 3.3, .47), ((17.4, 3.7), 25, 3.9, .47), ((17.45, 3.15), 38, 4.3, .46), ((17.45, 2.6), 51, 4.6, .44),
           ((17.4, 2.1), 63, 4.7, .41), ((17.3, 1.6), 74, 4.55, .37)]


def windhover_tip(m, d, D):
    """Six feathers that fan out from the end of a wing, with air between them."""
    R, s = hand(m, d, 'tip')
    n = len(PRIMARY)
    for i, ((x, z), a, long, w) in enumerate(PRIMARY):
        a = math.radians(a)
        y = 1.27 + .012 * i
        rise = .05 + .035 * i

        def spine(u, a=a, x=x, z=z, long=long, y=y, rise=rise):
            # It bends a little further back as it goes, and its end curls up.
            q = a - .16 * u * u
            p = Vector((x * STUD + math.sin(q) * long * u * STUD, y + rise * u * u + .02 * u, z * STUD + math.cos(q) * long * u * STUD))
            fly = Vector((math.sin(q), 2 * rise * u / (long * STUD), math.cos(q))).normalized()
            across = Vector((math.cos(q), 0, -math.sin(q)))
            up = fly.cross(across).normalized()
            return p, across, up if up.y > 0 else -up
        wide = lambda u, w=w: w * STUD * (.62 + .38 * smooth(u / .4)) * (1 - .12 * u)
        feather(R, spine, wide, [(0, .34, 'russet'), (.34, .385, 'gold'), (.385, .9, 'dark'), (.9, 1, 'panel')],
                [(0, .18, 'panel'), (.18, .26, 'russet'), (.26, .4, 'panel'), (.4, .48, 'russet'), (.48, .6, 'panel'), (.6, 1, 'dark')], D, .02, .022, .012, sharp=.42)
    # The palm that they are held in: two plates, and a brass knuckle on each quill.
    outline = [(17.03, 1.0), (17.5, 1.0), (18.3, 1.75), (18.75, 2.6), (18.6, 3.5), (18.1, 4.35), (17.4, 4.6), (17.03, 4.55)]
    for y0, y1, mat, k in ((1.31, 1.345, 'plastic', 1), (1.235, 1.262, 'panel', 1), (1.345, 1.36, 'russet', .72)):
        c = (17.03, 2.9)
        pts = [((c[0] + (x - c[0]) * k) * STUD, (c[1] + (z - c[1]) * k) * STUD) for x, z in outline]
        R.prism([(z, -x) for x, z in pts], y0, y1, mat, .012 if D else 0, seg=1, matrix=rot('Z', 90))
    R.box(17.02 * STUD, 17.3 * STUD, 1.18, 1.37, 1.05 * STUD, 4.45 * STUD, 'gold', .014 if D else 0, seg=1)
    if D:
        heads = []
        for (x, z), a, long, w in PRIMARY:
            a = math.radians(a)
            heads.append(at((x + math.sin(a) * .95) * STUD, 1.345, (z + math.cos(a) * .6) * STUD))
        rivets(R, heads, .024, .014, 'gold', 8)
    side_studs(m, d, D)


# ---- the tail
def windhover_tail(m, d, D):
    """A fan of nine feathers: slate, with the dark band and the cream ends that a kestrel's tail has."""
    T = Moved(m, place('tail'))
    n = 9
    base = 8 * PLATE
    order = sorted(range(n), key=lambda i: -abs(i - (n - 1) / 2))
    for i in order:
        k = i - (n - 1) / 2
        a = math.radians(k * 12.2)
        far = abs(k) / 4
        long = 2.22 - .2 * far ** 2
        y = base + .19 - .017 * abs(k)

        def spine(u, a=a, long=long, y=y, far=far):
            r = long * u
            p = Vector((math.sin(a) * (r + .08), y - .02 * u + (.02 + .09 * far) * u * u, 13.1 * STUD + math.cos(a) * r + .1))
            fly = Vector((math.sin(a), (.04 + .18 * far) * u / long, math.cos(a))).normalized()
            across = Vector((math.cos(a), 0, -math.sin(a)))
            up = fly.cross(across).normalized()
            return p, across, up if up.y > 0 else -up
        wide = lambda u: (.06 + .175 * smooth(u / .75)) if u < .75 else .235
        feather(T, spine, wide, [(0, .3, 'russet'), (.3, .325, 'gold'), (.325, .74, 'plastic'), (.74, .9, 'dark'), (.9, 1, 'panel')],
                [(0, .4, 'panel'), (.4, .46, 'russet'), (.46, .58, 'panel'), (.58, .64, 'russet'), (.64, .74, 'panel'), (.74, .9, 'dark'), (.9, 1, 'panel')],
                D, .02, .02, .008 if k >= 0 else -.008, sharp=.3)
    # The foot that stands on the stern and carries the fin, under coverts that run from the hull's back into the fan.
    T.box(-.28, .28, base, base + .1, 10 * STUD + G, 13.9 * STUD, 'plastic', .014 if D else 0, seg=1, hollow=.03 if D else 0)
    T.box(-.27, .27, base + .1, base + .28, 10 * STUD + G, 13.85 * STUD, 'plastic', .01 if D else 0, seg=1)
    coverts(T, 10.0, 15.1, [(14.05, SLATE), (13.0, RUSSET), (11.95, SLATE), (10.9, RUSSET), (9.9, SLATE)], D)
    for up, bands, r0, far in ((1, [(0, .55, 'plastic'), (.55, .62, 'gold'), (.62, .86, 'dark'), (.86, 1, 'panel')], .12, .86), (-1, CREAM, .12, .8)):
        for i in range(10) if D else ():
            k = i - 4.5
            a = math.radians(k * 11.6)

            def spine(u, a=a, k=k):
                r = r0 + far * u
                y = base + .19 - .017 * abs(k) + up * (.05 - .012 * u) + .012 * u * u
                return Vector((math.sin(a) * r, y, 13.1 * STUD + math.cos(a) * r + .1)), Vector((math.cos(a), 0, -math.sin(a))) * up, Vector((0, up, 0))
            feather(T, spine, lambda u: .035 + .085 * smooth(u / .8), bands, bands[-1:], D, .012, .014, .004, rows=5, sharp=.4, fine=True)
    studs(m, d, 10 if D else 5)


def upright(z, y, a, long, curl, x=0):
    """The spine of a feather that stands on edge, leaning aft by the angle `a` and curling further as it goes."""
    def spine(u):
        q = math.radians(a + curl * u)
        # Along the arc of its curl.
        p = Vector((x, y, z))
        for i in range(6):
            r = math.radians(a + curl * u * (i + .5) / 6)
            p = p + Vector((0, math.cos(r), math.sin(r))) * (long * u / 6)
        return p, Vector((0, -math.sin(q), math.cos(q))), Vector((1, 0, 0))
    return spine


def pennant(m, face, D, mats=('flag', 'flag-spring', 'flag-panel'), nu=18):
    """A long swallow-tailed streamer with a brass edge and a cream stripe."""
    a, b, c = mats
    nu = nu if D else 7
    cloth(m, face, nu, 4 if D else 2, 0, 1, 0, 1, a)
    for lo, hi in ((0, .1), (.9, 1)):
        cloth(m, face, nu, 1, 0, 1, lo, hi, b, lift=.004)
    cloth(m, face, nu, 1, .08, .97, .42, .58, c, lift=.003)


def windhover_fin(m, d, D):
    """A mast that leans aft, five upright feathers that fan out behind it, the tallest first, and a streamer from its head."""
    l = d['d'] * STUD / 2 - G
    m.box(-.27, .27, 0, .07, -l, l - 2 * STUD, 'plastic', .014 if D else 0, seg=1, hollow=.03 if D else 0)
    fin_coverts(m, D)
    plumes = [(-.56, 25, 1.3, 14, .2), (-.49, 38, 1.24, 13, .19), (-.4, 50, 1.12, 11, .165), (-.29, 61, .98, 8, .135), (-.17, 71, .82, 5, .105)]
    for i, (z, a, long, curl, wide) in enumerate(plumes):
        # Side by side like held cards, so that none cuts through the next.
        x = .034 * (i - 2)
        bands = [(0, .4, 'russet'), (.4, .435, 'gold'), (.435, .76, 'plastic'), (.76, .92, 'dark'), (.92, 1, 'panel')] if i % 2 == 0 else \
            [(0, .3, 'russet'), (.3, .335, 'gold'), (.335, .74, 'plastic'), (.74, .92, 'dark'), (.92, 1, 'panel')]
        feather(m, upright(z, .14, a, long, curl, x), lambda u: wide * (.55 + .45 * smooth(u / .5)), bands, bands, D, .026, .012, 0, sharp=.4)
        if D:
            tuber(m, [upright(z, .14, a, long, curl, x - .025)(.02 + .86 * j / 6)[0] for j in range(7)], [.0125 * (1 - .75 * j / 6) + .003 for j in range(7)], 'gold', 5)
    # The mast in front of the first feather, with a lamp at its head.
    top = d['h'] * PLATE
    foot, head = Vector((0, .16, -.74)), Vector((0, top - .1, .02))
    tuber(m, [foot, foot.lerp(head, .5), head], [.024, .02, .016], 'gold', 8 if D else 5)
    mast_collar(m, foot, head, D)
    n = 12 if D else 6
    m.lathe([(.02, -.04), (.05, -.02), (.05, .0), (.0, .0)], n, 'gold', Matrix.Translation(head))
    m.lathe([(.04, .0), (.045, .035), (.03, .065), (0, .07)], n, 'glow', Matrix.Translation(head))
    m.lathe([(.034, .062), (.02, .085), (0, .1)], n, 'gold', Matrix.Translation(head))

    def fly(u, v):
        u = max(0, u)
        far = 1.0 * (1 - .22 * (1 - abs(2 * v - 1)) * u)
        tall = .27 - .06 * u
        return ((.15 + .85 * u) * (.07 * math.sin(u * 8 - v) + .02 * math.sin(u * 17 + v * 2)), head.y - .16 + (v - .5) * tall - .1 * u ** 1.4 + .02 * math.sin(u * 7 + 1), head.z - .02 + far * u)
    pennant(m, fly, D, ('flag-russet', 'flag-spring', 'flag-panel'))


def windhover_crest(m, d, D):
    """A padded rest behind the pilot's head, that runs back into a crest of plumes on a brass spine."""
    l = d['d'] * STUD / 2 - G
    m.box(-.28, .28, 0, .08, -l + .06, l - 2 * STUD - .02, 'plastic', .014 if D else 0, seg=1, hollow=.03 if D else 0)
    crest(m, D)
