"""The cave that the dock was made in: a vault and walls of basalt columns, as they stand and hang where a river of lava cooled, with
lava still between them. forge_dock_plan.py says where each column ends, and what is solid of them."""
from forge_kit import *
from forge_plan import *
from forge_dock_plan import CASCADE, CASCADE_BACK, CLEAR, FALLS, R, VEINS, beside, crown, field

ROCK = ('basalt3', 'basalt', 'cinder', 'basalt3', 'basalt2', 'cinder2')
OUTSIDE = {'low': 99, 'high': -99, 'full': True, 'hot': None}
UP = Vector((0, 1, 0))


def pillow(c, quad, col, way, cut=.05, out=.035):
    """A face of worn stone: its middle stands out a little from its edges, which meet those of its neighbors."""
    a, b, d, e = quad  # around it, the first two along the foot
    if c.lod or (b - a).length < 3 * cut or (e - a).length < 4 * cut: c.flat(quad, col, way); return
    along, up = (b - a).normalized() * cut, (e - a).normalized() * cut
    inner = [a + along + up + way * out, b - along + up + way * out, d - along - up + way * out, e + along - up + way * out]
    m, q = bmesh.new(), None
    v, w = [m.verts.new(p) for p in quad], [m.verts.new(p) for p in inner]
    for k in range(4): m.faces.new((v[k], v[(k + 1) % 4], w[(k + 1) % 4], w[k]))
    q = m.faces.new(w); m.normal_update()
    if q.normal.dot(way) < 0: bmesh.ops.reverse_faces(m, faces=m.faces[:])
    for f in m.edges: f.smooth = False
    c.m.add(m, c.use(col), None, False)


def cap(c, ring, y, col, up):
    """The end of a column, with its edge worn off."""
    pts, middle = [Vector((x, y, z)) for x, z in ring], Vector((sum(p[0] for p in ring) / 6, y, sum(p[1] for p in ring) / 6))
    if c.lod: c.flat([p - UP * up * .07 for p in pts], col, UP * up); return
    m = bmesh.new()
    v = [m.verts.new(p - UP * up * .07) for p in pts]; w = [m.verts.new(p + (middle - p).normalized() * .09) for p in pts]
    for k in range(6): m.faces.new((v[k], v[(k + 1) % 6], w[(k + 1) % 6], w[k]))
    q = m.faces.new(w); m.normal_update()
    if q.normal.y * up < 0: bmesh.ops.reverse_faces(m, faces=m.faces[:])
    c.m.add(m, c.use(col), None, False)


def side(c, key, a, b, eye, y0, y1, col, hot=False):
    """What is seen from `eye` of the side of a column between two corners and two heights: in drums, which break at the same places
    all around it."""
    if y1 - y0 < .004: return
    (ax, az), (bx, bz) = a, b
    way = Vector((bz - az, 0, ax - bx)).normalized()
    if way.dot(Vector((eye[0] - (ax + bx) / 2, 0, eye[1] - (az + bz) / 2))) < 0: way = -way
    marks, y, n = [y0], -4 + 1.7 * hash2(*key, 21), 0
    while y < y1 - .25:
        if y > y0 + .25 and not c.lod: marks.append(y)
        y += 1.0 + 1.5 * hash2(key[0] + n, key[1], 22); n += 1
    marks.append(y1)
    for p, q in zip(marks, marks[1:]):
        shade = ROCK[int(6 * hash2(key[0], key[1], int(p * 3)))] if hash2(key[0], key[1], int(p * 7) + 5) < .3 else col
        if hot and q > y1 - .6: shade = 'scorch'
        pillow(c, [Vector((ax, p, az)), Vector((bx, p, bz)), Vector((bx, q, bz)), Vector((ax, q, az))], shade, way)


def columns(c, cells, near, turn=ROCK):
    """Every face of a field of columns that somebody can see from the open air between them."""
    for key, one in cells.items():
        if one['full']: continue
        top, foot = one['high'], one['low']
        if foot > one['base'] + .02: cap(c, one['ring'], foot, turn[int(6 * hash2(*key, 23))], 1)
        cap(c, one['ring'], top, turn[int(6 * hash2(*key, 24))] if one['hot'] is None else 'scorch', -1)
        for k in range(6):
            other = near(*key, k); it = cells.get(other, OUTSIDE)
            a, b, col = one['ring'][k], one['ring'][(k + 1) % 6], turn[int(6 * hash2(*other, 25))]
            show = lambda y0, y1, hot=False: side(c, other, a, b, one['at'], y0, y1, col, hot)
            if it is OUTSIDE and one['at'][0] > WEST - 1: continue  # toward the hall, where a wall stands
            # The ends of both have their edges worn off, by as much.
            y0, y1 = foot - .07 * (foot > one['base'] + .02), top + .07
            if it['full']: show(y0, y1, one['hot'] is not None); continue
            if it['low'] > foot: show(y0, min(y1, it['low'] - .07))
            if it['high'] < top: show(max(y0, it['high'] + .07), y1, one['hot'] is not None)


def veins(c):
    """Lava that runs along the vault in the bed that it has eaten between the columns: thick in the middle, crusted along its edges,
    and here and there a drop that draws out and lets go."""
    for n, line in enumerate(VEINS):
        pts, run = [], 0
        for (a, b), (p, q) in zip(line, line[1:]):
            k = max(1, round(math.hypot(p - a, q - b) / (.55 if not c.lod else 2.4)))
            pts += [(a + (p - a) * i / k, b + (q - b) * i / k) for i in range(k)]
        pts.append(line[-1])
        rows, m = [], 6 if not c.lod else 2
        for i, (x, z) in enumerate(pts):
            (ax, az), (bx, bz) = pts[max(0, i - 1)], pts[min(len(pts) - 1, i + 1)]
            long = math.hypot(bx - ax, bz - az); sx, sz = -(bz - az) / long, (bx - ax) / long
            if i: run += math.hypot(x - ax, z - az)
            x += .3 * noise(i * .45, n, 51); z += .3 * noise(i * .45, n + 9, 52)
            half = (.66 if n in (0, 4, 5) else .46) * (.8 + .45 * noise(i * .37, n, 53)) * (1 if 0 < i < len(pts) - 1 else .25)
            rows.append([((x + sx * u * half, min(crown(x, z), crown(x + sx * u * half, z + sz * u * half) + .1) + .26 - (.42 + .12 * noise(i * .8, n, 54)) * (1 - u * u), z + sz * u * half), run * 1.15 + 2 * n, u * half * 1.5, .84 - .34 * u * u, .1) for u in (2 * j / m - 1 for j in range(m + 1))])
        c.molten(rows, (0, -1, 0))
        for i in range(1, len(rows) - 1) if not c.lod else ():
            if hash2(i, n, 55) > .22: continue
            (x, y, z), down, *_ = rows[i][m // 2]; long = .5 + 1.2 * hash2(i, n, 56)
            if abs(z) < 7.5: long = min(long, y - 11.2)  # room for the ship's masts
            if long < .3: continue
            c.molten([[((x + u * w, y + .06 - h, z + v * w), down + h, u * w, .8 - .22 * h / long, .3) for u, v in ((0, -1), (.87, .5), (-.87, .5), (0, -1))] for h, w in ((0, .2), (long * .35, .09), (long * .85, .05), (long * .93, .075), (long, .01))])


def clear(z, r=0):
    """Keeps what lies by the far wall out of the strip beside the ship."""
    return z if z < 0 else max(z, CLEAR + .05 + r)


def falls(c, cells):
    """Where the lava comes down the walls: a sheet between two columns, the pool it has made, and the crust and the stones around that."""
    for n, (x, z, half, foot, reach) in enumerate(FALLS):
        top = max([one['high'] for one in cells.values() if not one['full'] and math.hypot(one['at'][0] - x, one['at'][1] - z) < 1.0] or [ceiling(x, 7)]) + .2
        s = -1 if z > 0 else 1  # which way the room is
        k, m = (14, 5) if not c.lod else (4, 2)
        rows = []
        for i in range(k + 1):
            t = i / k; y = top + (foot - top) * t ** 1.1
            w = half * (.72 + .3 * t + .16 * noise(i * .8, n, 31) + .5 * max(0, t - .88) * 4)
            rows.append([((x + w * u + .1 * noise(i * .5, n + 9, 31), y, z + s * (.1 * noise(u * 2 + n, i * .7, 32) + .16 * (1 - u * u) + .55 * max(0, t - .8) ** 2 * 6)), top - y + 2 * n, w * u * 1.4, .8 - .26 * u * u - .05 * t, .42) for u in (2 * j / m - 1 for j in range(m + 1))])
        c.molten(rows, (0, 0, s))
        pool = []
        for r in (.02, .45, .8, 1.0):
            pool.append([((x + reach * r * 1.25 * math.cos(a) * (1 + .1 * math.sin(3 * a + n)), foot + .03, clear(z + s * .35 + reach * r * math.sin(a) * (1 + .1 * math.cos(2 * a)))), r * reach + .3, reach * r * math.sin(a), .96 - .42 * r, .08) for a in (i / 12 * math.tau for i in range(13))])
        c.molten(pool, (0, 1, 0))
        rnd = random.Random(n + 40)
        for i in range(15 if not c.lod else 6):  # the rim: lumps that it has thrown up and that have gone cold
            a = i / (15 if not c.lod else 6) * math.tau + rnd.uniform(-.1, .1); r = rnd.uniform(.3, .52)
            px, pz = x + reach * 1.32 * math.cos(a), z + s * .35 + reach * 1.12 * math.sin(a)
            if z > 0 and pz > z + .6 or pz < DOCK[2] + .2 or px < DOCK[0]: continue
            pz = clear(pz, r * 1.5); low = BED if z > 0 else FLOOR - .1
            c.turned(at(px, low, pz) @ rot('Y', rnd.random() * 60), [(r * 1.5, 0), (r * 1.25, foot - low - .15), (r * .8, foot - low + r * .45), (0, foot - low + r * .6)], 6, rnd.choice(('basalt3', 'cinder', 'soot')), False)


def cascade(c):
    """Behind bars in the west wall, astern of the ship, a whole face of the rock runs."""
    z0, z1, top = CASCADE
    k, m = (12, 9) if not c.lod else (3, 3)
    x = CASCADE_BACK + 1.1
    c.molten([[((x + .2 * noise(j * .7, i * .5, 33), top + 1.4 - (top + 2.6 - FLOOR) * i / k, z0 - .3 + (z1 - z0 + .6) * j / m), 8 * i / k, (j / m - .5) * 9, .7 - .3 * abs(j / m - .5) - .1 * noise(j, i, 34), .45) for j in range(m + 1)] for i in range(k + 1)], (1, 0, 0))
    T = at(X0W, 0, 0) @ rot('Y', 90)  # x is -z, and out of the wall is east
    a, b = -z1, -z0
    mid, half = (a + b) / 2, (b - a) / 2
    c.arch(T, mid, FLOOR, top - 2.2, half - .55, .7, 0, .55, 9, ('iron', 'iron2'), 'brass')
    n = 7
    for i in range(1, n):  # the bars
        u = mid - half + .5 + (2 * half - 1.0) * i / n
        y = top - 2.2 + math.sqrt(max(0, (half - .55) ** 2 - (u - mid) ** 2)) * .98
        c.box(u - .06, u + .06, FLOOR, y, -.36, -.22, 'iron', .02, T)
        if not c.lod: c.turned(T @ at(u, FLOOR + 1.6, -.29), [(.06, -.08), (.12, -.04), (.12, .04), (.06, .08)], 8, 'brass', False)
    for y in (FLOOR + .9, FLOOR + 2.6): c.box(mid - half + .5, mid + half - .5, y - .07, y + .07, -.42, -.18, 'iron2', .02, T)
    c.box(CASCADE_BACK - .1, X0W + .14, FLOOR - .3, FLOOR + .1, z0 - .2, z1 + .2, 'cinder', .02)  # the hearth it has burnt black
    c.grate(X0W + .12, X0W + .72, z0 + .5, z1 - .5, FLOOR + .035, along='x', step=.2)


X0W = DOCK[0] + .02


def flowstone(c):
    """Curtains that water made long before the fire came, in folds, over the columns."""
    for x, z, wide, top, long, turn in ((-7.9, DOCK[2] + 1.05, 1.7, 9.2, 5.6, 0), (-21.0, DOCK[2] + 1.4, 1.5, 9.4, 4.6, 0), (-13.9, DOCK[2] + 1.05, 1.3, 10.6, 5.2, 0), (-1.9 - 1.0, 7.2, 1.0, 8.6, 5.0, 180)):
        T = at(x, top, z) @ rot('Y', turn)
        rnd = random.Random(int(x * 10) + 7)
        for row, (count, out, share) in enumerate(((7, .16, 1.0), (5, .42, .66), (3, .62, .38)) if not c.lod else ((3, .2, .9),)):  # each a fold, and the shorter ones run down over the longer
            for i in range(count):
                u = 2 * (i + .5) / count - 1 + rnd.uniform(-.06, .06)
                r, fall = wide / count * rnd.uniform(1.15, 1.5), long * share * (1 - .5 * u * u) * rnd.uniform(.72, 1.0)
                neck = rnd.uniform(.3, .5)
                c.turned(T @ at(u * wide * .92, 0, out * (1 - .5 * u * u)) @ rot('Y', rnd.random() * 90), [(0, -fall), (r * .16, -fall * .9), (r * .4, -fall * .72), (r * .52, -fall * .7), (r * .66, -fall * neck), (r * .84, -fall * neck + .08), (r * .9, -fall * .16), (r * .55, .25), (0, .7)], 9 if not c.lod else 5, ('drip', 'drip2', 'drip')[(i + row) % 3])


def teeth(c, cells):
    """Rock that hangs: long and thin under the vault, away from where the ship goes, with a stump under some of it."""
    rnd = random.Random(23)
    spots = [(x, z) for x, z in ((-22.4, -11.5), (-19.6, -17.6), (-18.6, -18.6), (-16.2, -13.0), (-14.9, -19.8), (-9.0, -18.9), (-8.3, -17.6), (-6.2, -21.0), (-3.2, -20.4), (-2.6, -21.6), (-12.0, -13.6), (-22.8, -18.6), (-24.2, -10.4), (-9.4, -10.6), (-3.8, -12.0), (-19.0, -9.6))]
    for x, z in spots:
        near = min(cells.values(), key=lambda q: math.hypot(q['at'][0] - x, q['at'][1] - z))
        for k in range(3 if not c.lod else 1):
            px, pz = x + (rnd.uniform(-.7, .7) if k else 0), z + (rnd.uniform(-.7, .7) if k else 0)
            y, r, long = near['high'] + .5, rnd.uniform(.22, .4) * (1 if not k else .55), rnd.uniform(2.2, 4.2) * (1 if not k else .55)
            c.turned(at(px, y, pz) @ rot('Y', rnd.random() * 90), [(0, -long), (r * .16, -long * .82), (r * .42, -long * .5), (r * .5, -long * .46), (r * .85, -long * .2), (r * 1.5, 0)], 7, 'drip' if k % 2 == 0 else 'drip2')


def cave(c):
    cells = field(R if not c.lod else 1.7)
    columns(c, cells, beside)
    veins(c); falls(c, cells); cascade(c); flowstone(c); teeth(c, cells)
