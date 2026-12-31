"""The temple's sculpture: the seated keepers of the sun, and the lions that lie along its way. Each stands on its origin and
looks along +z. Bodies are heaps of round forms, run together by `melt`; jewels and paint go over them."""
from mold import loft, sweep
from temple_orders import *

ALONG = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))


def limb(c, knots, col='pale', seg=14, T=None):
    """A round, tapered form along a line of (x, y, z, half width, half depth)."""
    sweep(c.m, knots, c.use(col), T if T is not None else Matrix(), 7 if c.lod else seg)


def form(c, rows, col='pale', seg=24, soft=1, T=None):
    loft(c.m, rows, c.use(col), T if T is not None else Matrix(), 9 if c.lod else seg, soft)


def lump(c, x, y, z, a, b, d, T=None):
    c.ball((T if T is not None else Matrix()) @ at(x, y, z) @ Matrix.Diagonal((a, b, d, 1)), 1, 'pale', 16)


def almond(c, T, w, h, col, z, n=10):
    top = [(w * (2 * i / n - 1), h * math.sin(i / n * math.pi) ** .8) for i in range(n + 1)]
    low = [(w * (2 * i / n - 1), -h * .6 * math.sin(i / n * math.pi)) for i in range(n - 1, 0, -1)]
    c.relief(T, top + low, z, col, 0, -.03)


# ---- the keeper
def skull(c):
    """A calm, long face, not of any person: broad cheeks, a straight nose, full lips. Its middle is between the ears."""
    form(c, [(-.4, .1, .1, .13), (-.36, .17, .16, .12), (-.27, .25, .25, .08), (-.12, .315, .32, .02), (.06, .345, .345, 0), (.24, .345, .35, -.01), (.4, .29, .31, -.03), (.5, .15, .17, -.04)], seg=28, soft=.95)
    form(c, [(-1.0, .3, .28, -.13), (-.7, .235, .24, -.09), (-.3, .22, .22, -.03), (-.1, .2, .2, 0)], seg=20)
    limb(c, [(0, .2, .3, .05, .04), (0, .08, .35, .036, .04), (0, -.03, .385, .042, .045), (0, -.075, .395, .058, .04), (0, -.11, .35, .04, .03)], seg=10)
    for x in (-1, 1):
        lump(c, x * .165, -.075, .2, .13, .12, .085)
        lump(c, x * .05, -.085, .37, .035, .027, .035)
        limb(c, [(x * .035, .175, .325, .024, .024), (x * .14, .2, .312, .026, .028), (x * .25, .175, .245, .022, .024)], seg=8)
        limb(c, [(x * .34, .1, -.02, .03, .04), (x * .385, .12, -.02, .03, .05), (x * .39, 0, 0, .025, .045), (x * .35, -.1, .02, .025, .035)], seg=8)
    limb(c, [(-.145, -.176, .272, .01, .012), (-.065, -.182, .327, .019, .022), (0, -.19, .34, .017, .024), (.065, -.182, .327, .019, .022), (.145, -.176, .272, .01, .012)], seg=8)
    limb(c, [(-.13, -.198, .275, .01, .012), (-.05, -.232, .32, .021, .024), (.05, -.232, .32, .021, .024), (.13, -.198, .275, .01, .012)], seg=8)
    lump(c, 0, -.315, .24, .1, .07, .085)


def trunk(c):
    form(c, [(1.7, .7, .5, -.95), (1.95, .67, .47, -.95), (2.25, .56, .39, -.93), (2.55, .57, .39, -.92), (2.9, .73, .45, -.92), (3.2, .82, .47, -.94), (3.42, .78, .4, -.96), (3.56, .5, .32, -.96), (3.68, .28, .27, -.94)], seg=30, soft=.92)
    form(c, [(3.4, .3, .28, -.96), (3.95, .22, .22, -.9)], seg=20)
    for x in (-1, 1):
        lump(c, x * .32, 3.1, -.62, .36, .27, .19)
        lump(c, x * .9, 3.32, -.95, .27, .28, .28)
        limb(c, [(x * .2, 3.68, -.97, .1, .16), (x * .6, 3.52, -.96, .12, .2), (x * .92, 3.4, -.95, .16, .2)], seg=14)
        limb(c, [(x * .93, 3.38, -.95, .2, .22), (x * 1.0, 3.1, -.94, .22, .24), (x * 1.03, 2.78, -.92, .19, .21), (x * 1.0, 2.5, -.84, .165, .175), (x * .98, 2.38, -.72, .15, .15)], seg=16)
        limb(c, [(x * 1.0, 2.44, -.86, .16, .16), (x * .97, 2.4, -.6, .18, .17), (x * .88, 2.35, -.3, .155, .145), (x * .76, 2.28, .05, .115, .1), (x * .64, 2.23, .22, .11, .085)], seg=16)


def shin(c):
    form(c, [(.1, .17, .2, .62), (.35, .18, .22, .6), (.62, .235, .27, .57), (1.0, .285, .33, .56), (1.35, .265, .3, .62), (1.7, .26, .28, .62)], seg=20)
    limb(c, [(0, .17, .4, .17, .15), (0, .22, .62, .19, .21), (0, .2, .9, .2, .17), (0, .13, 1.15, .23, .11), (0, .1, 1.3, .22, .075)], seg=16)


def toes(c, x):
    limb(c, [(0, .2, .8, .19, .16), (0, .13, 1.1, .23, .11), (0, .1, 1.28, .22, .075)], seg=16)
    for i in range(5):
        r = (.068, .054, .05, .047, .042)[i]
        u, z = x * (-.165 + i * .087), 1.38 - .036 * i ** 1.35
        limb(c, [(u, .1, z - .2, r, r), (u, .1, z - .06, r * .9, r * .85), (u, .068, z + .05, r * .98, r * .85), (u, .055, z + .1, r * .6, r * .5)], seg=10)


def hand(c, x):
    limb(c, [(0, .05, -.42, .115, .09), (0, .04, -.2, .11, .08), (0, .02, -.05, .16, .075), (0, .0, .1, .175, .07), (0, -.01, .19, .16, .06)], seg=14)
    for i in range(4):
        u, z = -.123 + i * .082, .03 * (i in (1, 2))
        limb(c, [(u, .0, .12, .037, .036), (u * 1.04, .005, .26 + z, .036, .035), (u * 1.05, -.045, .39 + z, .033, .03), (u * 1.05, -.09, .45 + z, .024, .02)], seg=10)
    limb(c, [(-x * .1, .0, -.08, .05, .05), (-x * .19, -.01, .05, .042, .04), (-x * .215, -.04, .17, .036, .034), (-x * .21, -.075, .24, .024, .02)], seg=10)


def paint(c, T):
    """Eyes, brows and an ear drop, laid on the finished face."""
    for x in (-1, 1):
        E = T @ at(x * .148, .068, .292) @ rot('Y', x * 23) @ rot('X', -3)
        almond(c, E, .1, .052, 'navy', .03); almond(c, E, .078, .036, 'white', .038)
        c.relief(E, disc(.03, 12, 0, .003), .043, 'teal'); c.relief(E, disc(.013, 8, 0, .003), .047, 'dark')
        c.ribbon(E, [(x * .09, .002), (x * .17, -.012)], [.026, .01], .024, 'navy', -.03)
        c.turned(T @ at(x * .385, -.17, .03), [(0, -.09), (.034, -.05), (.05, .0), (.02, .05), (.012, .08)], 10, 'gold')


def collar(c, T, r0, r1, drop, rows=('gold', 'lapis', 'pale', 'teal', 'gold')):
    """A broad necklace over the shoulders, in rings, with drops at its edge."""
    p = lambda f, h: (r0 + (r1 - r0) * f, -drop * f ** 1.4 + h)
    n = len(rows)
    for i, col in enumerate(rows): c.turned(T, [p((i + .95) / n, -.06), p((i + .95) / n, .03), p((i + .5) / n, .045), p(i / n, .035), p(i / n, -.03)], 40, col)
    if c.lod: return
    y = -drop + .03
    for i in range(28): c.relief(T @ rot('Y', i * 360 / 28) @ at(0, y + .015, r1 - .02) @ rot('X', 158), leaf(.13, .075, 4), .025, 'teal' if i % 2 else 'gold', .008, -.01)


def crown(c, T, s=1):
    """Gold around the brow, a tall cup of petals out of it, and the sun in rays before it."""
    c.turned(T, [(.34 * s, -.04 * s), (.4 * s, -.02 * s), (.41 * s, .15 * s), (.36 * s, .17 * s)], 32, 'gold')
    c.turned(T, [(.402 * s, .02 * s), (.416 * s, .025 * s), (.42 * s, .105 * s), (.405 * s, .11 * s)], 32, 'lapis')
    for i in range(12 if not c.lod else 0): c.lozenge(T @ rot('Y', i * 30 + 15) @ at(0, .065 * s, .414 * s), 0, 0, .1 * s, .062 * s, 0)
    cup = lambda y: s * (.335 + .15 * max(0, (y / s - .15) / .75) ** 1.7)
    c.turned(T, [(cup(y * s), y * s) for y in (.15, .3, .45, .6)] + [(.38 * s, .66 * s), (.2 * s, .73 * s), (0, .75 * s)], 32, 'lapis')
    c.petals(T, cup, 12, .16 * s, .86 * s, .27 * s, ('teal',), .025 * s, 0, .58)
    c.petals(T, cup, 12, .16 * s, .64 * s, .2 * s, ('gold',), .045 * s, 15, .45)
    if not c.lod: c.petals(T, cup, 12, .16 * s, .46 * s, .13 * s, ('pale',), .05 * s, 0, .45)
    c.sun(T @ at(0, .4 * s, .42 * s), .21 * s, 20)


def plinth(c, w, h, d):
    """A block with a stepped foot, the band around it, and a gilded edge."""
    c.box(-w, w, 0, h * .22, -d, d, 'sand', .03)
    c.box(-w * .95, w * .95, h * .2, h * .92, -d * .96, d * .96, 'pale', .02)
    c.box(-w * .98, w * .98, h * .9, h - .02, -d * .98, d * .98, 'gold', .015)
    c.box(-w * .98 + .06, w * .98 - .06, h * .9, h, -d * .98 + .06, d * .98 - .06, 'stone', .01)
    for turn, half, out in ((0, w * .95, d * .96), (180, w * .95, d * .96), (90, d * .96, w * .95), (-90, d * .96, w * .95)):
        c.band(rot('Y', turn) @ at(0, 0, out), -half + .06, half - .06, h * .32, h * .78, 0, .34)


def throne(c, base):
    c.box(-1.02, 1.02, 0, 1.52, -1.7, .24, 'stone', .03, base)
    c.box(-1.1, 1.1, 1.48, 1.62, -1.72, .32, 'gold', .02, base)
    c.box(-1.0, 1.0, 1.6, 3.35, -1.74, -1.36, 'stone', .04, base)
    for x in (-1, 1):
        S = base @ at(x * 1.02, 0, -.73) @ rot('Y', x * 90)
        frame(c, S @ at(-.86, .1, .02), 1.72, 1.32, 'lapis', .09, .06)
        c.lotus(S @ at(0, .42, .02), .84, 0, stalk=.2)
        for q in (-1, 1): c.lotus(S @ at(q * .5, .32, .02), .5, 0, stalk=.12)
        c.box(x * 1.02 - .13, x * 1.02 + .13, 1.6, 3.5, -1.78, -1.3, 'gold', .03, base)
        c.box(x * 1.02 - .06, x * 1.02 + .06, 1.75, 3.35, -1.8, -1.28, 'lapis', .01, base)
        c.turned(base @ at(x * 1.02, 3.5, -1.54), [(.16, 0), (.12, .06), (.21, .3), (.12, .36), (0, .42)], 14, 'teal')
    B = base @ at(0, 0, -1.74) @ rot('Y', 180)
    frame(c, B @ at(-.9, .2, .02), 1.8, 3.0, 'lapis', .1, .06)
    c.sun(B @ at(0, 1.95, .03), .5, 24); c.lotus(B @ at(0, .5, .03), .7)


def kilt(c, base):
    """Pleated linen over both thighs, that turns down over the knees to a gold hem; and the jeweled apron between them."""
    k = 72 if not c.lod else 14
    lap = lambda x: 2.1 - .13 * (1 - min(1, abs(x) / .4)) ** 2 - max(0, abs(x) - .55) ** 2 * 1.7
    rows = []
    for z, drop, wide in ((-1.1, 0, .86), (-.5, 0, .87), (.1, .0, .85), (.5, .02, .82), (.78, .06, .8), (.95, .17, .79), (1.03, .34, .785), (1.06, .6, .79)):
        rows.append([(x * wide, lap(x) - drop * (1 if abs(x) > .2 else .75) + (.012 if i % 2 else -.012), z + (.03 if i % 2 else 0) * (drop > .15)) for i, x in enumerate(2 * j / k - 1 for j in range(k + 1))])
    b = bmesh.new()
    g = [[b.verts.new(p) for p in r] for r in rows]
    for p, q in zip(g, g[1:]):
        for i in range(len(p) - 1): b.faces.new((p[i], q[i], q[i + 1], p[i + 1])).smooth = True
    c.m.add(b, c.use('white'), base)
    for s in (-1, 1): c.box(*sorted((s * .6, s * .83)), 1.6, 1.8, -1.1, .9, 'white', .03, base)
    c.bar([base @ Vector((p[0], p[1], p[2] + .015)) for p in rows[-1][::3]], .1, .05, 'gold', (0, 1, 0))
    c.bar([base @ Vector((p[0], p[1] + .13, p[2] + .005)) for p in rows[-1][::3]], .05, .045, 'lapis', (0, 1, 0))
    A = base @ at(0, 0, 1.07)
    c.relief(A, [(-.12, 1.98), (.12, 1.98), (.2, .95), (0, .8), (-.2, .95)], .05, 'gold', .015, -.05)
    c.relief(A, [(-.09, 1.95), (.09, 1.95), (.155, .98), (0, .865), (-.155, .98)], .065, 'lapis', 0, -.05)
    for i in range(5): c.lozenge(A, 0, 1.82 - i * .195, .12 + .02 * i, .15, .065)


def keeper(c):
    """Seated, hands on the knees, 6.3 m to the top of the crown. The plinth is 2.8 wide and 3.8 deep, as the old guardian's."""
    plinth(c, 1.4, .8, 1.9)
    base = at(0, .8, 0)
    throne(c, base)
    melt(c, trunk, 'pale', .04, 5, 3200, base)
    for x in (-1, 1):
        L = base @ at(x * .4, 0, 0)
        c.box(-.29, .29, 0, .055, .3, 1.53, 'gold', .015, L)
        melt(c, shin, 'pale', .035, 4, 1300, L @ at(0, .055, 0))
        melt(c, lambda q: toes(q, x), 'pale', .016, 3, 1300, L @ at(0, .06, .005))
        c.bar([L @ Vector(p) for p in ((-.25, .06, 1.06), (-.235, .24, 1.0), (-.14, .37, .95), (0, .415, .93), (.14, .37, .95), (.235, .24, 1.0), (.25, .06, 1.06))], .11, .035, 'gold', (0, 0, 1))
        K = L @ at(0, .42, .605) @ Matrix.Diagonal((.92, 1, 1.08, 1))
        c.turned(K, [(.18, 0), (.245, .01), (.25, .19), (.18, .2)], 22, 'lapis')
        for y in (0, .19): c.turned(K, [(.18, y - .03), (.27, y - .02), (.27, y + .025), (.18, y + .035)], 22, 'gold')
        H = base @ at(x * .52, 2.165, .48) @ rot('Y', -x * 14) @ rot('X', 4)
        melt(c, lambda q: hand(q, x), 'pale', .015, 3, 1200, H)
        W = H @ at(0, .055, -.3) @ rot('X', 90)
        c.turned(W, [(.1, -.12), (.145, -.11), (.15, .11), (.1, .12)], 20, 'gold'); c.turned(W, [(.14, -.06), (.158, -.055), (.16, .055), (.14, .06)], 20, 'teal')
        U = base @ at(x * 1.015, 2.86, -.93)
        c.turned(U, [(.19, -.13), (.24, -.12), (.255, .12), (.2, .13)], 24, 'gold'); c.turned(U, [(.235, -.065), (.258, -.06), (.265, .06), (.24, .065)], 24, 'lapis')
    kilt(c, base)
    c.turned(base @ at(0, 2.0, -.94) @ Matrix.Diagonal((1, 1, .72, 1)), [(.6, 0), (.725, .02), (.68, .22), (.55, .24)], 32, 'gold')
    c.turned(base @ at(0, 2.0, -.94) @ Matrix.Diagonal((1, 1, .72, 1)), [(.7, .06), (.732, .065), (.705, .175), (.67, .18)], 32, 'lapis')
    collar(c, base @ at(0, 3.72, -.93) @ rot('X', 9) @ Matrix.Diagonal((1.13, 1, .84, 1)), .25, .74, .36)
    head = base @ at(0, 4.32, -.8)
    melt(c, skull, 'pale', .0135, 3, 4200, head)
    paint(c, head)
    # The hair: a smooth cap, and heavy plaits bound in gold that fall before the shoulders and behind.
    form(c, [(-.35, .37, .2, -.22), (-.1, .4, .27, -.16), (.15, .4, .3, -.115), (.3, .385, .345, -.06), (.47, .28, .28, -.05)], 'navy', 28, .95, head)
    for x in (-1, 1):
        for j, (dx, dz) in enumerate(((.405, .0), (.45, -.13), (.44, -.27), (.36, -.38))):
            front = j < 2
            line = [(x * (dx - .06), .36, dz * .8), (x * (dx + .05), -.15, dz + .02), (x * (dx + .05), -.5, dz + (.1 if front else -.02)), (x * (dx - .03), -.82, dz + (.24 if front else -.03)), (x * (dx - .07), -1.1 - .08 * (j == 0), dz + (.33 if front else -.02))]
            limb(c, [(*p, .078, .075) for p in line], 'navy', 9, head)
            for f in (1, 2, 3, 4):
                p, q = Vector(line[f]), Vector(line[f - 1])
                T = head @ Matrix.Translation(p.lerp(q, .12)) @ Vector((0, 1, 0)).rotation_difference(q - p).to_matrix().to_4x4()
                c.turned(T, [(.07, -.035), (.1, -.028), (.1, .028), (.07, .035)], 10, 'gold')
    crown(c, head @ at(0, .3, -.03) @ rot('X', -5), 1.02)


# ---- the lion
def beast(c):
    limb(c, [(0, .42, -1.42, .2, .24), (0, .5, -1.25, .42, .42), (0, .56, -.95, .47, .5), (0, .55, -.5, .4, .45), (0, .58, .0, .4, .46), (0, .68, .4, .45, .55), (0, .78, .68, .4, .52), (0, .8, .86, .22, .32)], seg=22)
    limb(c, [(0, .9, .3, .3, .4), (0, 1.2, .55, .32, .38), (0, 1.45, .72, .28, .3)], seg=18)
    for x in (-1, 1):
        limb(c, [(x * .33, .5, -1.25, .14, .22), (x * .42, .5, -.98, .2, .37), (x * .46, .38, -.64, .18, .3), (x * .47, .22, -.38, .13, .17)], seg=16)
        limb(c, [(x * .47, .12, -.98, .1, .1), (x * .52, .1, -.5, .12, .1), (x * .53, .1, -.2, .13, .1), (x * .53, .09, -.04, .12, .08)], seg=12)
        limb(c, [(x * .32, .8, .36, .16, .24), (x * .39, .5, .4, .17, .24), (x * .4, .24, .5, .16, .18), (x * .36, .14, .85, .13, .13), (x * .35, .13, 1.2, .125, .12), (x * .35, .13, 1.38, .15, .13), (x * .35, .1, 1.52, .14, .09)], seg=14)
        for i in range(4):
            limb(c, [(x * .35 - .108 + i * .072, .11, 1.38, .045, .06), (x * .35 - .112 + i * .075, .09, 1.55, .042, .062), (x * .35 - .112 + i * .075, .05, 1.62, .034, .04)], seg=8)
            limb(c, [(x * .53 - .09 + i * .06, .09, -.12, .036, .05), (x * .53 - .09 + i * .06, .07, .04, .035, .05), (x * .53 - .09 + i * .06, .04, .09, .028, .03)], seg=8)


def cat(c):
    """A broad, proud face: wide cheeks, a long flat nose, a deep muzzle and a strong chin."""
    form(c, [(-.34, .16, .14, .24), (-.22, .27, .22, .2), (-.05, .35, .27, .14), (.12, .36, .29, .1), (.28, .29, .26, .08), (.38, .14, .14, .06)], seg=24, soft=.92)
    limb(c, [(0, .24, .32, .1, .06), (0, .12, .42, .082, .07), (0, .0, .54, .09, .07), (0, -.05, .575, .095, .05)], seg=14)
    form(c, [(-.33, .1, .08, .42), (-.27, .14, .13, .42), (-.18, .17, .15, .43), (-.08, .16, .17, .42), (0, .1, .12, .42)], seg=18, soft=.9)
    for x in (-1, 1):
        lump(c, x * .09, -.13, .49, .115, .095, .105)
        limb(c, [(x * .06, .22, .37, .035, .035), (x * .16, .235, .345, .045, .04), (x * .28, .17, .26, .035, .035)], seg=8)
        lump(c, x * .23, -.06, .26, .12, .13, .1)
        lump(c, x * .32, .36, .1, .11, .13, .055)


def lion(c):
    """A sun lion at rest, paws forward, with a mane like the sun's rays. The plinth is 1.5 wide and 3.4 long."""
    plinth(c, .75, .55, 1.7)
    base = at(0, .55, 0)
    melt(c, beast, 'stone', .025, 4, 3400, base)
    limb(c, [(.1, .4, -1.45, .06, .06), (.45, .2, -1.52, .06, .06), (.66, .08, -1.25, .055, .055), (.68, .08, -.8, .05, .05), (.67, .08, -.5, .045, .045)], 'stone', 9, base)
    c.turned(base @ at(.67, .08, -.52) @ rot('X', 90), [(.03, -.02), (.09, .08), (.07, .2), (0, .33)], 10, 'gold')
    for x in (-1, 1):
        T = base @ at(x * .353, .135, 1.08) @ rot('X', 90)
        c.turned(T, [(.11, -.07), (.15, -.06), (.15, .06), (.11, .07)], 18, 'gold'); c.turned(T, [(.14, -.03), (.158, -.025), (.158, .025), (.14, .03)], 18, 'teal')
    # The mane: four rings of broad leaves about the face, each over the one behind it, like a flower or the sun.
    H = base @ at(0, 1.42, .74)
    form(c, [(-.55, .22, .2, -.12), (-.3, .46, .36, -.1), (0, .54, .42, -.12), (.3, .46, .36, -.12), (.5, .24, .2, -.12)], 'sand', 22, 1, H)
    for ring, (n, r, long, wide, z, lean, col) in enumerate(((20, .34, .5, .25, -.2, 40, 'gold'), (20, .36, .4, .22, -.08, 24, 'stone'), (18, .33, .34, .19, .05, 12, 'gold'), (16, .3, .24, .16, .15, -4, 'stone')) if not c.lod else ((12, .3, .5, .35, 0, 15, 'gold'),)):
        for i in range(n):
            a = i * 360 / n + (180 / n if ring % 2 else 0)
            q = long * (1 + .22 * max(0, -math.cos(math.radians(a))))
            R = H @ rot('Z', a) @ at(0, r, z) @ rot('X', -lean)
            rows = []
            for f, w, up in ((0, .75, 0), (.3, 1, .02), (.62, .8, .015), (.85, .42, -.02), (1, .04, -.06)): rows.append([(wide / 2 * w, q * f, up), (0, q * f, up + .05), (-wide / 2 * w, q * f, up), (0, q * f, up - .03)])
            c.skin(rows, col, T=R)
    melt(c, cat, 'stone', .0135, 3, 2800, H)
    c.relief(H @ at(0, -.005, .612) @ rot('X', -20), [(-.075, .03), (0, .045), (.075, .03), (.045, -.03), (0, -.055), (-.045, -.03)], .025, 'navy', .008, -.03)
    c.bar([H @ Vector(p) for p in ((-.135, -.215, .52), (-.07, -.205, .575), (0, -.155, .592), (.07, -.205, .575), (.135, -.215, .52))], .016, .02, 'navy')
    c.bar([H @ Vector((0, -.05, .6)), H @ Vector((0, -.16, .592))], .014, .02, 'navy', (1, 0, 0))
    for x in (-1, 1):
        E = H @ at(x * .165, .115, .36) @ rot('Y', x * 24) @ rot('Z', x * 8) @ rot('X', -6)
        almond(c, E, .092, .052, 'navy', .03); almond(c, E, .066, .034, 'gold', .037); c.relief(E, disc(.02, 10), .043, 'dark')
        c.ribbon(E, [(-x * .08, -.01), (-x * .13, -.08)], [.026, .008], .02, 'navy', -.05)
        c.relief(H @ at(x * .325, .355, .135) @ rot('Z', -x * 25), leaf(.15, .13, 5), .03, 'coral', .01, -.03) if False else c.ball(H @ at(x * .32, .355, .135) @ Matrix.Diagonal((.8, 1, .3, 1)), .085, 'teal', 12)
    c.sun(H @ at(0, .46, .24) @ rot('X', -14), .13, 16)
    collar(c, base @ at(0, 1.0, .68) @ rot('X', 34) @ Matrix.Diagonal((1.05, 1, 1.05, 1)), .34, .55, .2, ('gold', 'lapis', 'teal', 'gold'))
