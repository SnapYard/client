"""The white castle, in pieces that repeat, and the machines its defenders buy (castle_machines.py). Sizes must match
BUILDINGS in src/core/scenery.ts and the joints in src/render/castle.ts. The outside of every wall faces -z.
"""
import random
from castle_shapes import *
from castle_machines import *
from scenery import Bricks, emit


# ---------------------------------------------------------------- walls. A rampart is 30 studs long, 10 deep and its
# walk is 48 plates up.

def rampart():
    rnd = random.Random(3)
    b = Bricks()
    b.add(-15, -3, 0, 30, 6, 47, STONE[2], stud=False)
    for z in (-5, 3):
        skin(b, -15, 15, z, 0, 9, rnd, 6, colors=PLINTH)
        skin(b, -15, 15, z, 9, 48, rnd)
    for x in range(-15, 15, 2):
        for z in (-3, -1, 1):
            b.add(x, z, 47, 2, 2, 1, PLINTH[(x + z) % 3])
    crown(b, -15, 15, -5, 48, rnd)

    def more(m, lod):
        tint(m, PLINTH[1])
        m.box(-15 * S, 15 * S, -1.4, 0, -1.75, 1.75, bevel=0)
        for x in (-3.4, 0, 3.4):
            slit(m, x, 3.4, -1.75)
        tint(m, STONE[2])
        [m.box(x - .22, x + .22, 0, 5.1, -2.15, -1.7, bevel=.03) for x in (-5.05, 5.05)]
        [m.prism([(-2.15, 5.1), (-1.7, 5.9), (-1.7, 5.1)], x - .22, x + .22, bevel=.02) for x in (-5.05, 5.05)]
        flag(m, 1.7, 5.95, -1.79, 1.15, 2.3)
        torch(m, -1.7, 3.5, 1.79, 180)
        torch(m, -1.7, 3.6, -1.79)

    emit('rampart0', b, more, 1.4)


def stair():
    """24 steps of two studs along x, then a landing. Rises toward +x."""
    rnd = random.Random(5)
    b = Bricks()
    for i in range(24):
        b.add(-27 + 2 * i, -3, 2 * i, 2, 6, 2, PLINTH[i % 2], stud=False)
    for i in range(1, 24):
        b.add(-27 + 2 * i, -3, 0, 2, 6, 2 * i, rnd.choice(STONE), stud=False)
    b.add(21, -3, 0, 6, 6, 47, STONE[2], stud=False)
    b.add(21, -3, 47, 6, 6, 1, PLINTH[1], stud=False)

    def more(m, lod):
        tint(m, PLINTH[1])
        m.box(-27 * S, 27 * S, -1.4, 0, -3 * S, 3 * S, bevel=0)

    emit('stair0', b, more, 1.1)


def bastion():
    """The big round towers at the ends of the wall."""

    def more(m, lod):
        rnd = random.Random(8)
        n = 40 if not lod else 16
        tint(m, PLINTH[1])
        m.lathe([(3.3, -1.4), (3.3, .9), (2.75, 1.5), (0, 1.5)], n)
        drum(m, 0, 0, 2.7, 1.5, 13, rnd, n)
        spire(m, 0, 0, 2.7, 13.4, 7.5, rnd, n)
        for i in range(6):
            a = i * 60 + 30
            slit(
                m, math.sin(math.radians(a)) * -2.7, 4 + (i % 3) * 2.6, math.cos(math.radians(a)) * -2.7, a,
                i % 2 == 0,
            )
        flag(m, 0, 10.6, -2.74, 1.5, 3.4)

    emit('bastion0', Bricks(), more, 1.6)


def gatehouse():
    """40 studs wide, 16 deep. The way through is 22 studs wide and 60 plates high."""
    rnd = random.Random(11)
    b = Bricks()
    for x0 in (-20, 11):
        b.add(x0 + 2, -6, 0, 5, 12, 86, STONE[2], stud=False)
        for z in (-8, 6):
            skin(b, x0, x0 + 9, z, 0, 9, rnd, 3, colors=PLINTH)
            skin(b, x0, x0 + 9, z, 9, 87, rnd, 3)
        side(b, x0, -6, 6, 0, 87, rnd)
        side(b, x0 + 7, -6, 6, 0, 87, rnd)
    b.add(-11, -6, 63, 22, 12, 23, STONE[2], stud=False)
    for z in (-8, 6):
        skin(b, -11, 11, z, 60, 87, rnd)
    b.add(-11, -6, 60, 22, 12, 3, WOOD[2], stud=False)
    for x in range(-20, 20, 2):
        for z in range(-6, 8, 2):
            b.add(x, z, 87, 2, 2, 1, PLINTH[(x // 2 + z // 2) % 3], stud=False)
    crown(b, -20, 20, -8, 88, rnd)
    crown(b, -20, 20, 6, 88, rnd)

    def more(m, lod):
        n = 32 if not lod else 14
        tint(m, PLINTH[1])
        [m.box(x * S, (x + 9) * S, -1.4, 0, -2.8, 2.8, bevel=0) for x in (-20, 11)]
        # An arch of gold-edged stones around the way in.
        tint(m, GOLD)
        m.box(-3.95, 3.95, 8.2, 8.42, -2.92, -2.7, bevel=.03)
        for x in (-3.95, 3.95):
            m.box(x - .11, x + .11, 0, 8.42, -2.92, -2.7, bevel=.03)
        for i in range(9):
            x = (i - 4) * .86
            tint(m, STONE[i % 2])
            m.box(x - .4, x + .4, 8.45, 9.3 + (.35 if i == 4 else 0), -3.0, -2.7, bevel=.04)
        for x in (-6.1, 6.1):
            tint(m, PLINTH[1])
            m.lathe([(1.7, -1.4), (1.7, .9), (1.4, 1.3), (0, 1.3)], n, matrix=at(x, 0, -2.4))
            drum(m, x, -2.4, 1.36, 1.3, 15, rnd, n)
            spire(m, x, -2.4, 1.36, 15.4, 5.6, rnd, n)
            [slit(m, x, y, -3.76, 0, True) for y in (5, 10.6)]
        flag(m, 0, 12.1, -2.86, 1.9, 1.5)
        for x in (-4.45, 4.45):
            torch(m, x, 3.3, -2.84)
            torch(m, x, 3.3, 2.84, 180)
        for x in (-2.6, 2.6):
            flag(m, x, 11.6, 2.86, 1.2, 1.7, 180)

    emit('gatehouse0', b, more, 1.6)


# ---------------------------------------------------------------- the terrace, its stair, and the keep behind

def terrace():
    """100 by 40 studs and 30 plates high, with a stair 28 studs wide coming down 30 studs in front (toward -z)."""
    rnd = random.Random(17)
    b = Bricks()
    b.add(-48, -18, 0, 96, 38, 29, STONE[2], stud=False)
    skin(b, -50, -14, -20, 0, 30, rnd)
    skin(b, 14, 50, -20, 0, 30, rnd)
    side(b, -50, -18, 20, 0, 30, rnd)
    side(b, 48, -18, 20, 0, 30, rnd)
    for x in range(-48, 48, 4):
        for z in range(-18, 20, 4):
            n = min(4, 20 - z)
            b.add(x, z, 29, 4, n, 1, (0xC9CDD0, 0xD6D9DB)[(x // 4 + z // 4) % 2], stud=False)
    crown(b, -50, -14, -20, 30, rnd)
    crown(b, 14, 50, -20, 30, rnd, 2)
    for i in range(15):
        for x in range(-14, 14, 4):
            b.add(x, -50 + 2 * i, 2 * i, 4, 2, 2, PLINTH[(i + x // 4) % 2], stud=False)
        if i:
            b.add(-14, -50 + 2 * i, 0, 28, 2, 2 * i, STONE[i % 3], stud=False)
    b.add(-14, -20, 0, 28, 2, 30, STONE[1], stud=False)

    def more(m, lod):
        tint(m, PLINTH[1])
        m.box(-50 * S, 50 * S, -1.4, 0, -20 * S, 20 * S, bevel=0)
        for s in (-1, 1):
            tint(m, STONE[0])
            m.prism(
                [(-50 * S, 0), (-50 * S, .8), (-20 * S, 5), (-18.5 * S, 5), (-18.5 * S, 0)], s * 14.9 * S - .3,
                s * 14.9 * S + .3, bevel=.03,
            )
            for i in range(3):
                z = -48 + i * 13
                tint(m, GOLD)
                y = .9 + (z + 50) / 30 * 4.2
                m.ball(.3, matrix=at(s * 14.9 * S, y + .25, z * S), seg=18, rings=10)
            for x in (8.5, 13.5):
                flag(m, s * x, 3.7, -20 * S - .04, 1.4, 2.0)
                torch(m, s * (x - 2.4), 2.6, -20 * S - .04)

    emit('terrace0', b, more, 1.4)


def keep():
    """60 by 40 studs. White, and far taller than anything else for miles."""
    rnd = random.Random(23)
    b = Bricks()

    def block(w, d, y0, y1, z=0, long=6, tall=6):
        x0 = -w // 2
        z0 = z - d // 2
        b.add(x0 + 2, z0 + 2, y0, w - 4, d - 4, y1 - y0 - 1, STONE[2], stud=False)
        skin(b, x0, x0 + w, z0, y0, y1, rnd, long, tall)
        skin(b, x0, x0 + w, z0 + d - 2, y0, y1, rnd, long, tall)
        side(b, x0, z0 + 2, z0 + d - 2, y0, y1, rnd, long, tall)
        side(b, x0 + w - 2, z0 + 2, z0 + d - 2, y0, y1, rnd, long, tall)
        for x in range(x0, x0 + w, 4):
            for q in range(z0, z0 + d, 4):
                b.add(x, q, y1, 4, min(4, z0 + d - q), 1, PLINTH[(x // 4 + q // 4) % 3], stud=False)
        crown(b, x0, x0 + w, z0, y1 + 1, rnd)
        crown(b, x0, x0 + w, z0 + d - 2, y1 + 1, rnd)
        for q in range(z0 + 2, z0 + d - 2, 4):
            [b.add(x, q, y1 + 1, 2, 2, 9, rnd.choice(STONE)) for x in (x0, x0 + w - 2)]

    block(60, 40, 0, 108)
    block(40, 28, 109, 181, 2)
    block(22, 18, 182, 260, 3)

    def more(m, lod):
        n = 32 if not lod else 14
        tint(m, PLINTH[1])
        m.box(-30 * S, 30 * S, -6, 0, -20 * S, 20 * S, bevel=0)
        for x in (-10.5, 10.5):
            for z in (-7, 7):
                drum(m, x, z, 2.1, -6 if z > 0 else 0, 22, rnd, n, 1.26)
                spire(m, x, z, 2.1, 22.4, 8, rnd, n)
            slit(m, x, 13, -9.1, 0, True)
            slit(m, x, 18, -9.1, 0, True)
        for x in (-7, 7):
            for z in (-3.6, 5.6):
                drum(m, x, z, 1.35, 15, 31, rnd, n, 1.26)
                spire(m, x, z, 1.35, 31.4, 6.5, rnd, n)
        drum(m, 0, 1.05, 2.6, 36, 47, rnd, n, 1.26)
        spire(m, 0, 1.05, 2.6, 47.5, 12, rnd, n)
        for i in range(8):
            a = i * 45
            slit(m, math.sin(math.radians(a)) * -2.6, 41, 1.05 + math.cos(math.radians(a)) * -2.6, a, True)
        for x in (-7.2, -4.4, 4.4, 7.2):
            for y in (5, 10.2):
                window(m, x, y, -7, 0, .5, 1.7)
        for x in (-4.6, -1.6, 1.6, 4.6):
            window(m, x, 18, -4.2, 0, .5, 1.9)
        for x in (-2, 2):
            window(m, x, 28.5, -2.1, 0, .5, 1.8)
        # Doors twice as tall as a troll, with a round window over them.
        tint(m, GOLD)
        m.prism(
            [(-2.1, 0), (-2.1, 4.6), (-1.5, 5.9), (0, 6.7), (1.5, 5.9), (2.1, 4.6), (2.1, 0)], -7.3, -6.95, bevel=.05,
            matrix=rot('Y', -90) @ scale(1, 1, 1),
        )
        for s in (-1, 1):
            tint(m, WOOD[0])
            m.prism(
                [(s * .03, 0), (s * .03, 6.3), (s * 1.4, 5.65), (s * 1.88, 4.5), (s * 1.88, 0)], -7.4, -7.1,
                bevel=.03, matrix=rot('Y', -90),
            )
            [
                (tint(m, IRON), m.box(s * .95 - .85, s * .95 + .85, y, y + .16, -7.48, -7.36, bevel=.02))
                for y in (.9, 2.6, 4.2)
            ]
        tint(m, GOLD)
        m.cyl(1.35, -.1, .1, n, bevel=.04, matrix=at(0, 9.6, -7.05) @ rot('X', 90))
        tint(m, 0xFFC76B)
        m.cyl(1.1, 0, .06, n, 'glow', .01, matrix=at(0, 9.6, -7.12) @ rot('X', -90))
        tint(m, GOLD)
        for i in range(4):
            m.box(-1.15, 1.15, -.05, .05, -.05, .05, bevel=.01, matrix=at(0, 9.6, -7.2) @ rot('Z', i * 45))
        for x in (-3.4, 3.4):
            flag(m, x, 13.6, -7.05, 1.9, 6.4)
        flag(m, 0, 24.6, -4.26, 2.2, 5.2)
        for x in (-2.9, 2.9):
            torch(m, x, 3.1, -7.05)

    emit('keep0', b, more, 2)


def cottage():
    for v, (coat, roof) in enumerate(((0xE8DCC0, 0x9C3B22),)):
        rnd = random.Random(31 + v)
        b = Bricks()
        b.add(-6, -4, 0, 12, 8, 14, coat, stud=False)
        for z in (-6, 4):
            skin(b, -8, 8, z, 0, 3, rnd, 4, colors=PLINTH)
            skin(b, -8, 8, z, 3, 15, rnd, 4, colors=(coat, 0xF1E7CF))
        for x in (-8, 6):
            side(b, x, -4, 4, 0, 15, rnd, 4, colors=(coat, 0xF1E7CF))

        def more(m, lod):
            for i in range(6):
                tint(m, (roof, 0xB0482B)[i % 2])
                [
                    m.box(
                        -3.05, 3.05, 2.1 + i * .36, 2.5 + i * .36, s * (2.45 - i * .4) - .25,
                        s * (2.45 - i * .4) + .25, bevel=.02,
                    )
                    for s in (-1, 1)
                ]
            tint(m, coat)
            [m.prism([(-2.0, 2.1), (0, 4.0), (2.0, 2.1)], x - .1, x + .1, bevel=.01) for x in (-2.7, 2.7)]
            tint(m, PLINTH[0])
            m.box(1.3, 1.9, 2.6, 5, .5, 1.1, bevel=.03)
            tint(m, WOOD[0])
            m.box(-.5, .5, 0, 1.7, -2.2, -2.05, bevel=.03)
            [window(m, x, .9, -2.1, 0, .6, .7) for x in (-1.75, 1.75)]
            [window(m, x, .9, 2.1, 180, .6, .7) for x in (-1.5, 1.5)]

        emit(f'cottage{v}', b, more, .9)


def build():
    for f in (rampart, stair, bastion, gatehouse, terrace, keep, cottage):
        f()
    for name, f, reach in (
        ('portcullis', portcullis, .6), ('beacon', beacon, 1), ('ladder', ladder, .4),
        ('ballista-base', ballista_base, .5), ('ballista-bow', ballista_bow, .4),
        ('cauldron-base', cauldron_base, .5), ('cauldron-pot', cauldron, .5), ('stakes', stakes, .6),
        ('font', font, .7), ('plot', plot, .3), ('bolt', bolt, .2),
    ):
        emit(f'castle-{name}', Bricks(), f, reach, lods=(0,), ground_bottom=False)
