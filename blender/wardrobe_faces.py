"""Beards and eyewear. They are fitted to the figure's own face: the eyes are at EX and EY, the mouth is between 1.2 and 1.25."""
from hair_shapes import *


# ---------------------------------------------------------------- beards

def tache(m, path, wide, thick=.85, off=.004):
    """Both halves of a mustache, from under the nose outwards, as (x, y) on the face."""
    for s in (-1, 1): lock(m, [on(s * x, y, -.2, off) for x, y in path], wide, thick, 5, flip=s < 0)


DROOP = [(.003, 1.27), (.04, 1.281), (.08, 1.262), (.104, 1.222), (.108, 1.19)], [.013, .023, .023, .017, .004]


@item('beard/tache', 'head', fit='own')
@lean
def _(m, _b):
    tache(m, [(.002, 1.268), (.036, 1.281), (.074, 1.266), (.108, 1.25), (.128, 1.262)], [.013, .024, .021, .012, .002])


@item('beard/handlebar', 'head', fit='own')
@lean
def _(m, _b):
    tache(
        m, [(.002, 1.269), (.04, 1.277), (.082, 1.259), (.12, 1.262), (.142, 1.29), (.13, 1.315), (.112, 1.306)],
        [.012, .02, .016, .012, .009, .007, .003], .95,
    )


@item('beard/goatee', 'head', fit='own')
@lean
def _(m, _b):
    tache(m, [(.002, 1.268), (.034, 1.277), (.068, 1.264), (.094, 1.246)], [.011, .018, .015, .002])
    for i, x in enumerate((-.05, .05, -.026, .026, 0)):
        tip = 1.095 - .022 * (i // 2)
        lock(
            m, [on(x, 1.197 - .1 * abs(x), -.2, .001), on(x * 1.15, 1.165, -.2, .017), (x * .85, 1.125, -.212 - .004 * (i // 2)), (x * .3, tip, -.2)],
            [.012, .025, .024, .002], .75, 4, flip=x < 0,
        )


# Where a beard begins, from under the mouth up to the ears.
CHEEK = [(0, 1.194), (18, 1.194), (31, 1.225), (42, 1.262), (56, 1.302), (68, 1.33), (78, 1.342)]


def beard(m, ends, wide=.03, out=.03):
    """Two layers of long locks from the cheeks down over the jaw, combed toward the chin. `ends` gives how low they reach, by the
    angle."""
    root = table(CHEEK)
    shell(m, lambda a: 1.146, lambda a, p: .012, root, 44, 5, .012, -74, 74)
    for n, spread, drop, lift, low in ((14, 68, .03, .004, 1), (15, 73, 0, 0, .86)):
        for i in range(n):
            k = i / (n - 1) * 2 - 1
            a = k * spread
            full = 1 - .72 * abs(k) ** 1.5  # thin in front of the ears and thick on the chin
            flat = 1 - .5 * max(0, abs(k) - .75) / .25  # so that long hair falls over it
            top = root(a) - drop
            tip = top + (ends(a) - top) * low
            side = beside(a * .96, max(1.17, top * .58 + tip * .42), .008 * flat + out * full * flat * (.8 if drop else 1))
            end = beside(a * .82, max(1.17, tip), .008 * flat + out * full * .6 + lift * flat)
            end.y = tip
            jaw = side.lerp(end, .5) + outward(side) * .006 * full
            lock(m, [beside(a, top + .004, 0), beside(a, top * .8 + side.y * .2, .007 + .006 * full), side, jaw, end],
                [.01, wide * .8, wide, wide * .9, .003], .5 * flat, 4, flip=a < 0)


@item('beard/full', 'head', fit='own')
@lean
def _(m, _b):
    beard(m, table([(0, 1.05), (20, 1.062), (45, 1.1), (75, 1.17)]))
    tache(m, *DROOP)


@item('beard/long', 'head', fit='own')
@lean
def _(m, _b):
    for i in range(13):
        k = ((i * 5) % 13) / 12 * 2 - 1
        near = 1 - abs(k)
        x, z = .15 * k, -.196 - .02 * near
        tip = .86 + .16 * abs(k) ** 1.3 + .012 * (i % 3)
        lock(
            m,
            [on(x, 1.2, -.2 + .04 * abs(k), .004), (x * 1.02, 1.13, z), (x * .84, 1.05, z - .006 * (i % 2)), (x * .56, .5 * (tip + 1.04), z), (x * .3, tip, z + .008)],
            [.02, .036, .036, .027, .002], .5, 4, face=(k * .5, 0, -1), flip=k < 0,
        )
    beard(m, table([(0, 1.02), (20, 1.03), (45, 1.075), (75, 1.165)]))
    tache(m, *DROOP)


@item('beard/plaits', 'head', fit='own')
@lean
def _(m, _b):
    for s in (-1, 1):
        plait(m, [(s * .062, 1.13, -.196), (s * .066, 1.06, -.212), (s * .06, .985, -.208), (s * .058, .915, -.2)], .04, 9, face=(0, 0, -1))
        end = Vector((s * .058, .915, -.2))
        m.torus(.019, .011, 14, 8, 'gold', Matrix.Translation(end))
        for q in (-1, 0, 1):
            lock(m, [end, end + Vector((q * .011, -.03, -.004)), end + Vector((q * .018, -.068 + abs(q) * .01, 0))], [.01, .017, .002], .7, 3, -9, face=(0, 0, -1))
    beard(m, table([(0, 1.085), (20, 1.07), (45, 1.1), (75, 1.17)]))
    tache(m, *DROOP)


# ---------------------------------------------------------------- eyewear

EX, EY = .0775, 1.346


def eye(s, z=-.212, turn=4):
    """A frame in front of an eye, x outwards on the right and y up, turned a little with the face."""
    return at(s * EX, EY, z) @ rot('Y', -s * turn)


def temples(m, x, y, r=.0065, flat=1):
    """The arms of a pair of glasses, from the rim at `x` around the corner of the face and over the ears."""
    for s in (-1, 1):
        sweep(
            m,
            [
                (s * x, y, -.208), (s * .19, y + .002, -.2), (s * .235, y + .004, -.162), (s * .243, 1.372, -.09), (s * .243, 1.377, -.02),
                (s * .241, 1.375, .045), (s * .235, 1.348, .078), (s * .229, 1.312, .086),
            ],
            [r, r * 1.15, r * 1.15, r, r, r, r * 1.1, r * .8], 8, n=4, flat=flat, wide=(0, 1, 0),
        )


def bridge(m, x, y, r=.0065):
    sweep(m, [(-x, y, -.213), (-x * .4, y + .011, -.218), (x * .4, y + .011, -.218), (x, y, -.213)], [r, r], 8, n=4)


@item('eyes/round', 'head', fit='own')
@lean
def _(m, _b):
    for s in (-1, 1): rim(m, eye(s), oval(.052, .052), .012, .013)
    bridge(m, .029, EY + .012)
    temples(m, .127, EY + .014, .006)


@item('eyes/square', 'head', fit='own')
@lean
def _(m, _b):
    for s in (-1, 1):
        rim(m, eye(s, -.213), oval(.056, .044, 5, 44), .015, .018)
        m.box(-.008, .008, -.009, .009, -.004, .006, 'steel', .002, seg=1, matrix=at(s * .144, EY + .03, -.215) @ rot('Y', -s * 14))
    bridge(m, .024, EY + .016, .008)
    temples(m, .134, EY + .03, .011, .6)


@item('eyes/shades', 'head', fit='own')
@lean
def _(m, _b):
    def lens(s, k):
        # Straight along the top and deepest toward the outside.
        pts = []
        for x, y in oval(.066 * k, .053 * k, 3, 40):
            y = y * (.72 if y > 0 else 1.02 - .24 * (1 - s * x / .066) * .5)
            pts.append((x * (1 if y > 0 else .94), y + .004))
        return pts

    for s in (-1, 1):
        rim(m, eye(s, -.215), lens(s, 1), .011, .016)
        plate(m, lens(s, .97), .01, 'lens', eye(s, -.215), .003)
    m.box(-.09, .09, EY + .036, EY + .049, -.226, -.212, bevel=.004)
    bridge(m, .015, EY + .01, .006)
    temples(m, .141, EY + .028, .008, .7)


def over_ears(a):
    """How high a strap runs to lie on the ears."""
    a = abs((a + 180) % 360 - 180)
    return 1.352 + .042 * math.sin(math.radians(a)) ** 2 + .02 * max(0, a - 90) / 90


@item('eyes/goggles', 'head', fit='own')
@lean
def _(m, _b):
    strap(m, over_ears, .017, .016, 28, 332, 56, 'leather')
    for s in (-1, 1):
        F = at(s * EX, EY, -.187) @ rot('Y', -s * 7) @ FLIP
        m.lathe([(.066, -.014), (.066, .006), (.06, .014), (.06, .034), (.055, .04)], 30, matrix=F)
        for i in range(8):
            m.box(-.006, .006, .017, .03, .057, .063, 'dark', .002, seg=1, matrix=F @ rot('Y', i * 45 + 22.5))
        m.zone = 'trim'
        m.lathe([(.054, .032), (.0665, .034), (.0675, .044), (.063, .051), (.051, .051), (.047, .043)], 30, matrix=F)
        m.lathe([(.049, .042), (.03, .047), (0, .049)], 24, 'lens', F)
        # The buckle that holds the strap.
        m.box(-.011, .011, -.024, .024, -.006, .008, bevel=.004, matrix=at(s * .157, EY + .003, -.198) @ rot('Y', -s * 22))
        m.zone = 'main'
    sweep(m, [(-.026, EY + .006, -.212), (0, EY + .017, -.22), (.026, EY + .006, -.212)], [.011, .009, .011], 10, n=4)


@item('eyes/patch', 'head', fit='own')
@lean
def _(m, _b):
    strap(m, lambda a: 1.42 - .037 * math.sin(math.radians(a)), .0068, .0075, seg=72)
    F = frame_on(beside(21.4, EY - .002, -.004))
    # A shield, broad at the top, domed over the eye and stitched around.
    loop = [(x * (1 + .1 * (y > 0)), y * (.9 if y > 0 else 1.12) + .004) for x, y in oval(.054, .054, 2.7, 36)]
    b = bmesh.new()
    rows = [[b.verts.new((x * k, h, -y * k)) for x, y in loop] for k, h in ((1, 0), (1, .006), (.96, .011), (.86, .012), (.8, .016), (.5, .024))]
    for p, q in zip(rows, rows[1:]):
        for i in range(36): b.faces.new((p[i], p[(i + 1) % 36], q[(i + 1) % 36], q[i]))
    top = b.verts.new((0, .027, 0))
    for i in range(36): b.faces.new((rows[-1][i], rows[-1][(i + 1) % 36], top))
    bmesh.ops.recalc_face_normals(b, faces=b.faces)
    m.add(b, matrix=F)


@item('eyes/monocle', 'head', fit='own')
@lean
def _(m, _b):
    rim(m, eye(1, -.21), oval(.053, .053), .015, .018)
    m.torus(.008, .003, 12, 6, matrix=at(.122, EY - .04, -.21) @ rot('X', 90))
    # Its chain hangs in a bow to the ear.
    path = smooth_path([beside(a, y, .007) for a, y in ((32, 1.3), (39, 1.258), (52, 1.232), (66, 1.238), (77, 1.262), (83, 1.285))], 6)
    long, last = 0, None
    for p in path:
        if last: long += (p - last).length
        last = p
    step, left = long / 24, 0
    for p, q in zip(path, path[1:]):
        d = (q - p).length
        while left < d:
            m.ball(.0062, matrix=Matrix.Translation(p.lerp(q, left / d)), seg=8, rings=5)
            left += step
        left -= d


@item('eyes/visor', 'head', fit='own')
@lean
def _(m, _b):
    k = lambda a: max(0, min(1, (abs(a) - 44) / 30))
    run = lambda a: EY + .002 + .04 * k(a)
    strap(m, run, lambda a: .046 - .03 * k(a), .02, -103, 103, 60, ridge=.007)
    strap(m, run, lambda a: .015 - .006 * k(a), lambda a: .029 - .003 * k(a), -66, 66, 44, 'glow')
    m.zone = 'trim'
    for s in (-1, 1):
        F = frame_on(beside(s * 98, 1.388, .012))
        m.cyl(.03, 0, .016, 6, bevel=.005, matrix=F)
        m.cyl(.017, .012, .021, 16, 'dark', .003, F)
        for a in (54, 60): strap(m, run, lambda a: .05 - .03 * k(a), .024, s * a - 1.6, s * a + 1.6, 2)


@item('eyes/bandana', 'head', fit='own')
@lean
def _(m, _b):
    top = table([(0, 1.306), (10, 1.3), (45, 1.288), (75, 1.25), (180, 1.262)])
    low = table([(0, 1.04), (30, 1.105), (52, 1.146), (180, 1.15)])

    def cloth(a, k, more=0):
        y = top(a) + (low(a) - top(a)) * k
        x = abs((a + 180) % 360 - 180)
        fold = .0045 * math.sin((y * 1.1 + x * .0012) * 95) * min(1, k * 5) * min(1, max(0, x - 6) / 30)
        nose = .014 * max(0, 1 - x / 13) * max(0, 1 - k * 2.2)
        p = beside(a, max(y, 1.2), .013 + .012 * k + fold + nose + more)
        return Vector((p.x, y, p.z))

    b = bmesh.new()
    n, rows = 80, 12
    grid = [[b.verts.new(cloth(i / n * 360, 0, -.014)) for i in range(n)]]
    grid += [[b.verts.new(cloth(i / n * 360, j / rows, -.003 * (j in (0, rows)))) for i in range(n)] for j in range(rows + 1)]
    grid += [[b.verts.new(cloth(i / n * 360, .985, -.012)) for i in range(n)], [b.verts.new(cloth(i / n * 360, .8, -.014)) for i in range(n)]]
    for p, q in zip(grid, grid[1:]):
        for i in range(n):
            j = (i + 1) % n
            b.faces.new((p[i], q[i], q[j], p[j]))
    bmesh.ops.recalc_face_normals(b, faces=b.faces)
    m.add(b)
    # The knot, with its two ends.
    knot = beside(180, 1.225, .03)
    m.ball(.027, matrix=Matrix.Translation(knot) @ scale(1.15, .9, .8), seg=14, rings=9)
    for s in (-1, 1):
        lock(m, [knot, knot + Vector((s * .038, -.035, .012)), knot + Vector((s * .062, -.1, .012)), knot + Vector((s * .058, -.15, .004))],
            [.014, .028, .032, .012], .3, 4, -9, face=(s * .25, 0, 1), flip=s < 0)
        lock(m, [knot + Vector((s * .1, .012, -.018)), knot + Vector((s * .05, .004, -.008)), knot], [.03, .024, .014], .35, 3, -9, face=(0, 0, 1))
    m.zone = 'trim'
    for k, turn in ((.3, 0), (.58, 9), (.84, 0)):
        for i in range(-4, 5):
            a = i * 18 + turn
            if abs(a) > 66 - 40 * (k > .8) or turn and i == 4: continue
            p = cloth(a, k)
            m.cyl(.0105, -.004, .0026, 12, bevel=.001, matrix=frame_on(p))
