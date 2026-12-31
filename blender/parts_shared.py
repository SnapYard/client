"""What the recipes for pieces share: placing, studs, the sockets underneath and the plain hollow shell."""
from kit import *


def rot(axis, deg):
    return Matrix.Rotation(math.radians(deg), 4, axis)


def at(x, y, z):
    return Matrix.Translation((x, y, z))


AXLE = rot('Z', -90)  # turns a lathe's y axis to +x


def stud_seg(d, D):
    if not D:
        return 6
    return 12 if d['w'] * d['d'] >= 32 else 16


def studs(m, d, seg, link=None):
    for c in d['connectors']:
        if c['type'] != 'stud' or link is not None and c['link'] != link:
            continue
        q = Vector((0, 1, 0)).rotation_difference(Vector(c['dir'])).to_matrix().to_4x4()
        m.stud(0, 0, 0, seg, matrix=at(*c['pos']) @ q)


def undersides(m, d, depth, y0=0.004):
    """Round tubes between four studs, thin pins under one-wide parts."""
    w, l = d['w'], d['d']
    seg = 8 if w * l >= 32 else 10
    if w > 1 and l > 1:
        for i in range(w - 1):
            for k in range(l - 1):
                m.tube(
                    STUD * 0.407, STUD * 0.3, y0, depth, seg,
                    matrix=at((i - (w - 2) / 2) * STUD, 0, (k - (l - 2) / 2) * STUD),
                )
    else:
        n = max(w, l)
        for i in range(n - 1):
            o = (i - (n - 2) / 2) * STUD
            m.lathe(
                [(0, y0), (STUD * 0.19, y0), (STUD * 0.19, depth)], 8,
                matrix=at(o if w > 1 else 0, 0, o if l > 1 else 0),
            )


G = 0.0016  # hairline gap between neighboring parts


def shell(m, d, detail, y1=None):
    w, l, h = d['w'] * STUD / 2 - G, d['d'] * STUD / 2 - G, (y1 or d['h'] * PLATE)
    if detail:
        deep = h - 0.05
        m.box(-w, w, 0, h, -l, l, hollow=deep)
        undersides(m, d, deep)
    else:
        m.box(-w, w, 0, h, -l, l, bevel=0.012, seg=1)
