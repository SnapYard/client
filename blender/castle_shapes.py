"""The castle's colors, and the shapes its walls and the forts of the arena share."""
from kit import *
from parts import at, rot
from desert import window

STONE = (0xE9E5DA, 0xF3EFE5, 0xDCD8CD, 0xE4E1DA)
PLINTH = (0x9BA0A4, 0x8C9196, 0xA8ACAE)
SLATE = (0x2B527F, 0x315C8E, 0x264871)
GOLD = 0xE0A52A
CRIMSON = 0xA81E22
WOOD = (0x6E4424, 0x7C4E2A, 0x5F3A1E)
IRON = 0x4C5258
DARK = 0x231C1A


def tint(m, c):
    m.tint = srgb(c)


def scale(x, y, z):
    return Matrix.Diagonal((x, y, z, 1))


S, P = STUD, PLATE


def skin(b, x0, x1, z, y0, y1, rnd, long=4, tall=3, deep=2, colors=STONE, holes=()):
    """One face of a wall along x: courses of long bricks with staggered joints. `holes` are (x0, x1, y0, y1) left
    open.
    """
    for c, y in enumerate(range(y0, y1, tall)):
        x = x0
        first = long // 2 if c % 2 else long
        while x < x1:
            n = min(first if x == x0 else long, x1 - x)
            if not any(x < h[1] and x + n > h[0] and y < h[3] and y + tall > h[2] for h in holes):
                b.add(x, z, y, n, deep, min(tall, y1 - y), rnd.choice(colors), stud=False)
            x += n


def side(b, x, z0, z1, y0, y1, rnd, long=4, tall=3, deep=2, colors=STONE):
    for c, y in enumerate(range(y0, y1, tall)):
        z = z0
        first = long // 2 if c % 2 else long
        while z < z1:
            n = min(first if z == z0 else long, z1 - z)
            b.add(x, z, y, deep, n, min(tall, y1 - y), rnd.choice(colors), stud=False)
            z += n


def crown(b, x0, x1, z, y, rnd, start=0):
    """Battlements: a low wall with teeth on it."""
    for x in range(x0, x1, 2):
        b.add(x, z, y, 2, 2, 6, rnd.choice(STONE), stud=(x - x0 + start) % 4 != 0)
    for x in range(x0 + start, x1 - 1, 4):
        b.add(x, z, y + 6, 2, 2, 4, rnd.choice(STONE))


def flag(m, x, y, z, w, h, face=0):
    """A crimson banner with a golden flame, hung on a wall."""
    T = at(x, y, z) @ rot('Y', face)
    tint(m, GOLD)
    m.cyl(.045, -w / 2 - .14, w / 2 + .14, 10, bevel=.01, matrix=T @ rot('Z', 90))
    tint(m, CRIMSON)
    m.prism(
        [(-w / 2, 0), (-w / 2, -h), (0, -h - w * .42), (w / 2, -h), (w / 2, 0)], .02, .06, bevel=.01,
        matrix=T @ rot('Y', -90) @ scale(-1, 1, 1),
    )
    tint(m, GOLD)
    k = w * .3
    m.prism(
        [
            (-k * .75, -.25 * k), (-k, .5 * k), (-k * .35, 1.3 * k), (-k * .3, .8 * k), (k * .05, 2.1 * k),
            (k * .45, 1 * k), (k * .6, 1.45 * k), (k, .4 * k), (k * .7, -.25 * k),
        ],
        .05, .085, bevel=.008, matrix=T @ at(0, -h * .62, 0) @ rot('Y', -90) @ scale(-1, 1, 1),
    )


def drum(m, x, z, r, y0, y1, rnd, n, course=.84, colors=STONE):
    y = y0
    while y < y1 - .01:
        t = min(course, y1 - y)
        tint(m, rnd.choice(colors))
        m.cyl(r + rnd.choice((0, 0, .025)), y, y + t, n, bevel=.018, matrix=at(x, 0, z), bottom=False)
        y += t


def spire(m, x, z, r, y, h, rnd, n, pennant=True):
    """A flared drum, battlements and a steep slate roof."""
    M = at(x, 0, z)
    tint(m, STONE[2])
    m.lathe([(r, y - .5), (r * 1.2, y), (r * 1.2, y + .3), (0, y + .3)], n, matrix=M)
    k = max(8, n // 3)
    for i in range(k):
        a = i / k * math.tau
        tint(m, STONE[i % 3])
        w = r * 1.2 * math.pi / k * .55
        m.box(-w, w, y + .3, y + .95, -r * 1.21, -r * 1.21 + .3, bevel=.02, matrix=M @ rot('Y', math.degrees(a)))
    tint(m, STONE[0])
    m.cyl(r * .86, y + .3, y + 1.15, n, bevel=.01, matrix=M)
    rows = 7
    for i in range(rows):
        a, b = i / rows, (i + 1) / rows
        f = lambda t: r * 1.12 * (1 - t) ** 1.12
        tint(m, SLATE[i % 3])
        m.lathe(
            [(f(a) * .97, y + 1.1 + h * a), (f(a) + .05, y + 1.1 + h * a), (max(.02, f(b)), y + 1.1 + h * b)], n,
            matrix=M,
        )
    tint(m, GOLD)
    m.ball(.16, matrix=at(x, y + 1.15 + h, z), seg=14, rings=8)
    m.cyl(.035, y + 1.1 + h, y + 2.6 + h, 8, bevel=.005, matrix=M)
    if pennant:
        tint(m, CRIMSON)
        m.prism([(0, .0), (1.25, .28), (0, .56)], -.02, .02, bevel=.006, matrix=at(x, y + 1.95 + h, z) @ rot('Y', 20))


def torch(m, x, y, z, face=0):
    T = at(x, y, z) @ rot('Y', face)
    tint(m, IRON)
    m.box(-.05, .05, -.3, .3, -.06, .04, bevel=.01, matrix=T)
    m.lathe([(0, 0), (.09, .02), (.17, .2), (.14, .2), (0, .08)], 12, matrix=T @ at(0, .08, -.26))
    m.rod(tuple(T @ Vector((0, 0, 0))), tuple(T @ Vector((0, .12, -.26))), .025, 'plastic', 6)
    tint(m, 0xFFB347)
    m.lathe([(0, 0), (.1, .06), (.115, .16), (.05, .36), (0, .52)], 10, 'glow', T @ at(0, .22, -.26))


def slit(m, x, y, z, face=0, lit=False):
    window(m, x, y, z, face, .26, .95, lit)
