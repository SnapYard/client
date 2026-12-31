"""Keeps surfaces from lying too close over one another. The game tells two depths apart only by so much: 1 mm at 40 meters, 8 mm at
100, 5 cm at 250. What lies closer flickers. So from afar, and on the ground, paint and paving are cut into one sheet."""
import math
import bmesh
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.geometry import delaunay_2d_cdt

STILL = 'flame', 'cloth', 'flag', 'lava'


def solid(m):
    still = [i for i, k in enumerate(m.mats) if k in STILL]
    return [f for f in m.bm.faces if f.material_index not in still]


def within(spots, rings):
    """For each point the polygons that it lies in. The triangulation tells that too, but it takes a sliver for the whole plane, and
    misses some."""
    out = [[] for _ in spots]
    for k, ring in enumerate(rings):
        r = np.array([tuple(p) for p in ring]); low, high = r.min(0), r.max(0)
        near = np.flatnonzero(((spots > low) & (spots < high)).all(1))
        if not len(near): continue
        p, odd = spots[near], np.zeros(len(near), bool)
        for (ax, ay), (bx, by) in zip(r, np.roll(r, -1, 0)):
            if ay != by: odd ^= ((ay > p[:, 1]) != (by > p[:, 1])) & (p[:, 0] < ax + (p[:, 1] - ay) * (bx - ax) / (by - ay))
        for i in near[odd]: out[i].append(k)
    return out


class Sheet:
    """All faces that look the same way, drawn on one plane."""
    def __init__(self, faces, n):
        self.faces, self.n = faces, n
        self.t = (Vector((1, 0, 0)) if abs(n.x) < .9 else Vector((0, 1, 0))).cross(n).normalized(); self.u = n.cross(self.t)
        self.deep = [sum(v.co.dot(n) for v in f.verts) / len(f.verts) for f in faces]
        self.area = [f.calc_area() for f in faces]
        points, rings = [], []
        for f in faces:
            rings.append(list(range(len(points), len(points) + len(f.verts))))
            points += [Vector((v.co.dot(self.t), v.co.dot(self.u))) for v in f.verts]
        self.points, _, self.cells, *_ = delaunay_2d_cdt(points, [], rings, 0, 1e-4)
        middle = [sum((self.points[i] for i in cell), Vector((0, 0))) / len(cell) for cell in self.cells]
        self.of = within(np.array([tuple(p) for p in middle]).reshape(-1, 2), [[points[k] for k in ring] for ring in rings])

    def heaps(self, close):
        """The faces that lie within `close` over one another, as sets, with the depth that most of each set has."""
        up = list(range(len(self.faces)))
        def root(i):
            while up[i] != i: up[i] = up[up[i]]; i = up[i]
            return i
        for ids in self.of:
            row = sorted(ids, key=lambda i: self.deep[i])
            for a, b in zip(row, row[1:]):
                if self.deep[b] - self.deep[a] <= close: up[root(a)] = root(b)
        out = {}
        for i in range(len(up)): out.setdefault(root(i), []).append(i)
        for heap in out.values():
            while len(heap) > 1:
                broad = {}
                for i in heap: broad[round(self.deep[i], 3)] = broad.get(round(self.deep[i], 3), 0) + self.area[i]
                base = max(broad, key=broad.get)
                yield [i for i in heap if abs(self.deep[i] - base) <= close * 1.5], base
                heap = [i for i in heap if abs(self.deep[i] - base) > close * 1.5]

    def merge(self, m, heap, base):
        """One sheet at the depth `base`: in each place the color of what lay on top."""
        inside, parts = set(heap), {}
        for cell, ids in zip(self.cells, self.of):
            mine = [i for i in ids if i in inside]
            if not mine: continue
            f = self.faces[max(mine, key=lambda i: (round(self.deep[i], 4), -self.area[i]))]
            parts.setdefault((tuple(f.loops[0][m.col]), f.material_index), []).append(list(cell))
        made = []
        for (color, mat), cells in parts.items():
            made += [(points, color, mat) for points in self.joined(cells, base)]
        return made

    def joined(self, cells, base):
        """The triangles `cells` as few larger pieces, or as they are where that goes wrong, as it can around a hole."""
        by_edge, todo, made = {}, set(range(len(cells))), []
        for k, cell in enumerate(cells):
            for i, j in zip(cell, cell[1:] + cell[:1]): by_edge.setdefault((min(i, j), max(i, j)), []).append(k)
        while todo:  # each piece that hangs together by its edges
            edge = [todo.pop()]; piece = []
            while edge:
                cell = cells[edge.pop()]; piece.append(cell)
                for i, j in zip(cell, cell[1:] + cell[:1]):
                    for k in by_edge[min(i, j), max(i, j)]:
                        if k in todo: todo.remove(k); edge.append(k)
            b = bmesh.new()
            spot = {i: b.verts.new(self.t * self.points[i].x + self.u * self.points[i].y + self.n * base) for i in {i for c in piece for i in c}}
            for cell in piece:
                f = b.faces.new([spot[i] for i in cell]); f.normal_update()
                if f.normal.dot(self.n) < 0: f.normal_flip()
            plain, size = [[v.co.copy() for v in f.verts] for f in b.faces], sum(f.calc_area() for f in b.faces)
            bmesh.ops.dissolve_limit(b, angle_limit=.01, use_dissolve_boundaries=False, verts=b.verts[:], edges=b.edges[:])
            bmesh.ops.connect_verts_concave(b, faces=b.faces[:])
            better = [[v.co.copy() for v in f.verts] for f in b.faces]
            fan = sum((q - r[0]).cross(s - r[0]).length / 2 for r in better for q, s in zip(r[1:], r[2:]))  # more than its size if it is not convex
            made += better if abs(fan - size) < 1e-4 * size + 1e-7 else plain
            b.free()
        return made

    def replace(self, m, close):
        """Puts the sheets in, and takes out what they were made of, with the low edges that stood around it."""
        gone, made, moves = set(), [], {}
        for heap, base in self.heaps(close):
            made += self.merge(m, heap, base)
            mine = {self.faces[i] for i in heap}; gone |= mine
            low, high = min(self.deep[i] for i in heap) - .012, max(self.deep[i] for i in heap) + .002
            for f in mine:
                for v in f.verts:
                    beside = [g for g in v.link_faces if g not in mine]
                    if any(abs(g.normal.dot(self.n)) > .95 for g in beside): continue  # a wall that goes on, and stays
                    moves[v] = base
                    gone |= {g for g in beside if all(min(low, base - .012) <= w.co.dot(self.n) <= high for w in g.verts)}
        for v, base in moves.items(): v.co += self.n * (base - v.co.dot(self.n))
        bmesh.ops.delete(m.bm, geom=list(gone), context='FACES')
        for points, color, mat in made:
            f = m.bm.faces.new([m.bm.verts.new(p) for p in points]); f.material_index, f.smooth = mat, False
            for l in f.loops: l[m.col] = color
        return len(gone), len(made)


def flatten(m, close, where=lambda f: True):
    """Cuts whatever lies within `close` meters over a surface into that surface."""
    m.bm.normal_update()
    ways, lost, new = {}, 0, 0
    for f in solid(m):
        if f.normal.length > .5 and f.calc_area() > 1e-6 and where(f): ways.setdefault(tuple(round(k * 150 + .27) for k in f.normal), []).append(f)
    for faces in ways.values():
        faces = [f for f in faces if f.is_valid]
        if len(faces) < 2: continue
        n = sum((f.normal * f.calc_area() for f in faces), Vector()).normalized()
        a, b = Sheet(faces, n).replace(m, close); lost += a; new += b
    print(f'-- {lost} faces made into {new} of flat sheets', flush=True)


def part(m, by, still=lambda f: False):
    """Sets near faces that look the same way `by` meters apart: of two that overlap the lower goes back, and of two in one plane
    the broader, so that a gilt edge stands on its wall. What looks up is seen from the air, and is never less than 12 mm apart.
    What is `still` stays where it is."""
    b = m.bm
    b.normal_update(); b.verts.index_update(); b.faces.index_update()
    faces = sorted((f for f in solid(m) if f.calc_area() > 4e-4), key=lambda f: (round(f.calc_area(), 4), f.index))
    tree = BVHTree.FromPolygons([v.co.copy() for v in b.verts], [[v.index for v in f.verts] for f in faces], epsilon=0)
    step = [max(by, .012) if f.normal.y > .95 else by for f in faces]
    over = {}  # (upper, lower): how far they are apart
    for i, f in enumerate(faces):
        n, middle, rim = f.normal, f.calc_center_median(), [v.co for v in f.verts]
        if n.length < .5: continue
        edges = [p.lerp(q, j / k) for p, q in zip(rim, rim[1:] + rim[:1]) for k in (min(24, max(1, math.ceil((q - p).length / .25))),) for j in range(k)]
        for p in [middle] + [v.lerp(middle, t) for v in edges for t in ((.04, .35, .7) if f.calc_area() > .02 else (.15,))]:
            for spot, way, j, _ in tree.find_nearest_range(p, step[i] * 5):
                deep = (p - spot).dot(n)
                if j == i or way.dot(n) < .9995 or (p - spot - n * deep).length > 2e-4: continue
                pair = (min(i, j), max(i, j)) if abs(deep) < 5e-4 else (i, j) if deep > 0 else (j, i)
                over[pair] = min(abs(deep), over.get(pair, 1))
    # Of a ring of leaves that overlap, each second one goes back, not each behind the one before.
    level, flush, broad = [0] * len(faces), {}, [f.calc_area() for f in faces]
    for (i, j), deep in over.items():
        if deep < 5e-4: flush.setdefault(j, []).append(i)
    for j in sorted(flush):
        alike = {level[i] for i in flush[j] if broad[i] > .8 * broad[j]}
        level[j] = max((level[i] + 1 for i in flush[j] if broad[i] <= .8 * broad[j]), default=0)
        while level[j] in alike: level[j] += 1
    back = [d * min(k, 3) for d, k in zip(step, level)]
    for _ in range(12):
        for (i, j), deep in over.items():
            if deep >= 5e-4 or level[j] > level[i]: back[j] = max(back[j], min(step[j] * 8, back[i] + step[j] - deep))
    moves = {}
    rests = {v for f in faces if still(f) for v in f.verts}
    for f, k in zip(faces, back):
        n = f.normal.copy()
        for v in f.verts if k else ():
            moves.setdefault(v, []).append((k, n))
            # The worn edge around it goes too, or it would stand out before the face.
            for g in v.link_faces:
                if abs(g.normal.dot(n)) > .98: continue
                for w in g.verts:
                    over = k - (v.co - w.co).dot(n)
                    if w not in f.verts and 0 < over <= k + 1e-4: moves.setdefault(w, []).append((over + .003, n))
    for v, ways in moves.items():
        if v in rests: continue
        done = []
        for far, n in sorted(ways, key=lambda w: -w[0]):
            if all(abs(n.dot(o)) < .5 for o in done): v.co -= n * far; done.append(n)
    return sum(k > 0 for k in back)
