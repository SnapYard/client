"""Hair. A piece ending in `~low` is the part that shows below a hat, so it stays within 2 cm of the head above the ears.
One ending in `~under` is worn under a hat only, in place of what stands higher without one."""
from hair_shapes import *

# Where hair ends, going around the head: the forehead, the temple, a sideburn, over the ear and down to the nape.
SHORT = [
    (0, 1.468), (38, 1.472), (50, 1.45), (58, 1.42), (62, 1.325), (72, 1.315), (76, 1.375), (90, 1.386), (108, 1.376), (114, 1.3),
    (124, 1.235), (150, 1.216), (180, 1.212),
]
UNDER = 1.488  # how high the part below a hat goes


def scalp(m, rows=SHORT, deep=.013, high=UNDER, a=50, seg=72):
    """The sides and the back, close to the head."""
    wave = lambda deg, p: (deep(deg, p) if callable(deep) else deep) + .0022 * math.sin(math.radians(deg) * 34)
    shell(m, table(rows), wave, high, seg, 7, .014, a, 360 - a)


def crown(m, deep=.02, low=1.462, rise=.012, seg=60):
    """The top of the head, from the hairline up."""
    shell(m, low, lambda deg, p: deep + rise * max(0, min(1, (p.y - 1.46) / .07)), None, seg, 7, .02)


# ---------------------------------------------------------------- curls

def curl(m, x, y, z, size, i, rise=.6):
    coil(m, on(x, y, z, .012), size, size * .5, 1.1, 1 if i % 2 else -1, i * 2.4, rise, steps=13)


@item('hair/curls', 'head', fit='own')
@lean
def _(m, _b):
    crown(m, .026, 1.478, .022)
    rnd = random.Random(4)
    # A curl wherever no other is near, from the middle of the crown out to the hairline.
    for ring, (n, r, y, size) in enumerate(((1, 0, 1.6, .06), (5, .07, 1.6, .056), (9, .128, 1.57, .055), (13, .19, 1.545, .054), (17, .25, 1.488, .05))):
        for i in range(n):
            a = (i + ring * .5) * 360 / n
            p = polar(r, y - (.022 if ring == 4 and 60 < a < 300 else 0), a)
            curl(m, p.x, p.y, p.z, size * (.94 + rnd.random() * .14), i + ring, 1.1)


@item('hair/curls~low', 'head', fit='own')
@lean
def _(m, _b):
    scalp(m, deep=.014)
    for row, (y, size, edge) in enumerate(((1.43, .043, 62), (1.358, .042, 119), (1.288, .04, 126), (1.232, .032, 134))):
        n = round((360 - 2 * edge) / 17)
        for i in range(n + 1):
            p = beside(edge + (360 - 2 * edge) * i / n, y)
            curl(m, p.x, p.y, p.z, size, i + row, .25)
    for s in (-1, 1): curl(m, *beside(s * 66, 1.366), .034, s, .3)


def trimmed(m, rows=SHORT, deep=.011, back=0):
    """Short locks over the scalp, combed down and `back` by so many degrees, that end at the hairline."""
    for a in (61, 69, 82, 97, 113, 124, 137, 150, 163, 175, 187, 199, 211, 224, 236, 247, 263, 278, 291, 299):
        s = 1 if a < 180 else -1
        low = table(rows)(a) - .006
        lock(
            m, [beside(a - s * back, UNDER, .006), beside(a - s * back / 3, (UNDER + low) / 2 + .02, deep), beside(a, low, .008)],
            [.03, .034, .007], .3, 3, flip=a > 180,
        )


# ---------------------------------------------------------------- short

@item('hair/short', 'head', fit='own')
@lean
def _(m, _b):
    crown(m, .018, 1.462)
    part = .088
    # The long side is combed over from the part, highest over the forehead.
    for i in range(8):
        k = i / 7
        z = -.165 + .3 * k
        comb(
            m, (part - .012, 1.53, z), (-.225, 1.43 - .02 * k, -.125 + .27 * k),
            (.018, .062 - .02 * k, .058 - .02 * k, .044 - .01 * k, .01), (.018, .036, .042, .036, .004), (-.01, 0, -.035 * (1 - k)),
        )
    for i in range(6):
        k = i / 5
        z = -.155 + .29 * k
        comb(
            m, (part + .012, 1.53, z), (.232, 1.415, -.12 + .26 * k), (.018, .046, .038, .01), (.016, .036, .036, .004),
            (0, 0, -.015 * (1 - k)), flip=True,
        )
    # The front lock lifts off the hairline and falls to the temple.
    comb(m, (.075, 1.5, -.18), (-.2, 1.415, -.155), (.022, .05, .052, .036, .012), (.014, .036, .04, .028, .003), (0, .045, -.02))
    for i in range(7):
        k = i / 6 * 2 - 1
        comb(m, (.03 + .07 * k, 1.53, .125), (.17 * k, 1.36 + .03 * abs(k), .2), (.03, .036, .03, .008), (.024, .036, .032, .003))


@item('hair/short~low', 'head', fit='own')
@lean
def _(m, _b):
    scalp(m, deep=.009)
    trimmed(m)


# ---------------------------------------------------------------- swept

@item('hair/swept', 'head', fit='own')
@lean
def _(m, _b):
    high = lambda a, p: .028 + .05 * max(0, min(1, (p.y - 1.47) / .06)) * (.62 + .38 * math.cos(math.radians(a)))
    shell(m, 1.46, high, None, 60, 9, .02)
    # One high wave, rolled back from the forehead to the nape.
    for i in range(9):
        k = i / 8 * 2 - 1
        top = .055 - .085 * k * k + .012 * k
        lock(
            m,
            [
                on(.17 * k, 1.474, -.19, .014), (.204 * k, 1.545 + top * .3, -.236 + .04 * k * k), (.222 * k, 1.598 + top, -.2 + .04 * k * k),
                (.23 * k + .006, 1.6 + top, -.09), (.222 * k + .006, 1.582 + top * .8, .06), (.185 * k, 1.535 + top * .2, .178),
                on(.15 * k, 1.45, .2, .022), on(.09 * k, 1.35, .2, .012),
            ],
            [.016, .034, .038, .038, .037, .034, .028, .003], .62, 4, flip=k > 0,
        )
    # The sides are combed flat, back over the ears.
    for s in (-1, 1):
        for i in range(5):
            lock(
                m,
                [
                    beside(s * (50 + i), 1.503 - .02 * i, .01), beside(s * 68, 1.5 - .022 * i, .022), beside(s * 98, 1.488 - .026 * i, .022),
                    beside(s * 128, 1.45 - .035 * i, .02), beside(s * (158 - 3 * i), 1.39 - .035 * i, .01),
                ],
                [.012, .024, .027, .026, .003], .5, 4, flip=s < 0,
            )


@item('hair/swept~low', 'head', fit='own')
@lean
def _(m, _b):
    scalp(m, deep=.009)
    trimmed(m, back=16)


# ---------------------------------------------------------------- spiky

def spike(m, x, y, z, to, size):
    """A thick lock that stands up off the head and bends over at its point."""
    p, to = on(x, y, z, .004), Vector(to)
    q = p + to
    lock(m, [p - to * .12, p + to * .3 + outward(p) * .014, p + to * .68 + outward(p) * .012, q], [size, size * .96, size * .56, .002], .78, 4, -1)


@item('hair/spiky', 'head', fit='own')
@lean
def _(m, _b):
    crown(m, .024, 1.46, .02)
    for s in (-1, 1):
        for x, y, z, to, size in (
            (.055, 1.49, -.19, (.035, .115, -.055), .052), (.145, 1.485, -.175, (.085, .095, -.035), .05), (.21, 1.47, -.1, (.105, .075, .005), .05),
            (.215, 1.462, .005, (.105, .065, .045), .052), (.205, 1.455, .11, (.09, .05, .085), .052), (.075, 1.56, -.115, (.05, .16, -.01), .058),
            (.165, 1.545, -.045, (.095, .12, .02), .056), (.065, 1.56, .0, (.045, .17, .055), .06), (.16, 1.535, .065, (.085, .105, .08), .056),
            (.065, 1.535, .12, (.03, .125, .11), .058), (.155, 1.49, .185, (.065, .055, .1), .054), (.05, 1.465, .2, (.02, .045, .125), .054),
        ):
            # A little different on either side, as hair is.
            spike(m, s * x + .008, y, z, (s * to[0] + .02, to[1] * (1.06 if s > 0 else .94), to[2]), size)


@item('hair/spiky~low', 'head', fit='own')
@lean
def _(m, _b):
    scalp(m, deep=.012)
    for a in (62, 70, 81, 93, 105):
        for s in (-1, 1):
            low = table(SHORT)(a) - .008
            lock(m, [beside(s * a, 1.47, .004), beside(s * (a + 1), low * .5 + .72, .017), beside(s * (a + 3), low, .012)], [.026, .034, .002], .45, 3, flip=s < 0)
    # Ragged at the back: no two locks have the same length or fall the same way.
    rnd = random.Random(11)
    for y, n, edge, long in ((1.29, 8, 122, .085), (1.345, 7, 127, .105), (1.405, 6, 122, .11)):
        for i in range(n + 1):
            a = edge + (360 - 2 * edge) * i / n + rnd.uniform(-4, 4) * (0 < i < n)
            top, turn = y + rnd.uniform(-.016, .016), rnd.uniform(-9, 9)
            low = max(1.185, top - long * rnd.uniform(.75, 1.3))
            lock(
                m, [beside(a, top + .055, .002), beside(a, top + .01, .013), beside(a + turn * .4, (top + low) / 2, .017), beside(a + turn, low, .014)],
                [.018, .03, .027, .002], .5, 3, flip=turn > 0,
            )


# ---------------------------------------------------------------- mohawk

@item('hair/mohawk', 'head', fit='own')
@lean
def _(m, _b):
    ridge = [(-.205, 1.465), (-.19, 1.52), (-.1, 1.56), (0, 1.56), (.1, 1.56), (.19, 1.51), (.21, 1.42), (.2, 1.33), (.19, 1.26)]
    lock(m, [on(0, y, z, .004) for z, y in ridge], [.024, .056, .062, .062, .062, .058, .052, .042, .01], .5, 4)
    n = 12
    for i in range(n):
        k = i / (n - 1)
        f = k * (len(ridge) - 1.6) + .3
        j = int(f)
        z, y = (ridge[j][c] + (ridge[j + 1][c] - ridge[j][c]) * (f - j) for c in (0, 1))
        p = on(0, y, z, .0)
        tall = .075 + .125 * math.sin(min(1, k * 1.25 + .12) * math.pi) ** .8
        up = (outward(p) + Vector((0, .25, .5))).normalized()
        q = p + up * tall + Vector((0, 0, .03))
        s = 1 if i % 2 else -1
        # Flat blades side by side, each turned to the side so that they make one comb.
        lock(
            m, [p - up * .02, p + up * tall * .4, p + up * tall * .74 + Vector((0, 0, .008)), q], [.052, .054, .038, .002], .85, 4, -1,
            face=(s, 0, 0),
        )


# ---------------------------------------------------------------- long

LONG = [(0, 1.468), (38, 1.472), (52, 1.44), (60, 1.36), (70, 1.25), (180, 1.19)]


@item('hair/long', 'head', fit='own')
@lean
def _(m, _b):
    crown(m, .034, 1.462)
    for s in (-1, 1):
        for i in range(6):
            k = i / 5
            z = -.17 + .33 * k
            comb(
                m, (s * .006, 1.53, z), (s * .235, 1.39 - .02 * k, -.1 + .25 * k), (.02, .05, .056, .05, .022), (.016, .038, .044, .042, .01),
                (0, 0, -.03 * (1 - k)), flip=s > 0,
            )
        # Two locks part over the forehead like a curtain.
        comb(m, (s * .008, 1.5, -.19), (s * .225, 1.31, -.13), (.02, .044, .05, .038, .014), (.012, .034, .038, .032, .004), (s * .02, .05, -.02), flip=s > 0)


def over_ears(deg, p):
    """A layer as thick as the ears where they are, so that none of an ear comes through."""
    off = max(abs(abs((deg + 180) % 360 - 180) - 90) / 17, abs(p.y - 1.312) / .062)
    return .012 + .02 * min(1, max(0, 2.6 - 1.6 * off))


@item('hair/long~low', 'head', fit='own')
@lean
def _(m, _b):
    with pressed(m):
        scalp(m, LONG, over_ears, a=54)
        for i in range(17):
            a = 58 + i * 15.25
            e = min(1, abs(a - 180) / 122)  # 0 behind, 1 beside the face
            back = 1 - e
            s = 1 if a < 180 else -1
            # Beside the arms it ends on the shoulders, and it falls long in front of them and behind.
            over = max(0, 1 - abs(abs(180 - a) - 90) / 30)
            tip = (.95 + .1 * e + .02 * (i % 3)) * (1 - min(1, over * 1.7)) + 1.1 * min(1, over * 1.7)
            out = .222 - .014 * back
            fall = 1.2 - tip
            lock(
                m,
                [
                    beside(a, 1.47, .006), beside(a, 1.4, .015), beside(a, 1.29, .014 + .007 * (i % 2)), polar(out + .004, 1.2, a + s * 2 * e),
                    polar(out - .004 * back + .006 * (i % 2), 1.2 - fall * .5, a), polar(out - .01 - .02 * e, tip, a - s * 7 * e * (1 - min(1, over * 1.7))),
                ],
                [.014, .034, .042, .044, .036, .003], .42, 4, flip=a > 180,
            )


# ---------------------------------------------------------------- bob

@item('hair/bob', 'head', fit='own')
@lean
def _(m, _b):
    crown(m, .038, 1.455, .008, 72)
    for i in range(9):
        k = i / 8 * 2 - 1
        x = .19 * k
        comb(
            m, (x * .55, 1.55, -.1), (x * 1.05, 1.418 - .012 * k * k, -.21), (.028, .046, .046, .034, .014), (.02, .032, .034, .032, .016),
            flip=k > 0, clear=.008,
        )
    # From the parting down to the jaw in one piece, rounded out on the way and turned in at the ends.
    for i in range(18):
        # Closer together at the corners of the head, where they have farther to go around.
        k = i / 17 * 2 - 1
        a = 180 + 119 * k + 7 * math.sin(k * math.tau)
        s = 1 if a < 180 else -1
        e = abs(a - 180) / 119
        lock(
            m,
            [
                on(s * .014, 1.55, .09 - .15 * e, .03), on(s * (.05 + .1 * e), 1.55, .14 - .2 * e, .042), beside(a, 1.475, .046), beside(a, 1.38, .046),
                beside(a, 1.28, .055), beside(a, 1.21, .056), beside(a - s * 2, 1.158, .034), beside(a - s * 4 * e, 1.146, .01),
            ],
            [.014, .03, .044, .046, .046, .046, .036, .014], .5, 3, flip=a > 180,
        )


@item('hair/bob~low', 'head', fit='own')
@lean
def _(m, _b):
    with pressed(m):
        edge = [(0, 1.4), (50, 1.4), (56, 1.22), (66, 1.172), (180, 1.165)]
        # Thicker beside the face, where a beard goes under it.
        deep = lambda deg, p: over_ears(deg, p) + .018 * min(1, max(0, (88 - abs((deg + 180) % 360 - 180)) / 12)) * min(1, max(0, (1.36 - p.y) / .04))
        scalp(m, edge, deep, a=52)
        for i in range(15):
            a = 60 + i * 240 / 14
            s = 1 if a < 180 else -1
            e = abs(a - 180) / 120
            up = .018 * max(0, e - .7) / .3  # over a beard, beside the face
            # Rounded out beside the jaw, with the ends turned in under it.
            lock(
                m,
                [
                    beside(a, 1.475, .006), beside(a, 1.4, .016), beside(a, 1.31, .019 + up), beside(a, 1.23, .022 + up),
                    beside(a - s * 2, 1.175, .018 + up), beside(a - s * 4 * e, 1.15, .006),
                ],
                [.018, .036, .044, .045, .036, .012], .42, 4, flip=a > 180,
            )


# ---------------------------------------------------------------- ponytail and top knot

TIED = [(0, 1.474), (40, 1.478), (52, 1.455), (62, 1.42), (74, 1.392), (90, 1.39), (108, 1.38), (116, 1.32), (128, 1.262), (180, 1.245)]


@item('hair/ponytail', 'head', fit='own')
@lean
def _(m, _b):
    crown(m, .014, 1.468, .008)
    for i in range(9):
        k = i / 8 * 2 - 1
        comb(
            m, (.175 * k, 1.485, -.19), (.03 * k, 1.5, .2), (.006, .03, .036, .034, .026), (.016, .03, .034, .03, .012), (.045 * k, .11, 0),
            flip=k > 0,
        )
    # A fringe swept to one side.
    comb(m, (.13, 1.51, -.18), (-.215, 1.36, -.135), (.022, .03, .028, .02, .008), (.014, .034, .038, .026, .002), (0, .035, 0))
    comb(m, (.12, 1.53, -.16), (-.225, 1.405, -.105), (.026, .038, .036, .026, .01), (.014, .034, .036, .028, .003), (0, .04, 0))
    tail(m, 1.45, [(0, 1.455, .215), (0, 1.5, .285), (0, 1.445, .36), (0, 1.3, .39), (.012, 1.14, .36), (0, 1.0, .375)])


def tail(m, tie, spine):
    """Combed back from all around to a tie, at a height, and hanging from there along a spine."""
    for s in (-1, 1):
        for i, (a, y) in enumerate(((58, 1.45), (74, 1.415), (100, 1.4), (120, 1.33), (140, 1.27), (163, 1.255))):
            p = beside(s * a, y, .004)
            comb(m, p, (s * .02, tie, .22), (.004, .016, .02, .024), (.014, .026, .028, .016), (s * .06 * (a < 110), 0, 0), flip=s > 0)
    for j in range(6):
        a = j / 6 * math.tau
        fat = (.012, .03, .044, .044, .03, 0)
        side = Vector((math.cos(a), 0, math.sin(a)))
        lock(
            m, [Vector(p) + (side + Vector((0, math.sin(a) * .8 if i < 3 else 0, 0))) * f for i, (p, f) in enumerate(zip(spine, fat))],
            [.016, .034, .044, .042, .03, .002], .62, 4, -9, face=side,
        )
    m.torus(.036, .015, 18, 8, 'trim', at(0, tie + .024, .243) @ rot('X', 58))


@item('hair/ponytail~low', 'head', fit='own')
@lean
def _(m, _b):
    scalp(m, TIED, .009, a=52)
    for s in (-1, 1):
        lock(m, [beside(s * 58, 1.45, .008), beside(s * 61, 1.38, .018), beside(s * 63, 1.3, .02), beside(s * 58, 1.235, .012)], [.008, .014, .012, .001], .55)


@item('hair/ponytail~under', 'head', fit='own')
@lean
def _(m, _b):
    # Tied at the nape, where no brim reaches.
    tail(m, 1.318, [(0, 1.323, .205), (0, 1.352, .275), (0, 1.3, .335), (0, 1.17, .35), (.012, 1.03, .322), (0, .9, .337)])


@item('hair/bun', 'head', fit='own')
@lean
def _(m, _b):
    crown(m, .014, 1.468, .008)
    top = Vector((0, 1.545, .075))
    for i in range(11):
        k = i / 10 * 2 - 1
        comb(
            m, (.2 * k, 1.474, -.19 + .05 * k * k), (.035 * k, 1.56, .03), (.008, .027, .034, .034), (.026, .034, .03, .014), (.02 * k, .06, -.02),
            flip=k > 0,
        )
    for i in range(14):
        a = 60 + i * 240 / 13
        p, q = beside(a, table(TIED)(a) + .004, .004), polar(.05, 1.56, a) + Vector((0, 0, .065))
        lock(
            m, [p, beside(a, (p.y + 1.5) / 2, .02), on(*(p.lerp(q, .55) + Vector((0, .09, 0))), .032), on(*q, .036)],
            [.02, .036, .036, .014], .45, 5, flip=a > 180,
        )
    # The knot leans back and is wound out of one thick strand.
    A = Matrix.Translation(top) @ rot('X', 24)
    m.torus(.052, .017, 20, 8, 'trim', A @ at(0, .034, 0))
    m.cyl(.06, -.05, .036, 14, 'plastic', matrix=A)
    blob(m, *(A @ Vector((0, .095, 0))), .062, seg=14, rings=9)
    for j in range(3):
        pts, wide = [], []
        for i in range(8):
            k = i / 7
            a = j * math.tau / 3 + k * 4.4
            up = -.052 + .118 * k
            r = .078 * math.sqrt(max(.02, 1 - (up / .07) ** 2)) if abs(up) < .07 else .01
            pts.append(A @ Vector((math.cos(a) * r, .095 + up, math.sin(a) * r)))
            wide.append((.012, .034, .042, .044, .042, .036, .026, .006)[i])
        lock(m, pts, wide, .6, 3, -9, face=lambda p: p - A @ Vector((0, .095, 0)))


@item('hair/bun~low', 'head', fit='own')
@lean
def _(m, _b):
    scalp(m, TIED, .009, a=52)
    for i in range(13):
        a = 62 + i * 236 / 12
        low = table(TIED)(a)
        lock(m, [beside(a, low + .004, .002), beside(a, (low + 1.48) / 2, .01), beside(a, 1.485, .008)], [.018, .032, .026], .42, 3, flip=a > 180)


# ---------------------------------------------------------------- afro

CLOUD, WIDE = Vector((0, 1.425, .018)), (.325, .262, .3)
COUNT = 170
TUFTS = [
    Vector((r * math.cos(i * 2.39996), y, r * math.sin(i * 2.39996)))
    for i in range(COUNT) for y in (1 - (i + .5) / COUNT * 2,) for r in (math.sqrt(1 - y * y),)
]


def cloud(_deg, p, k=1):
    """How far it is from a point of the skin to the outside of the afro, a round cloud of tufts. `k` makes the cloud smaller."""
    n = outward(p)
    size = lambda q: sum((abs(q[i] - CLOUD[i]) / WIDE[i]) ** 2.3 for i in range(3)) ** (1 / 2.3)
    a, b = 0, .3
    for _ in range(16):
        c = (a + b) / 2
        a, b = (c, b) if size(p + n * c) < 1 else (a, c)
    d = (p + n * a - CLOUD).normalized()
    near = min((d - t).length for t in TUFTS)
    return a * k + .042 * k * (math.sqrt(max(0, 1 - (near / .165) ** 2)) - .7)


@item('hair/afro', 'head', fit='own')
@lean
def _(m, _b):
    low = table([(0, 1.468), (42, 1.462), (56, 1.4), (66, 1.33), (80, 1.305), (112, 1.29), (130, 1.25), (180, 1.24)])
    shell(m, low, cloud, None, 120, 30, .045)


@item('hair/afro~low', 'head', fit='own')
@lean
def _(m, _b):
    low = table([(0, 1.4), (54, 1.4), (60, 1.33), (72, 1.305), (112, 1.29), (130, 1.25), (180, 1.24)])
    # Pressed down by the hat above, and round again below it.
    deep = lambda a, p: .014 + (cloud(a, p, .85) - .014) * min(1, max(0, (1.44 - p.y) / .06)) ** .7
    shell(m, low, deep, 1.488, 90, 16, .035, 56, 304)


# ---------------------------------------------------------------- braids

@item('hair/braids', 'head', fit='own')
@lean
def _(m, _b):
    crown(m, .028, 1.462)
    for s in (-1, 1):
        for i in range(8):
            k = i / 7
            comb(
                m, (s * .005, 1.53, -.175 + .33 * k), (s * .235, 1.402 - .012 * k, -.065 + .06 * k), (.024, .038, .042, .036, .02),
                (.02, .034, .036, .03, .012), (0, 0, -.045 + .12 * k), flip=s > 0,
            )


@item('hair/braids~low', 'head', fit='own')
@lean
def _(m, _b):
    scalp(m, [(0, 1.468), (50, 1.45), (58, 1.4), (70, 1.375), (108, 1.37), (118, 1.3), (180, 1.225)], .012)
    for s in (-1, 1):
        # Gathered from a parting at the back, over the ear, into a plait in front of it.
        for i in range(6):
            lock(
                m,
                [
                    beside(s * 178.5, 1.455 - .042 * i, .006), beside(s * 156, 1.46 - .036 * i, .018), beside(s * 128, 1.455 - .024 * i, .02),
                    beside(s * 100, 1.432 - .009 * i, .02), beside(s * 77, 1.402, .018),
                ],
                [.02, .027, .026, .02, .012], .45, 4, flip=s < 0,
            )
        plait(
            m, [beside(s * 74, 1.405, .02), (s * .25, 1.345, -.075), (s * .238, 1.24, -.13), (s * .2, 1.12, -.185), (s * .165, 1.0, -.205), (s * .16, .93, -.2)],
            .053, 15,
        )
        end = Vector((s * .16, .935, -.2))
        m.torus(.021, .012, 14, 8, 'trim', Matrix.Translation(end))
        for q in (-1, 0, 1):
            lock(
                m, [end, end + Vector((q * .012, -.035, -.004)), end + Vector((q * .02, -.08 + abs(q) * .012, 0))], [.012, .018, .002], .7, 4, -9,
                face=(0, 0, -1), flip=q > 0,
            )
