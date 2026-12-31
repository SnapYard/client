"""Recipes for the big pieces that the islands' own buildings are made of. The same shapes are in the whole buildings
in desert.py and scenery.py.
"""
from parts_shared import *


def bigdome(m, d, D):
    r, h, n, seg = d['w'] * STUD / 2 - G, d['h'] * PLATE, 12 if D else 6, 48 if D else 18
    m.cyl(r, 0, .18, seg, 'dark', bevel=.02)
    r -= .06
    m.lathe(
        [
            (r * math.cos(i / n * math.pi / 2), .17 + (h - .17) * math.sin(i / n * math.pi / 2))
            for i in range(n + 1)
        ],
        seg,
    )
    for a in range(8):
        t = Matrix.Rotation(a * math.tau / 8, 4, 'Y')
        k = 10 if D else 4
        p = [
            (r * 1.004 * math.cos(i / k * 1.5), .17 + (h - .17) * 1.004 * math.sin(i / k * 1.5), 0)
            for i in range(k + 1)
        ]
        for q, s in zip(p, p[1:]):
            m.rod(t @ Vector(q), t @ Vector(s), .032, 'spring', 6 if D else 4)
    m.ball(.13, 'spring', at(0, h + .08, 0), 16 if D else 8, 8 if D else 4)


def quarter(m, d, D):
    """A quarter of a ring, two studs thick, about its low corner."""
    R, h, n = d['w'], d['h'] * PLATE, 14 if D else 6
    b, o, v = bmesh.new(), -R * STUD / 2, .012 if D else 0
    # Around the wall's section, a little rounded at the outside edges.
    a, z = (R - 2) * STUD + G, R * STUD - G
    section = [(a, 0), (z - v, 0), (z, v), (z, h - v), (z - v, h), (a, h)] if v else [(a, 0), (z, 0), (z, h), (a, h)]
    rows = []
    for i in range(n + 1):
        t = i / n * math.pi / 2
        c, s = math.cos(t), math.sin(t)
        # The ends stop short by the same gap as the sides.
        rows.append([
            b.verts.new((o + max(r * c, G), y, o + max(r * s, G))) for r, y in section
        ])
    k = len(section)
    for p, q in zip(rows, rows[1:]):
        for i in range(k):
            j = (i + 1) % k
            b.faces.new((p[i], p[j], q[j], q[i]))
    b.faces.new(rows[0])
    b.faces.new(rows[-1][::-1])
    bmesh.ops.recalc_face_normals(b, faces=b.faces)
    for e in b.edges:
        if e.calc_face_angle(0) > .9:
            e.smooth = False
    m.add(b)
    studs(m, d, stud_seg(d, D))


def lantern(m, d, D):
    n, top = 48 if D else 16, d['h'] * PLATE
    m.cyl(1.55, 0, PLATE, n, bevel=.02)
    for a in range(16):
        m.cyl(
            .03, PLATE - .01, .76, 8 if D else 4, bevel=.004,
            matrix=at(1.45 * math.cos(a * math.tau / 16), 0, 1.45 * math.sin(a * math.tau / 16)),
        )
    for y in (.46, .76):
        m.torus(1.45, .035, n, 8 if D else 4, matrix=at(0, y, 0))
    m.cyl(.62, PLATE, top - PLATE, n, 'glow', .02)
    for a in range(8):
        m.cyl(
            .04, PLATE - .01, top - PLATE + .01, 8 if D else 4, bevel=.004,
            matrix=at(.85 * math.cos(a * math.tau / 8), 0, .85 * math.sin(a * math.tau / 8)),
        )
    m.cyl(1.02, top - PLATE, top, n, bevel=.015)
    studs(m, d, stud_seg(d, D))


def dish(m, d, D):
    n = 48 if D else 18
    m.cyl(STUD - .006, 0, PLATE, n, 'metal', .015)
    m.cyl(.34, PLATE - .01, 2.5, n, 'metal', .03)
    m.lathe(
        [
            (.3, 2.4), (1.2, 2.65), (2.2, 3.3), (2.7, 4.1), (2.78, 4.1), (2.75, 4.0), (2.25, 3.18), (1.22, 2.52),
            (.3, 2.26),
        ][::-1],
        n, 'panel',
    )
    m.torus(2.74, .08, n, 8 if D else 5, matrix=at(0, 4.1, 0))
    m.cyl(.3, 2.4, 4.3, 14 if D else 8, bevel=.04, r1=.06)
    m.ball(.24, 'chrome', at(0, 4.4, 0), 16 if D else 8, 8 if D else 4)


def slit(m, d, D):
    z, s = STUD / 2, 2 if D else 1
    m.box(-.25, .25, 0, .82, z - .12, z, bevel=.02, seg=s)
    m.box(-.16, .16, .1, .72, z - .135, z - .05, 'dark', .01, seg=1)
    m.box(-.11, .11, .15, .38, z - .145, z - .06, 'glow', .01, seg=1)


def door(m, d, D):
    w, h, z, s = d['p']['wide'] / 2, d['h'] * PLATE, STUD / 2, 2 if D else 1
    m.box(-w, w, 0, h, z - .14, z, 'dark', .02, s)
    leaves = ((-w + .1, -.012), (.012, w - .1)) if w > .6 else ((-w + .1, w - .1),)
    for a, b in leaves:
        m.box(a, b, .02, h - .12, z - .2, z - .05, bevel=.02, seg=s)
        if D:
            for y0, y1 in ((.14, h * .44), (h * .5, h - .26)):
                m.box(a + .1, b - .1, y0, y1, z - .215, z - .1, bevel=.012, seg=1)
        x = b - .09 if a < -.1 and w > .6 else a + .09
        m.ball(.05, 'spring', at(x, h * .46, z - .23), 12 if D else 6, 6 if D else 4)


def awning(m, d, D):
    for i in range(8):
        x, mat = (i - 4) * STUD, 'panel' if i % 2 else 'plastic'
        l = 2 * STUD
        m.prism(
            [(-l, .02), (l - G, .5), (l - G, .56), (-l, .08)], x + G, x + STUD - G, mat, .008 if D else 0, seg=1,
        )
        m.box(x + G, x + STUD - G, -.0, .1, -l, -l + .03, mat, .008 if D else 0, seg=1)


def emblem(m, d, D):
    n, z, y = 32 if D else 14, STUD / 2, d['h'] * PLATE / 2
    m.cyl(.62, 0, .1, n, 'spring', .02, matrix=at(0, y, z) @ rot('X', -90))
    for a in range(8):
        m.box(-.09, .09, .5, 1.04, -.07, 0, bevel=.01, matrix=at(0, y, z) @ rot('Z', a * 45), seg=1)
