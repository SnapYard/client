"""Recipes for pieces to build with: bricks, slopes, stairs, round pieces, windows, fences, and the ornaments."""
from parts_shared import *


def box(m, d, D):
    shell(m, d, D)
    studs(m, d, stud_seg(d, D))


def grille(m, d, D):
    m.box(-STUD + G, STUD - G, 0, .06, -STUD / 2 + G, STUD / 2 - G)
    for i in range(5):
        z = (i - 2) * .066
        m.box(-STUD + .012, STUD - .012, .05, PLATE, z - .016, z + .016, bevel=.005, seg=1)
    for s in (-1, 1):
        m.box(
            s * (STUD - .024) - .022, s * (STUD - .024) + .022, .05, PLATE, -STUD / 2 + G, STUD / 2 - G,
            bevel=.006, seg=1,
        )


def slope(m, d, D):
    w, l, h = d['w'] * STUD / 2 - G, d['d'] * STUD / 2 - G, d['h'] * PLATE
    lip, top = d['p']['lip'] * PLATE, d['p']['top'] * STUD
    o = [(-l, 0), (l, 0), (l, h)] + ([(l - top + G, h)] if top else []) + [(-l, lip)]
    m.prism(o, -w, w, hollow=.05 if D else 0, seg=2 if D else 1)
    studs(m, d, stud_seg(d, D))


def stairs(m, d, D):
    w, n = d['w'] * STUD / 2 - G, int(d['p']['steps'])
    l, e, sg = d['d'] / 2, G / STUD, 2 if D else 1
    o = [(-l + e, 0), (-l + 1, 0), (l - 1, 2 * n - 2), (l - e, 2 * n - 2), (l - e, 2 * n)]
    for i in range(n - 1, 0, -1):
        o += [(-l + i + (0 if i else e), 2 * i + 2), (-l + i, 2 * i)]
    o += [(-l + e, 2)]
    m.prism([(z * STUD, y * PLATE) for z, y in o], -w, w, seg=sg)
    for i in range(n):  # a nosing and two grip lines on every tread
        z, y = (-l + i) * STUD, (2 * i + 2) * PLATE
        if D:
            [
                m.box(-w + .035, w - .035, y - .01, y + .007, z + f - .011, z + f + .011, bevel=.004, seg=1)
                for f in (.055, .1)
            ]
    if d['p']['rail']:
        for s in (-1, 1):
            x = s * (w - .046)
            for i in range(n):
                z, y = (-l + i + .5) * STUD, (2 * i + 2) * PLATE
                m.cyl(.026, y - .01, y + 6 * PLATE - .03, 12 if D else 6, matrix=at(x, 0, z))
                m.cyl(.042, y - .005, y + .035, 14 if D else 6, matrix=at(x, 0, z), bevel=.008 if D else 0)
            a, b = (-l * STUD + G, 7 * PLATE), ((l - 1) * STUD - G, (2 * n + 7) * PLATE)
            m.prism(
                [(a[0], a[1] - .09), (b[0], b[1] - .09), b, a], x - .042, x + .042, bevel=.016 if D else .006,
                seg=3 if D else 1,
            )
    if D:  # sockets show where it clips on
        for i in range(d['w'] - 1):
            x = (i - (d['w'] - 2) / 2) * STUD
            m.tube(STUD * .3, STUD * .2, -.0, .02, 10, matrix=at(x, 0, (-l + .5) * STUD))
    studs(m, d, stud_seg(d, D))


def landing(m, d, D):
    """A studded platform with a proud rim, so its edge reads as a step."""
    shell(m, d, D)
    w, l, h = d['w'] * STUD / 2 - G, d['d'] * STUD / 2 - G, 2 * PLATE
    if D:
        for s in (-1, 1):
            m.box(min(s * (w - .02), s * w), max(s * (w - .02), s * w), h - .055, h + .007, -l, l, bevel=.006, seg=2)
            m.box(-w, w, h - .055, h + .007, min(s * (l - .02), s * l), max(s * (l - .02), s * l), bevel=.006, seg=2)
    studs(m, d, stud_seg(d, D))


def spiral(m, d, D):
    """Two wedge-shaped treads on a round hub, the lower on the side you come from."""
    r, half, hand, sg = d['p']['reach'] * STUD, math.radians(d['p']['half']), d['p']['hand'], 2 if D else 1
    k = 6 if D else 2
    m.cyl(STUD * .49, 0, 4 * PLATE, 28 if D else 12, bevel=.01 if D else 0)
    if D:
        [m.torus(STUD * .49, .012, 28, 6, matrix=at(0, y * PLATE, 0)) for y in (.35, 3.65)]
    for n in (0, 1):
        mid = hand * math.radians(-11.25 if n else 11.25)
        h = (2 * n + 2) * PLATE
        y0 = (2 * n + 1.2) * PLATE
        o = [(-.28 * STUD, 0), (.28 * STUD, 0)] + [
            (r * math.sin(mid + half - 2 * half * i / k), r * math.cos(mid + half - 2 * half * i / k))
            for i in range(k + 1)
        ]
        b = bmesh.new()
        lo = [b.verts.new((x, y0, -f)) for x, f in o]
        hi = [b.verts.new((x, h, -f)) for x, f in o]
        b.faces.new(lo)
        b.faces.new(hi)
        for i in range(len(o)):
            j = (i + 1) % len(o)
            b.faces.new((lo[i], lo[j], hi[j], hi[i]))
        bmesh.ops.recalc_face_normals(b, faces=b.faces)
        bmesh.ops.bevel(
            b, geom=[e for e in b.edges if e.calc_face_angle(0) > .5], offset=.01, segments=sg, profile=.5,
            affect='EDGES', clamp_overlap=True,
        )
        m.add(b)
        out = Vector((math.sin(mid), 0, -math.cos(mid)))
        # brace
        m.rod(
            out * .4 * STUD + Vector((0, h - 1.75 * PLATE, 0)), out * r * .6 + Vector((0, y0 + .01, 0)), .026,
            'plastic', 10 if D else 6,
        )
        if D:
            e = mid + hand * half
            along, inward = Vector((math.sin(e), 0, -math.cos(e))), Vector((math.cos(e), 0, math.sin(e))) * -hand
            for f in (.05, .09):
                # grip lines on the front edge
                m.rod(
                    along * 1.0 * STUD + inward * f + Vector((0, h, 0)),
                    along * (r - .06) + inward * f + Vector((0, h, 0)), .008, 'plastic', 6,
                )
    studs(m, d, stud_seg(d, D))


def invslope(m, d, D):
    w, l, h = d['w'] * STUD / 2 - G, d['d'] * STUD / 2 - G, d['h'] * PLATE
    m.prism(
        [(0, 0), (l, 0), (l, h), (-l, h), (-l, h - .45 * PLATE)], -w, w, hollow=.05 if D else 0, seg=2 if D else 1
    )
    studs(m, d, stud_seg(d, D))


def curve(m, d, D):
    w, l, h = d['w'] * STUD / 2 - G, d['d'] * STUD / 2 - G, d['h'] * PLATE
    n, lip = (14 if D else 6), .55 * PLATE
    arc = [
        (l - 2 * l * math.sin(t / n * math.pi / 2), lip + (h - lip) * math.cos(t / n * math.pi / 2))
        for t in range(n + 1)
    ]
    m.prism([(-l, 0), (l, 0)] + arc, -w, w, hollow=.04 if D else 0, seg=2 if D else 1, smooth_angle=.5)


def nose(m, d, D):
    b = bmesh.new()
    s = STUD
    lo = [(-2, 0, 2), (2, 0, 2), (1, 0, -2), (-1, 0, -2)]
    hi = [(-2, 3, 2), (2, 3, 2), (2, 3, 1), (1, .55, -2), (-1, .55, -2), (-2, 3, 1)]
    f = lambda p: b.verts.new((p[0] * s * .997, p[1] * PLATE, p[2] * s * .997))
    for p in lo + hi:
        f(p)
    r = bmesh.ops.convex_hull(b, input=b.verts)
    bmesh.ops.dissolve_limit(b, angle_limit=.02, verts=b.verts, edges=b.edges)
    bmesh.ops.recalc_face_normals(b, faces=b.faces)
    bmesh.ops.bevel(
        b, geom=list(b.edges), offset=.012, segments=2 if D else 1, profile=.5, affect='EDGES', clamp_overlap=True
    )
    m.add(b)
    studs(m, d, stud_seg(d, D))


def round_(m, d, D):
    r, h, n = d['w'] * STUD / 2 - .004, d['h'] * PLATE, (28 if D else 12)
    if d['w'] > 1:
        n = 36 if D else 14
    inner = r - .05
    if D:
        m.lathe(
            [
                (0, h - .045), (inner, h - .045), (inner, 0), (r - .008, 0), (r, .008), (r, h - .012),
                (r - .004, h - .004), (r - .012, h), (0, h),
            ],
            n,
        )
    else:
        m.cyl(r, 0, h, n)
    if D and d['w'] == 2:
        m.tube(STUD * .407, STUD * .3, .004, h - .045, 10)
    studs(m, d, stud_seg(d, D))


def cone(m, d, D):
    r, h, n = d['w'] * STUD / 2 - .004, d['h'] * PLATE, (32 if D else 12)
    t = STUD * .3 if d['w'] == 1 else STUD * .32
    m.lathe(
        [
            (0, .05), (r - .05, .05), (r - .05, 0), (r - .008, 0), (r, .008), (r, .07), (t + .006, h - .02),
            (t - .006, h - .004), (t - .02, h), (0, h),
        ],
        n,
    )
    studs(m, d, stud_seg(d, D))


def dome(m, d, D):
    r, h, n = STUD - .004, d['h'] * PLATE, 10 if D else 5
    m.lathe(
        [(0, 0), (r, 0), (r, .05)] + [
            (r * math.cos(i / n * math.pi / 2), .05 + (h - .05) * math.sin(i / n * math.pi / 2))
            for i in range(1, n + 1)
        ],
        40 if D else 14,
    )


def arch(m, d, D):
    w, h, z = d['w'] * STUD / 2 - G, d['h'] * PLATE, STUD / 2 - G
    r, n = w - STUD + 2 * G, 18 if D else 6
    top = h - PLATE * (1 if d['w'] > 4 else 1.5)
    # Outline in x, y: extrude along z by turning a prism.
    arc = [(r * math.cos(i / n * math.pi), top * math.sin(i / n * math.pi)) for i in range(n + 1)]
    for a, b in zip(arc, arc[1:]):
        m.prism([(-a[0], a[1]), (-b[0], b[1]), (-b[0], h), (-a[0], h)], -z, z, bevel=0, matrix=rot('Y', 90))
    for s in (-1, 1):
        m.box(min(s * r, s * w), max(s * r, s * w), 0, h, -z, z, seg=2 if D else 1)
    studs(m, d, stud_seg(d, D))


def windscreen(m, d, D):
    w, l, h = 2 * STUD - G, STUD - G, d['h'] * PLATE
    s = PLATE
    m.box(-w, w, 0, .8 * s, -l, l, seg=2 if D else 1)
    m.prism([(-l, .7 * s), (-l + .05, .7 * s), (.05, h), (0, h)], -w, w, bevel=.008, seg=2 if D else 1)
    for q in (-1, 1):
        m.prism(
            [(-l, .7 * s), (l, .7 * s), (l, h), (.02, h)], q * (w - .02) - .02, q * (w - .02) + .02, bevel=.008,
            seg=2 if D else 1,
        )
    m.box(-w, w, h - s, h, 0, l, seg=2 if D else 1)
    # A slim gasket and silver corner posts keep the clear canopy readable against the sky.
    m.box(-w,w,.018,.081,-l-.003,-l+.044,'dark',.008,seg=1)
    m.box(-w,w,h-.035,h,-.012,.047,'dark',.008,seg=1)
    for sign in (-1,1):
        x = sign*(w-.028)
        m.rod((x,.082,-l+.019),(x,h-.024,.011),.029,'metal',10 if D else 6)
        m.rod((x,.083,l-.026),(x,h-.029,l-.026),.024,'dark',10 if D else 6)
        if D:
            m.cyl(.019,0,.013,6,'metal',.002,at(sign*(w-.065),.05,-l) @ rot('X',-90))
            m.rod((.078*sign,.152,-.329),(.438*sign,.216,-.296),.009,'dark',6)
    studs(m, d, stud_seg(d, D))


def window(m, d, D):
    w, h, z = d['w'] * STUD / 2 - G, d['h'] * PLATE, STUD / 2 - G
    sg = 2 if D else 1
    m.box(-w, w, 0, .09, -z, z, seg=sg)
    m.box(-w, w, h - .09, h, -z, z, seg=sg)
    for s in (-1, 1):
        m.box(s * (w - .04) - .04, s * (w - .04) + .04, .08, h - .08, -z, z, seg=sg)
    m.box(-w + .06, w - .06, .07, h - .07, -.03, .03, mat='glass', bevel=.006, seg=1)
    studs(m, d, stud_seg(d, D))


def fence(m, d, D):
    w, h, z = 2 * STUD - G, d['h'] * PLATE, STUD / 2 - G
    sg = 2 if D else 1
    m.box(-w, w, 0, .1, -z, z, seg=sg)
    m.box(-w, w, h - .12, h, -z, z, seg=sg)
    for i in range(8):
        x = (i - 3.5) * STUD / 2
        m.cyl(.032, .08, h - .1, 10 if D else 6, matrix=at(x, 0, 0))
    m.box(-w, w, h * .48, h * .48 + .05, -.028, .028, seg=1)
    studs(m, d, stud_seg(d, D))


def panel(m, d, D):
    w, h, z = 2 * STUD - G, d['h'] * PLATE, STUD / 2 - G
    m.box(-w, w, 0, PLATE, -z, z)
    m.box(-w, w, PLATE * .8, h, z - .08, z)


def oval(x, y, z, a, b, c, tip=0):
    return at(x, y, z) @ rot('X', tip) @ Matrix.Diagonal((a, b, c, 1))


def frog(m, d, D):
    """The siege trophy. A little princeling with a jeweled collar and a three-pointed grin."""
    from mold import sweep, jewel

    n = 28 if D else 14

    def bulb(T, mat='plastic', k=1):
        j = max(8, round(n * k))
        m.ball(1, mat, T, j, max(5, j // 2))

    bulb(oval(0, .385, .092, .485, .373, .502, -14))
    bulb(oval(0, .3, -.19, .314, .246, .246, 14), 'panel')
    bulb(oval(0, .631, -.161, .447, .275, .388))
    # Short, splayed arms and big finger pads merge at the wrist. Keep the feet on the studs.
    for s in (-1, 1):
        bulb(oval(s * .43, .235, .206, .189, .22, .307, 14), k=.83)
        bulb(oval(s * .463, .066, .021, .158, .066, .251), k=.7)
        sweep(
            m,
            [
                (s * .309, .42, -.224, .093),
                (s * .386, .264, -.268, .095),
                (s * .361, .159, -.359, .074),
                (s * .36, .062, -.448, .081),
            ],
            seg=14 if D else 7,
        )
        bulb(oval(s * .36, .068, -.448, .125, .065, .092), k=.61)
        for i in (-1, 0, 1):
            x = s * .36 + i * .099
            z = -.559 + abs(i) * .035
            m.rod((s * .36 + i * .05, .07, -.439), (x, .049, z), .041, 'plastic', 9 if D else 6)
            bulb(oval(x, .046, z, .057, .045, .068), k=.47)
        if D:
            for t in (-1, 0, 1):
                x = s * .477 + t * .082
                bulb(oval(x, .032, -.181 + abs(t) * .028, .044, .032, .071), k=.4)
            for x, y, z, r in ((.604, .31, .17, .04), (.592, .254, .055, .031), (.52, .322, .44, .036)):
                bulb(oval(x * s, y, z, r * .73, r, r), 'spring', .34)

        # Enamel irises, a warm inner ring and tiny off-center reflections.
        bulb(oval(s * .224, .824, -.24, .163, .171, .17), k=.89)
        eye = at(s * .235, .845, -.339) @ rot('Y', -s * 18) @ rot('X', -84)
        m.cyl(.124, 0, .052, n, 'panel', .017, eye)
        m.cyl(.101, .046, .064, n, 'enamel', .008, eye)
        m.torus(.079, .006, n, 6, 'spring', eye @ at(0, .064, 0))
        bulb(eye @ oval(0, .06, 0, .072, .031, .086), 'dark', .73)
        bulb(eye @ oval(.027, .086, .035, .021, .009, .024), 'panel', .42)
        if D:
            bulb(eye @ oval(-.03, .086, -.024, .009, .005, .011), 'panel', .3)
            bulb(oval(s * .075, .707, -.53, .016, .011, .008), 'dark', .35)
            for i in range(3):
                a = math.radians(45 + 8 * i)
                bulb(
                    oval(
                        .433 * s * math.sin(a),
                        .697 + .013 * (i % 2),
                        -.161 - .377 * math.cos(a),
                        .013,
                        .013,
                        .013,
                    ),
                    'spring',
                    .3,
                )
    smile = []
    for i in range(n + 1):
        a = math.radians(-68 + 136 * i / n)
        y = .589 + .082 * (1 - math.cos(a)) + .007 * math.cos(a * 5)
        k = math.sqrt(max(0, 1 - ((y - .631) / .275) ** 2))
        smile.append((math.sin(a) * .448 * k, y, -.161 - math.cos(a) * .39 * k, .011))
    sweep(m, smile, 'dark', seg=7 if D else 5)
    for p in (smile[0], smile[-1]):
        m.ball(.019, 'dark', at(*p[:3]), 10, 6)

    # Velvet mantle. The front is fastened by a small sapphire.
    m.torus(.389, .042, 32 if D else 16, 8, 'brake', oval(0, .439, .005, 1.14, 1, .978, 11))
    brooch = at(0, .399, -.413) @ rot('X', -94)
    m.cyl(.067, -.054, .016, 10, 'spring', .006, brooch)
    jewel(m, .049, 'enamel', brooch @ at(0, .012, 0), 7)
    for s in (-1, 1):
        for i in range(3):
            a = math.radians(14 + 14 * i)
            x = math.sin(a) * s * .446
            bulb(oval(x, .457 + .018 * math.cos(a), -.37 * math.cos(a), .029, .03, .026), 'spring', .4)

    # The band is raised between the eyes so it reads in front and rear views.
    T = at(0, .872, -.094) @ rot('X', -9)
    m.lathe([(.141, 0), (.172, 0), (.19, .096), (.16, .096), (.141, 0)], n, 'spring', T)
    for y, r in ((.017, .174), (.085, .187)):
        m.torus(r, .012, n, 6, 'chrome', T @ at(0, y, 0))
    for i in range(7):
        A = T @ rot('Y', i * 360 / 7) @ at(0, 0, -.177)
        h = .217 if not i else .239
        m.prism(
            [(-.079, .093), (.079, .093), (.043, .132), (0, h), (-.043, .132)],
            -.016,
            .016,
            'spring',
            .007,
            seg=1,
            matrix=A @ rot('X', -12) @ rot('Y', 90),
        )
        m.ball(.022, 'chrome', A @ at(0, h * .975, -h * .2), 10, 6)
        if D or not i:
            jewel(
                m,
                .03 if i else .041,
                'brake' if i % 2 else 'enamel',
                A @ at(0, .068 if not i else .052, -.012) @ rot('X', -90),
                6,
            )


def boulder(m, d, D):
    import random
    rnd = random.Random(11)
    b = bmesh.new()
    bmesh.ops.create_icosphere(b, subdivisions=3 if D else 2, radius=d['p']['radius'])
    dents = [
        (Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1))).normalized(), rnd.uniform(.8, .93))
        for _ in range(26)
    ]
    for v in b.verts:  # flat faces knocked off a ball
        n = v.co.normalized()
        v.co *= min([1.04] + [k / max(.01, n.dot(a)) for a, k in dents])
    m.add(b, 'plastic', smooth=False)
