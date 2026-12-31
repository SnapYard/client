"""Recipes for pieces that fly: thrusters, propellers, wings, fins, skids, balloons, cores, and the weight."""
from parts_shared import *


def thruster(m, d, D):
    k = (d.get('p') or {}).get('scale', 1)
    h = .33 * k
    seg = 32 if D else 14
    S = lambda pts: [(r * k, y * k) for r, y in pts]
    m.box(-.3 * k, .3 * k, 0, .1 * k, -.6 * k, .4 * k, 'dark', seg=2 if D else 1)
    T = at(0, h, 0) @ rot('X', 90)
    m.lathe(
        S([(0, -.68), (.09, -.66), (.18, -.58), (.245, -.44), (.265, -.28), (.265, .3), (.25, .36), (.17, .42)]), seg,
        'plastic', T,
    )
    m.lathe(
        S([(.15, .40), (.155, .44), (.2, .54), (.27, .68), (.255, .69), (.18, .55), (.13, .44), (0, .42)]), seg,
        'metal', T,
    )
    # Recessed turbine and an insulated ring inside the nozzle.
    m.lathe(S([(.125,.43),(.205,.609),(.2,.615),(.104,.48),(0,.48)]), seg, 'dark', T)
    m.torus(.191*k,.012*k,seg,6 if D else 4,'spring',T @ at(0,.612*k,0))
    m.cyl(.078*k,.467*k,.62*k,16 if D else 8,'metal',.005*k,T,r1=.018*k)
    m.lathe(S([(.267,-.239),(.267,-.078)]), seg, 'enamel', T)
    m.lathe(S([(.268,-.226),(.268,-.19)]), seg, 'spring', T)
    if D:
        for i in range(10):
            R = T @ rot('Y',i*36)
            m.box(.063*k,.146*k,.487*k,.516*k,-.008*k,.008*k,'metal',0,matrix=R @ rot('X',.8))
            m.box(-.014*k,.014*k,-.24*k,-.08*k,.264*k,.272*k,'metal',.003*k,seg=1,matrix=R)
        for y in (-.3, .02, .31):
            m.torus(.266 * k, .014 * k, 32, 6, 'metal', T @ at(0, y * k, 0))
    for a in (45, 135, 225, 315):
        m.box(
            -.016 * k, .016 * k, .24 * k, .36 * k, .1 * k, .42 * k, 'plastic', .006 * k, seg=1,
            matrix=at(0, h, 0) @ rot('Z', a),
        )


def propeller(m, d, D):
    """A cowled engine on a pylon; its blades are a mesh of their own so that they can turn."""
    y = d['p']['y']
    seg = 36 if D else 14
    sg = 2 if D else 1
    l = 1.5 * STUD
    T = at(0, y, 0) @ rot('X', 90)
    m.box(-STUD + G, STUD - G, 0, .1, -l + G, l - G, 'dark', seg=sg)
    m.box(-.17, .17, .08, y, -l + .09, l - .12, 'plastic', .03, seg=sg)
    m.lathe(
        [
            (0, -l + .12), (.2, -l + .12), (.215, -l + .03), (.255, -l),
            (.29, -l + .05), (.305, -l + .16), (.3, .0), (.27, l - .36), (.2, l - .13), (.1, l - .03), (0, l - .02),
        ],
        seg, 'plastic', T,
    )
    m.torus(.285, .02, seg, 8 if D else 5, 'chrome', T @ at(0, -l + .035, 0))
    m.lathe([(.302,-.206),(.309,-.197),(.308,-.068),(.301,-.063)],seg,'panel',T)
    m.lathe([(.305,-.151),(.311,-.149),(.311,-.119),(.306,-.117)],seg,'enamel',T)
    m.cyl(.205,-l+.104,-l+.123,seg,'dark',.002,T)
    if D:
        m.torus(.3, .012, seg, 6, 'metal', T @ at(0, .06, 0))
        for i in range(9):
            m.cyl(.03, .0, .19, 8, 'metal', .006, T @ rot('Y', i * 40) @ at(0, -l + .1, 0) @ rot('Z', 90))
            m.cyl(.012,0,.015,6,'spring',0,T @ rot('Y',i*40) @ at(.25,-l-.01,0))
    for s in (-1, 1):
        for i in range(3):
            z = -l + .3 + i * .15
            m.rod((s * .24, y - .1, z), (s * .335, y - .16, z + .07), .026, 'chrome', 10 if D else 6)


def blades(d, D):
    m, p = Mesh(), d['p']
    y, z, r = p['y'], p['z'], p['r']
    T = at(0, y, z)
    m.lathe(
        [(0, -.05), (.11, -.05), (.105, .04), (.075, .12), (.03, .165), (0, .17)], 28 if D else 12, 'spring',
        T @ rot('X', -90),
    )
    m.torus(.107,.012,26 if D else 12,6,'chrome',T @ rot('X',-90))
    for i in range(3):
        B = T @ rot('Z', i * 120)
        # Both levels of detail share the exact blade-tip stripes.
        samples = ([0,.14,.28,.42,.56,.70] if D else [0,.45]) + [.744,.797,.86,.953,1]
        b = bmesh.new()
        rows = []
        for t in samples:
            q = .07 + (r - .07) * t
            w = .05 + .045 * math.sin(min(1, t * 1.25) * math.pi * .85)
            w = w if t < 1 else .035
            a = math.radians(48 - 32 * t)
            th = .013 * (1 - .5 * t)
            rows.append([
                b.verts.new((
                    c * w * math.cos(a) - e * th * math.sin(a), q, c * w * math.sin(a) + e * th * math.cos(a)
                ))
                for c, e in ((-1, 0), (0, 1), (1, 0), (0, -1))
            ])
        for u, v in zip(rows, rows[1:]):
            for j in range(4):
                b.faces.new((u[j], u[(j + 1) % 4], v[(j + 1) % 4], v[j]))
        b.faces.new(rows[0])
        b.faces.new(rows[-1])
        bmesh.ops.recalc_face_normals(b, faces=b.faces)
        m.add(b, 'dark', B)
    for face in m.bm.faces:
        v = face.calc_center_median()
        t=(math.hypot(v.x,v.y-y)-.07)/(r-.07)
        if t > .86:
            face.material_index=m.slot('spring')
        elif .744 < t < .797:
            face.material_index=m.slot('panel')
    return m


def flat(m, pts, y0, y1, mat='plastic', bevel=.014, seg=2, matrix=None):
    """Extrudes an outline drawn from above, in meters."""
    T = rot('Z', 90)
    m.prism([(z, -x) for x, z in pts], y0, y1, mat, bevel, seg=seg, matrix=matrix @ T if matrix else T)


def wing(m, d, D):
    s, h, sg = d['p']['hand'], PLATE, 3 if D else 1
    e = G / STUD
    o = [(-4 + e, -2 + e), (-1, -2 + e), (3.7, -.12), (4 - e, .3), (4 - e, 1.7), (3.75, 2 - e), (-4 + e, 2 - e)]
    if s < 0:
        o = [(-x, z) for x, z in reversed(o)]
    flat(m, [(x * STUD, z * STUD) for x, z in o], 0, h, bevel=.022 if D else .01, seg=sg)
    # Dipped tips and racing stripes, printed through to the underside for fly-bys.
    def band(a,b,mat):
        leading=lambda x: -1.94 + .4 * max(0,x+1)
        polygon=[(x*s*STUD,z*STUD) for x,z in [(a,leading(a)),(b,leading(b)),(b,1.95),(a,1.95)]]
        flat(m,polygon,h-.001,h+.004,mat,0)
        flat(m,polygon,-.004,.001,mat,0)
    for a,b,col in [(2.9,3.58,'enamel'),(2.175,2.75,'panel'),(1.88,2.03,'spring'),(-1.52,-1.29,'panel')]:
        band(a,b,col)
    tip = [(-.98,-1.978),(3.65,-.122),(3.53,-.035),(-.98,-1.817)]
    flat(m,[(x*s*STUD,z*STUD) for x,z in tip],h-.02,h+.006,'panel',.002,1)
    if D:  # flap line, and a light at the tip
        m.box(
            min(s * -3.6, s * 2.6) * STUD, max(s * -3.6, s * 2.6) * STUD, -.004, .01, 1.35 * STUD, 1.39 * STUD,
            'dark', .002, seg=1,
        )
    m.box(
        min(s * 3.86, s * 4.02) * STUD, max(s * 3.86, s * 4.02) * STUD, .035, .1, .5 * STUD, 1.0 * STUD, 'go' if s>0 else 'brake', .012,
        seg=1,
    )
    studs(m, d, stud_seg(d, D))


def dragonfly(m, d, D):
    """A clear leaf on a jointed root, with a stout front spar and branching veins."""
    p, S = d['p'], STUD
    L, half = p['reach'] * S, p['half'] * S
    n = 22 if D else 8
    sg = 2 if D else 1
    m.box(-S + G, S - G, 0, 2 * PLATE, -S + G, S - G, seg=sg)
    m.box(-S + G, S - G, 2 * PLATE, 4 * PLATE, -S + G, S - G, seg=sg)
    m.box(-S + .02, S - .02, 1.9 * PLATE, 2.1 * PLATE, -S + .02, S - .02, 'dark', .004, seg=1)
    # The outer spar passes above a four-plate fuel can, with its knuckle inside the mounting block.
    T = at(S - .02, 4.3 * PLATE, 0) @ rot('Z', p['rise'])
    m.cyl(.069, -.073, .015, 20 if D else 10, 'metal', .008 if D else 0, T @ AXLE)
    m.cyl(.032, .012, .182, 14 if D else 8, 'spring', .004 if D else 0, T @ AXLE)
    wide = lambda t: half * (
        math.sin(math.pi * min(1, .06 + .94 * t ** .72)) ** .62 if 0 < t < 1 else (.42 if t == 0 else 0)
    )
    P = lambda t, k: Vector((.08 + L * t, 0, k * wide(t)))
    ts = [i / n for i in range(n + 1)]
    edge = (
        [(P(t, -1).x, P(t, -1).z) for t in ts]
        + [(P(t, 1).x, P(t, 1).z) for t in reversed(ts[1:-1])]
        + [(P(0, 1).x, P(0, 1).z)]
    )
    flat(m, edge, -.006, .006, 'glass', 0, 1, T)
    # A sweeping brass leading edge, tapered inlays and a small oval recognition mark.
    def inlay(points, mat):
        flat(m,[(point.x,point.z) for point in points],-.008,.008,mat,0,1,T)
    rim = [P(t,-.97) for t in ts] + [P(t,-.82) for t in reversed(ts[:-1])]
    inlay(rim,'spring')
    for a,b in [(.22,.26),(.31,.333),(.68,.724)]:
        inlay([P(a,-.81),P(b,-.81),P(b+.08,.93),P(a+.08,.93)],'plastic')
    at_tip=T @ Matrix.Translation(P(.818,0))
    for i,(radius,mat) in enumerate([(.193,'enamel'),(.152,'panel'),(.109,'plastic'),(.042,'spring')]):
        dy=.009 + .002*i
        m.cyl(radius,-dy,dy,26 if D else 10,mat,0,at_tip)
    V = lambda a, b, r, q=8: m.rod(T @ a, T @ b, r, 'plastic', q if D else 5)
    for k, r in ((-1, .034), (1, .016)):
        for a, b in zip(ts, ts[1:]):
            V(P(a, k), P(b, k), r * (1 - .55 * a))
    for a, b in zip(ts, ts[1:]):
        if b < .97:
            V(P(a, -.35), P(b, -.35), .022 * (1 - .6 * a))
            V(P(a, .3), P(b, .3), .013 * (1 - .5 * a), 6)
    if D:
        for i in range(1, 12):
            t = i / 12.5
            V(P(t, -.35), P(t + .035, -1), .008, 5)
            V(P(t, -.35), P(t + .05, .3), .008, 5)
            V(P(t, .3), P(min(.985, t + .07), 1), .008, 5)


def fin(m, d, D):
    w, l, h = STUD / 2 - G, 2 * STUD - G, d['h'] * PLATE
    sg = 3 if D else 1
    m.box(-w, w, 0, PLATE, -l, l, seg=sg)
    m.prism(
        [
            (-l + .06, PLATE * .8), (l - .02, PLATE * .8), (l - .02, h - .05), (l - .07, h), (.24 * STUD * 3, h),
            (.5 * STUD, h - .05),
        ],
        -.062, .062, bevel=.03 if D else .01, seg=sg,
    )
    # The tail carries a compass star. Both cheeks read the same way from the ground.
    m.prism([(-.331,.327),(.605,.327),(.605,.51),(-.185,.51)],-.064,.064,'panel',0)
    m.prism([(-.392,.254),(.605,.254),(.605,.297),(-.355,.297)],-.064,.064,'spring',0)
    m.prism([(.142,1.085),(.666,1.085),(.664,1.175),(.21,1.175)],-.064,.064,'enamel',0)
    for i,(r,mat) in enumerate([(.226,'enamel'),(.18,'panel')]):
        thickness = .068 + .003*i
        m.cyl(r,-thickness,thickness,28 if D else 12,mat,0,at(0,.792,.288) @ AXLE)
    star=[]
    for i in range(8):
        t=i*math.pi/4
        r=.155 if i%2==0 else .052
        star.append((.288+r*math.cos(t),.792+r*math.sin(t)))
    m.prism(star,-.074,.074,'plastic',0)
    if D:
        m.prism([(.541,.164),(.554,.164),(.554,h-.12),(.541,h-.12)],-.066,.066,'dark',0)
        for cy in (.234,.58,1.113):
            m.box(-.079,.079,cy-.022,cy+.022,.52,.587,'metal',.005,seg=1)
    m.box(-.03, .03, h - .02, h + .025, l - .2, l - .09, 'glow', .01, seg=1)


def skid(m, d, D):
    h, w = d['h'] * PLATE, .13
    sg = 2 if D else 1
    # One uninterrupted ski, with turned-up tips and a replaceable glide strip.
    profile = [(4.97, 1.15), (4.65, .45), (4, 0), (-3, 0), (-4.1, .5), (-4.8, 1.6), (-4.98, 2.5)]
    edge = [(z * STUD, y * PLATE) for z, y in profile]
    def runner(a, b, width, mat, bevel):
        below = [(z, y + a) for z, y in edge]
        above = [(z + (.04 if z < -1.55 else -.04 if z > 1.55 else 0), y + b) for z, y in reversed(edge)]
        m.prism(below + above, -width, width, mat, bevel, seg=sg)
    runner(.025, .115, w, 'plastic', .013)
    runner(0, .033, w - .009, 'dark', .004 if D else 0)
    if D:
        # Recessed cheek plates with two exposed fasteners on each side.
        for s in (-1, 1):
            m.box(*sorted((s * .123, s * .132)), .05, .096, -.64, .64, 'metal', .004, seg=1)
            for z in (-.58, .58):
                m.cyl(.019, -.012, .012, 6, 'dark', 0, at(s * .13, .074, z) @ AXLE)
    for z in (-3.5, 3.5):
        z *= STUD
        m.box(-STUD / 2 + G, STUD / 2 - G, h - .1, h, z - STUD / 2 + G, z + STUD / 2 - G, seg=sg)
        m.rod((0, .105, z), (0, h - .08, z), .058, 'metal', 14 if D else 7)
        m.cyl(.085, .10, h * .55, 16 if D else 8, 'plastic', .012 if D else 0, at(0, 0, z))
        q = .42 if z < 0 else -.42
        m.rod((0, .07, z + q), (0, h - .14, z), .03, 'metal', 10 if D else 6)
        if D:
            [m.torus(.066, .013, 14, 6, 'spring', at(0, h * .6 + i * .036, z)) for i in range(4)]
    studs(m, d, stud_seg(d, D))


def balloon(m, d, D):
    """The pod the balloon folds into."""
    w, h, sg = d['w'] * STUD / 2 - G, 3 * PLATE, 3 if D else 1
    k = w / (STUD - G)
    m.box(-w, w, 0, h * .3, -w, w, 'dark', .012, seg=sg)
    m.box(-w, w, h * .3 + .002, h * .86, -w, w, 'plastic', .03, seg=sg)
    m.lathe(
        [
            (r * k, y)
            for r, y in [
                (.29, h * .84), (.305, h * .9), (.305, h * .97), (.28, h), (.24, h), (.225, h * .95), (.225, h * .82),
                (0, h * .82),
            ]
        ],
        36 if D else 14, 'metal',
    )
    m.lathe(
        [(r * k, y) for r, y in [(.2, h * .8), (.19, h * .9), (.12, h * .96), (0, h * .975)]], 24 if D else 10,
        'panel',
    )
    if D:
        for a in range(4):
            m.box(
                -.13 * k, .13 * k, h * .42, h * .72, -.008, .008, 'dark', .006, seg=1,
                matrix=rot('Y', a * 90) @ at(0, 0, w),
            )
            for i in range(3):
                low=h*(.467+.09*i)
                m.box(-.108*k,.108*k,low,low+.011,-.003,.008,'metal',.001,seg=1,
                      matrix=rot('Y',a*90) @ at(0,0,w+.007))
            m.cyl(.02*k,0,.014,10,'spring',.001,rot('Y',a*90) @ at(.28*k,h*.58,w-.006) @ rot('X',90))


def antigravity(m, d, D):
    """A cold blue lift cell between two armored, stud-compatible end caps."""
    w, h = d['w'] * STUD / 2 - G, d['h'] * PLATE
    wide = d['w'] > 1
    sg, n = (2, 32 if wide else 20) if D else (1, 12)
    radius = w*.87
    # The wide upper deck has a skylight in the space between all four studs.
    m.box(-w, w, .006, .079, -w, w, 'plastic', .015, seg=sg, hollow=.057 if D else 0)
    m.box(-w, w, h-.086, h, -w, w, 'plastic', .017, seg=sg)
    m.box(-w+.013, w-.013, .077, .108, -w+.013, w-.013, 'dark', .007, seg=1)
    m.box(-w+.013, w-.013, h-.111, h-.083, -w+.013, w-.013, 'dark', .007, seg=1)
    studs(m, d, stud_seg(d, D))
    if wide:
        m.cyl(.122, h-.007, h+.007, n, 'dark', .002)
        m.cyl(.104, h+.006, h+.011, n, 'glow', .002)
        m.cyl(.069, h+.011, h+.019, n, 'metal', .003)
        if D:
            m.cyl(.048, h+.018, h+.023, 8, 'dark', .001)
            m.cyl(.03, h+.022, h+.025, 8, 'glow', 0)
    else:
        m.torus(.121,.009,n,5,'glow',at(0,h,0))
    # The active core and three illuminated bands are lit by the simulation.
    m.cyl(radius*.868,.103,h-.106,n,'glow',.007)
    for f in (-1,1):
        at_y = h/2+f*.075
        m.cyl(radius,at_y-.016,at_y+.016,n,'metal',.006)
        if D:
            m.torus(radius*.93,.009,n,5,'glow',at(0,at_y-f*.024,0))
    m.cyl(radius*1.008,.196,.223,n,'enamel',.004)
    m.cyl(radius*1.016,.204,.214,n,'spring',.002)
    # Four metal pillars and gold latches tie the deck to the foot.
    for i in range(4):
        V = rot('Y',i*90)
        T = V @ at(.83*w,0,.83*w)
        r = .162*w
        m.box(-r,r,.065,h-.064,-r,r,'metal',.012,seg=sg,matrix=T)
        if D:
            m.box(-r*.63,r*.63,.13,h-.13,r-.006,r+.002,'dark',.002,seg=1,matrix=T)
            m.cyl(r*1.025, .167,.25,10,'spring',.004,T)
            m.cyl(.024 if wide else .015,0,.009,8,'dark',.002,V @ at(w*.735,h-.047,w-.001) @ rot('X',90))
            for y in (.043,h-.044):
                m.box(-w*.44,w*.44,y-.015,y+.015,w-.006,w+.002,'dark',.003,seg=1,matrix=V)
                for j in (-1,0,1):
                    m.box((.26*j-.09)*w,(.26*j+.09)*w,y-.009,y+.009,w,w+.004,'glow',.001,seg=1,matrix=V)
    # A recessed field ring beneath the housing. Kept clear of the four stud sockets.
    m.torus(w*.896,.009,n,5,'glow',at(0,.012,0))
    m.torus(w*.932,.006,n,5,'metal',at(0,.011,0))


def envelope(d, D):
    """A hot-air balloon with its mouth at the origin: gores that puff between the seams, every other one cream."""
    p, m = d['p'], Mesh()
    R, yc = p['radius'], p['center']
    k0 = R / 1.25
    gores, per, n = 16, 4 if D else 1, 30 if D else 15
    mouth = .24 * k0
    # The cone from the mouth meets the ball where the two run the same way.
    L = math.hypot(mouth, yc)
    a0 = -math.atan2(yc, mouth) + math.acos(R / L) if R < L else -1.0
    prof = [(mouth, 0)]
    r0, y0 = R * math.cos(a0), yc + R * math.sin(a0)
    k = n // 3
    for i in range(1, k):
        prof.append((mouth + (r0 - mouth) * i / k, y0 * i / k))
    for i in range(n - k + 1):
        a = a0 + (math.pi / 2 - a0) * i / (n - k)
        y = yc + R * math.sin(a)
        prof.append((max(0, R * math.cos(a)), y))
    for g in range(gores):
        b = bmesh.new()
        rows = []
        for r, y in prof:
            row = []
            for s in range(per + 1):
                t = (g + s / per) / gores * math.tau
                q = r * (1 + .035 * math.sin(math.pi * s / per)) if D else r
                row.append(b.verts.new((q * math.cos(t), y, q * math.sin(t))))
            rows.append(row)
        for u, v in zip(rows, rows[1:]):
            for s in range(per):
                if v[0].co.xz.length < 1e-5:
                    b.faces.new((u[s + 1], u[s], v[s]))
                else:
                    b.faces.new((u[s + 1], u[s], v[s], v[s + 1]))
        m.add(b, 'panel' if g % 2 else 'plastic')
    # Print right on the inflated ribs. Splitting the surface by height gives the near
    # and distant meshes the same colors without another transparent shell.
    for face in m.bm.faces:
        v = face.calc_center_median()
        t = v.y / (yc+R)
        sector = math.floor(math.atan2(v.z,v.x) * gores / math.tau)
        if t < .1 or t > .965:
            face.material_index = m.slot('enamel')
        elif t < .195 or t > .904:
            face.material_index = m.slot('spring' if sector%2 == 0 else 'plastic')
        elif .31 < t < .445:
            face.material_index = m.slot('enamel' if (sector + int(t > .376))%2 else 'panel')
        elif .445 <= t <= .505 or .258 < t <= .31:
            face.material_index = m.slot('plastic')
    # The burner, two retaining bands, and a brass crown valve.
    for height in ((.253, .506) if D else ()):
        y = (yc+R) * height
        r = next(a+(b-a)*(y-u)/(v-u) for (a,u),(b,v) in zip(prof,prof[1:]) if u<=y<=v and v>u)
        m.torus(r*1.015, .023*k0, 48, 5, 'spring', at(0,y,0))
    m.cyl(.123*k0,-.125*k0,.035*k0,20 if D else 10,'spring',.009*k0)
    m.torus(.189*k0, .034*k0, 32 if D else 12, 6, 'metal', at(0,.026*k0,0))
    if D:
        for j in range(8):
            a=j*math.pi/4
            m.rod((.115*k0*math.cos(a),-.106*k0,.115*k0*math.sin(a)),
                  (.223*k0*math.cos(a), .015*k0,.223*k0*math.sin(a)), .016*k0,'dark',5)
    m.lathe(
        [(.2 * k0, .16 * k0), (mouth - .015, -.012), (mouth + .012, -.012), (mouth + .02, .02), (mouth + .012, .05)],
        32 if D else 16, 'dark',
    )
    m.lathe([(.2 * k0, yc + R * .985), (.19 * k0, yc + R * 1.0), (0, yc + R * 1.008)], 24 if D else 12, 'dark')
    m.cyl(.123*k0,yc+R,yc+R*1.023,16 if D else 8,'spring',.009*k0)
    return m


def rope(d, D):
    """One meter of rope up from the origin, stretched to fit in the game, splitting to the rim of the mouth."""
    r = .192 * d['p']['radius']
    m = Mesh()
    m.rod((0, 0, 0), (0, .55, 0), .016, 'dark', 8 if D else 5)
    m.cyl(.033,.492,.571,10 if D else 5,'spring',.004)
    if D:
        m.cyl(.045,.055,.107,10,'metal',.004)
        m.torus(.031,.008,12,4,'dark',at(0,.531,0))
    for a in range(4):
        t = a * math.pi / 2 + math.pi / 4
        m.rod((0, .54, 0), (r * math.cos(t), 1, r * math.sin(t)), .01, 'dark', 6 if D else 4)
    return m


def weight(m, d, D):
    w = STUD - G
    h = 3 * PLATE
    m.box(-w, w, 0, h, -w, w, 'plastic', .03, seg=3 if D else 1)
    studs(m, d, stud_seg(d, D))
    for a in range(4):
        m.box(
            -w * .6, w * .6, h * .25, h * .75, -.012, .012, 'metal', .008, seg=1,
            matrix=rot('Y', a * 90) @ at(0, 0, w),
        )
