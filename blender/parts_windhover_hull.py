"""The hull of the Windhover, in four sections that meet end to end: a head with a beak, an open cockpit, the waist that its
wings join, and a stern that carries the tail. It is cream below and in the player's color above, with a chestnut band and
a line of brass between. The solid shapes are in src/core/catalog/windhover.ts, and follow the same tables.
"""
from parts_windhover_dress import breast, coverts, hull_top, quilt, RUSSET, SLATE
from parts_windhover_shapes import *


def bend(z):
    """How far the brass line is above or below its middle course: it rises a little to the beak and to the tail."""
    return line([(-19, .055), (-14, .012), (-6, -.025), (4, -.02), (10, .03), (15, .07)], z)


def skin_at(z, w):
    """The hull again, with its courses bent to the brass line."""
    return hull(z, w + bend(z) * 4 * w * (1 - w))


CREAM, LINE, BAND = .405, .428, .53


def flank(z):
    """The upper edge of the breast feathers. Toward the stern it climbs, until they run out under the coverts of the tail."""
    return spline([(-17, BAND), (5.6, BAND), (8, .57), (10, .635), (12.5, .668), (14.98, .665)], z)


def course(m, z, w, mat, D, out=.012, nt=None, nv=3, **more):
    long = z[1] - z[0]
    plate(m, skin_at, z, w, nt or (max(2, round(long * 1.1)) if D else max(1, round(long / 2.5))), nv if D else max(1, nv - 1), mat, out, ref=from_axis, **more)


def core(m, z0, z1, D, top=1, inset=.012):
    """What shows between the plates: a dark skin a little inside them."""
    n = max(2, round((z1 - z0) * 1.2)) if D else 2
    rows = []
    for i in range(n + 1):
        z = mix(z0, z1, i / n)
        ring_ = []
        k = 12 if D else 6
        for j in range(k + 1):
            p = hull(z, top * j / k)
            q = from_axis(p).normalized()
            ring_.append(p - Vector((q.x, q.y, 0)) * inset if 0 < p.x else Vector((0, p.y + (inset if j == 0 else -inset), p.z)))
        rows.append(ring_ + [Vector((-p.x, p.y, p.z)) for p in reversed(ring_[1:-1] if top == 1 else ring_[1:])])
    skin(m, rows, 'dark')


def shell_plates(R, zs, D, high=1.0, low=0.0, top=True, rows=True, fine=False):
    """One side of a section: its courses, parted at the places `zs`. `fine` draws them rounder, where eyes come close."""
    nv = 5 if fine else 3
    for a, b in zip(zs, zs[1:]) if D else ((zs[0], zs[-1]),):
        nt = round((b - a) * 2.4) if fine and D else None
        course(R, (a, b), (low, .2), 'panel', D, cut=.004, nv=nv, nt=nt)
        course(R, (a, b), (.2, CREAM), 'panel', D, nv=nv, nt=nt)
        if top:
            course(R, (a, b), (BAND, .76), 'plastic', D, nv=nv, nt=nt)
            course(R, (a, b), (.76, high), 'plastic', D, nv=nv, nt=nt)
    a, b = zs[0], zs[-1]
    nt = round((b - a) * 2.4) if fine and D else None
    # The breast, from the stripe on the cheek to the tail, with a bead of brass over it.
    start = max(a, -15.7)
    if start > a:
        course(R, (a, start), (LINE - .002, BAND), 'russet', D, .019, nv=2)
    band = lambda z, v: skin_at(z, mix(LINE - .002, flank(z), v))
    breast(R, band, start, b - (.2 if D else 0), D)
    if D:
        n = round((b - a) * 1.3)
        bead = [band(mix(a, b - .1, i / n), 1) for i in range(n + 1)]
        tuber(R, [p + from_axis(p).normalized() * .02 for p in bead], .015, 'gold', 5)
    course(R, (a, b), (CREAM - .001, LINE), 'gold', D, .03, thick=.02, gap=0, nv=1, cut=.008, nt=nt)
    if D and rows:
        spots = []
        for z in zs[1:-1]:
            for e in (-.17, .17):
                spots += [(z + e, w) for w in (.08, .16, .25, .33, *((.6, .67, .8, .88) if top else ()))]
        n = round((b - a) * 1.6)
        spots += [(mix(a, b, (i + .5) / n), w) for i in range(n) for w in ((CREAM - .022, .735) if top else (CREAM - .022,))]
        rivets(R, places(skin_at, [(z, w) for z, w in spots if w < high - .02 and not CREAM < w < flank(z) + .025], from_axis), .0135, .008, 'gold', 4)


def flecks(R, z0, z1, D):
    """The dark streaks on a kestrel's breast, in rows that run aft."""
    if not D:
        return
    for row, w in enumerate((.14, .225, .31)):
        n = round((z1 - z0) / .72)
        for i in range(n):
            z = z0 + (i + .25 + .5 * (row % 2)) * (z1 - z0) / n
            f = lambda t, v: skin_at(z + (t - .5) * .42, w + (v - .5) * .036 * (max(0, math.sin(math.pi * min(1, max(0, t)) ** .6)) ** .7 + .03))
            plate(R, f, (0, 1), (0, 1), 4, 2, 'russet', .017, 0, 0, 0, ref=from_axis)


def collar(m, z, D, wide=.42, out=.026):
    """A brass hoop around the hull, over the seam between two sections."""
    n = 40 if D else 12
    rings = []
    for e, o in ((-.5, -.01), (-.5, out - .008), (-.34, out), (.34, out), (.5, out - .008), (.5, -.01)):
        q = z + e * wide
        q = min(max(q, HULL[0][0]), HULL[-1][0])
        row = []
        for j in range(n):
            a = j / n * 2
            p = hull(q, a if a <= 1 else 2 - a)
            f = from_axis(p).normalized()
            p = p + Vector((f.x, f.y, 0)) * o
            row.append(Vector((p.x if a <= 1 else -p.x, p.y, z * STUD + e * wide * STUD)))
        rings.append(row)
    b = bmesh.new()
    vs = [[b.verts.new(p) for p in r] for r in rings]
    for r, s in zip(vs, vs[1:]):
        for i in range(n):
            f = b.faces.new((r[i - 1], s[i - 1], s[i], r[i]))
            f.normal_update()
            c = f.calc_center_median()
            if f.normal.dot(from_axis(c) + Vector((0, 0, (c.z / STUD - z) * .3))) < 0:
                f.normal_flip()
    m.add(b, 'gold')


def end(m, z, s, D):
    """The flat end of a section, where the next one goes on. `s` is the way it faces."""
    n = 20 if D else 10
    row = []
    for j in range(n):
        a = j / n * 2
        p = hull(z, a if a <= 1 else 2 - a)
        f = from_axis(p).normalized() * .006
        row.append(Vector(((p.x - f.x) * (1 if a <= 1 else -1), p.y - f.y, z * STUD - s * G * 2)))
    b = bmesh.new()
    f = b.faces.new([b.verts.new(p) for p in row])
    f.normal_update()
    if f.normal.z * s < 0:
        f.normal_flip()
    m.add(b, 'dark')


# ---- the head
def eye(R, D):
    """A lamp for an eye, dark around its brass ring as a kestrel's is, under a brow that sweeps back."""
    z, w = -16.0, .635
    T = places(skin_at, [(z, w)], from_axis, .004)[0]
    n = 32 if D else 10
    R.lathe([(.125, -.05), (.128, .012), (.11, .03), (.098, .03)], n, 'dark', T)
    R.lathe([(.102, .0), (.104, .036), (.092, .048), (.078, .044), (.074, .02)], n, 'gold', T)
    R.lathe([(.078, .02), (.066, .044), (.04, .058), (0, .062)], n, 'glow', T)
    if D:
        for i in range(8):
            R.box(.082, .1, .03, .054, -.007, .007, 'gold', 0, matrix=T @ rot('Y', i * 45))
    # The brow: a ridge that comes down keenly from over the eye to the beak, and stands out like the edge of a helmet.
    mid = lambda t: line([(0, .6), (.12, .668), (.26, .728), (.42, .752), (.7, .768), (1, .775)], t)
    wide = lambda t: .1 * math.sin(math.pi * min(1, .1 + .9 * t)) ** .6 + .004
    f = lambda t, v: skin_at(mix(-16.95, -13.0, t), mid(t) + (v - .42) * wide(t))
    stand = lambda t, v: (.085 * math.exp(-((t - .24) / .2) ** 2) + .02) * (1 - v) ** .55 * min(1, t * 9, (1 - t) * 5) * min(1, .35 + v * 8)
    plate(R, f, (0, 1), (0, 1), 22 if D else 5, 7 if D else 2, 'plastic', .016, .05, .006, 0, ref=from_axis, lift=stand)
    if D:
        lip = []
        for i in range(23):
            t = .015 + .97 * i / 22
            p = f(t, .1)
            lip.append(p + from_axis(p).normalized() * (.018 + stand(t, .1)))
        tuber(R, lip, [.005 + .011 * math.sin(math.pi * (i + .5) / 23) for i in range(23)], 'gold', 7)


def windhover_prow(m, d, D):
    z0, z1 = -18.98, -10
    core(m2 := Moved(m, place('prow')), -17.6, z1, D)
    for R in sides(m, 'prow'):
        zs = (-17.0, -14.9, -12.4, z1)
        shell_plates(R, zs, D, fine=True)
        # The dark stripe under the eye, that every kestrel has, run back into a point.
        stripe = lambda t, v: skin_at(mix(-16.5, -13.2, t) - .5 * (1 - v) * (1 - t), .555 - .3 * t ** 1.5 + (v - .5) * .13 * max(.02, 1 - max(0, t) ** 1.8) + .02 * math.sin(math.pi * t)) if t > 0 else skin_at(-16.5 - .5 * (1 - v), .555 + (v - .5) * .13)
        plate(R, stripe, (0, 1), (0, 1), 30 if D else 4, 7 if D else 1, 'dark', .05, .03, .006, 0, ref=from_axis)
        flecks(R, -16.2, z1 - .3, D)
        eye(R, D)
    end(m2, z1, 1, D)
    n = 44 if D else 10
    # The beak: a brass cere with a nostril, and a dark hook that turns down over the cream.
    def ringed(z, o, dy=0):
        row = []
        for j in range(n):
            a = j / n * 2
            p = hull(z, a if a <= 1 else 2 - a)
            f = from_axis(p).normalized() * o
            row.append(Vector(((p.x + f.x) * (1 if a <= 1 else -1), p.y + f.y + dy, p.z)))
        return row
    def fair(rows, k):
        """More rows between the ones given, so that light runs over them without a break."""
        zs = [r[0] for r in rows]
        many = [mix(p, q, i / k) for p, q in zip(zs, zs[1:]) for i in range(k)] + zs[-1:]
        return [(z, *(spline([(r[0], r[j]) for r in rows], z) for j in range(1, len(rows[0])))) for z in many]
    band = [(-17.92, .026), (-17.2, .034), (-17.0, .034)]
    skin(m2, [ringed(z, o) for z, o in ((-18.02, -.01), (-18.0, .016), *(fair(band, 5) if D else band), (-16.93, .024), (-16.92, -.01))], 'gold')
    beak = [(-18.97, .012, -.03), (-18.8, .016, -.012), (-18.5, .018, 0), (-18.2, .018, 0), (-17.95, .014, 0)]
    skin(m2, [ringed(*r) for r in (fair(beak, 4) if D else beak)], 'dark')
    if D:
        # Two fine lines cut into the brass, on either side of its rivets.
        for z in (-17.21, -17.02):
            skin(m2, [ringed(z - .012, .0335), ringed(z - .012, .0352), ringed(z + .012, .0352), ringed(z + .012, .0335)], 'dark')
    for R in sides(m, 'prow') if D else ():
        # The cere, a soft swelling over the root of the beak, and the nostril in it.
        f = lambda t, v: hull(mix(-17.94, -17.27, t), mix(.44, 1, v))
        swell = lambda t, v: .052 * math.sin(math.pi * min(1, max(0, t))) ** .75 * smooth(min(1, max(0, v) * 1.7))
        plate(R, f, (0, 1), (0, 1), 14, 14, 'gold', .018, .02, .004, 0, ref=from_axis, lift=swell)
        T = places(hull, [(-17.62, .69)], from_axis, .058)[0] @ rot('Y', 20) @ Matrix.Diagonal((.8, 1, 1.35, 1))
        R.lathe([(.043, -.012), (.041, .006), (.034, .011), (.028, .006), (.026, -.002)], 18, 'gold', T)
        R.lathe([(.029, .001), (0, .0015)], 18, 'dark', T)
        rivets(R, places(hull, [(-17.115, w) for w in (.08, .17, .26, .35, .44, .53, .62, .71, .8, .89, .97)], from_axis, .034), .012, .008, 'gold', 6)
    # A ridge of brass along the crown. The cowl in front of the screen carries it on.
    path = [(0, section(z)[2] + o, z * STUD) for z, o in ((-17.0, .03), (-16.5, .03), (-16, .03), (-15.3, .032), (-14.5, .032), (-13.8, .03), (-13.1, .022))]
    rail(m2, path, [.03, .04, .048, .052, .05, .044, .036], .034, 'gold', cut=.01)
    collar(m2, -10.12, D, .24)
    side_studs(m, d, D)


def cowl(m, rows, D, wide=1.3):
    """A smooth hump on the back of the hull. Each row is (z, its top, half its flat breadth), and it runs out into the skin
    at `wide` times that."""
    fs = (-1, -.95, -.9, -.84, -.78, -.72, 0, .72, .78, .84, .9, .95, 1) if D else (-1, -.75, .75, 1)
    if D:
        # Finely enough to meet the skin in a clean line.
        rows = [tuple(mix(p, q, i / 5) for p, q in zip(a, b)) for a, b in zip(rows, rows[1:]) for i in range(5)] + rows[-1:]
    rings = []
    for z, y, w in rows:
        half, low, high = section(z)
        ring_ = []
        for f in fs:
            x = f * w * wide
            skin_y = (low + high) / 2 + (high - low) / 2 * max(0, 1 - min(1, abs(x) / half) ** FULL) ** (1 / FULL)
            ring_.append((x, mix(skin_y - .012, y, 1 - smooth((abs(f) - .72) / .28)), z * STUD))
        rings.append(ring_ + [(rings_x * w * wide, low + .5 * (high - low), z * STUD) for rings_x in (.8, -.8)])
    skin(m, rings, 'plastic')


# ---- the cockpit
OPEN = (-8.7, -3.7)


def mouth(z):
    """Where the cockpit is cut out of the back of the hull."""
    c, half = (OPEN[0] + OPEN[1]) / 2, (OPEN[1] - OPEN[0]) / 2
    k = (z - c) / half
    return 1 - .235 * max(0, 1 - abs(k) ** 3.2) ** (1 / 2.4) if abs(k) < 1 else 1


FLOOR = 3 * PLATE


def gauge(m, T, r, D, hand):
    n = 16 if D else 8
    m.lathe([(r * 1.25, -.01), (r * 1.25, .012), (r, .018), (r * .96, .004)], n, 'gold', T)
    m.lathe([(r, .004), (0, .005)], n, 'panel', T)
    if D:
        m.box(-.004, .004, .005, .009, -r * .8, r * .2, 'dark', 0, matrix=T @ rot('Y', hand))
        for i in range(8):
            m.box(-.003, .003, .004, .008, r * .72, r * .92, 'dark', 0, matrix=T @ rot('Y', i * 45))


def lining(C, D):
    """What the pilot sits in: a roll of leather on a brass bead around the edge, buttoned leather down the sides, the
    throttles by the left hand, and charts and a lamp by the right."""
    n = 40 if D else 10
    c, far = (OPEN[0] + OPEN[1]) / 2, (OPEN[1] - OPEN[0]) / 2
    right = []
    for i in range(n + 1):
        z = c - far * math.cos(math.pi * i / n)
        p = skin_at(z, wmouth(z))
        right.append(Vector((max(0, p.x - .012) if 0 < i < n else 0, p.y + .022, p.z)))
    # Once round, from the middle of one side.
    h = n // 2
    loop = right[h:] + [Vector((-p.x, p.y, p.z)) for p in reversed(right[:-1])] + right[1:h + 1]
    tuber(C, loop, .043, 'russet', 10 if D else 5)
    bead = []
    for p in loop:
        o = Vector((p.x / .16, 0, (p.z - c * STUD) / .76)).normalized() * .036
        x, z = p.x + o.x, p.z + o.z
        bead.append(Vector((x, hull_top(z / STUD, x) + .014, z)))
    tuber(C, bead, .021, 'gold', 7 if D else 4)
    for i in range(0, len(loop) - 1, 4) if D else ():
        tuber(C, [loop[i], loop[i].lerp(loop[i + 1], .3)], .0465, 'gold', 10)
    # Lengths along the edge, so that the buttons stand evenly.
    run = [0]
    for p, q in zip(right, right[1:]):
        run.append(run[-1] + (q - p).length)

    def wall(t, v):
        t, v = max(0, min(1, t)), max(0, min(1, v))
        p = Vector([line([(s, q[k]) for s, q in zip(run, right)], t * run[-1]) for k in range(3)])
        k = min(1, 6.4 * min(t, 1 - t) + .02)
        foot = Vector((min(p.x, .5) * min(1, k * 1.3), FLOOR - .02, min(max(p.z, (OPEN[0] + .3) * STUD), (OPEN[1] - .3) * STUD)))
        return p.lerp(foot, v) + Vector((.05 * k * min(1, math.sin(math.pi * v) * 1.4), 0, 0))
    inward = lambda p: Vector((-p.x, .1, (c * STUD - p.z) * .5))
    for s in (False, True):
        R = Moved(C, Matrix.Identity(4), s)
        quilt(R, wall, 10, 4, D, inward, .04, k=4)
        if D:
            # A brass skirting where it meets the boards.
            foot = [wall(i / 30, .955) for i in range(31)]
            tuber(R, [p + inward(p).normalized() * .022 for p in foot], .016, 'gold', 6)
    if not D:
        return
    # The throttles: a quadrant of brass with three levers, each in its slot.
    X, y, z = -.47, .86, -6.55 * STUD
    fan_ = lambda r0, r1, a0, a1, k=12: [(z + r1 * math.sin(a), y + r1 * math.cos(a)) for a in (mix(a0, a1, i / k) for i in range(k + 1))] + [(z + r0 * math.sin(a), y + r0 * math.cos(a)) for a in (mix(a1, a0, i / k) for i in range(k + 1))]
    C.prism(fan_(.03, .16, -1.25, 1.25), X - .05, X + .035, 'gold', .008, seg=1)
    C.prism(fan_(.055, .145, -1.1, 1.1), X + .03, X + .037, 'dark', 0)
    for i in range(9):
        a = mix(-1.05, 1.05, i / 8)
        C.prism(fan_(.12, .142, a - .02, a + .02, 1), X + .036, X + .04, 'panel', 0)
    for i, a in enumerate((-.7, -.15, .5)):
        x = X + .03 + .024 * i
        q, e = Vector((x, y, z)), Vector((x + .012, y + .215 * math.cos(a), z + .215 * math.sin(a)))
        C.rod(q, e, .008, 'gold', 7)
        C.ball(.024, ('russet', 'panel', 'dark')[i], Matrix.Translation(e), 10, 6)
    C.cyl(.03, -.05, .1, 12, 'gold', .005, at(X, y, z) @ rot('Z', -90))
    # A pocket for charts, with two in it.
    X = .485
    C.prism([(-6.95 * STUD, .9), (-6.85 * STUD, .6), (-5.95 * STUD, .6), (-5.85 * STUD, .9)], X - .05, X + .06, 'russet', .02, seg=2)
    C.box(X - .058, X + .06, .872, .9, -6.97 * STUD, -5.83 * STUD, 'gold', .006, seg=1)
    for q in (-6.75, -6.05):
        C.ball(.014, 'gold', at(X - .052, .7, q * STUD), 8, 5)
    for q, r, tall, a in ((-6.6, .03, 1.09, 7), (-6.32, .025, 1.03, -5)):
        T = at(X - .005, .7, q * STUD) @ rot('X', a)
        C.cyl(r, 0, tall - .7, 12, 'panel', .003, T)
        C.cyl(r + .004, tall - .79, tall - .765, 12, 'russet', 0, T)
        C.cyl(r * .55, tall - .705, tall - .698, 10, 'dark', 0, T)
    # A lamp to read them by.
    foot, head = Vector((.5, 1.0, -7.25 * STUD)), Vector((.4, 1.08, -7.12 * STUD))
    tuber(C, [foot, foot.lerp(head, .5) + Vector((0, .05, 0)), head], .009, 'gold', 6)
    T = Matrix.Translation(head) @ rot('Z', -25)
    C.lathe([(.012, .03), (.03, .02), (.046, -.025), (.04, -.025), (.026, .012)], 14, 'gold', T)
    C.ball(.02, 'glow', T @ at(0, -.008, 0), 10, 6)


def windhover_cockpit(m, d, D):
    z0, z1 = -10, -3
    C = Moved(m, place('cockpit'))
    for R in sides(m, 'cockpit'):
        zs = (z0, -8.2, -5.6, z1)
        shell_plates(R, zs, D, high=.76, top=False)
        flecks(R, z0 + .4, z1 - .4, D)
        for a, b in zip(zs, zs[1:]) if D else ((z0, z1),):
            course(R, (a, b), (BAND, .7), 'plastic', D, nv=3, nt=round((b - a) * 3.2))
        # Behind the seam under the coaming, so that nobody sees through it.
        course(R, (z0, z1), (.655, .742), 'dark', D, -.012, nt=24 if D else 3, thick=0, cut=0, gap=0)
        up = lambda t, v: skin_at(z := mix(z0, z1, t), mix(.7, wmouth(z), v))
        for a, b in ((0, .2), (.2, .55), (.55, .88), (.88, 1)) if D else ((0, 1),):
            plate(R, up, (a, b), (0, 1), 12 if D else 9, 3 if D else 2, 'plastic', .012, ref=from_axis)
        if D:
            rivets(R, places(skin_at, [(mix(z0, z1, (i + .5) / 12), w) for i in range(12) for w in (.56, .682)] + [(z + e, w) for z in (-8.2, -5.6) for e in (-.17, .17) for w in (.59, .635)], from_axis), .0135, .008, 'gold', 4)
    # The floor.
    b0, b1 = (OPEN[0] + .1) * STUD, (OPEN[1] - .1) * STUD
    C.box(-.53, .53, FLOOR - .05, FLOOR - .012, b0, b1, 'dark', 0)
    n = 8 if D else 1
    for i in range(n):
        a, b = mix(-.51, .51, i / n), mix(-.51, .51, (i + 1) / n)
        C.box(a + .003, b - .003, FLOOR - .03, FLOOR, b0, b1, 'timber', .004 if D else 0, seg=1)
    # Under the deck ahead of the pilot: a board of brass dials.
    P = at(0, .98, -8.12 * STUD) @ rot('X', -14)
    flat(C, [(-.57, -.18), (.57, -.18), (.56, .06), (.4, .29), (-.4, .29), (-.56, .06)], -.05, 0, 'timber', .01 if D else 0, P)
    frame = [P @ Vector((x, y, .004)) for x, y in ((-.57, -.18), (.57, -.18), (.56, .06), (.4, .29), (-.4, .29), (-.56, .06))]
    tuber(C, frame + frame[:1], .015, 'gold', 6 if D else 4)
    for x, y, r, h in ((0, .06, .088, 40), (-.2, .08, .066, 130), (.2, .08, .066, -70), (-.345, .02, .046, 200), (.345, .02, .046, 10), (-.11, -.09, .04, 80), (.11, -.09, .04, 300)):
        gauge(C, P @ at(x, y, 0) @ rot('X', 90) @ rot('Y', 180), r, D, h)
    if D:
        for x in (-.03, .03):
            C.cyl(.012, 0, .016, 8, 'glow', 0, P @ at(x, -.1, 0) @ rot('X', 90))
    # The low deck in front, where a windshield stands. The brow of the screen goes over it.
    cowl(C, [(-9.99, 1.312, .2), (-9.8, 1.385, .28), (-9.6, 10 * PLATE, .3), (-9.02, 10 * PLATE, .3), (-8.9, 1.385, .28), (-8.78, 1.35, .22)], D)
    for s, z in ((-1, z0), (1, z1)):
        end(C, z, s, D)
    lining(C, D)
    # Its keel, with a hatch.
    if D:
        C.box(-.2, .2, -.0005, .03, -7.6 * STUD, -5.4 * STUD, 'gold', .008, seg=1)
        C.box(-.17, .17, -.001, .03, -7.5 * STUD, -5.5 * STUD, 'panel', .006, seg=1)
    collar(C, z1 - .12, D, .24)
    side_studs(m, d, D)


def wmouth(z):
    """The edge of the cockpit in the bent courses of `skin_at`."""
    want = mouth(z)
    w = want
    for _ in range(12):
        w = want - bend(z) * 4 * w * (1 - w)
    return min(1, w)


# ---- the waist
def louver(R, z, w, long, D):
    """Slats of brass that let the heat out of the engine room."""
    n = 6 if D else 1
    for i in range(n):
        f = lambda t, v: skin_at(z + t * long, w + (i + v) * .03)
        plate(R, f, (0, 1), (.08, .8), 2, 1, 'gold' if D else 'dark', .03, .03, .004, 0, ref=from_axis, lift=lambda a, b: -.018 * b)


def windhover_waist(m, d, D):
    z0, z1 = -3, 5
    C = Moved(m, place('waist'))
    core(C, z0 + .01, z1 - .01, D)
    for R in sides(m, 'waist'):
        shell_plates(R, (z0, -.4, 2.3, z1), D)
        flecks(R, 3.2, z1 - .3, D)
        louver(R, -2.4, .775, 1.5, D)
        louver(R, .2, .775, 1.5, D)
        # Where a wing goes on: a brass frame around its root, with bosses for the studs.
        root = lambda c: [wing(2.0, c, 1), wing(2.0, c, -1)]
        n = 14 if D else 6
        loop = [root(i / n)[0] for i in range(n + 1)] + [root(i / n)[1] for i in range(n - 1, 0, -1)]
        x = lambda p: skin_x(p.z / STUD, p.y)
        path = [Vector((x(p) + .012, p.y + (.03 if i <= n else -.03), max((z0 + .05) * STUD, min((z1 - .05) * STUD, p.z)))) for i, p in enumerate(loop)]
        sweep(R, [(*p, .026) for p in path + path[:1]], 'gold', seg=6 if D else 4)
    for c in d['connectors']:
        if abs(c['dir'][0]) > .5:
            s = math.copysign(1, c['dir'][0])
            x, y, z = c['pos']
            m.box(min(s * .56, x), max(s * .56, x), y - .13, y + .13, z - .16, z + .16, 'gold', .01 if D else 0, seg=1)
    # A flat walk of timber along the back, in a brass edge.
    cowl(C, [(z0 + .02, 10 * PLATE - .008, .375), (1.1, 10 * PLATE - .008, .375), (2.4, 1.38, .3), (3.6, 1.36, .12)], D)
    for i in range(4 if D else 0):
        a = -.34 + i * .17
        C.box(a + .004, a + .166, 1.36, 10 * PLATE, (z0 + .12) * STUD, 1.05 * STUD, 'timber', .004, seg=1)
    # The jack goes in under the keel.
    C.box(-2 * STUD + .004, 2 * STUD - .004, 0, .07, -2 * STUD, 2 * STUD, 'gold', .012 if D else 0, seg=1, hollow=.05 if D else 0)
    if D:
        for x in (-1, 0, 1):
            for z in (-1, 0, 1):
                C.tube(STUD * .407, STUD * .3, .004, .06, 7, matrix=at(x * STUD, 0, z * STUD))
    for s, z in ((-1, z0), (1, z1)):
        end(C, z, s, D)
    collar(C, z1 - .12, D, .24)
    side_studs(m, d, D)


def skin_x(z, y):
    """How far out the hull is at a height."""
    half, low, high = section(z)
    k = abs(y - (low + high) / 2) / ((high - low) / 2)
    return half * max(0, 1 - k ** FULL) ** (1 / FULL)


# ---- the stern
def windhover_stern(m, d, D):
    z0, z1 = 5, 14.98
    C = Moved(m, place('stern'))
    core(C, z0 + .01, z1, D)
    for R in sides(m, 'stern'):
        shell_plates(R, (z0, 7.4, 9.9, 12.4, z1), D)
        flecks(R, z0 + .2, 11.6, D)
    # The seat of the tail.
    C.box(-.28, .28, .9, 8 * PLATE, 10 * STUD, 13.9 * STUD, 'plastic', .012 if D else 0, seg=1)
    # In front of it the back of the hull rises under the first of the tail's coverts.
    coverts(C, 7.7, 9.985, [(8.8, RUSSET), (7.75, SLATE)], D)
    rail(C, [(0, section(z)[2] + .02, z * STUD) for z in (5.4, 6.4, 7.4, 8.2)], [.02, .045, .05, .03], .028, 'gold', cut=.007)
    C.lathe([(.2, 0), (.19, .05), (.13, .12), (.06, .17), (0, .18)], 18 if D else 8, 'gold', at(0, .825, 14.96 * STUD) @ rot('X', 90))
    end(C, z0, -1, D)
    # A small skid of brass under the heel.
    tuber(C, [Vector((0, section(z)[1] + o, z * STUD)) for z, o in ((8.4, .0), (9.2, -.05), (10.2, -.06), (11.2, .0))], .028, 'gold', 6)
    side_studs(m, d, D)
