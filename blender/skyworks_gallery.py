"""The riggers' way up Kestrel Rock, as numbers: a gallery of planks from the grass beside the path up to the deck on stilts, on to the
lookout over the arch, and up the wing and the tower to a lookout under the lamp. skyworks_climb.py draws it, and skyworks_solid.py makes it
solid, both from what is here. All in the hall's own meters (skyworks_plan.py)."""
import functools
import math
import numpy as np
from skyworks_rock import AXIS, LOOKOUTS, MASSES, beds, between, solid, tilt

HALF, ROOM = .75, 2.3   # half as wide as the planks are long, and how much is free over them
APART = 2 * HALF + .25  # from the middle of one flight to that of the next, as long as one has no room to go over the other
LAND = 1.8              # how long a landing is
# The flights: along which side of the rock, from where to where, and between which heights. On the wing a place is how far south it is, on the
# tower the way it lies from the middle, in degrees from east to north.
WEST, EAST = LOOKOUTS[1], LOOKOUTS[0]
EDGE = WEST[2] - 2.6    # the open side of the deck on stilts
WAY = (('wing', 3.7, -26.4, 3.5, 9.2), ('wing', -26.4, EDGE, 9.2, WEST[1] + .06), ('wing', EDGE, -46, WEST[1] + .06, 27.4),
       ('tower', 219, 176, 28.6, 37), ('tower', 176, 236, 37, 48), ('tower', 236, 181, 48, 54.6), ('tower', 181, 229, 54.6, 61))


def place(side, s, d): return (-d, s) if side == 'wing' else (AXIS[0] + d * math.cos(math.radians(s)), AXIS[1] - d * math.sin(math.radians(s)))


def stands_in(x, y, z):
    """Whether there is stone at a place, as it is drawn."""
    y -= tilt(x, y, z)
    return solid(x, y, z)[0] + next((o for a, b, o, _ in beds() if a <= y < b), 0) > 0


@functools.lru_cache(None)
def face(side, s, y):
    """How far out the drawn rock comes at a place, from the feet of whoever walks there to over the head."""
    # On the tower not from so far out that it would find the wing.
    for d in np.arange(56 if side == 'wing' else between(MASSES[0], y)[2] + 5, 24 if side == 'wing' else 5, -.25):
        x, z = place(side, s, float(d))
        for e in (-.5, .3, 1.1, 1.9):
            q = y + e - tilt(x, y + e, z); out = next((o for a, b, o, _ in beds() if a <= q < b), 0)
            if solid(x, q, z)[0] + out > -.2: return float(d)
    return 24. if side == 'wing' else 5.


@functools.lru_cache(None)
def flights():
    """Each flight as its places, some two meters apart, on the middle of the planks: (x, y, z, the way out as x and z)."""
    laid, out = [], []
    for side, s0, s1, y0, y1 in WAY:
        near = 1 if side == 'wing' else math.degrees(1 / 18)
        n = round(abs(s1 - s0) / near / 1.0); t = [i / n for i in range(n + 1)]
        s, y = [s0 + (s1 - s0) * k for k in t], [y0 + (y1 - y0) * k for k in t]
        d = [max(face(side, round(p + e * near, 3), round(q, 2)) for e in (-1, 0, 1)) + HALF + .15 for p, q in zip(s, y)]
        if laid and laid[-1][0] == side:
            # Beside the flight before, on the outside of it, until there is room to go over.
            _, ps, py, pd = laid[-1]
            for i in range(n + 1):
                k = min(range(len(ps)), key=lambda k: abs(ps[k] - s[i]))
                if abs(ps[k] - s[i]) < 2 * near and y[i] - py[k] < ROOM + .5: d[i] = max(d[i], pd[k] + APART)
        # It begins at the gap in the wall along the steps.
        if not laid: d = [max(e, 40.72 - .38 * i) for i, e in enumerate(d)]
        # No sharper to and fro than one can walk along with a hand on the rail.
        for _ in range(6): d = [max(d[i], sum(d[max(0, i - 1):i + 2]) / len(d[max(0, i - 1):i + 2])) for i in range(n + 1)]
        for i in range(n): d[i + 1] = max(d[i + 1], d[i] - .3)
        for i in range(n, 0, -1): d[i - 1] = max(d[i - 1], d[i] - .3)
        laid.append((side, s, y, d))
    # The deck on stilts is where it is, so the flights that end there come in to it.
    for k, x in ((1, WEST[0] + 1.35), (2, WEST[0] - 1.35)):
        side, s, y, d = laid[k]; end = 0 if k == 2 else len(d) - 1
        for i in range(len(d)): d[i] = max(d[i], -x - .6 * abs(i - end)) if i != end else -x
    for side, s, y, d in laid:
        keep = [i for i in range(len(s)) if not i % 2 or i == len(s) - 1]
        if len(keep) > 2 and keep[-1] - keep[-2] == 1: keep.pop(-2)
        line = []
        for i in keep:
            x, z = place(side, s[i], d[i]); u, w = (-1, 0) if side == 'wing' else (math.cos(math.radians(s[i])), -math.sin(math.radians(s[i])))
            line.append((x, y[i], z, u, w))
        out.append(line)
    # From the wing straight over to the tower, as one flight.
    a, b = out[2][-1], out.pop(3)[1:]
    out[2] += [tuple((p + q) / 2 for p, q in zip(a, b[0]))] + b
    # And from the deck on stilts around the corner of the wing to the lookout over the arch.
    x, y, z = WEST; u, v, w = EAST
    corner = ((x + 1.45, y + .06, z + 2.6), (x + 1.5, y + .6, z + 4.4), (x + 3.0, y + 1.7, z + 6.6), (x + 5.2, y + 2.8, z + 8.7), (x + 7.6, y + 3.8, z + 10.1), (x + 9.6, y + 4.6, z + 11.1), (u - 1.75, v - .25, w - 3.6), (u - 1.2, v + .06, w - 2.3))
    way = lambda i: (lambda a, b: ((b[2] - a[2]) / math.hypot(b[0] - a[0], b[2] - a[2]), -(b[0] - a[0]) / math.hypot(b[0] - a[0], b[2] - a[2])))(corner[max(0, i - 1)], corner[min(len(corner) - 1, i + 1)])
    out.append([(*p, -way(i)[0], -way(i)[1]) for i, p in enumerate(corner)])
    return tuple(tuple(line) for line in out)


def bends(line):
    """How sharply a flight turns at each of its places, as half the angle of the bend, with a sign: over nought it turns away from the outside."""
    out = [0]
    for a, b, c in zip(line, line[1:], line[2:]):
        p, q = math.atan2(b[2] - a[2], b[0] - a[0]), math.atan2(c[2] - b[2], c[0] - b[0]); t = abs((q - p + math.pi) % math.tau - math.pi) / 2
        out.append(t if math.cos(q) * b[3] + math.sin(q) * b[4] < math.cos(p) * b[3] + math.sin(p) * b[4] else -t)
    return out + [0]


@functools.lru_cache(None)
def spans():
    """Its planks, from one place to the next, as (from, to, the way out, the sides that have a rail: 1 the outer, -1 the inner one). They stop
    short of a bend, so that what turns there is level: two slopes that meet at an angle leave a step on the inner side of it."""
    out = []
    for k, line in enumerate(flights()):
        short = [HALF * math.tan(abs(t)) for t in bends(line)]
        for i, (a, b) in enumerate(zip(line, line[1:])):
            a, b, u, w = np.array(a[:3]), np.array(b[:3]), (a[3] + b[3]) / 2, (a[4] + b[4]) / 2; d = b - a; d[1] = 0; d /= np.linalg.norm(d)
            l = u * -d[2] + w * d[0]; u, w = (-d[2], d[0]) if l > 0 else (d[2], -d[0]); a, b = a + d * short[i], b - d * short[i + 1]
            # A second rail wherever the rock does not stand right beside it.
            by = [(*(a + (b - a) * t), y) for t in (0, .25, .5, .75, 1) for y in (.5, 1.1)]
            out.append((tuple(a), tuple(b), (u, w), (1,) if all(stands_in(x - u * 1.15, y + h, z - w * 1.15) for x, y, z, h in by) else (1, -1)))
    return tuple(out)


def corners():
    """The level planks at its bends, as (from, to) in line with the slope that comes up to them, and the rail there as (from, to)."""
    out, n = [], 0
    for line in flights():
        for i, t in enumerate(bends(line)[1:-1]):
            (_, b, v, _), (c, _, w, _) = spans()[n + i:n + i + 2]
            if abs(t) < .03: continue
            b, c = np.array(b), np.array(c); d = np.array((v[1], 0, -v[0])); d = d if d @ (b - np.array(spans()[n + i][0])) > 0 else -d; s = 1 if t > 0 else -1
            out.append((tuple(b), tuple(b + d * 2 * HALF * math.sin(2 * abs(t))), tuple(b + np.array((v[0], 0, v[1])) * .71 * s), tuple(c + np.array((w[0], 0, w[1])) * .71 * s)))
        n += len(line) - 1
    return out


@functools.lru_cache(None)
def landings():
    """The level decks where it turns, and the lookout at its end: (middle, half as long, half as wide, the way along as x and z, the sides that
    have a rail, as `edges` counts them)."""
    out, lines = [], flights()
    for a, b in ((lines[k], lines[k + 1]) for k in (0, 2, 3, 4)):
        p, q = np.array(a[-1][:3]), np.array(b[0][:3]); across = q - p; across[1] = 0; wide = np.linalg.norm(across); across /= wide
        along = np.array(a[-1][:3]) - np.array(a[-2][:3]); along[1] = 0; along -= across * (along @ across); along /= np.linalg.norm(along)
        middle = (p + q) / 2 + along * (LAND / 2 - .05)
        out.append((tuple(middle), LAND / 2, wide / 2 + HALF, (along[0], along[2]), (1, 2, 4)))
    a, b = (np.array(v[:3]) for v in lines[5][-2:]); along = b - a; along[1] = 0; along /= np.linalg.norm(along)
    out.append((tuple(b + along * 1.75), 1.8, 1.7, (along[0], along[2]), (1, 2, 4, 3)))
    return tuple(out)


def beside(x, y, z, far=1.7):
    """Whether a place is in the way of whoever walks there."""
    return any(-1.2 < y - p[1] < 2.6 and math.hypot(x - p[0], z - p[2]) < far for line in flights() for p in line)


def in_way(x, y, z):
    """Whether something there would be in the way of somebody who walks on the planks under it."""
    for a, b, *_ in spans():
        for k in range(5):
            t = k / 4
            if .1 < y - a[1] - (b[1] - a[1]) * t < ROOM and math.hypot(x - a[0] - (b[0] - a[0]) * t, z - a[2] - (b[2] - a[2]) * t) < HALF + .1: return True
    return False


def edges(long, wide, rails):
    """The rails of a landing as lines, from and to, along it and across it: 1 the far end, 2 and 4 the sides, 3 the near end on
    either hand of the planks that come up to it."""
    l, w = long - .06, wide - .06
    return [e for n, e in ((1, ((l, -w), (l, w))), (2, ((-l, w), (l, w))), (4, ((-l, -w), (l, -w))), (3, ((-l, -w), (-l, -HALF))), (3, ((-l, HALF), (-l, w)))) if n in rails]


def rails():
    """The rails of the two lookouts as lines, with the ways in left open: (from, to) on their decks, whose height is the third number."""
    out = []
    for k, ((x, y, z), wide, deep) in enumerate(((EAST, 2.6, 2.3), (WEST, 2.3, 2.6))):
        l, r, n, s = x - wide + .1, x + wide - .1, z - deep + .1, z + deep - .1
        out += [((l, n), (l, s), y), ((r, s), (r, n), y)]
        out += [((l, s), (r, s), y), ((x - .35, n), (r, n), y)] if not k else [((l, s), (x + .6, s), y), ((x - .5, n), (x + .5, n), y)]
    return out


def stands():
    """The same two as boxes: their decks, and their rails. (one corner, the other, foot, top)"""
    out = [((x - w, z - d), (x + w, z + d), y - .34, y + .06) for (x, y, z), w, d in ((EAST, 2.6, 2.3), (WEST, 2.3, 2.6))]
    return out + [((a[0] - .06, min(a[1], b[1]) - .06), (b[0] + .06, max(a[1], b[1]) + .06), y, y + 1.24) if a[0] <= b[0] else ((b[0] - .06, min(a[1], b[1]) - .06), (a[0] + .06, max(a[1], b[1]) + .06), y, y + 1.24) for a, b, y in rails()]


def lamps():
    """Where the lamps of the gallery stand: at its foot, at every fifth plank or so, and on the last lookout. (x, y, z, the way out)"""
    out = []
    for i, (a, b, (u, w), *_) in enumerate(spans()):
        if i % 6 == 0: out.append((a[0] + u * .86, a[1], a[2] + w * .86, u, w))
    (x, y, z), long, wide, (u, w), _ = landings()[-1]
    return out + [(x + u * long + -w * wide, y, z + w * long + u * wide, u, w)]
