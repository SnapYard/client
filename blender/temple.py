"""The desert temple: the building from outside, its rooms, and everything in its pack. temple_plan.py has the measurements,
temple_outside.py and temple_rooms.py the architecture, and temple_ornament.py the colors and the carving."""
import os
import numpy as np
from mathutils.bvhtree import BVHTree
from temple_outside import *
from temple_flat import STILL, flatten, part, solid
from temple_plan import FLOOR

HERE = os.path.dirname(os.path.abspath(__file__))
SHAPE = {}  # the models near and far as points and faces, before anything hidden is left out
GILT = .38  # the fourth channel of a point's color, which makes it metal in the game
BROAD = .25  # square meters from which a face has its own place in the picture of the light


class Builder(Carver):
    """Carves with the materials that the game knows: `plastic` for broad surfaces, whose light is in a picture, `ornament` for
    everything carved, which is lit at its points, and `glow`, `flame`, `cloth` and `flag`."""
    KINDS = {'glow': 'glow', 'fire': 'flame', 'cloth': 'cloth', 'flag': 'flag'}

    def use(self, col):
        kind, color = FINISH[col]
        self.m.tint = (*srgb(color), GILT) if kind == 'gold' else srgb(color)
        return self.KINDS.get(kind, 'ornament')


def things(m, still):
    """The faces of each connected thing, named by its shape: copies of one thing get the same name and the same order of faces,
    also when they are turned by quarters about the upright axis."""
    b, seen, out = m.bm, set(), []
    for f in b.faces:
        if f.index in seen or f.material_index in still: continue
        seen.add(f.index); mine, todo = [], [f]
        while todo:
            g = todo.pop(); mine.append(g)
            for v in g.verts:
                for h in v.link_faces:
                    if h.index not in seen: seen.add(h.index); todo.append(h)
        c = np.array([g.calc_center_median() for g in mine]); n = np.array([g.normal for g in mine])
        paint = np.array([(g.material_index, *g.loops[0][m.col][:3]) for g in mine])
        best = None
        for turn in range(4):
            if turn: c, n = (np.stack([q[:, 2], q[:, 1], -q[:, 0]], 1) for q in (c, n))
            row = np.rint(np.hstack([(c - c.min(0)) * 400 + .31, n * 20 + .13, paint * 200])).astype(np.int32)
            order = np.lexsort(row.T[::-1]); name = row[order].tobytes()
            if best is None or name < best[0]: best = name, order
        out.append((best[0], [mine[k] for k in best[1]]))
    return out


def prune(m, reach=.12, other=None):
    """Takes out the faces that nobody can see: the backs of ornaments, and what is shut in between two things. A thing goes
    whole, or it loses the faces that are hidden in every copy of it, so that the copies stay alike and are kept once. `other` is a
    model at the same place, as points and faces, which hides things too."""
    b = m.bm
    b.normal_update(); b.verts.index_update(); b.faces.index_update()
    still = [i for i, k in enumerate(m.mats) if k in STILL]
    faces = [f for f in b.faces if f.material_index not in still]
    points, rings = [v.co.copy() for v in b.verts], [[v.index for v in f.verts] for f in faces]
    if other: rings += [[i + len(points) for i in r] for r in other[1]]; points += other[0]
    tree = BVHTree.FromPolygons(points, rings, epsilon=0)
    ways = [d for d in hemisphere(20) if d[2] > .7]

    def hidden(f):
        n = f.normal
        if n.length < .5: return True
        t = n.orthogonal().normalized(); u = n.cross(t); middle = f.calc_center_median()
        # A big face is looked at every hand's breadth, so that no strip of it that shows is missed.
        rim = [v.co for v in f.verts]
        if f.calc_area() > .02: rim = [p.lerp(q, i / k) for p, q in zip(rim, rim[1:] + rim[:1]) for k in (min(12, max(1, math.ceil((q - p).length / .12))),) for i in range(k)]
        spots = [middle] + [v.lerp(middle, k) for v in rim for k in ((.03, .12, .3, .6) if f.calc_area() > .02 else (.08, .5) if len(rim) < 9 else (.2,))]
        # And close to its edge, where a narrow rim may be all that shows.
        if f.calc_area() > .02: spots += [v + (middle - v) * min(.03, .01 / (middle - v).length) for v in rim]
        return not any(tree.ray_cast(p + n * .002, t * x + u * y + n * z, reach)[3] is None for p in spots for x, y, z in ways)
    gone, copies = [], {}
    for name, mine in things(m, still):
        lost = [hidden(f) for f in mine]
        if all(lost): gone += mine
        else: copies.setdefault(name, []).append((mine, lost))
    for each in copies.values():
        for k in range(len(each[0][0])):
            if all(lost[k] for _, lost in each): gone += [mine[k] for mine, _ in each]
    print(f'-- {sum(len(e) for e in copies.values())} things of {len(copies)} shapes', flush=True)
    bmesh.ops.delete(b, geom=gone, context='FACES')
    return len(gone)


def settle(m):
    """Marks the broad faces, which keep their light in the picture."""
    here, there = m.slot('ornament'), m.slot('plastic')
    for f in m.bm.faces:
        if f.material_index == here and f.calc_area() > BROAD: f.material_index = there


def finish(m, name, **shading):
    """Finishes a mesh; what burns or shines keeps its own color, with no shade painted into it."""
    bright = {i for i, k in enumerate(m.mats) if k in ('flame', 'glow', 'lava')}
    kept = [(i, [tuple(l[m.col]) for l in f.loops]) for i, f in enumerate(m.bm.faces) if f.material_index in bright]
    m.inside = True  # what stands under a rim or a collar is not dark all over
    ob = m.finish(name, tinted=True, **shading)
    col = ob.data.color_attributes['Col'].data
    for i, colors in kept:
        for k, c in zip(ob.data.polygons[i].loop_indices, colors): col[k].color = c
    return ob


# How high the terrace stands over the island's ground as seen from afar.
LIFT = .2


def paving(f):
    """The ground outside, which is one sheet: nothing in it may go down, for the studs of the island's ground are 7 cm high."""
    return f.normal.y > .99 and max(v.co.y for v in f.verts) < .3


def building(name, carve, ground=False, beside=None):
    """A model near and far, in plain colors: what makes the light on them is baked (temple_light.py)."""
    both = []
    for lod in (0, 1):
        m = Mesh()
        carve(Builder(m, lod))
        # From afar everything within a hand's breadth of a surface is cut into it; near by, the ground outside is, which is
        # seen from the air, and the rest stands clear of what lies under it: by more outside, which is seen from farther off.
        if lod:
            flatten(m, .13)
            # The island's own ground lies under the terrace, and far off a hand's breadth is too little to tell them apart.
            for v in m.bm.verts if ground else ():
                if .05 < v.co.y < LIFT: v.co.y = LIFT
        elif ground:
            flatten(m, .07, paving)
            # Its top is where feet and pedestals stand, clear of those studs.
            for v in {v for f in solid(m) if paving(f) for v in f.verts}:
                if v.co.y < FLOOR: v.co.y = FLOOR
        apart = sum(part(m, *((.02, paving) if ground else (.005,))) for _ in range(2)) if not lod else 0
        m.bm.verts.index_update()
        whole = [v.co.copy() for v in m.bm.verts], [[v.index for v in f.verts] for f in m.bm.faces]
        gone = prune(m, other=beside and beside[lod])
        SHAPE.setdefault(name, []).append(whole)
        settle(m)
        both.append(finish(m, f'{name}@{lod}', ao=False))
        tris = sum(len(p.vertices) - 2 for p in both[-1].data.polygons)
        print(f'-- {name}@{lod}: {tris} triangles, {gone} hidden faces left out, {apart} set back', flush=True)
    return both


def rooms(c):
    hall(c); vault(c)


def outside(c):
    shell(c); court(c)


def build():
    import temple_props
    from lightmap import by_rooms, unwrap
    from temple_light import ROOMS
    for name, carve in (('temple', outside), ('templeInside', rooms)): unwrap(building(name, carve, carve is outside, SHAPE.get('temple')), 2048, by_rooms(ROOMS))
    temple_props.build()
    write(os.path.join(HERE, '..', 'islands', 'models', 'temple.json'))
