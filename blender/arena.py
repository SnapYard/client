"""Four forts that are the same but for their colors, the bridges over the moat between them, and what is left to
hide behind.
Sizes must match BUILDINGS in src/core/scenery.ts. The front of a fort faces -z.
"""
import random
from kit import *
from parts import at, rot
from scenery import Bricks, emit
from castle_shapes import S, P, STONE, PLINTH, GOLD, WOOD, IRON, tint, scale, skin, side, crown, drum, torch, slit

TEAMS = dict(
    blue=((0x0B57AE, 0x1467C4, 0x0A4A96), 0x0B57AE), red=((0xB0170F, 0xC4271A, 0x98130C), 0xB4140C),
    green=((0x12863A, 0x1A9A48, 0x0E7030), 0x12863A), yellow=((0xE8AE08, 0xF9BD04, 0xD69C06), 0xF0B206),
)


def banner(m, x, y, z, w, h, color, face=0):
    """A long swallow-tailed banner with a gold star brick, hung on a wall."""
    T = at(x, y, z) @ rot('Y', face)
    tint(m, GOLD)
    m.cyl(.06, -w / 2 - .18, w / 2 + .18, 12, bevel=.015, matrix=T @ rot('Z', 90))
    tint(m, color)
    m.prism(
        [(-w / 2, 0), (-w / 2, -h), (0, -h + w * .3), (w / 2, -h), (w / 2, 0)], .02, .07, bevel=.012,
        matrix=T @ rot('Y', -90) @ scale(-1, 1, 1),
    )
    pts = [
        (
            math.sin(i * math.pi / 5) * w * (.3 if i % 2 == 0 else .13),
            math.cos(i * math.pi / 5) * w * (.3 if i % 2 == 0 else .13),
        )
        for i in range(10)
    ]
    tint(m, GOLD)
    m.prism(pts, .06, .1, bevel=.008, matrix=T @ at(0, -h * .4, 0) @ rot('Y', -90) @ scale(-1, 1, 1))


def roof(m, x, z, r, y, h, colors, n):
    """A steep brick roof in the team's color, on a battlemented drum."""
    M = at(x, 0, z)
    tint(m, STONE[2])
    m.lathe([(r, y - .5), (r * 1.2, y), (r * 1.2, y + .3), (0, y + .3)], n, matrix=M)
    for i in range(10):
        a = i / 10 * 360
        w = r * .2
        tint(m, STONE[i % 3])
        m.box(-w, w, y + .3, y + .9, -r * 1.2, -r * 1.2 + .3, bevel=.02, matrix=M @ rot('Y', a))
    f = lambda t: r * 1.1 * (1 - t) ** 1.1
    for i in range(7):
        a, b = i / 7, (i + 1) / 7
        tint(m, colors[i % 3])
        m.lathe(
            [(f(a) * .97, y + 1 + h * a), (f(a) + .05, y + 1 + h * a), (max(.02, f(b)), y + 1 + h * b)], n, matrix=M
        )
    tint(m, GOLD)
    m.ball(.17, matrix=at(x, y + 1.05 + h, z), seg=14, rings=8)


def fort(name):
    """44 by 28 studs and 24 plates high. A wide stair in front, and one up each flank from behind."""
    colors, cloth = TEAMS[name]
    rnd = random.Random(31)
    b = Bricks()
    b.add(-20, -12, 0, 40, 26, 23, STONE[2], stud=False)
    for x0, x1 in ((-22, -7), (7, 22)):
        skin(b, x0, x1, -14, 0, 6, rnd, 4, colors=PLINTH)
        skin(b, x0, x1, -14, 6, 24, rnd)
        crown(b, x0, x1 - (x1 - x0) % 2, -14, 24, rnd)
    b.add(-7, -14, 0, 14, 2, 24, STONE[1], stud=False)
    for x in (-22, 20):
        side(b, x, -12, 14, 0, 24, rnd)
        for z in (-12, -10, -8, 2, 4, 6):
            b.add(x, z, 24, 2, 2, 6, rnd.choice(STONE), stud=z % 4 == 0)
    for x in range(-20, 20, 4):
        for z in range(-12, 14, 4):
            b.add(x, z, 23, 4, min(4, 14 - z), 1, (0xC9CDD0, 0xD6D9DB)[(x // 4 + z // 4) % 2], stud=False)
    # Stairs. A runner of the team's color goes up the middle of the wide one.
    for i in range(12):
        z = -38 + 2 * i
        for x, w, c in ((-7, 4, PLINTH[i % 2]), (-3, 6, colors[i % 2]), (3, 4, PLINTH[(i + 1) % 2])):
            b.add(x, z, 2 * i, w, 2, 2, c, stud=False)
        if i:
            b.add(-7, z, 0, 14, 2, 2 * i, STONE[i % 3], stud=False)
        for x in (-28, 22):
            b.add(x, 24 - 2 * i, 2 * i, 6, 2, 2, PLINTH[i % 2], stud=False)
            i and b.add(x, 24 - 2 * i, 0, 6, 2, 2 * i, STONE[(i + 1) % 3], stud=False)
    for x in (-28, 22):
        b.add(x, -6, 0, 6, 8, 23, STONE[0], stud=False)
        b.add(x, -6, 23, 6, 8, 1, PLINTH[2], stud=False)
    # The wall behind the flag.
    b.add(-12, 12, 24, 24, 2, 35, STONE[2], stud=False)
    skin(b, -14, 14, 10, 24, 60, rnd)
    skin(b, -14, 14, 14, 24, 60, rnd, deep=1)
    crown(b, -14, 14, 10, 60, rnd)

    def more(m, lod):
        n = 30 if not lod else 14
        tint(m, PLINTH[1])
        m.box(-22 * S, 22 * S, -1.4, 0, -14 * S, 14 * S, bevel=0)
        m.box(-7 * S, 7 * S, -1.4, 0, -38 * S, -14 * S, bevel=0)
        for s in (-1, 1):
            m.box(min(s * 22, s * 28) * S, max(s * 22, s * 28) * S, -1.4, 0, -6 * S, 26 * S, bevel=0)
            drum(m, s * 6.3, 3.6, 1.5, 0, 10.6, rnd, n)
            roof(m, s * 6.3, 3.6, 1.5, 10.6, 4.4, colors, n)
            for y in (5.2, 7.8):
                slit(m, s * 6.3, y, 2.08, 0, True)
            banner(m, s * 5.1, 3.1, -14 * S - .04, 1.7, 2.5, cloth)
            torch(m, s * 3.1, 2.4, -14 * S - .04)
            torch(m, s * 3.9, 5.1, 10 * S - .04)
            banner(m, s * 3.2, 7.6, 15 * S + .04, 1.5, 3.6, cloth, 180)
        banner(m, 0, 8.0, 10 * S - .05, 3.6, 4.1, cloth)

    emit(f'fort-{name}0', b, more, 1.4)


def bridge():
    """Stone, 16 studs wide and 52 long along z, climbing 8 plates to the middle, where the parapet has gone."""
    rnd = random.Random(7)
    b = Bricks()
    for i in range(8):
        for z in (-26 + 2 * i, 24 - 2 * i):
            for x in range(-8, 8, 4):
                b.add(x, z, i, 4, 2, 1, PLINTH[(i + x // 4) % 3], stud=False)
            b.add(-8, z, i - 4, 16, 2, 4, STONE[i % 3], stud=False)
            for x in (-8, 7):
                b.add(x, z, i + 1, 1, 2, 5 if i < 7 else 3, rnd.choice(STONE), stud=i % 2 == 0)
    for z in range(-10, 10, 4):
        for x in range(-8, 8, 4):
            b.add(x, z, 7, 4, 4, 1, PLINTH[(x // 4 + z // 4) % 3], stud=False)
    b.add(-8, -10, 3, 16, 20, 4, STONE[2], stud=False)
    for z in (-10, 8):
        for x in (-8, 7):
            b.add(x, z, 8, 1, 2, 2, rnd.choice(STONE))
    # Piers, with stepped arches between them.
    for z in (-2, -18, 14):
        b.add(-7, z, -40, 14, 4, 43 if z == -2 else 38, STONE[1], stud=False)
        for k in range(3):
            b.add(
                -7, z - 2 - 2 * k if z > -10 else z - 2, (3 if z == -2 else -2) - 3 * (3 - k), 14, 2, 3 * (3 - k),
                STONE[k], stud=False,
            ) if z == -2 else None
            b.add(-7, z + 4 + 2 * k, 3 - 3 * (3 - k), 14, 2, 3 * (3 - k), STONE[k], stud=False) if z == -2 else None
    emit('bridge0', b, None, 1.4)


def cover():
    """What is left of a wall, 10 studs long."""
    rnd = random.Random(4)
    b = Bricks()
    skin(b, -5, 5, -1, 0, 6, rnd, 4, colors=PLINTH)
    skin(b, -5, 3, -1, 6, 9, rnd, 4)
    b.add(-5, -1, 9, 2, 2, 1, STONE[1])
    b.add(-3, -1, 9, 4, 2, 3, STONE[0])
    b.add(1, -1, 9, 2, 2, 1, STONE[2])
    b.add(3, -1, 6, 2, 2, 3, STONE[1])
    b.add(-7, 0, 0, 2, 2, 3, STONE[2])
    b.add(4, 1, 0, 2, 1, 1, STONE[0])
    emit('cover0', b, None, .8)


def pillar():
    rnd = random.Random(6)
    b = Bricks()
    b.add(-3, -3, 0, 6, 6, 3, PLINTH[0], stud=False)
    for i in range(9):
        b.add(-2, -2, 3 + i * 3, 4, 4, 3, STONE[(i * 2) % 3], stud=False)
    b.add(-2, -2, 30, 4, 2, 3, STONE[1])
    b.add(-2, 0, 30, 2, 2, 1, STONE[2])
    b.add(3, 1, 0, 3, 2, 3, STONE[0])
    emit('pillar0', b, None, .9)


def stand(m, lod):
    """Holds a flagpole up. The top is .5 m from the floor."""
    n = 36
    tint(m, PLINTH[0])
    m.lathe([(1.15, 0), (1.15, .14), (.95, .18), (.92, .34), (.72, .38), (.5, .5), (0, .5)], n)
    tint(m, GOLD)
    m.torus(.94, .045, n, 8, matrix=at(0, .3, 0))
    m.lathe([(.16, .48), (.16, .72), (.09, .76), (0, .76)], 18)


def pole(m, lod):
    """The foot is at 0, the top at 2.9 m. The cloth is made in src/render/contest.ts."""
    tint(m, WOOD[1])
    m.cyl(.045, 0, 2.8, 12, bevel=.01)
    tint(m, GOLD)
    m.cyl(.06, 1.35, 1.42, 12, bevel=.01)
    m.cyl(.06, 2.7, 2.78, 12, bevel=.01)
    m.lathe([(0, 2.78), (.1, 2.86), (.06, 2.98), (0, 3.16)], 12)


def build():
    for name in TEAMS:
        fort(name)
    bridge()
    cover()
    pillar()
    for name, f in (('stand', stand), ('pole', pole)):
        m = Mesh()
        f(m, 0)
        m.finish(f'arena-{name}@0', tinted=True, samples=24, reach=.5)
