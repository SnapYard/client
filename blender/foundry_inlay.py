"""The back of the great regulator and the pressure gallery on the two sides of the hall."""
from works_foundry import *


def gauge(m, n):
    # A different readout on each dial. A contrasting red danger zone points up and right.
    m.head(INK, 0, 0, 0, .383, .16, PAINT, 20)
    m.head(BRASS, 0, 0, .07, .342, .14, METAL, 20)
    m.head(PORCELAIN, 0, 0, .14, .293, .03, DECAL, 20)
    for i in range(9):
        a = pi * (i - 1) / 6
        m.put(RED if i < 3 else NAVY, .227*cos(a), .227*sin(a), .163, .062, .031, .02, 0, DECAL, turn(a))
    a = (.22 + n * .23) * pi
    m.bar(RED, (.0, .0, .18), (.227*cos(a), .227*sin(a), .18), .026, PAINT, 6)
    m.head(NAVY, 0, 0, .19, .065, .035, METAL, 8)


def gallery(m, side):
    for i in range(6):
        wall = at(6 * side, 0, -5.8 + i * 2.25) @ yaw(-side * pi / 2)
        m.parent = wall
        for y in (2.61, 4.22, 5.48):
            m.put(PETROL, 0, y, -.014, .071, 1.067, .094, .01)
            m.put(BRASS, 0, y + .18, .01, 1.843, .05, .1, .008, METAL)
        m.put(NAVY, 0, 3.476, .026, 2.122, .457, .14)
        m.put(COPPER, 0, 3.472, .097, 2.124, .197, .07, .01, METAL)
        for sign_x in (-1, 1):
            m.head(HONEY, .655 * sign_x, 3.48, .148, .061, .051, METAL, 6)
        m.parent = wall @ at(0, 3.462, .18)
        gauge(m, i % 3)
        # Pierced iron balustrade with contrasting diamond bosses.
        m.parent = wall
        for x in (-.84, 0, .84):
            m.put(NAVY, x, 6.84, .32, .1, .83, .094, .007)
            m.head(HONEY, x, 7.16, .405, .067, .06, METAL, 8)
        for x in (-.42, .42):
            m.put(RED, x, 6.815, .304, .468, .468, .097, .024, PAINT, turn(pi / 4))
            m.put(HONEY, x, 6.815, .362, .272, .272, .084, .012, METAL, turn(pi / 4))
        m.put(BRONZE, 0, 6.452, .28, 2.25, .102, .235, .012, METAL)
        m.put(BRASS, 0, 7.236, .28, 2.25, .087, .255, .014, METAL)


def details():
    m = Shop()
    for s in (-1, 1):
        gallery(m, s)
    m.parent = Matrix.Identity(4)
    # A twenty-four-hour index around the exposed brass gear train.
    for r, z, color in [(3.41, -7.08, BRONZE), (3.26, -6.99, BRASS), (3.16, -6.93, NAVY), (2.712, -6.86, PETROL)]:
        m.head(color, 0, 6.4, z, r, .16, METAL if color in (BRASS, BRONZE) else PAINT, 48)
    m.halo(COPPER, 0, 6.4, -6.72, 2.19, .056, METAL, n=48)
    for n in range(48):
        a = tau * n / 48
        m.put(HONEY if n % 2 == 0 else BRONZE, 2.939*cos(a), 6.4 + 2.939*sin(a), -6.83,
              .347 if n % 2 == 0 else .186, .098, .086, .019, METAL, turn(a))
    for s in (-1, 1):
        for y in (9.98, 10.41):
            m.bar(COPPER, (.424*s, y, -7.01), (4.73*s, y, -7.01), .102)
        for i in range(3):
            m.head(HONEY, s * (3.22 + .46 * i), 8.94 - i * .474, -6.93, .118, .16, METAL, 8)
    m.done('worksDetail')
