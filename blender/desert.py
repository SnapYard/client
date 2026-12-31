"""Amber Reach: desert plants, the outpost and the giant burrowers. Building sizes must match BUILDINGS in
src/core/scenery.ts.
"""
import random
from kit import *
from parts import at, rot
from scenery import Bricks, disc, emit
from wardrobe_shapes import sweep, soften

SAND = (0xD9A766, 0xCF9A58, 0xE2B476)
WALL = (0xD8B07A, 0xCDA269, 0xE0BC8A)
TRIM = 0x8C4A2A
TILE = 0x1F8A8C
RUST = (0xA8593A, 0xB96A45, 0x94492E)


def shell(b, w, d, y, courses, rnd, step=0):
    """A ring of long bricks per course, w by d studs, with the joints staggered."""
    for c in range(courses):
        x0, z0 = -w // 2, -d // 2
        for z in (z0, z0 + d - 2):
            x = x0
            first = 2 if c % 2 else 4
            while x < x0 + w:
                n = min(first if x == x0 else 4, x0 + w - x)
                b.add(x, z, y + c * 3, n, 2, 3, rnd.choice(WALL))
                x += n
        for x in (x0, x0 + w - 2):
            z = z0 + 2
            first = 4 if c % 2 else 2
            while z < z0 + d - 2:
                n = min(first if z == z0 + 2 else 4, z0 + d - 2 - z)
                b.add(x, z, y + c * 3, 2, n, 3, rnd.choice(WALL))
                z += n


def slab(b, w, d, y, h, color):
    for x in range(-w // 2, w // 2, 2):
        for z in range(-d // 2, d // 2, 2):
            b.add(x, z, y, 2, 2, h, color)


def window(m, x, y, z, face, w=.32, h=.62, lit=True):
    """A slit with a frame on the wall whose outside faces `face` degrees."""
    T = at(x, y, z) @ rot('Y', face)
    m.tint = srgb(TRIM)
    m.box(-w / 2 - .09, w / 2 + .09, -.1, h + .1, -.07, .05, bevel=.02, matrix=T)
    m.tint = srgb(0x2A1D18)
    m.box(-w / 2, w / 2, 0, h, -.085, 0, bevel=.01, matrix=T)
    if lit:
        m.box(-w / 2 + .05, w / 2 - .05, .05, h * .45, -.095, -.05, 'glow', .01, matrix=T)


def dome(m, r, y, n, color, squash=.8, x=0, z=0):
    m.tint = srgb(TRIM)
    m.cyl(r + .1, y, y + .18, n, bevel=.03, matrix=at(x, 0, z))
    m.tint = srgb(color)
    m.lathe(
        [
            (r * math.cos(i / 9 * math.pi / 2), y + .18 + r * squash * math.sin(i / 9 * math.pi / 2))
            for i in range(10)
        ],
        n, matrix=at(x, 0, z),
    )
    m.tint = srgb(0xE8B93C)
    for a in range(8):
        sweep(
            m,
            [
                (
                    x + r * 1.012 * math.cos(t) * math.cos(a * math.tau / 8),
                    y + .18 + r * squash * 1.012 * math.sin(t),
                    z + r * 1.012 * math.cos(t) * math.sin(a * math.tau / 8),
                )
                for t in (0, .4, .8, 1.2, 1.5)
            ],
            [.045, .03], 6, n=2 if n > 20 else 1,
        )
    m.ball(.16, matrix=at(x, y + .28 + r * squash, z))
    m.cyl(.035, y + .3 + r * squash, y + 1 + r * squash, 8, bevel=.005, matrix=at(x, 0, z))


def plants():
    rnd = random.Random(12)
    for v in range(3):
        def palm(m, lod, v=v):
            r = random.Random(v)
            n = 14 + v * 2
            lean = .035 + v * .015
            x = 0
            for i in range(n):
                x = lean * i * i * .11
                m.tint = srgb((0x8A6238, 0x7A5430)[i % 2])
                m.cyl(
                    .25 - i * .005, i * .42, i * .42 + .42, 12 if not lod else 7, bevel=.03, r1=.31 - i * .005,
                    matrix=at(x, 0, 0), bottom=False,
                )
            top = n * .42
            for i in range(11):
                a = i * math.tau / 11 + r.random() * .3
                up = .55 + (i % 3) * .28
                reach = 2.5 + r.random() * .5
                k = 7 if not lod else 4
                m.tint = srgb((0x4E8F2E, 0x66A534, 0x3F7A2A)[i % 3])
                for j in range(k):  # each leaf is a run of overlapping plates
                    t0, t1 = j / k, (j + 1) / k
                    f = lambda t: (t * reach, up * math.sin(t * 2.2) * 1.3 - t * t * 1.5)
                    (d0, h0), (d1, h1) = f(t0), f(t1)
                    wide = .34 * math.sin(math.pi * (.14 + .8 * (t0 + t1) / 2)) + .05
                    m.box(
                        0, math.hypot(d1 - d0, h1 - h0) + .05, 0, .05, -wide, wide, bevel=.012 if not lod else .001,
                        seg=1,
                        matrix=at(x, top, 0)
                            @ rot('Y', math.degrees(a))
                            @ at(d0, h0, 0)
                            @ rot('Z', math.degrees(math.atan2(h1 - h0, d1 - d0))),
                    )
            m.tint = srgb(0xA8592A)
            [
                m.ball(
                    .17, matrix=at(x + .3 * math.cos(a * 1.57), top - .1, .3 * math.sin(a * 1.57)), seg=10, rings=6
                )
                for a in range(4)
            ]

        emit(f'palm{v}', Bricks(), palm, 1.2)

        def cactus(m, lod, v=v):
            n = 12 if not lod else 8
            tall = (2.2, 2.9, 1.6)[v]

            def stem(path, r):
                m.tint = srgb((0x3F7F45, 0x4B8E4A, 0x35703E)[v])
                sweep(m, path, [r * .92, r, r, r * .75, .01], n, n=4 if not lod else 2)
                if lod:
                    return
                m.tint = srgb(0xEFE3BC)
                for p, q in zip(path, path[1:]):
                    for k in range(4):
                        c = Vector(p).lerp(Vector(q), k / 4)
                        for a in range(5):
                            g = a * math.tau / 5 + k
                            m.cyl(
                                .014, r * .85, r + .09, 5, bevel=.001,
                                matrix=Matrix.Translation(c) @ rot('Y', math.degrees(g)) @ rot('Z', -90),
                            )

            stem([(0, 0, 0), (0, tall * .5, 0), (0, tall, 0), (0, tall + .25, 0)], .3)
            if v != 2:
                stem([(.2, tall * .35, 0), (.75, tall * .4, 0), (.8, tall * .7, 0), (.8, tall * .85, 0)], .19)
                stem([(-.2, tall * .5, 0), (-.65, tall * .54, .1), (-.7, tall * .8, .1), (-.7, tall * .92, .1)], .16)
            m.tint = srgb(0xE5467A)
            [m.cyl(.09, 0, .1, 8, bevel=.02, r1=.14, matrix=at(x, tall + .2, z)) for x, z in ((0, 0), (.14, .1))]

        emit(f'cactus{v}', Bricks(), cactus, .7)
        b = Bricks()
        disc(b, 0, 3.8 + v * .5, 3, RUST, rnd, 1)
        disc(b, 3, 3 + v * .4, 3, RUST, rnd, 1)
        disc(b, 6, 2.2 + v * .4, 6, RUST, rnd, 1)
        disc(b, 12, 1.4 + v * .5, 3 + v * 3, RUST, rnd, 1)
        emit(f'crag{v}', b)
        b = Bricks()
        disc(b, 0, 1.6 + v * .3, 2, RUST, rnd, .8)
        b.add(-1, -1 + v % 2, 2, 2, 1, 2, RUST[v])
        emit(f'stone{v}', b, reach=.5)

        def scrub(m, lod, v=v):
            r = random.Random(v + 40)
            for i in range(9 if not lod else 5):
                a = i * 2.4
                l = .35 + r.random() * .4
                m.tint = srgb((0x9A8B45, 0x7F7F3A, 0xB39A54)[i % 3])
                sweep(
                    m,
                    [
                        (0, 0, 0), (math.cos(a) * l * .5, l * .7, math.sin(a) * l * .5),
                        (math.cos(a) * l, l * .85, math.sin(a) * l),
                    ],
                    [.03, .035, .004], 5, n=2,
                )

        emit(f'scrub{v}', Bricks(), scrub, .4)

        def bones(m, lod, v=v):
            n = 9 if not lod else 6
            m.tint = srgb(0xE9DFC4)
            for i in range(6 + v):
                s = 1 - abs(i - 2.5) * .13
                [
                    sweep(
                        m,
                        [
                            (0, .25, i * .9 - 2.4), (k * 1.3 * s, .9 * s, i * .9 - 2.4),
                            (k * 1.5 * s, 2.1 * s, i * .9 - 2.5), (k * .6 * s, 3 * s, i * .9 - 2.7),
                        ],
                        [.17, .15, .11, .03], n, n=4 if not lod else 2,
                    )
                    for k in (-1, 1)
                ]
                m.cyl(.26, -.36, .36, n, bevel=.06, matrix=at(0, .22, i * .9 - 2.4) @ rot('X', 90))

        emit(f'bones{v}', Bricks(), bones, 1)


def outpost():
    rnd = random.Random(8)
    b = Bricks()
    shell(b, 20, 16, 0, 9, rnd)
    slab(b, 20, 16, 27, 3, WALL[1])
    for x in range(-10, 10, 4):
        for z in (-8, 7):
            b.add(x, z, 30, 2, 1, 3, TRIM)

    def hall(m, lod):
        n = 40 if not lod else 16
        dome(m, 2.1, 4.2, n, TILE)
        m.tint = srgb(TRIM)
        m.box(-.95, .95, 0, 2.45, -2.95, -2.7, bevel=.03)
        m.tint = srgb(0x2A5D63)
        m.box(-.7, -.02, 0, 2.2, -3, -2.8, bevel=.02)
        m.box(.02, .7, 0, 2.2, -3, -2.8, bevel=.02)
        m.tint = srgb(0xE8B93C)
        [m.ball(.07, matrix=at(x, 1.1, -3.03)) for x in (-.14, .14)]
        for x in (-2.3, 2.3):
            window(m, x, 1.5, -2.8, 0)
            window(m, x, 1.5, 2.8, 180)
        for z in (-1.3, 1.3):
            window(m, -3.5, 1.5, z, 90)
            window(m, 3.5, 1.5, z, -90)
        for i in range(6):
            m.tint = srgb((0xC4482A, 0xF0E2BE)[i % 2])
            m.box(-1.5 + i * .5, -1 + i * .5, 0, .06, -1.5, 0, bevel=.01, matrix=at(0, 3.0, -2.8) @ rot('X', -20))

    emit('hall0', b, hall, 1.2)
    b = Bricks()
    shell(b, 8, 8, 0, 25, rnd)
    slab(b, 10, 10, 75, 3, TRIM)
    for x, z in ((-5, -5), (3, -5), (-5, 3), (3, 3)):
        b.add(x, z, 78, 2, 2, 12, WALL[0])
    slab(b, 10, 10, 90, 2, TRIM)

    def tower(m, lod):
        dome(m, 1.35, 12.9, 28 if not lod else 12, 0xC4482A, 1.05)
        for y in (3, 6, 8.4):
            window(m, 0, y, -1.4, 0)
            window(m, 0, y, 1.4, 180)
        m.tint = srgb(0x565B60)  # a wind vane turning the breeze down the shaft
        for i in range(5):
            m.box(-1, 1, 0, .06, -.35, .35, bevel=.01, matrix=at(0, 11 + i * .34, 0) @ rot('X', 35))

    emit('tower0', b, tower, 1.2)
    b = Bricks()
    shell(b, 10, 10, 0, 4, rnd)
    slab(b, 10, 10, 12, 3, TRIM)

    def dew(m, lod):
        n = 40 if not lod else 16
        m.tint = srgb(0x8B8F92)
        m.cyl(.36, 2.1, 4.6, n, bevel=.03)
        m.tint = srgb(0xEDE6D2)
        m.lathe(
            [
                (.3, 4.5), (1.2, 4.75), (2.2, 5.4), (2.7, 6.2), (2.78, 6.2), (2.75, 6.1), (2.25, 5.28), (1.22, 4.62),
                (.3, 4.36),
            ][::-1],
            n,
        )
        m.tint = srgb(TILE)
        m.torus(2.74, .08, n, 8, matrix=at(0, 6.2, 0))
        m.cyl(.3, 4.5, 6.4, 14, bevel=.04, r1=.06)
        m.tint = srgb(0x4FA8C8)
        m.ball(.3, matrix=at(0, 6.6, 0))
        for a in range(4):
            m.tint = srgb(TILE)
            m.cyl(
                .5, 0, 1.5, 18 if not lod else 9, bevel=.08,
                matrix=at(1.1 * (1 if a % 2 else -1), 2.1, 1.1 * (1 if a // 2 else -1)),
            )

    emit('dew0', b, dew, 1.2)
    b = Bricks()
    for x in (-18, 10):
        for c in range(17):
            for z in (-4, 0):
                for k in (0, 4):
                    b.add(x + k, z, c * 3, 4, 4, 3, rnd.choice(WALL))
    for c, (w, col) in enumerate(((36, TRIM), (36, WALL[0]), (36, WALL[2]), (36, TRIM))):
        for x in range(-w // 2, w // 2, 4):
            b.add(x, -3, 51 + c * 3, 4, 6, 3, col)
    for x in range(-18, 18, 6):
        b.add(x, -2, 63, 2, 4, 3, WALL[1])

    def gate(m, lod):
        n = 24 if not lod else 12
        for x in (-4.9, 4.9):
            dome(m, 1.05, 8.82, n, TILE, 1, x)
            [window(m, x, y, z, f) for y in (2.4, 4.8) for z, f in ((-1.4, 0), (1.4, 180))]
        for f in (-1, 1):
            m.tint = srgb(0xE8B93C)
            m.cyl(.62, 0, .1, n, bevel=.03, matrix=at(0, 8, f * 1.05) @ rot('X', f * 90))
            m.tint = srgb(0xC4482A)
            [
                m.box(-.09, .09, .5, 1.05, -.03, .03, bevel=.01, matrix=at(0, 8, f * 1.12) @ rot('Z', a * 45))
                for a in range(8)
            ]

    emit('gate0', b, gate, 1.2)

    def shade(m, lod):
        n = 12 if not lod else 7
        for x in (-1.93, 1.93):
            for z in (-1.93, 1.93):
                m.tint = srgb(0x7A5430)
                m.cyl(.12, 0, 2.85, n, bevel=.02, matrix=at(x, 0, z))
                m.tint = srgb(0xE8B93C)
                m.ball(.17, matrix=at(x, 3.15, z), seg=n, rings=6)
        for i in range(8):
            m.tint = srgb((0xC4482A, 0xF0E2BE)[i % 2])
            x = -2.3 + i * .575
            m.box(x, x + .575, 2.85, 2.97, -2.3, 2.3, bevel=.015)
            [m.box(x + .02, x + .555, 2.5, 2.87, z - .03, z + .03, bevel=.015) for z in (-2.3, 2.3)]
        for i, (x, z, c) in enumerate((
            (-1.1, .9, 0x1F8A8C), (-.3, 1.2, 0xA8593A), (.6, .8, 0xD9C08C), (1.2, 1.2, 0x1F8A8C)
        )):
            m.tint = srgb(c)
            m.lathe(
                [(0, 0), (.2, 0), (.34, .3), (.3, .6), (.16, .75), (.2, .85), (.14, .85), (0, .7)], n * 2,
                matrix=at(x, 0, z) @ Matrix.Scale(1 + i % 2 * .3, 4),
            )
        m.tint = srgb(0x7A5430)
        m.box(-1.5, 1.5, .72, .84, -1.2, -.3, bevel=.02)
        [m.box(x - .08, x + .08, 0, .72, -1.1, -.4, bevel=.01) for x in (-1.3, 1.3)]
        m.tint = srgb(0xE07A1C)
        [m.ball(.12, matrix=at(-1 + i * .27, .95, -.75 + i % 2 * .2), seg=10, rings=6) for i in range(8)]

    emit('shade0', Bricks(), shade, .9)


# ---------------------------------------------------------------- the giant burrower: a brick-hooped tube with a
# round, toothed mouth

HIDE, BACK, BELLY, STRIPE, CLAW = 0x23606B, 0x174750, 0xE6CFA0, 0xE0673A, 0xF2C14A
G = 6.5


def ring(m, z0, z1, r0, r1, a0, a1, t, color, n):
    """Part of a hoop of armor around the body (0 is the top), from z0 back to z1."""
    m.tint = srgb(color)
    b = bmesh.new()
    rows = []
    for i in range(n + 1):
        a = math.radians(a0 + (a1 - a0) * i / n)
        s, c = math.sin(a), math.cos(a)
        rows.append([b.verts.new((r * s, r * c, z)) for r, z in ((r0, z0), (r1, z1), (r1 - t, z1), (r0 - t, z0))])
    for p, q in zip(rows, rows[1:]):
        for i in range(4):
            j = (i + 1) % 4
            b.faces.new((p[i], p[j], q[j], q[i]))
    b.faces.new(rows[0])
    b.faces.new(rows[-1][::-1])
    soften(b, .09, 2, .9)
    m.add(b)


HOOPS = (0x23606B, 0x1D5561, 0x2A6B73)


def hoops(m, z0, count, n, first=0):
    """Overlapping bands of hide, each flaring back over the next, all the same thickness."""
    for i in range(count):
        z = z0 + i * 2.2
        ring(m, z, z + 2.35, G * .945, G * 1.02, -180, 180, .5, HOOPS[(i + first) % 3], 22 * n)


def body(m, lod):
    n = 1 if lod else 2
    m.tint = srgb(0x3A2A26)
    m.cyl(G * .88, -3.3, 3.3, 24 * n, bevel=.1, matrix=rot('X', 90))
    hoops(m, -3.3, 3, n)
    ring(m, 2.75, 3.4, G * 1.0, G * 1.03, -180, 180, .4, STRIPE, 22 * n)
    for a in (-50, -25, 0, 25, 50):
        m.tint = srgb(BACK)
        m.stud_big(a, -.1)
    for s in (-1, 1):
        m.cyl(.42, G * .9, G * 1.02, 10 * n, 'glow', .08, rot('Z', s * -78) @ at(0, 0, -.1))


def teeth(m, count, r, z, long, wide, lean, n, color, turn=0):
    """A ring of stepped brick teeth pointing in at the middle of the mouth."""
    for i in range(count):
        T = rot('Z', (i + turn) * 360 / count)
        for k in range(3):
            f = 1 - k * .28
            m.tint = srgb(color[k])
            m.box(
                -wide * f / 2, wide * f / 2, r - long * (k + 1) / 3, r - long * k / 3 + .12, z - lean * k - .62 * f,
                z - lean * k + .62 * f, bevel=.12, seg=n, matrix=T,
            )


IVORY = (0xCDB27A, 0xE8D5A4, 0xFBF0D0)


def head(m, lod):
    n = 1 if lod else 2
    hoops(m, -5.5, 4, n, 2)
    ring(m, 2.75, 3.4, G * 1.0, G * 1.03, -180, 180, .4, STRIPE, 22 * n)
    m.tint = srgb(0x7A2A2C)
    # the throat
    m.lathe(
        [(0, 3), (G * .2, 2.6), (G * .4, .5), (G * .62, -2.4), (G * .84, -5.2), (G * .9, -6.2)], 24 * n,
        matrix=rot('X', 90),
    )
    m.tint = srgb(STRIPE)
    m.torus(G * .93, .55, 24 * n, 10, matrix=at(0, 0, -5.9) @ rot('X', 90))
    teeth(m, 20, G * .9, -6.1, 2.1, 1.25, .28, n, IVORY)
    for a in (-60, -20, 20, 60):
        m.cyl(.5, G * .9, G * 1.05, 10 * n, 'glow', .1, rot('Z', a) @ at(0, 0, -2.2))


def jaw(m, lod):
    """The inner rings of teeth, which turn about the worm's middle."""
    n = 1 if lod else 2
    teeth(m, 14, G * .72, -3.6, 1.75, 1.15, .3, n, IVORY, .5)
    teeth(m, 9, G * .5, -1, 1.5, 1.1, .3, n, IVORY)


def tail(m, lod):
    n = 1 if lod else 2
    m.tint = srgb(HIDE)
    m.lathe(
        [(0, -9), (.9, -8.8), (2.6, -7), (4.6, -3.6), (G * .92, 1), (G * .98, 3.2), (0, 3.3)], 20 * n,
        matrix=rot('X', -90),
    )


def worm():
    def stud_big(self, a, z):
        self.cyl(1.05, G * .94, G * 1.09, 20, bevel=.1, matrix=rot('Z', a) @ at(0, 0, z), bottom=False)

    Mesh.stud_big = stud_big
    for name, f in (('body', body), ('head', head), ('jaw', jaw), ('tail', tail)):
        emit(f'worm-{name}', Bricks(), f, 5, ground_bottom=False)
    rnd = random.Random(3)
    b = Bricks()
    for y, r in ((-1, 9), (0, 7.4), (1, 5.6), (2, 3.6)):
        disc(b, y, r, 1, SAND, rnd, 1.6)
    emit('mound', b, reach=.5, ground_bottom=False)


def build():
    plants()
    outpost()
    worm()
