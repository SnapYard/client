"""The ram's head at the bow of the forged flagship: hammered plates over a dark core, brass horns, and eyes with fire far back in them.
The solid shapes are in src/core/catalog/ironclad-dress.ts.
"""
from parts_ironclad_shapes import *


def facing(pts, center):
    """The way a flat piece looks, away from `center`."""
    n = Vector()
    for p, q in zip(pts, pts[1:] + pts[:1]):
        n += p.cross(q)
    n.normalize()
    mid = sum(pts, Vector()) / len(pts)
    return (n if n.dot(mid - center) > 0 else -n), mid


def scale(m, pts, center, thick, mat, D, gap=.006, cut=.011):
    """One hammered plate over a facet, its edges cut."""
    n, mid = facing(pts, center)
    size = min((p - q).length for p, q in zip(pts, pts[1:] + pts[:1]))
    cut = min(cut, size * .3)
    draw = lambda k: [p + (mid - p).normalized() * k * 1.4 for p in pts]
    rings = [[p - n * .01 for p in draw(gap)], [p + n * (thick - cut) for p in draw(gap)], [p + n * thick for p in draw(gap + cut)]]
    skin(m, rings if D else [rings[0], [p + n * thick for p in draw(gap)]], mat, smooth=False)


def pit(m, pts, center, thick, deep, mat, D):
    """A plate with a hole cut in it, and fire at the bottom of the hole."""
    n, mid = facing(pts, center)
    inner = [mid + (p - mid) * .68 for p in pts]
    rows = []
    for p, q in zip(pts + pts[:1], inner + inner[:1]):
        d_ = (q - p).normalized()
        rows.append([p - n * .01, p + n * thick, q + n * (thick - .002), q + d_ * .012 + n * (thick - .014), q + d_ * .03 - n * deep])
    b = bmesh.new()
    vs = [[b.verts.new(v) for v in r] for r in rows[:-1]]
    for i in range(len(vs)):
        j = (i + 1) % len(vs)
        for k in range(4):
            b.faces.new((vs[i][k], vs[j][k], vs[j][k + 1], vs[i][k + 1]))
    bmesh.ops.recalc_face_normals(b, faces=b.faces)
    top = max(b.faces, key=lambda f: abs(f.normal.dot(n)) * f.calc_area())
    if top.normal.dot(n) < 0:
        bmesh.ops.reverse_faces(b, faces=b.faces)
    m.add(b, 'iron', smooth=False)
    floor = [r[-1] + n * .004 for r in rows[:-1]]
    skin(m, [[p - n * .01 for p in floor], floor], mat, smooth=False)
    return mid, n


def horn(m, s, D):
    """A horn that sweeps back from the brow, curls down and comes around to the front, in even ridges that close up to its tip."""
    n, seg = (84, 11) if D else (18, 6)
    turns = 1.38
    center = Vector((s * .19, .63, .13))

    def at_(f):
        a = math.radians(58) + f * turns * math.tau
        r = .345 * (1 - .62 * f ** .85)
        return center + Vector((s * (.03 + .3 * f ** 1.15), r * math.sin(a), r * math.cos(a) * -1))
    rings = []
    for i in range(n + 1):
        f = i / n
        p = at_(f)
        along = (at_(min(1, f + .01)) - at_(max(0, f - .01))).normalized()
        side = (Vector((s, 0, 0)) - along * along.dot(Vector((s, 0, 0)))).normalized()
        up = along.cross(side)
        w = .148 * (1 - f) ** .62 + .014
        if D:
            w *= (.9, 1.0, 1.045, 1.0)[i % 4]
        rings.append([p + side * (math.cos(k / seg * math.tau) * w) + up * (math.sin(k / seg * math.tau) * w * .92) for k in range(seg)])
    skin(m, rings, 'gold')


TILT = math.radians(37)
ALONG, UP = Vector((0, -math.sin(TILT), -math.cos(TILT))), Vector((0, math.cos(TILT), -math.sin(TILT)))
POLL = Vector((0, .93, -.03))


def on(s, x, up):
    """A point of the head: `s` runs from the poll down the nose, `up` out of the brow."""
    return POLL + ALONG * s + UP * up + Vector((x, 0, 0))


# Along the head: the ridge of the nose, the edge of the brow, the cheekbone, the edge of the lip and the roof of the mouth, as (across, up).
SKULL = [
    (-.08, .12, (.10, .11), (.2, .03), (.19, -.1), (.1, -.15)),
    (.05, .235, (.135, .205), (.29, .08), (.255, -.08), (.12, -.17)),
    (.26, .262, (.13, .22), (.262, .05), (.245, -.09), (.12, -.17)),
    (.45, .235, (.105, .195), (.2, .04), (.205, -.085), (.1, -.145)),
    (.62, .195, (.095, .165), (.18, .03), (.182, -.07), (.09, -.125)),
    (.78, .15, (.09, .125), (.18, .012), (.17, -.06), (.085, -.11)),
    (.86, .06, (.062, .045), (.115, -.02), (.11, -.06), (.065, -.085)),
]
JAW = [(.22, .19, -.15, -.3), (.38, .17, -.155, -.32), (.55, .145, -.168, -.295), (.7, .135, -.185, -.285), (.81, .09, -.195, -.265)]


def ironclad_crest(m, d, D):
    """It grows out of the head of the stem: a neck in lames, and a head held low and thrust forward."""
    n = 12
    # The neck, as rings of ten corners: (height, back, front, half its width).
    neck = [(0, .865, .05, .372), (.2, .8, -.05, .36), (.4, .7, -.13, .335), (.6, .56, -.19, .305), (.78, .38, -.2, .27), (.92, .2, -.16, .21)]

    def ring_(y, back, front, w, o=0):
        deep = back - front
        half = [(w * .5 + o * .5, back + o), (w + o, back - deep * .2), (w + o, back - deep * .55), (w * .72 + o, front + deep * .13), (w * .2 + o * .4, front - o)]
        lean = lambda z: Vector((0, -.12 * (z - (back + front) / 2), 0))
        return [Vector((x, max(0, y + (lean(z).y if y else 0)), z)) for x, z in half] + [Vector((-x, max(0, y + (lean(z).y if y else 0)), z)) for x, z in reversed(half)]
    skin(m, [ring_(*r, -.012) for r in neck], 'dark', smooth=False)
    for i, (a, b) in enumerate(zip(neck, neck[1:])):
        A, B = ring_(*a, .026), ring_(*b, -.004)
        c = Vector((0, (a[0] + b[0]) / 2, (a[1] + a[2]) / 2))
        for k in range(10):
            j = (k + 1) % 10
            if not D and i > 3:
                continue
            scale(m, [A[k], A[j], B[j], B[k]], c, .016, 'iron' if i % 2 else 'plastic', D, .004)
        if D:
            for k in (1, 2, 6, 7):
                q = [A[k], A[k + 1], B[k + 1], B[k]]
                nrm, _ = facing(q, c)
                turn = Vector((0, 1, 0)).rotation_difference(nrm).to_matrix().to_4x4()
                rivets(m, [Matrix.Translation(A[k].lerp(A[k + 1], f).lerp(B[k].lerp(B[k + 1], f), .24) + nrm * .016) @ turn for f in (.2, .5, .8)], .015, .012, 'gold')
    if D:
        # A brass collar where it leaves the stem.
        o = ring_(0, .885, .03, .39)
        ringed = o + o[:2]
        rail(m, [p + Vector((0, .03, 0)) for p in ringed], .035, .05, 'gold', across=(0, 1, 0), cut=.008)

    # The skull. Every facet of it is a plate; the eyes and the nostrils are cut through theirs.
    def section(s, ridge, *half, o=0):
        pts = [(0, ridge)] + list(half) + [(-x, y) for x, y in reversed(half)]
        return [on(s, x * (1 + o), y * (1 + o)) for x, y in pts]
    skin(m, [section(*r, o=-.27) for r in SKULL], 'dark', smooth=False)
    k = 9
    for i, (a, b) in enumerate(zip(SKULL, SKULL[1:])):
        A, B = section(*a), section(*b)
        c = on((a[0] + b[0]) / 2, 0, -.02)
        for j in range(k):
            q = [A[j], A[(j + 1) % k], B[(j + 1) % k], B[j]]
            if j == 4:
                continue  # the roof of the mouth
            if j in (1, 7) and i in (1, 4):
                if i == 1:
                    mid, nrm = pit(m, q, c, .02, .045, 'ember', D)
                    m.ball(.042, 'coals', Matrix.Translation(mid - nrm * .026), 8 if D else 5, 5 if D else 3)
                else:
                    pit(m, q, c, .016, .045, 'ember', D)
                continue
            scale(m, q, c, .016 if j in (0, 8) else .02, 'iron' if j in (0, 8) or i == 5 else 'plastic', D, .004)
    for s in (-1, 1):
        # A heavy brow over the eye, that slants down to the nose.
        rail(m, [on(.23, s * .1, .27), on(.16, s * .165, .25), on(.07, s * .235, .195), on(-.01, s * .29, .12)], [.07, .12, .13, .07], [.05, .065, .065, .04], 'iron', across=Vector((s * .6, 0, 0)) + UP * .75, cut=.014)
        # The cheek: one great plate bolted over the hinge of the jaw.
        cheek = [on(*p) for p in ((.06, s * .27, .015), (.2, s * .285, .03), (.36, s * .245, .01), (.42, s * .22, -.09), (.33, s * .232, -.2), (.17, s * .25, -.22), (.05, s * .25, -.12))]
        c = on(.22, s * .05, -.08)
        scale(m, cheek, c, .034, 'plastic', D, .0, .016)
        nrm, mid = facing(cheek, c)
        turn = Vector((0, 1, 0)).rotation_difference(nrm).to_matrix().to_4x4()
        if D:
            rivets(m, [Matrix.Translation(p.lerp(mid, .2) + nrm * .036) @ turn for p in cheek], .015, .012, 'gold')
        m.cyl(.055, .02, .056, 14 if D else 7, 'gold', .01 if D else 0, Matrix.Translation(mid) @ turn)
        m.cyl(.03, .05, .064, 10 if D else 5, 'iron', .006 if D else 0, Matrix.Translation(mid) @ turn)
        # The edge of the lip, in brass, drawn back.
        rail(m, [on(.38, s * .214, -.07), on(.5, s * .206, -.09), on(.62, s * .191, -.077), on(.77, s * .178, -.067), on(.86, s * .11, -.066)], .022, .03, 'gold', across=UP, cut=.006)
        # An ear, laid back under the horn.
        skin(m, [[on(-.1, s * .19, .07), on(-.03, s * .21, .03), on(-.08, s * .19, -.02)], [on(-.16, s * .33, .1), on(-.09, s * .35, .04), on(-.13, s * .33, .0)], [on(-.2, s * .47, .08), on(-.19, s * .475, .07), on(-.2, s * .47, .06)]], 'plastic', smooth=False)
        horn(m, s, D)
    # Fire between the jaws.
    skin(m, [[on(s, x, y) for x, y in ((-w * .8, -.125), (w * .8, -.125), (w * .8, y1 - .03), (-w * .8, y1 - .03))] for s, w, y1, _ in JAW[1:]], 'ember', smooth=False)
    # The jaw: plates again, with a beard of three points under the chin.
    jaw = lambda s, w, y1, y0, o=1: [on(s, x * o, y) for x, y in ((-w, y1), (w, y1), (w * .94, mix(y1, y0, .55)), (w * .45, y0), (-w * .45, y0), (-w * .94, mix(y1, y0, .55)))]
    skin(m, [jaw(*r, o=.95) for r in JAW], 'dark', smooth=False)
    for i, (a, b) in enumerate(zip(JAW, JAW[1:])):
        A, B = jaw(*a), jaw(*b)
        for j in range(6):
            scale(m, [A[j], A[(j + 1) % 6], B[(j + 1) % 6], B[j]], on((a[0] + b[0]) / 2, 0, -.22), .013, 'iron' if i == 3 else 'plastic', D, .003, .008)
    scale(m, jaw(*JAW[-1]), on(.7, 0, -.23), .02, 'iron', D, .0, .01)
    for x, w, l in ((0, .05, .17), (-.07, .038, .11), (.07, .038, .11)):
        skin(m, [[on(s, x + q * w * k_, y) for q, y in ((-1, -.25 - l * f), (0, -.25 - l * f), (1, -.25 - l * f))] + [on(s + .055 * k_, x, -.25 - l * f)] for f, k_, s in ((0, 1, .68), (.5, .75, .72), (1, .08, .73))], 'gold', smooth=False)
    # Down the nose, a guard in lames with a brass keel.
    stops = [(-.05, .15, .115), (.05, .262, .12), (.26, .287, .11), (.45, .26, .088), (.62, .22, .076), (.77, .174, .066)]
    for i, (a, b) in enumerate(zip(stops, stops[1:])):
        w0, w1 = a[2], b[2]
        skin(m, [[on(a[0] - .012, x * w0, y) for x, y in ((-1, a[1] - .04), (-.8, a[1] + .004), (0, a[1] + .026), (.8, a[1] + .004), (1, a[1] - .04))], [on(b[0] + .012, x * w1 * .9, y) for x, y in ((-1, b[1] - .045), (-.8, b[1] + .012), (0, b[1] + .036), (.8, b[1] + .012), (1, b[1] - .045))]], 'iron', smooth=False)
        if D:
            f = (a[0] + b[0]) / 2
            turn = Vector((0, 1, 0)).rotation_difference(UP).to_matrix().to_4x4()
            rivets(m, [Matrix.Translation(on(f, s * (w0 + w1) * .31, (a[1] + b[1]) / 2 + .014)) @ turn for s in (-1, 1)], .014, .011, 'gold')
    rail(m, [on(s, 0, y + .035) for s, y, _ in stops], [.05, .05, .045, .036, .032, .024], .026, 'gold', cut=.007)
    # As big as the stem can carry.
    m.bm.transform(at(0, 0, .45) @ Matrix.Diagonal((1.12, 1.12, 1.12, 1)) @ at(0, 0, -.45))
