"""Things in the castle that work, one level of detail each. The joints are in src/render/castle.ts."""
import random
from castle_shapes import *


def portcullis(m, lod):
    for i in range(8):
        x = -3.5 + i
        tint(m, IRON)
        m.box(x - .11, x + .11, .35, 8.4, -.11, .11, bevel=.02)
        m.lathe([(0, 0), (.13, .4), (0, .42)], 6, matrix=at(x, 0, 0))
    for i in range(7):
        y = .8 + i * 1.15
        tint(m, WOOD[i % 3])
        m.box(-3.85, 3.85, y - .16, y + .16, -.19, -.05, bevel=.03)
        m.box(-3.85, 3.85, y - .16, y + .16, .05, .19, bevel=.03)
    for i in range(8):
        for j in range(7):
            tint(m, GOLD)
            m.ball(.075, matrix=at(-3.5 + i, .8 + j * 1.15, -.21), seg=8, rings=5)


def beacon(m, lod):
    n = 40
    for i, (r, h) in enumerate(((2.6, .28), (2.1, .56), (1.6, .84))):
        tint(m, STONE[i % 2])
        m.cyl(r, h - .28, h, 8, bevel=.03)
    tint(m, STONE[0])
    m.lathe([(.9, .84), (.55, 1.1), (.45, 1.9), (.8, 2.2), (0, 2.2)], n)
    tint(m, GOLD)
    m.lathe([(.5, 2.1), (1.2, 2.35), (1.62, 2.95), (1.7, 3.15), (1.55, 3.15), (1.45, 2.95), (1.1, 2.5), (0, 2.45)], n)
    m.torus(.5, .07, n, 8, matrix=at(0, 1.5, 0))
    for i in range(8):
        cone_at = at(0, 0, 0) @ rot('Y', i * 45)
        m.lathe([(0, 0), (.11, 0), (.09, .3), (0, .55)], 8, matrix=cone_at @ at(0, 3.05, -1.62))
    for i in range(9):
        tint(m, DARK)
        a = i * 2.4
        m.box(
            -.1, .1, -.1, .1, -.7, .7, bevel=.02,
            matrix=at(math.cos(a) * .5, 2.85 + (i % 3) * .12, math.sin(a) * .5) @ rot('Y', i * 50) @ rot('X', 18),
        )


def ladder(m, lod):
    """7.8 m, leaning in at the top. Drawn upright about its foot."""
    for x in (-.45, .45):
        tint(m, WOOD[1])
        m.box(x - .07, x + .07, 0, 7.8, -.07, .07, bevel=.02)
    for i in range(19):
        tint(m, WOOD[2])
        m.rod((-.45, .3 + i * .4, 0), (.45, .3 + i * .4, 0), .045, 'plastic', 8)
    for x in (-.45, .45):
        tint(m, IRON)
        m.prism([(0, 7.7), (.55, 7.75), (.6, 7.4), (.7, 7.4), (.68, 7.9), (0, 7.9)], x - .05, x + .05, bevel=.015)


def ballista_base(m, lod):
    tint(m, WOOD[0])
    for i in range(3):
        m.box(-.11, .11, -.09, .09, 0, 1.15, bevel=.025, matrix=rot('Y', i * 120 + 60) @ at(0, .1, 0))
    tint(m, WOOD[1])
    m.cyl(.17, .1, 1.05, 16, bevel=.02)
    tint(m, GOLD)
    m.cyl(.23, .95, 1.1, 20, bevel=.02)
    for i in range(3):
        tint(m, IRON)
        m.cyl(.13, 0, .1, 12, bevel=.02, matrix=rot('Y', i * 120 + 60) @ at(0, 0, 1.1))


def ballista_bow(m, lod):
    """Turns on its foot at 1.1 m. Points at -z."""
    tint(m, WOOD[1])
    m.box(-.12, .12, .02, .22, -1.1, 1.15, bevel=.025)
    tint(m, GOLD)
    [m.box(-.14, .14, 0, .24, z - .05, z + .05, bevel=.015) for z in (-.95, 0, .95)]
    tint(m, WOOD[2])
    m.box(-.5, .5, -.02, .3, -1.02, -.78, bevel=.03)
    for s in (-1, 1):
        p = [(s * .4, .14, -.9), (s * .85, .14, -.98), (s * 1.25, .14, -.75), (s * 1.42, .14, -.4)]
        tint(m, IRON)
        [m.rod(p[i], p[i + 1], .075 - .012 * i, 'plastic', 10) for i in range(3)]
        tint(m, 0xEADFC4)
        m.rod(p[3], (0, .2, .55), .014, 'plastic', 6)
    tint(m, WOOD[0])
    m.rod((0, .27, .6), (0, .27, -1.35), .035, 'plastic', 8)
    tint(m, IRON)
    m.lathe([(0, 0), (.09, 0), (0, .3)], 8, matrix=at(0, .27, -1.3) @ rot('X', -90))
    m.torus(.17, .03, 18, 6, matrix=at(.2, .12, 1) @ rot('Z', 90))


def cauldron(m, lod):
    """A pot between two posts; tips by itself in the game about its rim at 1.5 m."""
    tint(m, IRON)
    m.lathe(
        [(0, -.75), (.45, -.68), (.75, -.4), (.8, -.05), (.72, .1), (.82, .16), (.72, .2), (.62, .05), (0, .02)], 30
    )
    tint(m, 0xFF7A1C)
    m.cyl(.64, 0, .07, 26, 'glow', .01)
    tint(m, GOLD)
    m.torus(.76, .045, 30, 8, matrix=at(0, .16, 0))


def cauldron_base(m, lod):
    for s in (-1, 1):
        tint(m, WOOD[1])
        m.box(s * 1.05 - .11, s * 1.05 + .11, 0, 1.75, -.11, .11, bevel=.03)
        m.box(s * 1.05 - .13, s * 1.05 + .13, 0, .16, -.6, .6, bevel=.03)
        tint(m, GOLD)
        m.ball(.13, matrix=at(s * 1.05, 1.82, 0), seg=14, rings=8)
    tint(m, IRON)
    m.rod((-1.05, 1.5, 0), (-.7, 1.5, 0), .05, 'plastic', 8)
    m.rod((1.05, 1.5, 0), (.7, 1.5, 0), .05, 'plastic', 8)


def stakes(m, lod):
    rnd = random.Random(2)
    for z in (-.9, .1):
        tint(m, WOOD[0])
        m.rod((-2.6, .5, z), (2.6, .5, z), .09, 'plastic', 8)
    for i in range(11):
        x = -2.5 + i * .5
        tint(m, WOOD[i % 3])
        M = at(x, 0, -.4) @ rot('X', -40 + rnd.random() * 10)
        m.cyl(.085, 0, 1.35, 8, bevel=.01, matrix=M)
        m.lathe([(.085, 1.34), (0, 1.75)], 8, matrix=M)
        tint(m, IRON)
        m.cyl(.1, 1.2, 1.3, 8, bevel=.01, matrix=M)


def font(m, lod):
    n = 36
    tint(m, PLINTH[0])
    m.lathe(
        [(1.5, 0), (1.5, .16), (1.35, .2), (1.3, .55), (1.42, .62), (1.42, .72), (1.2, .72), (1.15, .5), (0, .5)], n
    )
    tint(m, STONE[1])
    m.lathe([(.32, .5), (.2, .8), (.18, 1.3), (.5, 1.5), (.75, 1.72), (.68, 1.74), (.45, 1.58), (0, 1.55)], n)
    tint(m, GOLD)
    m.ball(.17, matrix=at(0, 1.72, 0), seg=16, rings=9)
    tint(m, 0x7FE8FF)
    m.cyl(1.17, .56, .6, n, 'glow', .005)
    m.cyl(.62, 1.62, 1.65, n, 'glow', .005)


def plot(m, lod):
    """Marks where something can be built."""
    tint(m, PLINTH[2])
    m.cyl(.95, 0, .07, 28, bevel=.02)
    tint(m, GOLD)
    m.torus(.8, .05, 36, 8, matrix=at(0, .08, 0))
    for i in range(4):
        m.box(-.06, .06, .06, .14, -.62, -.3, bevel=.02, matrix=rot('Y', i * 90))


def bolt(m, lod):
    tint(m, WOOD[1])
    m.rod((0, 0, .9), (0, 0, -.8), .05, 'plastic', 8)
    tint(m, IRON)
    m.lathe([(0, 0), (.12, 0), (0, .42)], 8, matrix=at(0, 0, -.78) @ rot('X', -90))
    tint(m, CRIMSON)
    [m.box(-.01, .01, .04, .2, .5, .88, bevel=0, matrix=rot('Z', i * 90)) for i in range(4)]
