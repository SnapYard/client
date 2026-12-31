"""Recipes for the working pieces of vehicles: wheels, seats, engines, cages, turntables, hinges and lamps."""
from parts_shared import *


def axle(m, d, D):
    steer, spring = d['p']['steer'], d['p']['spring']
    shell(m, d, D)
    studs(m, d, stud_seg(d, D))
    w = d['w'] * STUD / 2
    if spring == 1:
        single_mount(m, d, D, steer)
        return
    y = -0.02
    m.box(-w + 0.06, w - 0.06, -0.07, 0.02, -0.07, 0.07, 'metal', 0.012, seg=2 if D else 1)
    if spring:
        # Torsion bar, its saddle clamps and the two fixed spring cups.
        m.rod((-.54, -.075, .144), (.54, -.075, .144), .022, 'spring', 12 if D else 6)
        for s in (-1, 1):
            x = s * .52
            m.box(s * .32 - .045, s * .32 + .045, -.113, .005, .089, .196, 'dark', .014, seg=1)
            m.cyl(.093, d['p']['springTop'], .009, 18 if D else 8, 'metal', .006, at(x, 0, .244))
            m.rod((x, -.075, .144), (x, -.027, .211), .022, 'spring', 10 if D else 5)
            # Fixed guide behind the sliding hub.
            m.box(s * .592 - .04, s * .592 + .04, -.231, .012, -.075, .072, 'dark', .012, seg=1)
            if D:
                m.cyl(.025, -.124, -.108, 6, 'metal', .003, at(s * .32, 0, .144))
    for s in (-1, 1):
        if not spring:
            spindle(m, D, s, w, y)
        if steer:
            m.box(s * (w - 0.14) - 0.035, s * (w - 0.14) + 0.035, -0.055, 0.0, -0.24, -0.04, 'spring', 0.01, seg=1)
    if steer:
        m.rod((-w + 0.14, -0.035, -0.22), (w - 0.14, -0.035, -0.22), 0.022, 'metal', 8 if D else 6)


def single_mount(m, d, D, steer):
    """One coilover on the pin side. A closed frame on the inboard edge fits flush against the next mount."""
    seg = 16 if D else 8
    m.box(-.302, .251, -.076, .015, -.08, .08, 'dark', .018, seg=2 if D else 1)
    m.box(.203, .282, -.231, .012, -.075, .072, 'dark', .012, seg=1)
    m.cyl(.093, d['p']['springTop'], .009, seg, 'metal', .006, at(.17, 0, .244))
    # Twin braces and a capped pivot, all within the two-stud frame.
    for side in (-1, 1):
        m.rod((-.235, -.054, 0), (.05, -.044, side * .242), .032, 'metal', seg)
        m.rod((.05, -.044, side * .242), (.172, -.016, side * .242), .03, 'dark', seg)
    m.cyl(.075, -.102, .012, seg, 'dark', .009, at(-.235, 0, 0))
    if D:
        m.cyl(.048, -.118, -.094, 6, 'metal', .004, at(-.235, 0, 0))
        m.cyl(.022, -.12, -.114, 6, 'dark', .001, at(-.235, 0, 0))
        # Flush side markings point to the only wheel pin. Keep them inside the stud grid.
        for side in (-1, 1):
            face = at(0, .07, side * .348)
            m.prism([(.12, -.049), (.168, -.049), (.241, 0), (.168, .049), (.12, .049), (.192, 0)],
                    -.0015, .0015, 'spring', 0, matrix=face @ rot('Y', 90))
            if steer:
                badge = face @ at(-.191, 0, 0)
                m.tube(.051, .036, -.002, .0015, 20, 'panel', badge @ rot('X', -side * 90))
                m.box(-.04, .04, -.005, .009, -.002, .0014, 'panel', 0, matrix=badge)
                m.box(-.007, .007, -.04, 0, -.002, .0013, 'panel', 0, matrix=badge)
    if steer:
        # A blue steering servo and gold tie rod distinguish the steerable mount.
        m.box(-.256, .016, -.15, .008, -.302, -.123, 'enamel', .021, seg=2 if D else 1)
        m.rod((-.05, -.094, -.222), (.215, -.094, -.222), .026, 'metal', seg)
        m.rod((.215, -.094, -.222), (.244, -.076, -.035), .036, 'spring', seg)
        m.cyl(.047, -.135, -.053, seg, 'spring', .007, at(.215, 0, -.222))
        if D:
            m.cyl(.025, -.146, -.133, 6, 'metal', .003, at(.215, 0, -.222))
            for x in (-.19, -.13, -.07):
                m.box(x, x + .028, -.157, -.145, -.269, -.156, 'metal', .004, seg=1)
    else:
        m.rod((.17, -.025, -.242), (.244, -.133, -.032), .031, 'metal', seg)


def spindle(m, D, s, w, y):
    m.rod((s * (w - .1), y, 0), (s * (w + .09), y, 0), .042, 'metal', 12 if D else 6)
    m.cyl(.095, 0, .05, 16 if D else 8, 'metal', .008 if D else 0,
          at(s * (w - .055) - (.05 if s < 0 else 0), y, 0) @ AXLE)


def upright(d, D, s):
    """Rigid lower shock eye, slide, stub axle and wheel bearing all follow the same wheel."""
    m = Mesh()
    w = d['w'] * STUD / 2
    x, y = s * (w - .18), d['p']['springBase']
    spindle(m, D, s, w, -.02)
    m.cyl(.088, y - .025, y, 18 if D else 8, 'metal', .006, at(x, 0, .244))
    m.rod((x, y - .024, .244), (s * (w - .04), y, 0), .037, 'metal', 10 if D else 6)
    m.box(s * (w - .036) - .034, s * (w - .036) + .034, y - .037, .017, -.053, .055, 'metal', .012, seg=1)
    if D:
        m.cyl(.061, 0, .022, 20, 'dark', .004, at(w - .003 if s > 0 else -w - .019, -.02, 0) @ AXLE)
        m.cyl(.026, -.017, .017, 6, 'dark', .002, at(s * w, y, 0) @ AXLE)
        m.cyl(.034, y - .038, y - .022, 8, 'dark', .004, at(x, 0, .244))
    return m


def coil(d, D, s):
    """A continuous wound spring, modeled at ride height. Ends meet the two cups."""
    m = Mesh()
    x, z = s * (d['w'] * STUD / 2 - .18), .244
    base, top = d['p']['springBase'], d['p']['springTop']
    m.cyl(.026, base, top, 12 if D else 6, 'metal', .002, at(x, 0, z))
    m.cyl(.036, base, base + .091, 12 if D else 6, 'dark', .004, at(x, 0, z))
    if D:
        m.cyl(.039, base + .079, base + .093, 16, 'metal', .003, at(x, 0, z))
    turns, sides, ring = 5, 15 if D else 7, 7 if D else 4
    mesh, rows = bmesh.new(), []
    for i in range(turns * sides + 1):
        a = math.tau * i / sides
        h = base + .007 + (top - base - .014) * i / (turns * sides)
        row = []
        for j in range(ring):
            v = math.tau * j / ring
            r = .065 + .012 * math.cos(v)
            row.append(mesh.verts.new((x + r * math.cos(a), h + .012 * math.sin(v), z + r * math.sin(a))))
        if rows:
            last = rows[-1]
            for j in range(ring):
                k = (j + 1) % ring
                mesh.faces.new((last[j], last[k], row[k], row[j]))
        rows.append(row)
    mesh.faces.new(tuple(reversed(rows[0])))
    mesh.faces.new(tuple(rows[-1]))
    red = d['p']['spring'] == 1 and d['p']['steer']
    m.add(mesh, 'brake' if red else 'spring')
    return m


def wheel(m, d, D):
    r, w, style = d['p']['r'], d['p']['width'], int(d['p']['style'])
    seg = {0: 40, 1: 56, 2: 64, 3: 56, 4: 64}[style] if D else 18
    rim = r * (0.62 if style in (1, 2) else 0.56 if style == 0 else 0.5)
    hw = w / 2
    T = at(hw, 0, 0) @ AXLE
    # Tire: bead, bulging sidewall, shoulder, tread. Lathe profile runs along the axle.
    sh = min(0.05, w * 0.16)
    lug = {0: 0.01, 1: 0.012, 2: 0.0, 3: 0.03, 4: 0.055}[style] if D else 0
    base = r - lug
    prof = [
        (rim - 0.02, -hw + 0.03), (rim, -hw + 0.012), (rim + (base - rim) * .35, -hw + 0.002),
        (rim + (base - rim) * .7, -hw + 0.004), (base - sh * .4, -hw + sh * .35), (base - 0.004, -hw + sh),
    ]
    if style in (1, 2) and D:
        for g in (-0.22, 0.22) if style == 2 else (-0.24, 0, 0.24):
            prof += [
                (base, g * w - 0.012), (base - 0.016, g * w - 0.008), (base - 0.016, g * w + 0.008),
                (base, g * w + 0.012),
            ]
    prof += [(p[0], -p[1]) for p in reversed(prof[:6])]
    m.lathe(prof, seg, 'rubber', T)
    if lug:
        n = {0: 20, 1: 36, 3: 18, 4: 16}[style]
        for i in range(n):
            for s in (-1, 1):
                a = (i + (0.5 if s > 0 else 0)) * 360 / n
                L = r * math.tau / n
                tr = (
                    at(hw, 0, 0)
                    @ rot('X', a)
                    @ at(s * w * .25, base - 0.012, 0)
                    @ rot('Y', s * (24 if style >= 3 else 10))
                )
                m.box(
                    -w * .23, w * .23, 0, lug + 0.012, -L * .27, L * .27, 'rubber', min(0.006, lug * .4), seg=1,
                    matrix=tr, no_bottom=True,
                )
                if style >= 3:
                    m.box(
                        -0.012, lug * .5, -0.1 * r, lug + 0.006, -L * .2, L * .2, 'rubber', 0.006, seg=1,
                        matrix=at(hw, 0, 0) @ rot('X', a) @ at(
                            s * hw - (0 if s > 0 else lug * .5 - 0.012), base - 0.02, 0
                        ),
                        no_bottom=True,
                    )
    rim_detail(m, T, style, rim, hw, base, D)


def rim_detail(m, T, style, r, h, tire, D):
    # The disc sits deep behind the spokes. The raised rim and nuts catch the light as the wheel turns.
    n = (4, 5, 10, 6, 8)[style]
    seg = (40 if style < 4 else 48) if D else 16
    trim = 'spring' if style in (2, 3, 4) else 'chrome'
    m.lathe([(r - .003, -h + .015), (.85*r, -h + .015), (.84*r, h - .06*r),
             (.89*r, h + .018*r), (.97*r, h + .018*r), (r, h - .038*r),
             (r - .003, -h + .015)], seg, 'dark', T)
    m.lathe([(.967*r, h - .018*r), (.962*r, h + .052*r), (.923*r, h + .075*r),
             (.818*r, h + .062*r), (.791*r, h + .034*r), (.79*r, h - .055*r)], seg, trim, T)
    m.cyl(.787*r, h - .56*r, h - .43*r, seg, 'metal', .018*r, T)
    m.cyl(.317*r, h - .5*r, h + .022*r, 18 if D else 10, 'dark', .038*r, T)
    m.cyl(.18*r, h - .015*r, h + .102*r, 6, trim, .02*r, T)
    m.cyl(.112*r, h + .09*r, h + .124*r, 8, 'chrome', .008*r, T)
    half = r * (.075 if n > 6 else .134)
    for i in range(n):
        t = T @ rot('Y', i * 360 / n)
        m.prism([(-half, h - .24*r), (half, h - .24*r), (half, h + .012*r), (-half, h + .012*r)],
                .244*r, .878*r, 'plastic', .023*r, seg=2 if D else 1, matrix=t)
        if D:
            m.box(.411*r, .712*r, h, h + .031*r, -.37*half, .37*half, 'metal', .008*r, seg=1, matrix=t)
            m.cyl(.049*r, h, h + .063*r, 6, 'chrome', .006*r, t @ rot('Y', 180 / n) @ at(.239*r, 0, 0))
    if not D:
        return
    if style != 2:
        for k in (.19, .76):
            bead = r + (tire-r) * k
            m.lathe([(bead - .014, h - .009), (bead - .007, h + .002), (bead + .004, h + .002),
                     (bead + .014, h - .009)], seg, 'rubber', T)
    if style >= 3:
        for i in range(n * 3):
            t = T @ rot('Y', 120 * i / n)
            m.cyl(.031*r, h, h + .04*r, 6, 'plastic', .006*r, t @ at(.964*r, 0, 0))
            m.box(1.292*r, 1.478*r, h - .02*r, h + .013*r, -.041*r, .041*r,
                  'rubber', .013*r, seg=1, matrix=t @ at(1.39*r, 0, 0) @ rot('Y', -19) @ at(-1.39*r, 0, 0))
    else:
        # Small vents around the rotor are visible through the open spokes.
        for i in range(3*n):
            m.cyl(.039*r, h - .439*r, h - .412*r, 8, 'dark', 0, T @ rot('Y', 120 * i / n) @ at(.702*r, 0, 0))


def jack(m, d, D):
    h = d['h'] * PLATE
    w = 2 * STUD - G
    sg = 2 if D else 1
    m.box(-w, w, h - PLATE, h, -w, w, bevel=0.012, seg=sg)
    studs(m, d, stud_seg(d, D))
    m.box(-w, w, 0, 0.1, -w, w, 'dark', 0.02, seg=sg)
    m.box(-w + .1, w - .1, 0.1, 0.13, -w + .1, w - .1, 'plastic', 0.01, seg=1)
    for z in (-1, 1):  # scissor legs
        for s in (-1, 1):
            m.rod(
                (-s * (w - .16), 0.17, z * (.36 + .06 * s)), (s * (w - .16), h - PLATE - .06, z * (.36 + .06 * s)),
                0.05, 'plastic', 12 if D else 6,
            )
        m.rod((0, h * .5 - .04, z * .27), (0, h * .5 - .04, z * .47), 0.055, 'metal', 12 if D else 6)
    for s in (-1, 1):
        m.rod((s * (w - .16), .17, -.52), (s * (w - .16), .17, .52), 0.035, 'metal', 8 if D else 6)
        m.rod(
            (s * (w - .16), h - PLATE - .06, -.52), (s * (w - .16), h - PLATE - .06, .52), 0.035, 'metal',
            8 if D else 6,
        )
    m.cyl(0.13, 0.1, h * .55, 20 if D else 10, 'dark', 0.015 if D else 0)
    m.cyl(0.075, h * .5, h - PLATE, 16 if D else 8, 'metal', 0.004 if D else 0)
    if D:
        # Tie each pin to the lower rail and upper bed with a bearing block.
        for s in (-1, 1):
            x = s * (w - .16)
            for z in (-1, 1):
                for y in (.17, h-PLATE-.06):
                    T = at(x, y, z*.503)
                    m.box(-.081, .081, -.066, .066, -.036, .036, 'dark', .017, seg=2, matrix=T)
                    m.cyl(.046, .031, .054, 8, 'metal', .004, T @ rot('X', z*90))
        # Locking collar, visible pivots and the recessed caution strips in the edge of the bed.
        m.cyl(.15, h*.5, h*.55, 20, 'metal', .009)
        m.cyl(.14, h*.5-.031, h*.5, 20, 'spring', .005)
        m.torus(.132, .009, 20, 5, 'metal', at(0,.185,0))
        for s in (-1, 1):
            T = at(0, h*.5-.04, .45*s) @ rot('X', 90*s)
            m.cyl(.082, .008, .038, 14, 'dark', .004, T)
            m.cyl(.055, .037, .056, 6, 'chrome', .003, T)
        for side in range(4):
            T = rot('Y', side*90) @ at(0,h-.07,w-.004)
            m.box(-.483,.483,-.045,.045,-.007,.006,'dark',.003,seg=1,matrix=T)
            for i in range(-4,5):
                m.box(-.024,.024,-.041,.041,.005,.009,'spring',0,
                      matrix=T @ at(i*.099,0,0) @ rot('Z',-27))
            for s in (-1,1):
                m.cyl(.032,.001,.009,6,'metal',.002,T @ at(.598*s,0,0) @ rot('X',90))
        for x in (-1, 1):
            for z in (-1, 1):
                m.cyl(0.05, 0.1, 0.13, 6, 'metal', 0.008, at(x * (w - .05) * .93, 0, z * (w - .05) * .93))


def seat(m, d, D):
    w = STUD - G
    sg = 2 if D else 1
    m.box(-w, w, 0, .09, -w, w, seg=sg)
    m.box(-w + .02, w - .02, .09, .2, -w + .1, w - .08, 'soft', 0.035, seg=3 if D else 1)
    m.box(
        -w + .02, w - .02, .1, 5 * PLATE - .02, 0, .11, 'soft', 0.04, seg=3 if D else 1,
        matrix=at(0, 0, w - .15) @ rot('X', 7),
    )
    for s in (-1, 1):
        m.box(s * (w - .045) - .045, s * (w - .045) + .045, .09, .3, -w + .12, w - .02, 'plastic', 0.02, seg=sg)
    if D:
        # The padded shell follows the rake of the back. Leave the arm rests and the driver's hips clear.
        T = at(0, 0, w-.15) @ rot('X',7)
        for s in (-1,1):
            U = T @ at(s*.252,0,0)
            m.box(-.044,.044,.264,.657,-.036,.058,'rubber',.028,seg=2,matrix=U)
            m.rod(U @ Vector((0,.315,-.036)), U @ Vector((0,.608,-.036)),.009,'spring',8)
            m.box(-.042,.042,.513,.579,-.043,.012,'metal',.011,seg=2,matrix=U)
            m.box(-.031,.031,.534,.56,-.047,-.04,'dark',.003,seg=1,matrix=U)
            m.box(-.027,.027,.208,.29,-.15,.12,'soft',.014,seg=1,matrix=at(s*(w-.047),.022,0))
        for y in (.285,.359,.433):
            m.box(-.19,.19,y-.028,y+.028,-.015,.03,'soft',.015,seg=2,matrix=T)
        m.box(-.157,.157,.537,.667,-.036,.019,'soft',.023,seg=2,matrix=T)
    p = d['p']
    T = at(0, p['y'], p['z']) @ rot('X', p['tilt'])
    m.rod((0, .07, -w + .03), T @ Vector((0, -.05, 0)), .024, 'metal', 10 if D else 6)


def steering(d, D):
    p, m = d['p'], Mesh()
    r = p['r']
    T = at(0, p['y'], p['z']) @ rot('X', p['tilt'])
    m.torus(r, .02, 40 if D else 16, 10 if D else 5, 'dark', T)
    m.cyl(.042, -.05, .012, 24 if D else 10, 'dark', .008 if D else 0, T)
    m.cyl(.026, .01, .02, 20 if D else 8, 'plastic', .004 if D else 0, T)
    for a in (0, 180, 270):  # spokes to both hands and down toward the lap
        m.box(.03, r - .01, -.012, .004, -.016, .016, 'metal', .005 if D else 0, seg=1, matrix=T @ rot('Y', a))
    if D:
        # A top-center index on the rotating rim makes the steering angle readable.
        m.rod(T @ Vector((-.018,0,-r)),T @ Vector((.018,0,-r)),.023,'spring',10)
        m.torus(.027,.003,16,5,'metal',T @ at(0,.015,0))
        for s in (-1,1):
            for x in (.063,.091):
                m.cyl(.007,.004,.006,8,'dark',0,T @ at(s*x,0,0))
    return m


def engine(m, d, D):
    w, l, h = d['w'] * STUD / 2 - G, d['d'] * STUD / 2 - G, d['h'] * PLATE
    v8 = d['p']['v8']
    sg = 2 if D else 1
    m.box(-w, w, 0, .09, -l, l, 'dark', seg=sg)
    m.box(-w * .5, w * .5, .08, h * .55, -l * .86, l * .86, 'metal', .03, seg=sg)
    n = 4 if v8 else 2
    for s in (-1, 1):
        t = at(s * w * .28, h * .4, 0) @ rot('Z', -s * 32)
        m.box(-w * .26, w * .26, 0, h * .38, -l * .82, l * .82, 'metal', .02, seg=sg, matrix=t)
        m.box(-w * .23, w * .23, h * .37, h * .5, -l * .78, l * .78, 'plastic', .03, seg=3 if D else 1, matrix=t)
        if D:
            for i in range(n):
                z = (i - (n - 1) / 2) * l * 1.5 / n
                plug = t @ at(0,0,z)
                m.cyl(.03, h*.48, h*.56, 8, 'dark', .005, plug)
                m.cyl(.022,h*.54,h*.57,8,'spring',.002,plug)
                elbow = plug @ Vector((0,h*.59,0))
                lead = (s*w*.24,h*.691,z*.74)
                m.rod(plug @ Vector((0,h*.562,0)), elbow, .012, 'brake', 7)
                m.rod(elbow, lead,.012,'brake',7)
                m.rod(lead,(s*w*.12,h*.58,z*.4),.012,'brake',7)
                m.rod(
                    t @ Vector((s * w * .2, h * .1, z)), (s * w * .86, h * .24, z + l * .1), .032 if v8 else .026,
                    'chrome', 10,
                )
        m.rod(
            (s * w * .86, h * .23, -l * .8), (s * w * .86, h * .23, l * .98), .045 if v8 else .036, 'chrome',
            12 if D else 6,
        )
    m.box(-w * .2, w * .2, h * .5, h * .74, -l * .5, l * .5, 'metal', .02, seg=sg)
    m.cyl(w * (.34 if v8 else .4), h * .72, h * .9, 28 if D else 12, 'chrome', .012 if D else 0)
    m.cyl(w * (.36 if v8 else .42), h * .9, h * .94, 28 if D else 12, 'plastic', .012 if D else 0)
    if D:
        # Round filter with rolled edges, two rocker covers and recessed exhaust tips.
        air = w*(.34 if v8 else .4)
        m.cyl(air+.002,h*.748,h*.879,28,'dark',.003)
        for row in range(2):
            m.torus(air+.001,.006,24,5,'chrome',at(0,h*(.78+.06*row),0))
        m.torus(air*.785,.006,28,5,'chrome',at(0,h*.941,0))
        m.cyl(air*.46,h*.94,h*.957,22,'dark',.003)
        m.cyl(.03, h * .93, h, 8, 'metal', .006)
        for s in (-1,1):
            T = at(s*w*.86,h*.23,l*.94) @ rot('X',90)
            m.cyl(.057 if v8 else .046,-.02,l*.056,14,'metal',.005,T)
            m.cyl(.039 if v8 else .032,l*.055,l*.061,14,'dark',0,T)
        # Two pulleys, the small one in front where they overlap.
        m.cyl(w * .3, 0, .038, 22, 'dark', .01, at(0, h * .32, -l * .87) @ rot('X', -90))
        m.cyl(w * .16, 0, .05, 18, 'metal', .01, at(w * .3, h * .52, -l * .87) @ rot('X', -90))


def cage(m, d, D):
    h, x, z, r, q = d['h'] * PLATE, 1.5 * STUD, 2.5 * STUD, .058, 14 if D else 7
    t = h - .09
    R = lambda a, b, r=r, mat='plastic': m.rod(a, b, r, mat, q)
    for s in (-1, 1):
        for e in (-1, 1):
            m.box(
                s * x - STUD / 2 + G, s * x + STUD / 2 - G, 0, .1, e * z - STUD / 2 + G, e * z + STUD / 2 - G,
                seg=2 if D else 1,
            )
            m.cyl(STUD * .42, h - .14, h, 24 if D else 10, 'plastic', .012 if D else 0, at(s * x, 0, e * z))
            R((s * x, .06, e * z), (s * x, t, e * z))
            m.ball(r * 1.25, 'plastic', at(s * x, t, e * z), 14 if D else 8, 8 if D else 5)
        R((s * x, t, -z), (s * x, t, z))
        R((s * x, h * .42, -z), (s * x, h * .3, z), .038)
        R((s * x, h * .3, z), (s * x, t, z * .1), .038)  # braces forward from the rear posts
    for e in (-1, 1):
        R((-x, t, e * z), (x, t, e * z))
    R((-x, .16, z), (x, t, z), .038)
    R((x, .16, z), (-x, t, z), .038)
    R((-x, t, 0), (x, t, 0), .038)
    if D:  # padding over the driver
        for s in (-1, 1):
            U = at(s*x,t,0) @ rot('X',90)
            m.cyl(.085,-z*.62,-z*.1,14,'dark',.02,U)
            for a in (-.582,-.142):
                m.cyl(.087,z*a-.015,z*a+.015,14,'spring',.005,U)
            for e in (-1,1):
                T = at(s*x,0,e*z)
                m.cyl(.089,.1,.178,16,'metal',.008,T)
                m.cyl(.078,.178,.216,16,'spring',.004,T)
                m.cyl(.077,t-.203,t-.154,16,'metal',.005,T)
                m.cyl(.073,t-.145,t-.111,16,'spring',.004,T)
    studs(m, d, stud_seg(d, D))


def jerrycan(m, d, D):
    w, l, h, sg = STUD / 2 - .02, STUD - .02, d['h'] * PLATE, 3 if D else 1
    b = h - .13
    m.box(-w, w, 0, b, -l, l, 'plastic', .035, seg=sg)
    for s in (-1, 1):  # pressed ribs
        for a in (38, -38):
            m.box(
                -.014, .014, -.23, .23, -.018, .018, 'plastic', .008, seg=1, matrix=at(s * w, b * .5, 0) @ rot('X', a)
            )
    m.cyl(.06, b - .02, b + .075, 16 if D else 8, 'metal', .01 if D else 0, at(0, 0, -l + .1))
    m.rod((0, b - .02, -.08), (0, b + .08, -.04), .024, 'plastic', 8 if D else 5)
    m.rod((0, b + .08, -.05), (0, b + .08, l - .1), .026, 'plastic', 8 if D else 5)
    m.rod((0, b + .08, l - .1), (0, b - .02, l - .06), .024, 'plastic', 8 if D else 5)
    if D:
        # Two folded seams, a retaining strap and a knurled fuel cap.
        for y in (.044,b-.044):
            m.box(-w-.005,w+.005,y-.012,y+.012,-l-.005,l+.005,'metal',.008,seg=1)
        m.box(-w-.006,w+.006,b*.16,b*.235,-l-.007,l+.007,'dark',.009,seg=1)
        m.box(-.057,.057,b*.14,b*.25,l,l+.013,'metal',.005,seg=2)
        m.box(-.04,.04,b*.18,b*.212,l+.011,l+.016,'dark',.002,seg=1)
        T = at(0,0,-l+.1)
        m.cyl(.068,b+.043,b+.083,10,'dark',.006,T)
        m.cyl(.04,b+.082,b+.09,10,'spring',.003,T)
        for a in range(0,360,45):
            m.box(-.008,.008,b+.048,b+.079,.061,.071,'metal',.002,seg=1,matrix=T @ rot('Y',a))


def turntable(m, d, D, link):
    n = d['w'] * STUD / 2 - G
    if link == 0:
        m.cyl(n - .01, 0, .13, 36 if D else 14, 'dark', .01 if D else 0)
        m.cyl(n * .8, .12, .15, 32 if D else 12, 'metal', .006 if D else 0)
    else:
        m.box(-n, n, .148, 2 * PLATE, -n, n, seg=2 if D else 1)
        studs(m, d, stud_seg(d, D), 1)
        if d['p']['motor']:
            for s in (-1, 1):
                m.box(s * (n + .001) - .012, s * (n + .001) + .012, .17, .25, -.2, .2, 'glow', .006, seg=1)


def hinge(m, d, D, link):
    w, z = STUD - G, STUD / 2 - G
    sg = 2 if D else 1
    if link == 0:
        m.box(-w, w, 0, .128, -z, z, seg=sg)
        for x in (-.2, .2):
            m.cyl(.055, x - .08, x + .08, 14 if D else 8, 'dark', .008 if D else 0, at(0, PLATE, z - .02) @ AXLE)
    else:
        m.box(-w, w, .15, 2 * PLATE, -z, z, seg=sg)
        studs(m, d, stud_seg(d, D), 1)
        m.cyl(.052, -.11, .11, 14 if D else 8, 'metal', .008 if D else 0, at(0, PLATE, z - .02) @ AXLE)


def lamp(m, d, D):
    w, h = STUD / 2 - G, 3 * PLATE
    sg, n = (3, 32) if D else (1, 12)
    m.box(-w, w, 0, h, -w + .056, w, hollow=.087 if D else 0, seg=sg)
    studs(m, d, stud_seg(d, D))
    # The dark frame in front stands back from the sides of the housing: as wide as that, the two would share a plane.
    m.box(-w + .012, w - .012, .012, h - .012, -.14, -.065, 'dark', .024, seg=sg)
    t = at(0, h * .52, -.119) @ rot('X', -90)
    if d['p']['tail']:
        m.box(-.152, .152, .062, .361, -.151, -.099, 'metal', .021, seg=sg)
        for y in (.082, .18, .278):
            m.box(-.137, .137, y, y + .071, -.172, -.143, 'glow', .013, seg=sg)
            if D:
                for x in (-.092, -.046, 0, .046, .092):
                    m.box(x - .014, x + .014, y + .012, y + .059, -.175, -.168, 'glow', .002, seg=1)
    else:
        m.cyl(.156, -.005, .036, n, 'chrome', .009, t)
        m.cyl(.135, .022, .042, n, 'dark', .005, t)
        if D:
            m.torus(.111, .016, n, 8, 'glow', t @ at(0, .041, 0))
            m.cyl(.083, .041, .047, n, 'metal', .002, t)
            m.cyl(.063, .046, .052, n, 'dark', .002, t)
            m.cyl(.048, .051, .056, n, 'glow', .002, t)
        else:
            m.cyl(.126, .041, .055, n, 'glow', .002, t)
