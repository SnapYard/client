"""The casting floor: the crucible, the plate cast from it, the bed of sand in its iron flask, and the rail around the floor.
The solid shapes and the places of the numbers are in src/core/catalog/casting.ts.

Finishes are made for these in src/render/parts/casting.ts: `cast` is rough metal in the player's color, ground bright on top, `molten` is metal of that
color that glows, `forged` and `clay` are iron and fired clay that show the light of what is molten near them, and `sand` is sand.
Red in a vertex color is shade, or heat on what is molten. Green is how much of the glow falls there, and on what is molten whether it
lies still (0), creeps over a lip (.5) or drops from it (1). Blue is 1 where cast metal is ground. The fourth channel is wear, as in kit.py.
"""
from parts_barque import flat
from parts_ironclad_shapes import ring, rivets
from parts_shared import *
from mold import shell as skin, sweep

HALF = 2 * STUD - G
RAYS = hemisphere(96)


# ---- the light of the metal
def glowing(m, D, heat=None):
    """Has the mesh finished with worn edges, the heat of what is molten (`heat(x, y, z)`, from 0 to 1) and its light on the iron around it."""
    finish = m.finish

    def done(name, **more):
        mats = list(m.mats)
        ob = finish(name, **more)
        if D:
            wear_edges(ob.data, mats, metals=('cast', 'forged'))
        lit(ob.data, mats, heat)
        return ob
    m.finish = done


def lit(me, mats, heat):
    col = me.color_attributes['Col']
    n = len(col.data)
    color = array('f', [0]) * (n * 4)
    col.data.foreach_get('color', color)
    points = [v.co.copy() for v in me.vertices]
    hot = [mats[p.material_index] == 'molten' for p in me.polygons]
    warm = lambda q: max(0.0, min(1.0, heat(q.x, q.z, -q.y))) if heat else 0
    tree = BVHTree.FromPolygons(points, [tuple(p.vertices) for p in me.polygons], epsilon=0) if any(hot) else None
    known = {}
    for p in me.polygons:
        mat = mats[p.material_index]
        if mat not in ('molten', 'forged', 'clay', 'cast'):
            continue
        ground = float(p.normal.z > .9 and p.center.z > PLATE - .012)
        for i in p.loop_indices:
            v = me.loops[i].vertex_index
            if mat == 'cast':
                color[i * 4 + 1], color[i * 4 + 2] = 0, ground
                continue
            if hot[p.index]:
                color[i * 4:i * 4 + 3] = array('f', [warm(points[v]), runs(points[v]), 0])
                continue
            if not tree:
                color[i * 4 + 1] = 0
                continue
            nrm = me.corner_normals[i].vector
            key = v, round(nrm.x, 1), round(nrm.y, 1), round(nrm.z, 1)
            if key not in known:
                a = nrm.orthogonal().normalized()
                b = nrm.cross(a)
                q = points[v].lerp(p.center, .03) + nrm * .004
                got = 0
                for x, y, z in RAYS:
                    at_, _, face, far = tree.ray_cast(q, a * x + b * y + nrm * z, 1.2)
                    if face is not None and hot[face]:
                        got += warm(at_)
                known[key] = got / len(RAYS)
            color[i * 4 + 1] = min(1, known[key])
    col.data.foreach_set('color', color)


def runs(q):
    r, y = math.hypot(q.x, q.y), q.z
    if r > .8 and y < DRIP + .017:
        return 1
    return 0 if abs(y - POOL) < 1e-4 or r < .584 and (abs(y - .69) < 1e-4 or abs(y - .8) < 1e-4) else .5


# ---- shapes
def turned(m, profile, a0, a1, seg, mat):
    """A closed (r, y) outline turned about the upright from one angle to another, in degrees, and closed at its ends."""
    rows = []
    for i in range(seg + 1):
        a = math.radians(a0 + (a1 - a0) * i / seg)
        rows.append([(r * math.cos(a), y, r * math.sin(a)) for r, y in profile])
    skin(m, rows, mat)


def strap(m, path, wide, thick, mat, T, cut=.008):
    """A flat bar bent along (r, y) points. T turns x to the way r goes. `wide` and `thick` may be lists."""
    size = lambda v, i: v[i] if isinstance(v, (list, tuple)) else v
    pts = [Vector((r, y, 0)) for r, y in path]
    rows = []
    for i, p in enumerate(pts):
        a, b = pts[max(0, i - 1)], pts[min(len(pts) - 1, i + 1)]
        d0, d1 = ((p - a) if i else (b - p)).normalized(), ((b - p) if i < len(pts) - 1 else (p - a)).normalized()
        d = (d0 + d1).normalized()
        n = Vector((-d.y, d.x, 0)) / max(.6, d.dot(d1))
        w, t = size(wide, i) / 2, size(thick, i) / 2
        c = min(cut, t * .7)
        z = Vector((0, 0, 1))
        sect = ((-w, t - c), (-w + c, t), (w - c, t), (w, t - c), (w, -t + c), (w - c, -t), (-w + c, -t), (-w, -t + c)) if c else ((-w, t), (w, t), (w, -t), (-w, -t))
        rows.append([T @ (p + z * u + n * v) for u, v in sect])
    skin(m, rows, mat)
    return pts


def octagon(half, cut):
    """A square with its corners cut, as x and z, eight points."""
    k = half - cut
    return [(half, -k), (half, k), (k, half), (-k, half), (-half, k), (-half, -k), (-k, -half), (k, -half)]


def slab(m, steps, mat, matrix=None, hollow=0):
    """A square block in steps of (half its side, how much its corners are cut, y), with plain faces. `hollow` is how deep it is open from below."""
    if hollow:
        h, c, y = steps[0]
        steps = [(h - .052, c, y + hollow), (h - .052, c, y), *steps]
    b = bmesh.new()
    rows = [[b.verts.new((x, y, z)) for x, z in octagon(h, c)] for h, c, y in steps]
    for p, q in zip(rows, rows[1:]):
        for i in range(8):
            b.faces.new((p[i], q[i], q[(i + 1) % 8], p[(i + 1) % 8]))
    for row in (rows[0], rows[-1]):
        b.faces.new(row)
    bmesh.ops.recalc_face_normals(b, faces=b.faces)
    m.add(b, mat, matrix, smooth=False)


# ---- the crucible
POOL, BRIM = .815, .862  # the metal's surface and the top of the rim
DRIP = .652  # where a drop hangs under a lip: see LIP in casting.ts
LIPS, LUGS = (45, 225), (135, 315)
SHIELD = [(-.225, .235), (.225, .235), (.25, .21), (.25, -.17), (0, -.285), (-.25, -.17), (-.25, .21)]
CENTER, OUT, LEAN = .402, .655, 7


def heat(x, y, z):
    r = math.hypot(x, z)
    if r < .565 and y > .8:
        return 1 - .93 * (r / .55) ** 2.6
    if r < .6:
        return .82
    # Over the lip and down: it cools as it goes, and the drop below is hot from inside.
    return .8 if y < DRIP + .017 else max(.22, .62 - (r - .6) * 1.1 - max(0, .78 - y) * 1.6)


def spout(m, a, D):
    """A lip, and the metal that has run over it."""
    T = rot('Y', -a)
    rows = []
    for r, y, w in ((.53, .795, .1), (.65, .795, .09), (.76, .782, .078), (.8, .768, .074)):
        rows.append([T @ Vector((r, y + v, u)) for u, v in (
            (-w - .034, -.05), (w + .034, -.05), (w + .04, .05), (w + .028, .066), (w + .008, .066), (w - .008, .05), (w - .022, 0),
            (-w + .022, 0), (-w + .008, .05), (-w - .008, .066), (-w - .028, .066), (-w - .04, .05))])
    skin(m, rows, 'forged')
    path = ((.48, .797, .085, .018), (.62, .8, .08, .02), (.74, .793, .068, .02), (.798, .782, .062, .021), (.826, .762, .055, .022), (.84, .735, .042, .021),
            (.843, .71, .027, .017), (.843, .69, .016, .012), (.843, .672, .006, .005))
    rows, n = [], 8 if D else 5
    P = path if D else path[::2]
    for i, (r, y, w, t) in enumerate(P):
        p, q = P[max(0, i - 1)], P[min(len(P) - 1, i + 1)]
        d = Vector((q[0] - p[0], q[1] - p[1], 0)).normalized()
        o = Vector((-d.y, d.x, 0))
        rows.append([T @ (Vector((r, y, 0)) + Vector((0, 0, 1)) * w * math.cos(k / n * math.tau) + o * t * math.sin(k / n * math.tau)) for k in range(n)])
    skin(m, rows, 'molten')
    if D:
        m.lathe([(0, DRIP - .018), (.011, DRIP - .014), (.016, DRIP - .003), (.01, DRIP + .009), (0, DRIP + .015)], 7, 'molten', T @ at(.843, 0, 0))


def crucible(m, d, D):
    glowing(m, D, heat)
    n = 40 if D else 14
    # The pot, and what is in it.
    m.lathe([(0, .1), (.33, .1), (.41, .118), (.475, .17), (.53, .28), (.566, .4), (.585, .52), (.592, .665)] if D else
            [(0, .1), (.38, .1), (.53, .28), (.585, .52), (.592, .665)], n, 'clay')
    m.lathe([(r, POOL) for r in ((.555, .5, .43, .34, .22, .1, 0) if D else (.555, .4, .2, 0))], n, 'molten')
    # A gallery of slots under the rim, where the metal shows through from every side.
    m.lathe([(.582, .69), (.582, .8)], n, 'molten')
    slots = 24 if D else 12
    for i in range(slots):
        w = .024 if D else .03
        m.box(.57, .617, .685, .8, -w, w, 'forged', .007 if D else 0, seg=1, matrix=rot('Y', (i + .5) * 360 / slots))
    turned(m, [(.575, .65), (.612, .65), (.626, .66), (.626, .685), (.614, .695), (.575, .695)], 0, 360, n, 'forged')
    rim = [(.575, .788), (.63, .788), (.65, .803), (.655, .83), (.648, .85), (.628, BRIM), (.585, BRIM), (.562, .852), (.552, .83), (.55, .795)]
    for a in LIPS:
        turned(m, rim if D else rim[1::2], a + 11, a + 169, n // 2, 'forged')
        spout(m, a, D)
    if D:
        rivets(m, [rot('Y', i * 15) @ at(.624, .6725, 0) @ rot('Z', -90) for i in range(24)], .0125, .011, 'gold', 5)
        rivets(m, [rot('Y', -(a + b)) @ at(.606, BRIM - .001, 0) for a in LIPS for b in range(22, 160, 17)], .013, .008, 'forged', 5)
    # The cradle: a hoop, four legs and their feet.
    turned(m, [(.55, .325), (.598, .325), (.608, .335), (.608, .385), (.598, .395), (.55, .395)], 0, 360, n, 'forged')
    for i in range(4):
        T = rot('Y', 45 + i * 90)
        strap(m, ((.6, .43), (.635, .4), (.672, .33), (.69, .22), (.7, .15), (.735, .08)) if D else ((.6, .43), (.672, .33), (.7, .1)), [.11, .115, .12, .13, .145, .16] if D else .13, .05, 'forged', T, .01 if D else 0)
        for w in (-.045, .045) if D else ():
            rivets(m, [T @ at(.634, .418, w * .7) @ rot('Z', -55)], .014, .012, 'gold', 6)
        foot = Matrix.Translation(T @ Vector((.745, 0, 0)))
        slab(m, [(.135, .03, 0), (.135, .03, .075), (.12, .028, .092)] if D else [(.135, .03, 0), (.13, .03, .092)], 'forged', foot)
        if D:
            rivets(m, [foot @ rot('Y', 45 + i * 90) @ at(.105, .091, w) for w in (-.062, .062)], .02, .016, 'gold', 6)
    # The bail that it is lifted by: from lug to lug across the mouth, with the plate for its number.
    for a in LUGS:
        T = rot('Y', -a)
        X = T @ rot('Z', -90)
        m.lathe([(.1, .55), (.1, .625), (.088, .64), (.055, .64), (.055, .742), (.046, .752), (0, .752)], 14 if D else 6, 'forged', X @ at(-.56, 0, 0))
        m.lathe([(.078, .662), (.1, .67), (.1, .71), (.092, .718), (.05, .718)], 14 if D else 6, 'forged', X @ at(-.56, 0, 0))
        if D:
            m.lathe([(.032, .748), (.032, .757), (.022, .766), (0, .766)], 8, 'gold', X @ at(-.56, 0, 0))
        strap(m, ((.692, .6), (.692, .79), (.682, .852), (.65, .892), (.6, .908), (.2, .908)) if D else ((.692, .6), (.692, .83), (.62, .908), (.2, .908)), .1, .034, 'forged', T, .008 if D else 0)
        if D:
            rivets(m, [T @ at(r, .925, 0) for r in (.42, .53)], .017, .012, 'gold', 6)
    slab(m, [(.235, .02, .905), (.282, .045, .925), (.282, .045, .95), (.274, .042, .958)] if D else [(.282, .045, .915), (.282, .045, .958)], 'forged')
    if D:
        U = at(0, .958, 0) @ rot('X', -90)
        ring(m, octagon(.269, .04), octagon(.242, .026), -.005, .012, 'gold', U, .004)
    # A cast shield on each side.
    for i in range(4):
        T = rot('Y', i * 90) @ at(0, CENTER, OUT) @ rot('X', -LEAN)
        flat(m, SHIELD[::-1], -.045, 0, 'forged', .007 if D else 0, T)
        m.box(-.15, .15, -.14, .12, -.13, -.04, 'forged', 0, matrix=T)
        if D:
            k = lambda f: [(x * f, y * f) for x, y in SHIELD]
            ring(m, k(.975), k(.895), -.005, .012, 'gold', T, .004)
            rivets(m, [T @ at(x, y, -.002) @ rot('X', 90) for x, y in ((0, -.232),)], .016, .012, 'gold', 6)


# ---- what is cast
def cast_plate(m, d, D):
    """A slab as it leaves the sand: a panel sunk between its edges, runners from the mark in the middle to a stub at each corner."""
    glowing(m, D)
    top, low = PLATE, PLATE - .034
    if D:
        slab(m, [(HALF, .004, 0), (HALF, .004, top - .012), (HALF - .012, .008, top), (.59, .115, top), (.558, .105, low)], 'cast', hollow=.09)
    else:
        slab(m, [(HALF, .004, 0), (HALF, .004, top), (.586, .115, top), (.56, .106, low)], 'cast')
    n = 28 if D else 12
    m.lathe([(.318, low - .002), (.306, top - .009), (.298, top - .001), (.242, top - .001), (.234, top - .009), (.222, low)] if D else [(.314, low), (.302, top - .001), (.238, top - .001), (.224, low)], n, 'cast')
    for i in range(4):
        T = rot('Y', 45 + i * 90)
        # A runner, and the stub where the metal went in.
        skin(m, [[T @ Vector((r, y, z)) for y, z in ((low - .002, -w - .014), (top - .003, -w), (top - .003, w), (low - .002, w + .014))] for r, w in ((.29, .04), (.62, .03))], 'cast', smooth=False)
        m.lathe([(.094, low - .002), (.084, top - .008), (.077, top - .001), (.043, top - .001), (.034, top - .016), (0, top - .016)] if D else [(.092, low), (.08, top - .001), (0, top - .001)], 16 if D else 8, 'cast', T @ at(.655, 0, 0))
        # The mark: four drops of metal about a small one.
        drop = [(0, .212), (.047, .14), (.06, .1), (.047, .062), (0, .046), (-.047, .062), (-.06, .1), (-.047, .14)][::1 if D else 2]
        U = rot('Y', i * 90) @ at(0, low, 0) @ rot('X', -90)
        skin(m, [[U @ Vector((x * k, .112 + (y - .112) * k, z)) for x, y in drop] for k, z in (((1, -.002), (.9, .025), (.76, .032)) if D else ((1, -.002), (.8, .032)))], 'cast', smooth=False)
    if D:
        m.lathe([(.034, low), (.027, top - .002), (0, top - .002)], 10, 'cast')


# ---- the floor it is poured on
def mould_bed(m, d, D):
    """Black sand rammed into an iron flask, raked between the pins that hold what is cast."""
    glowing(m, D)
    top, sand = PLATE - .001, PLATE - .019
    slab(m, [(HALF, .003, 0), (HALF, .003, top - .006), (HALF - .006, .004, top), (HALF - .04, .05, top), (HALF - .046, .05, sand)] if D else [(HALF, .003, 0), (HALF, .003, top), (HALF - .04, .05, top), (HALF - .046, .05, sand)], 'forged', hollow=.085 if D else 0)
    slab(m, [(HALF - .043, .05, sand - .01), (HALF - .043, .05, sand + .002)], 'sand')
    if D:
        w = HALF - .05
        for i in range(-1, 2):
            for o in (-.03, 0, .03):
                c = i * STUD + o
                for T in (Matrix.Identity(4), rot('Y', 90)):
                    skin(m, [[T @ Vector((x, sand + y, c + z)) for y, z in ((.001, -.013), (.0095, 0), (.001, .013))] for x in (-w, w)], 'sand', smooth=False)
        rivets(m, [at(x * .655, top - .002, z * .655) for x in (-1, 1) for z in (-1, 1)], .014, .0025, 'gold', 6)
    for c in d['connectors']:
        if c['type'] == 'stud':
            m.stud(c['pos'][0], PLATE - .02, c['pos'][2], 12 if D else 6, 'forged')


HIGH = 2 * PLATE


def rail_outline(D):
    """The rail's section from its outer side to the bed: a flat, a groove with a brass line in it, and a broad lip."""
    a, b = -STUD / 2 + G, STUD / 2 - G
    if not D:
        return [(a, 0), (a, HIGH), (b, HIGH), (b, 0)]
    return [(a, 0), (a, HIGH - .006), (a + .006, HIGH), (-.075, HIGH), (-.067, HIGH - .016), (-.013, HIGH - .016), (-.005, HIGH), (b - .012, HIGH), (b, HIGH - .012), (b, 0)]


def casting_edge(m, d, D):
    glowing(m, D)
    line = rail_outline(D)
    skin(m, [[(x, y, z) for z, y in line] for x in (-HALF, HALF)], 'forged', smooth=False)
    if not D:
        m.box(-HALF, HALF, HIGH - .02, HIGH + .0005, -.052, -.028, 'gold', 0)
        return
    m.box(-HALF, HALF, HIGH - .03, HIGH - .005, -.052, -.028, 'gold', .004, seg=1)
    # Clamps over the groove, each with its bolt, and rivets along the lip.
    for x in (-.35, .35):
        m.box(x - .06, x + .06, HIGH - .03, HIGH, -.1, .02, 'forged', .005, seg=1)
        m.lathe([(.034, HIGH - .004), (.03, HIGH + .003), (0, HIGH + .003)], 6, 'gold', at(x, 0, -.04), smooth=False)
    rivets(m, [at((i - 3.5) * STUD / 2, HIGH - .002, .085) for i in range(8)], .017, .006, 'forged', 6)


def casting_corner(m, d, D):
    glowing(m, D)
    h = STUD / 2 - G
    slab(m, [(h, .003, 0), (h, .003, HIGH - .006), (h - .006, .004, HIGH), (.122, .03, HIGH), (.112, .028, HIGH - .014)] if D else [(h, .003, 0), (h, .003, HIGH)], 'forged')
    m.lathe([(.088, HIGH - .02), (.088, HIGH - .004), (.078, HIGH + .001), (.05, HIGH + .001), (.044, HIGH - .006), (0, HIGH - .006)] if D else [(.088, HIGH - .02), (.088, HIGH), (0, HIGH)], 16 if D else 8, 'gold')
    if D:
        m.lathe([(.034, HIGH - .008), (.03, HIGH + .002), (0, HIGH + .002)], 6, 'forged', smooth=False)
