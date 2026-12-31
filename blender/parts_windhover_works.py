"""What makes the Windhover go, and what its pilot uses: engines, lift stones, jets, talons, exhausts, lamps, screen and seat.

The game works these the way it works the plain ones: flames start .33 above the foot and .72 behind the middle, both times
p.scale (src/game/show.ts), and hands hold a rim of radius p.r at (0, p.y, p.z), raked by p.tilt (src/render/figure.ts).
The solid shapes are in src/core/catalog/windhover-works.ts.
"""
from parts_windhover_dress import along, brow, casting, CROWN, FOOT, quilt, scoop
from parts_windhover_shapes import *
from parts_windhover_wings import pennant


def hoop(m, T, r, y, D, tall=.05, out=.02, mat='gold', n=None):
    """A half-round band on a barrel."""
    n = n or (32 if D else 12)
    m.lathe([(r - .02, y - tall / 2), (r + out * .7, y - tall / 2), (r + out, y - tall * .2), (r + out, y + tall * .2), (r + out * .7, y + tall / 2), (r - .02, y + tall / 2)] if D else
            [(r, y - tall / 2), (r + out, y - tall / 2), (r + out, y + tall / 2), (r, y + tall / 2)], n, mat, T)


def petal_ring(m, T, line_, count, wide, mat, thick, D, turn=0):
    """Plates that overlap around a barrel or a nozzle. `line_` is a list of (radius, along)."""
    for i in range(count):
        rings = []
        for j, (r, y) in enumerate(line_):
            f = j / (len(line_) - 1)
            half = math.pi / count * wide * (1 if f < .6 else math.sqrt(max(.01, 1 - ((f - .6) / .42) ** 2)))
            cs = (-1, -.5, 0, .5, 1) if D else (-1, 0, 1)
            dots = [(r + .012 * (1 - c * c) + .006 * c, half * c) for c in cs] + [(r - thick + .006 * c, half * c) for c in reversed(cs)]
            rings.append([(q * math.cos(h), y, q * math.sin(h)) for q, h in dots])
        skin(m, rings, mat, T @ rot('Y', i * 360 / count + turn))


def fire(m, x, y, z, r, tall, D):
    """Where a fire stands. The game puts a real one there."""
    n = 8 if D else 5
    skin(m, [[(x + r * w * math.cos(i / n * math.tau), y + tall * f, z + r * w * math.sin(i / n * math.tau)) for i in range(n)] for f, w in ((0, .7), (.3, 1), (.7, .5), (1, .05))], 'flame')


# ---- the engine
def windhover_engine(m, d, D):
    """A nacelle that is built into the wing: a brass mouth with a turning fan's blades in it, a ruff of chestnut feathers,
    and a nozzle of brass petals with fire in its throat."""
    k = d['p']['scale']
    y0, l = .33 * k, d['d'] * STUD / 2 - .02
    T = at(0, y0, 0) @ rot('X', 90)  # y of a lathe runs aft
    n = 40 if D else 14
    # The mouth.
    m.lathe([(.30, -l + .3), (.315, -l + .06), (.335, -l + .012), (.365, -l), (.395, -l + .02), (.41, -l + .07), (.408, -l + .13)], n, 'gold', T)
    m.lathe([(0, -l + .3), (.31, -l + .3), (.312, -l + .28)][::-1], n, 'dark', T)
    m.lathe([(.316, -l + .31), (.314, -l + .06)], n, 'iron', T)
    m.lathe([(0, -l + .045), (.03, -l + .055), (.075, -l + .11), (.1, -l + .19), (.105, -l + .29)], 18 if D else 8, 'russet', T)
    m.lathe([(.1, -l + .17), (.108, -l + .175), (.112, -l + .2), (.104, -l + .205)], 18 if D else 8, 'gold', T)
    count = 14 if D else 7
    for i in range(count):
        R = T @ rot('Y', i * 360 / count)
        rings = []
        for r, w, a in ((.1, .03, 62), (.2, .045, 48), (.305, .06, 34)):
            q = math.radians(a)
            c = Vector((r, -l + .23, 0))
            e = Vector((0, math.sin(q) * w, math.cos(q) * w))
            t = Vector((0, math.cos(q), -math.sin(q))) * .005
            rings.append([c - e, c + t, c + e, c - t])
        skin(m, rings, 'gold', R)
    # The cowl: cream at the front, then the player's color, drawn in toward the nozzle.
    m.lathe([(.408, -l + .12), (.428, -l + .3), (.434, -l + .46)], n, 'panel', T)
    m.lathe([(.43, -l + .46), (.436, -.7), (.44, -.3), (.432, .1), (.405, .5), (.36, .84), (.33, .96)], n, 'plastic', T)
    hoop(m, T, .428, -l + .46, D, .075, .034)
    hoop(m, T, .436, -.36, D, .05, .024)
    hoop(m, T, .376, .74, D, .07, .034)
    # Chestnut feathers that lie back from the first ring.
    petal_ring(m, T, [(.437, -l + .49), (.452, -l + .62), (.456, -l + .74), (.456, -l + .84), (.452, -l + .9), (.449, -l + .94)], 14 if D else 8, 1.12, 'russet', .03, D)
    if D:
        petal_ring(m, T, [(.437, -l + .49), (.462, -l + .56), (.466, -l + .62), (.465, -l + .68), (.462, -l + .71)], 14, .86, 'panel', .03, D, 360 / 28)
        spots = [(-.29, 24), (.42, 20), (.67, 20), (-l + .16, 20), (-l + .4, 20)]
        r_at = lambda y: line([(-l, .4), (-l + .12, .408), (-l + .3, .428), (-l + .46, .434), (-.7, .436), (-.3, .44), (.1, .432), (.5, .405), (.84, .36)], y)
        heads = [T @ rot('Y', (i + .5) * 360 / c) @ at(r_at(y) + .001, y, 0) @ rot('Z', -90) for y, c in spots for i in range(c)]
        rivets(m, heads, .013, .008, 'gold', 4)
        for i in range(8):
            # Seams along the cowl, and slots that let the heat out.
            m.box(.40, .4335, -.28, .4, -.004, .004, 'dark', 0, matrix=T @ rot('Y', i * 45) @ rot('Z', 1.6))
        for i in range(24):
            if i % 6 == 0:
                continue
            m.box(.385, .4, .5, .66, -.014, .014, 'dark', 0, matrix=T @ rot('Y', i * 15) @ at(.004, 0, 0) @ rot('Z', 6.5))
    # The nozzle: a collar of iron, and two rows of petals that open aft.
    m.lathe([(.345, .9), (.352, .95), (.345, 1.03), (.325, 1.07)], n, 'iron', T)
    count = 12 if D else 8
    petal_ring(m, T, [(.318, 1.0), (.335, 1.12), (.33, 1.24), (.312, 1.36), (.298, 1.46), (.292, 1.52)], count, 1.1, 'gold', .02, D)
    petal_ring(m, T, [(.332, .98), (.352, 1.06), (.355, 1.14), (.346, 1.22), (.338, 1.27)], count, .8, 'russet', .02, D, 180 / count)
    m.lathe([(.296, 1.42), (.3, 1.2), (.29, 1.02), (0, 1.0)], n, 'dark', T)
    m.lathe([(.284, 1.17), (.27, 1.06), (.2, 1.025), (0, 1.02)], n, 'glow', T)
    m.lathe([(.14, 1.02), (.135, 1.12), (.09, 1.28), (.03, 1.4), (0, 1.41)], 18 if D else 7, 'gold', T)
    for i in range(6 if D else 0):
        m.box(.12, .285, 1.07, 1.12, -.01, .01, 'iron', 0, matrix=T @ rot('Y', i * 60))
    fire(m, 0, y0 - .2, 1.2, .17, .4, D)
    # The stub of wing on both sides, that the wings themselves go on.
    P = place('wing')
    foot = Vector((0, 2 * PLATE, -1.5 * STUD))
    cs = (0, .05, .15, .3, .5, .7, .9, 1) if D else (0, .2, .6, 1)
    for s in (-1, 1):
        rows = []
        for x, g in ((.36, 1.0), (.47, 1.0), (.524, 1.0)):
            loop = [wing(8.6, c, 1) for c in cs] + [wing(8.6, c, -1) for c in reversed(cs[1:-1])]
            rows.append([Vector((s * x, p.y - foot.y, p.z - foot.z)) for p in loop])
        skin(m, rows, 'plastic')
        edge = [Vector((s * .5, p.y, p.z)) + Vector((0, .012 if p.y > y0 else -.012, 0)) for p in rows[-1]]
        sweep(m, [(*p, .022) for p in edge + edge[:1]], 'gold', seg=6 if D else 4)
    # A keel along the top, that a hand can hold.
    if D:
        path = [T @ Vector((0, y, -r)) for y, r in ((-.95, .45), (-.6, .475), (-.1, .48), (.3, .455), (.6, .41))]
        rail(m, path, [.02, .035, .035, .03, .015], .04, 'gold', cut=.008)
    side_studs(m, d, D)


# ---- the lift stones
def windhover_core(m, d, D):
    """A lens of blue light in a setting of brass and chestnut petals. It hangs under a wing and shines down."""
    w, l, h = d['w'] * STUD / 2 - G, d['d'] * STUD / 2 - G, d['h'] * PLATE
    k = d['w'] / 3
    S = Matrix.Diagonal((1, 1, l / w, 1))
    n = 36 if D else 14
    P = lambda pts: [(r * w, y) for r, y in pts]
    m.box(-w * .8, w * .8, h - .05, h, -l * .8, l * .8, 'gold', .012 if D else 0, seg=1)
    m.lathe(P([(0, h - .03), (.93, h - .03), (.98, h - .06), (.98, h - .1), (.9, h - .15), (.86, .09), (.8, .05), (.7, .05)])[::-1], n, 'plastic', S)
    m.lathe(P([(.95, h - .118), (.992, h - .112), (.995, h - .07), (.95, h - .064)]), n, 'gold', S)
    m.lathe(P([(.70, .04), (.76, .012), (.83, .02), (.87, .06), (.86, .1)]), n, 'gold', S)
    m.lathe(P([(0, .006), (.3, .010), (.55, .024), (.715, .05)]), n, 'glow', S)
    # Slits of light around its side, between petals.
    m.lathe(P([(.905, .13), (.915, .145), (.905, .16)]), n, 'glow', S)
    count = 12 if D else 8
    for i in range(count):
        a = i * 360 / count
        R = S @ rot('Y', a)
        rings = []
        for r, y, half in ((.9, h - .115, .2), (.965, h - .15, .2), (.96, .09, .15), (.9, .035, .03)):
            z = w * half * (12 / count) * .95
            rings.append([(r * w, y, -z), (r * w + .012, y, 0), (r * w, y, z), (r * w - .02, y, z), (r * w - .02, y, -z)])
        skin(m, rings, 'russet' if i % 2 else 'gold', R)
    if D:
        # Four claws that hold the stone.
        for i in range(4):
            R = S @ rot('Y', 45 + i * 90)
            tuber(m, [R @ Vector((r * w, y, 0)) for r, y in ((.8, .03), (.7, .0), (.56, -.006), (.44, .004))], [.026, .022, .016, .006], 'gold', 6)
    side_studs(m, d, D)


# ---- the jets
def windhover_jet(m, d, D):
    """A small jet on a gimbal under the end of a wing. It blows down and aft, so it lifts its wing as it pushes it round."""
    k, a = d['p']['scale'], d['raise']
    h = d['h'] * PLATE
    n = 20 if D else 9
    mouth = Vector((0, .33 * k, .72 * k))
    T = Matrix.Translation(mouth) @ rot('X', 90 + a)
    w, l = STUD / 2 - G, d['d'] * STUD / 2 - G
    m.box(-w, w, h - .07, h, -l, l, 'plastic', .012 if D else 0, seg=1)
    # A fairing under the foot, drawn out in front.
    m.prism([(-l + .02, h - .06), (l - .1, h - .06), (.2, h - .18), (-.05, h - .3), (-.32, h - .27), (-l + .06, h - .12)], -.085, .085, 'russet', .03 if D else 0, seg=2)
    m.lathe([(0, -.42), (.05, -.41), (.1, -.36), (.128, -.27), (.13, -.16), (.115, -.08), (.095, -.05)], n, 'plastic', T)
    hoop(m, T, .13, -.24, D, .035, .014, n=n)
    hoop(m, T, .13, -.17, D, .025, .012, 'panel', n=n)
    m.lathe([(.095, -.07), (.1, -.04), (.115, .0), (.14, .055), (.132, .06), (.1, .0), (.085, -.03)], n, 'gold', T)
    m.lathe([(.108, .012), (.08, -.03), (0, -.035)], n, 'glow', T)
    for s in (-1, 1):
        m.cyl(.055, .07, .15, 12 if D else 6, 'gold', .008 if D else 0, T @ at(0, -.24, 0) @ rot('Z', -90 * s))
    side_studs(m, d, D)


def windhover_retro(m, d, D):
    """A small jet in a teardrop, for slowing down when it stands with its back to the nose."""
    k = d['p']['scale']
    n = 20 if D else 9
    T = at(0, .33 * k, 0) @ rot('X', 90)
    w, l = STUD / 2 - G, d['d'] * STUD / 2 - G
    m.box(-w, w, 0, .06, -l, l - .06, 'plastic', .012 if D else 0, seg=1, hollow=.03 if D else 0)
    m.prism([(-l + .05, .05), (.34, .05), (.26, .15), (-.3, .13)], -.07, .07, 'russet', .02 if D else 0, seg=2)
    m.lathe([(0, -.5), (.02, -.49), (.07, -.4), (.115, -.25), (.13, -.06), (.125, .12), (.105, .24), (.09, .28)], n, 'plastic', T)
    hoop(m, T, .13, -.02, D, .04, .014, n=n)
    hoop(m, T, .118, .17, D, .03, .012, 'panel', n=n)
    m.lathe([(.09, .25), (.1, .3), (.13, .4), (.143, .45), (.133, .455), (.105, .38), (.085, .32)], n, 'gold', T)
    m.lathe([(.115, .41), (.08, .34), (0, .335)], n, 'glow', T)
    side_studs(m, d, D)


# ---- the talons
def windhover_talon(m, d, D):
    """Two legs, feathered to the ankle, whose claws hold a long runner."""
    h = d['h'] * PLATE
    X = 1.6 * STUD
    l = d['d'] * STUD / 2 - .03
    n = 14 if D else 7
    # The runner: timber on a sole of brass. Each end comes up in a long bend, and goes into a brass shoe that curls over.
    bend_, curl = [], []  # each (how far along, height, the way it goes)
    z, y, a, fine = .635 * l, 0, 0, 240
    for i in range(fine + 1):
        u = i / fine
        a = math.radians(36 * smooth(min(1, u / .52)) if u < .52 else 36 + 325 * ((u - .52) / .48) ** 1.2)
        if i % (fine // (40 if D else 10)) == 0:
            (bend_ if u <= .52 else curl).append((z, y, a))
        z, y = z + 1.17 / fine * math.cos(a), y + 1.17 / fine * math.sin(a)
    off = lambda q, o, s: Vector((X, q[1] + o * math.cos(q[2]), s * (q[0] - o * math.sin(q[2]))))
    k = len(bend_) * 5 // 8
    for o, wide, tall, mat in ((.026, .164, .05, 'gold'), (.075, .136, .07, 'timber')):
        rail(m, [off(q, o, -1) for q in reversed(bend_[:k + 2])] + [off(q, o, 1) for q in bend_[:k + 2]], wide, tall, mat, cut=.014)
    for s in (-1, 1):
        shoe = bend_[k:] + curl
        n_ = len(shoe) - 1
        rail(m, [off(q, .055 - .02 * i / n_, s) for i, q in enumerate(shoe)], [mix(.184, .085, smooth(i / n_)) for i in range(n_ + 1)], [mix(.128, .034, smooth(i / n_ * 1.25)) for i in range(n_ + 1)], 'gold', cut=.018)
        # The roll that it ends in.
        q = off(curl[-1], .035, s)
        m.cyl(.036, -.06, .06, 14 if D else 6, 'gold', .01 if D else 0, Matrix.Translation(q) @ rot('Z', 90))
        if D:
            m.cyl(.022, -.066, .066, 10, 'dark', 0, Matrix.Translation(q) @ rot('Z', 90))
            rail(m, [off(q_, .054, s) for q_ in bend_[k - 1:k + 1]], .2, .146, 'gold', cut=.02)
            rivets(m, [Matrix.Translation(off(q_, .056, s) + Vector((e * .0915, 0, 0))) @ rot('Z', -90 * e) for q_ in bend_[k + 2::2] for e in (-1, 1)], .016, .01, 'dark', 6)
        z = s * 2 * STUD
        hip, ankle = Vector((-.02, h - .1, z)), Vector((X - .1, .36, z * .92))
        casting(m, 0, h, z, STUD - G, STUD - G, D, (.17, .1))
        # The thigh, under three rows of chestnut and cream feathers.
        down = (ankle - hip).normalized()
        Q = Vector((0, 1, 0)).rotation_difference(down).to_matrix().to_4x4()
        L = Matrix.Translation(hip) @ Q
        long = (ankle - hip).length
        loft(m, [(-.04, .15, .19), (.1, .165, .215), (long * .45, .125, .165), (long * .8, .075, .1), (long, .05, .06)], 'panel', L, n)
        for j, (y, r, a) in enumerate(((.0, .19, 'russet'), (.17, .165, 'panel'), (.32, .13, 'russet')) if D else ((.05, .19, 'russet'),)):
            c = 9 - j
            for i in range(c):
                T = L @ Matrix.Diagonal((1, 1, 1.22, 1)) @ rot('Y', (i + .5 * (j % 2)) * 360 / c)
                rings = []
                for f, half, o in ((0, 1, -.01), (.35, 1, .012), (.7, .75, .014), (1, .08, .006)):
                    q = r * (1 - .32 * f) + o
                    w = math.pi / c * 1.1 * half
                    rings.append([(q * math.cos(b), y + f * .26, q * math.sin(b)) for b in (-w, 0, w)] + [((q - .02) * math.cos(b), y + f * .26, (q - .02) * math.sin(b)) for b in (w, 0, -w)])
                skin(m, rings, a, T)
        # The ankle, and four claws around the runner.
        m.ball(.066, 'gold', Matrix.Translation(ankle), 12 if D else 6, 6 if D else 4)
        shin = Vector((X, .17, z * .92))
        tuber(m, [ankle, ankle.lerp(shin, .5) + Vector((.02, 0, 0)), shin], [.05, .042, .055], 'gold', 8 if D else 5)
        for i, (dz, side_) in enumerate(((-1, 1), (-1, -1), (1, 1), (1, -1)) if D else ((-1, 1), (1, -1))):
            toe = [shin, shin + Vector((side_ * .07, .015, dz * .06)), shin + Vector((side_ * .105, -.05, dz * .13)), shin + Vector((side_ * .098, -.115, dz * .16)), shin + Vector((side_ * .07, -.15, dz * .165))]
            tuber(m, toe[:4], [.045, .038, .03, .024], 'gold', 7 if D else 4)
            tuber(m, toe[2:], [.031, .024, .004], 'dark', 7 if D else 4)
        if D:
            # A damper from the hip to the runner.
            foot = Vector((X, .12, z * .92 - s * .5))
            m.rod(hip + Vector((.1, -.02, -s * .22)), foot.lerp(hip, .35), .024, 'gold', 8)
            m.rod(hip + Vector((.1, -.02, -s * .22)), foot, .015, 'chrome', 8)
            m.ball(.034, 'gold', Matrix.Translation(foot), 8, 5)
    side_studs(m, d, D)


# ---- the exhausts
def windhover_stacks(m, d, D):
    """Six pipes of brass that sweep up and back from the engine room, with fire in their mouths."""
    l = d['d'] * STUD / 2 - G
    w = STUD / 2 - G
    m.box(-w, w, 0, .07, -l, l, 'plastic', .012 if D else 0, seg=1, hollow=.04 if D else 0)
    m.box(-w * .72, w * .72, .065, .13, -l + .04, l - .2, 'gold', .014 if D else 0, seg=1)
    n = 6
    for i in range(n):
        z = -l + .13 + i * (2 * l - .52) / (n - 1)
        tall = .47 - .025 * i
        path = [Vector((0, .1, z)), Vector((0, .2, z + .01)), Vector((0, .3, z + .06)), Vector((0, .38, z + .14)), Vector((0, tall - .02, z + .25))]
        tuber(m, path, [.066, .06, .056, .058, .066], 'gold', 12 if D else 6)
        way = (path[-1] - path[-2]).normalized()
        T = Matrix.Translation(path[-1]) @ Vector((0, 1, 0)).rotation_difference(way).to_matrix().to_4x4()
        m.lathe([(.05, -.02), (.05, .008), (.066, .012), (.072, .0), (.068, -.03)][::-1], 12 if D else 6, 'iron', T)
        m.lathe([(.05, -.004), (0, -.004)], 12 if D else 6, 'glow', T)
        if D:
            m.lathe([(.06, .105), (.082, .11), (.082, .14), (.06, .145)], 12, 'iron', at(0, .02, z))
            rivets(m, [at(s * .092, .13, z + .095) for s in (-1, 1)], .014, .01, 'russet', 6)
        if i % 2 == 0:
            q = path[-1] + way * .004
            fire(m, q.x, q.y, q.z, .04, .12, D)
    side_studs(m, d, D)


# ---- lamps, screen and seat
def windhover_lamp(m, d, D):
    """A lamp in a brass teardrop, that looks ahead."""
    n = 24 if D else 10
    w, l = STUD / 2 - G, STUD - G
    m.box(-w, w, 0, .06, -l, l, 'plastic', .012 if D else 0, seg=1, hollow=.03 if D else 0)
    m.prism([(-.2, .05), (.24, .05), (.1, .16), (-.12, .16)], -.05, .05, 'gold', .014 if D else 0, seg=1)
    T = at(0, .235, 0) @ rot('X', 90)
    m.lathe([(.125, -.27), (.15, -.25), (.15, -.12), (.135, .02), (.09, .18), (.035, .3), (0, .32)], n, 'plastic', T)
    m.lathe([(.12, -.3), (.145, -.315), (.166, -.29), (.166, -.24), (.148, -.225)], n, 'gold', T)
    m.lathe([(0, -.31), (.06, -.305), (.1, -.29), (.128, -.265)], n, 'glow', T)
    hoop(m, T, .14, -.02, D, .03, .012, 'russet', n=n)
    m.lathe([(.05, .24), (.056, .25), (.05, .29), (.02, .34), (0, .345)], n, 'gold', T)
    if D:
        for a in (0, 90):
            m.box(-.13, .13, -.322, -.31, -.006, .006, 'gold', 0, matrix=T @ rot('Y', a + 45))
    side_studs(m, d, D)


def windhover_screen(m, d, D):
    """A raked screen in a brass frame, that wraps around the front of the cockpit, on a cowl that grows out of the hull."""
    top = 10 * PLATE  # where its foot stands in the aircraft
    Z = -8.5 * STUD
    a, b = -1.5 * STUD + G, -.5 * STUD - G
    m.box(-.29, .29, 0, .034, a, b, 'plastic', 0, hollow=.01 if D else 0)
    n = 22 if D else 6

    def pane(t, v):
        return along(FOOT, t).lerp(along(CROWN, t), v) + Vector((0, 0, -.03 * math.sin(v * math.pi) * (1 - t)))
    for s in (-1, 1):
        R = Moved(m, at(0, -top, -Z), s < 0)
        b = bmesh.new()
        grid = [[b.verts.new(pane(i / n, j / 3)) for j in range(4)] for i in range(n + 1)]
        for r, q in zip(grid, grid[1:]):
            for j in range(3):
                b.faces.new((r[j], q[j], q[j + 1], r[j + 1]))
        bmesh.ops.recalc_face_normals(b, faces=b.faces)
        f = list(b.faces)
        if f[0].normal.z > 0:
            bmesh.ops.reverse_faces(b, faces=f)
        R.add(b, 'glass')
        brow(R, D)
        # One hoop: back along the brow, round close over the cockpit's edge, and up over the top.
        a_, b_ = pane(1, 0), pane(1, 1)
        turn = [a_ + Vector((.001, .001, .025)), Vector(((a_.x + b_.x) / 2, (a_.y + b_.y) / 2 - .004, -2.186)), b_ + Vector((.001, -.014, .02))]
        tuber(R, [pane(i / n, 0) for i in range(n + 1)] + (turn if D else turn[1:2]) + [pane(1 - i / n, 1) for i in range(n + 1)], .018, 'gold', 8 if D else 4)
        for t in (0, .5):
            tuber(R, [pane(t, j / 4) for j in range(5)], .014 if t else .012, 'gold', 6 if D else 4)
    scoop(Moved(m, at(0, -top, -Z)), D)
    # A ring sight, that the pilot lines up on the land.
    if D:
        p = pane(0, 1)
        T = at(0, p.y - top + .055, p.z - Z) @ rot('X', 90)
        m.torus(.042, .006, 16, 5, 'gold', T)
        m.rod(T @ Vector((0, 0, .055)), T @ Vector((0, 0, .04)), .007, 'gold', 5)
        m.ball(.008, 'glow', T, 6, 4)
    side_studs(m, d, D)


def windhover_seat(m, d, D):
    """A bucket of buttoned chestnut leather in a brass shell. The yoke that turns is `windhover_yoke`."""
    w = STUD - G
    n = 14 if D else 7
    m.box(-w, w, 0, .07, -w, w, 'plastic', .012 if D else 0, hollow=.045 if D else 0, seg=1)
    m.box(-.26, .26, .07, .1, -.27, .28, 'gold', .01 if D else 0, seg=1)
    m.box(-.245, .245, .09, .19, -.26, .24, 'russet', .04 if D else 0, seg=3)
    quilt(m, lambda t, v: Vector((mix(-.225, .225, t), .188 - .03 * (2 * t - 1) ** 4 - .03 * (2 * v - 1) ** 4, mix(-.245, .2, v))), 3, 3, D, lambda p: Vector((0, 1, 0)), .024)
    # The shell: it wraps round from arm to arm, and stands highest in the middle.
    def back(t, v, grow=0):
        a = math.pi * t
        x, z = -math.cos(a) * (.315 + grow), .04 + math.sin(a) ** .8 * (.255 + grow)
        tall = .27 + .5 * math.sin(a) ** 2.2
        return Vector((x * (1 - .05 * v), .09 + tall * v, z + .05 * v * math.sin(a)))
    k = 16 if D else 8
    rows = []
    for i in range(k + 1):
        t = i / k
        rows.append([back(t, v, 0) for v in (0, .5, 1)] + [back(t, v, -.05) for v in (1.0, .5, 0)])
    skin(m, rows, 'plastic')
    tuber(m, [back(i / k, 1, -.02) for i in range(k + 1)], .026, 'russet', 8 if D else 5)
    tuber(m, [back(i / k, .02, .004) for i in range(k + 1)], .016, 'gold', 6 if D else 4)
    # A deep cushion all around the back, buttoned.
    quilt(m, lambda t, v: back(mix(.1, .9, t), mix(.12, .97, v), -.058), 6, 3, D, lambda p: Vector((-p.x, .1, -p.z + .02)), .036, k=4)
    if D:
        # On the back of the shell, a fan of feathers for whoever follows.
        for i in range(5):
            g = math.radians((i - 2) * 24)
            T = at(0, .3, .312) @ rot('X', 7) @ rot('Z', -math.degrees(g))
            flat(m, [(-.014, .03), (-.036, .17), (-.03, .24), (0, .27), (.03, .24), (.036, .17), (.014, .03)], 0, .016 + .004 * (2 - abs(i - 2)), 'gold' if i % 2 == 0 else 'russet', .004, T)
    p = d['p']
    T = at(0, p['y'], p['z']) @ rot('X', p['tilt'])
    foot, top = Vector((0, .07, -w + .05)), T @ Vector((0, -.05, 0))
    m.box(-.06, .06, .06, .11, -w + .005, -w + .1, 'gold', .01 if D else 0, seg=1)
    tuber(m, [foot, foot.lerp(top, .5) + Vector((0, 0, -.03)), top], [.026, .02, .024], 'gold', 8 if D else 5)


def windhover_yoke(d, D):
    """The yoke: two brass horns bound in leather where the hands lie, on a hub with a kestrel's eye in it."""
    p, m = d['p'], Mesh()
    r = p['r']
    T = at(0, p['y'], p['z']) @ rot('X', p['tilt'])
    k = 12 if D else 6
    for s in (-1, 1):
        # Angles from ahead (-z), the way the hands go around it.
        arc = [T @ Vector((s * r * math.sin(a), 0, -r * math.cos(a))) for a in (math.radians(38 + 104 * i / k) for i in range(k + 1))]
        tuber(m, arc, .0135, 'gold', 8 if D else 5)
        a, b = round(k * .28), round(k * .8)
        tuber(m, arc[a:b + 1], .0195, 'russet', 9 if D else 5)
        for q in (arc[0], arc[-1]):
            m.ball(.021, 'gold', Matrix.Translation(q), 8 if D else 5, 5 if D else 3)
        tuber(m, [T @ Vector((s * .03, 0, .01)), T @ Vector((s * .1, .004, .045)), T @ Vector((s * r * math.sin(math.radians(118)), 0, -r * math.cos(math.radians(118))))], .012, 'gold', 6 if D else 4)
    n = 18 if D else 8
    m.cyl(.05, -.05, .014, n, 'gold', .008 if D else 0, T)
    m.cyl(.036, .012, .022, n, 'dark', .003 if D else 0, T)
    m.cyl(.018, .02, .03, 12 if D else 6, 'panel', .003 if D else 0, T)
    return m


def windhover_streamer(m, d, D):
    """A short staff that leans aft, with a long streamer in the wind."""
    F = -(d['d'] / 2 - .5) * STUD
    w = STUD / 2 - G
    m.box(-w, w, 0, .06, F - w, F + w, 'plastic', .01 if D else 0, seg=1, hollow=.03 if D else 0)
    n = 12 if D else 6
    m.lathe([(.1, .05), (.09, .08), (.045, .12), (.03, .16)], n, 'gold', at(0, 0, F))
    foot, head = Vector((0, .1, F)), Vector((0, .56, F + .12))
    tuber(m, [foot, foot.lerp(head, .5) + Vector((0, 0, -.012)), head], [.026, .019, .015], 'gold', 8 if D else 5)
    m.ball(.03, 'gold', Matrix.Translation(head), 10 if D else 6, 6 if D else 4)
    if D:
        for f in (.42, .95):
            q = foot.lerp(head, f)
            m.torus(.026, .008, 10, 4, 'gold', Matrix.Translation(q))

    def fly(u, v):
        u = max(0, u)
        far = 1.62 * (1 - .2 * (1 - abs(2 * v - 1)) * u)
        tall = .24 - .07 * u
        return ((.12 + .88 * u) * (.075 * math.sin(u * 10 - v) + .02 * math.sin(u * 21 + v * 2)), .43 + (v - .5) * tall - .07 * u ** 1.4 + .02 * math.sin(u * 8 + 1), F + .1 + far * u)
    pennant(m, fly, D, nu=22)
