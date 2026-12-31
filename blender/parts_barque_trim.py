"""Keeps the barge's models light: no cut edges too fine to see, none at all on the far model, and no buried faces."""
import math
import bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from kit import Mesh, hemisphere

FINE = .006
AWAY = [Vector(v) for v in hemisphere(72)]


def buried(tree, face):
    """Whether every line of sight from every part of a face ends on something else."""
    n = face.normal
    if n.length < .5:
        return False
    a = n.orthogonal().normalized()
    b = n.cross(a)
    c = face.calc_center_median()
    sky = [a * d.x + b * d.y + n * d.z for d in AWAY]
    # Points all over the face, closer than its details are to each other, so that no strip of it that shows is missed.
    spots = [c]
    for e in face.edges:
        p, q = e.verts[0].co, e.verts[1].co
        many = min(24, max(1, math.ceil((q - p).length / .05)))
        spots += [c.lerp(p.lerp(q, i / many), k) for i in range(many + 1) for k in (.35, .7, .97)]
    for q in spots:
        p = q + n * .0006
        if any(tree.ray_cast(p, d)[0] is None for d in sky):
            return False
    return True


def lighten(m, D):
    """Has a mesh leave off the cut edges that don't show from where this model is seen."""
    m.near = D

    def prism(outline, x0, x1, mat='plastic', bevel=0, *rest, **more):
        Mesh.prism(m, outline, x0, x1, mat, bevel if D and bevel > FINE else 0, *rest, **more)

    def cyl(r, y0, y1, seg=24, mat='plastic', bevel=0, matrix=None, r1=None, bottom=True):
        if D and bevel > FINE:
            return Mesh.cyl(m, r, y0, y1, seg, mat, bevel, matrix, r1, bottom)
        m.lathe([(0, y0)] * bottom + [(r, y0), (r if r1 is None else r1, y1), (0, y1)], seg, mat, matrix)
    m.prism, m.cyl = prism, cyl


def trimmed(recipe, seams=False):
    """The same recipe, lighter and without its buried faces. `seams` keeps every cut edge near by: they part the boards of a deck."""
    def draw(m, d, D):
        if not (seams and D):
            lighten(m, D)
        m.inside = True
        recipe(m, d, D)
        m.bm.normal_update()
        # A flame only says where a fire stands. It hides nothing, and least of all the coals that it stands on.
        fires = [i for i, k in enumerate(m.mats) if k in ('flame', 'flame-deep')]
        solid = [f for f in m.bm.faces if f.material_index not in fires]
        m.bm.verts.index_update()
        tree = BVHTree.FromPolygons([v.co for v in m.bm.verts], [[v.index for v in f.verts] for f in solid]) if fires else BVHTree.FromBMesh(m.bm)
        bmesh.ops.delete(m.bm, geom=[f for f in solid if buried(tree, f)], context='FACES')
    return draw
