"""The hall's floor: a street of pale flags for what is wheeled out, planks on both sides of it for those who work, and the wind's rose
inlaid where everybody crosses."""
import bmesh
from skyworks_kit import *
from skyworks_testbay import marks, roundels
from temple_flat import flatten

LANE = 10.3  # half the width of the street: a wing's, and room beside it
EDGE = LANE + .34


def taxi_line(c, T, a, b, up=.006):
    for w, col, h in ((.27, 'night', up), (.17, 'sunny', up + .005)): c.sheet(T, [(-w, a), (w, a), (w, b), (-w, b)], h, col)


def level(c, z0, z1):
    """Cuts all that is laid on the floor from z0 to z1 into one sheet: nothing stands out of it, and the land shows nowhere."""
    def low(f):
        p = f.calc_center_median()
        return f.normal.y > .95 and FLOOR < p.y < FLOOR + .12 and z0 < p.z < z1
    flatten(c.m, .05, low)
    # What was left standing of the edges of the inlays.
    c.m.bm.normal_update()
    rest = [f for f in c.m.bm.faces if not low(f) and all(LAID - .03 < v.co.y < LAID + .12 and z0 < v.co.z < z1 and abs(v.co.x) < CLEAR + .5 for v in f.verts)]
    bmesh.ops.delete(c.m.bm, geom=rest, context='FACES')


def flags(c):
    """Flags in rows of three widths; the rose lies on them."""
    T, y = flat_at(LAID), 0
    x_, zc, r = ROSE
    hole = r + .55
    c.sheet(T, [(-LANE, 0), (LANE, 0), (LANE, LONG), (-LANE, LONG)], 0, 'ash4') if not c.lod else c.sheet(T, [(-HALF, 0), (HALF, 0), (HALF, LONG), (-HALF, LONG)], 0, 'pavé')
    if c.lod: return
    n = round(LONG / 1.12)
    for j in range(n):
        a, b = LONG * j / n, LONG * (j + 1) / n
        m = (11, 10, 12)[j % 3]
        for i in range(m):
            p, q = -LANE + 2 * LANE * i / m, -LANE + 2 * LANE * (i + 1) / m
            far = max(math.hypot(u, v + zc) for u in (p, q) for v in (a, b))
            if far < hole: continue
            col = c.rnd.choice(('pavé', 'ash2', 'pavé', 'ash', 'ash4'))
            c.board(T, p, q, a, b, 0, col, 'ash4', .02)  # those at the rose run on under its rim
    # Rails of brass with a dark strip between them along the street, and rows of marks as on a runway at its mouth.
    for s in (-1, 1):
        x0, x1 = sorted((s * LANE, s * EDGE)); c.sheet(T, [(x0, 0), (x1, 0), (x1, LONG), (x0, LONG)], 0, 'night')
        for a in (LANE + .03, EDGE - .09): p, q = sorted((s * a, s * (a + .06))); c.sheet(T, [(p, 0), (q, 0), (q, LONG), (p, LONG)], .006, 'brass')
        for k in range(38): m = 1 + k * 1.4; c.sheet(T, [(s * (LANE + .17) + u, m + v) for u, v in ((-.05, 0), (0, -.14), (.05, 0), (0, .14))], .006, 'cream')
    for i in range(12):
        x = -LANE + .9 + i * (2 * LANE - 1.8) / 11; c.sheet(T, [(x - .27, .7), (x + .27, .7), (x + .27, 4.2), (x - .27, 4.2)], .008, 'cream')
    # The line that whatever is wheeled out keeps its nose on: from the shutter to the rose, and from the rose to the mouth.
    for a, b in ((.3, -zc - r - .6), (-zc + r + .6, LONG)): taxi_line(c, T, a, b)
    for z in (8.6, 11.2, 39.0, 41.6, 44.2):  # arrows that fly toward the sea
        for w, col, up in ((1.7, 'signal', .008),):
            for s in (-1, 1): p = [(0, z), (s * w, z + 1.1), (s * w, z + 1.7), (0, z + .6)]; c.sheet(T, p, up, col)


def planks(c):
    """Boards across, from the street to the walls."""
    if c.lod: return
    T = flat_at(LAID)
    for s in (-1, 1):
        x0, x1 = sorted((s * EDGE, s * HALF))
        n = round(LONG / .36)
        for i in range(n):
            a, b = LONG * i / n, LONG * (i + 1) / n
            cut = x0 + (x1 - x0) * (.32, .66, .5, .8, .2)[i * 2 % 5]
            for p, q in ((x0, cut), (cut, x1)): c.board(T, p, q, a, b, 0, DECK[c.rnd.randrange(6)], 'beam2')
    marks(c, T)


def rose(c):
    """It points north into the hall and south to the sea; the paler ring around it has a mark for each hour."""
    x, z, r = ROSE
    T = at(x, LAID, z) @ rot('X', -90)
    n = 64 if not c.lod else 24
    c.relief(T, disc(r + .55, n), .014, 'step', 0, -.01); c.relief(T, disc(r + .3, n), .02, 'brass', 0, -.01); c.relief(T, disc(r + .22, n), .026, 'step', 0, -.01)
    c.rose(T, r, .024, step=.005)
    if not c.lod:
        for i in range(8): c.kestrel(T @ rot('Z', 45 * i) @ at(0, r * .875, 0), .3, .03, body='brass', wing='brass', edge='bronze2', thick=.04)


def floor(c):
    flags(c); planks(c); rose(c); level(c, SHUT - 1, 1); roundels(c, flat_at(LAID))
