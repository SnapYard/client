"""The riggers' three lifts: a test weight, a spar and the great shutter, each with a lifting beam around the rail that pieces go on, and the
stand with the lever that they share. A load is a door of the game, as wide along x as doors are, its foot at 0 and its face to +z.

`RIGS` says where each rail lies in its load's own frame. The rail itself is plates of the game, which are not drawn here: what is here
goes around them and leaves every stud free, above and below. islands/destinations/kestrel-rock.json has the same places."""
from skyworks_kit import *
from skyworks_letters import letters
from skyworks_rigs_plan import *

FINISH.update({'level': ('plastic', 0x4FB06A), 'level2': ('plastic', 0x2F7F4A), 'enamel': ('plastic', 0xFBF3DD)})


def railing(which):
    """Where the rail of a load lies in its frame, and what `beam` has to know of it."""
    n, stud, left, top, back, face, deep, ring = RIGS[which]
    return {'frame': at(left, top, back), 'n': n, 'stud': stud, 'face': face - back, 'deep': deep, 'ring': ring, 'half': TOLERANCE.get(which, 0) * STUD}


# ---------------------------------------------------------------- the lifting beam
def arm(c, x, face, deep, ring):
    """One of the two arms that carry the rail: a box girder over the plates that hold it, a strut under it, and a cast nose."""
    a, b = x - .168, x + .168
    c.box(a, b, -.165, .085, face - .02, .345, 'blue', .02)
    for y in (-.185, .085): c.box(a - .006, b + .006, y, y + .022, face, .33, 'blue2', .006)
    c.box(a - .008, b + .008, -.155, -.135, face, .35, 'brass', .004)
    # The nose: a casting with a ring under it, where the chain takes hold.
    c.box(a - .004, b + .004, -.18, .1, .33, .385, 'copper', .025)
    F = at(x, -.04, .385)
    c.relief(F, disc(.085, 14), .022, 'brass', .008); c.relief(F, disc(.05, 12), .034, 'night', .006)
    for u, v in ((-1, 1), (1, 1), (-1, -1), (1, -1)): c.rivet(F, u * .125, v * .095, 0, .017, 'brass')
    c.box(x - .035, x + .035, -.25, -.16, ring - .07, ring + .07, 'steel', .012); c.m.torus(.045, .014, 14, 6, c.use('steel'), at(x, -.275, ring))
    # What is over it: rivets and a strip that feet have worn bright.
    top = flat_at(.107)
    for s in (-1, 1): c.rivets(top, x + s * .13, -face - .1 if face > -1 else 1.2, x + s * .13, -.27, .16, 0, .014, 'brass')
    # The strut, and the plate that it stands on against the load.
    foot = -.17 - deep
    P = at(x, 0, face)
    if not deep: c.slab(P, -.17, .17, -.3, .1, -.01, .035, 'blue3', .012); c.rivets(P, -.12, -.25, .12, -.25, .12, .035, .018, 'brass'); return
    c.slab(P, -.17, .17, foot - .04, .12, -.01, .035, 'blue3', .012); c.rivets(P, -.13, foot + .02, -.13, .07, .15, .035, .017, 'brass'); c.rivets(P, .13, foot + .02, .13, .07, .15, .035, .017, 'brass')
    c.bar([(x, foot + .07, face + .03), (x, -.2, .06)], .13, .1, 'blue', (1, 0, 0), .2)
    c.bar([(x, foot + .075 + .045, face + .035), (x, -.2 + .05, .055)], .05, .012, 'brass', (1, 0, 0), 0)
    if face < -.5:
        k = .45; m = Vector((x, foot + .07, face + .03)).lerp(Vector((x, -.2, .06)), k); c.bar([m, (x, -.18, m.z)], .1, .07, 'blue2', (1, 0, 0), .2)


def beam(c, n, stud, face, deep, ring, half):
    """All that is round a rail: x runs along it from its left end, y up from its top, z out from its back edge. Pieces stand on its
    studs, hang under them and reach out over its front edge, so all of this is behind, at its ends, or as thin as the rail itself."""
    long = n * STUD
    # The girder behind the rail, as deep as what hangs under it.
    c.box(-.02, long + .02, -.33, .02, -.21, -.05, 'blue', .012)
    for y, h in ((-.36, .035), (.02, .03)): c.box(-.02, long + .02, y, y + h, -.22, -.012, 'blue2', .008)
    c.box(0, long, .05, .062, -.06, -.02, 'brass', .003); c.box(0, long, -.325, -.313, -.05, -.036, 'brass', .003)
    face_ = at(0, 0, -.05)
    for k in range(n):
        x = (k + .5) * STUD
        c.rivet(face_, x, -.235, 0, .021, 'brass')
        if k: c.slab(face_, k * STUD - .02, k * STUD + .02, -.32, -.15, 0, .012, 'blue2', .004)
    c.rivets(flat_at(.05), .1, .13, long - .1, .13, STUD / 2, 0, .013, 'steel')
    for x in (-ARM, long + ARM): arm(c, x, face, deep, ring)
    # The front edge of the rail as a scale: a cream field to a stud, with its middle marked.
    for k in range(n):
        x = k * STUD
        c.box(x + .006, x + STUD - .006, -.122, -.018, .345, .3585, 'enamel' if (k % 2 == 0) else 'sunny', .002)
        c.box(x + STUD / 2 - .008, x + STUD / 2 + .008, -.122, -.018, .35, .361, 'night', 0)
    if stud is None: return
    center = (stud - .5) * STUD
    pointer(c, center)
    rule(c, n, center, half)


def pointer(c, x):
    """Where the weight sits: a red arrow of iron out from the edge of the rail, farther than anything on the rail reaches, with a bob of
    brass hanging from it on a rod. Nothing that is put on hides both."""
    T = Matrix.Translation((x, -.07, .372)) @ Matrix(((-1, 0, 0, 0), (0, 0, 1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))  # y out from the rail, z up
    tri = lambda k: [(0, .0 + .03 * k), (.15 - .035 * k, .27 - .012 * k), (.06 - .012 * k, .27 - .012 * k), (.06 - .012 * k, .46 - .02 * k), (-.06 + .012 * k, .46 - .02 * k), (-.06 + .012 * k, .27 - .012 * k), (-.15 + .035 * k, .27 - .012 * k)]
    b = lambda pts, y0, y1, col: solid_plate(c, T, pts, y0, y1, col)
    b(tri(0), -.03, .022, 'brass'); b(tri(1), -.034, .031, 'signal')
    y = .425
    c.rod(T @ Vector((0, y, -.02)), T @ Vector((0, y, -.2)), .009, 'steel', 6)
    B = Matrix.Translation(T @ Vector((0, y, 0)))
    c.turned(B @ at(0, -.2, 0), [(0, 0), (.022, 0), (.026, -.02), (.055, -.045), (.062, -.085), (.045, -.14), (.012, -.225), (0, -.235)][::-1], 14, 'signal')
    c.turned(B @ at(0, -.2, 0), [(.024, .006), (.032, -.008), (.034, -.03), (.024, -.03)][::-1], 14, 'brass', False); c.turned(B @ at(0, -.2, 0), [(.0565, -.078), (.066, -.085), (.0585, -.1), (.05, -.1)][::-1], 14, 'brass', False)


def solid_plate(c, T, pts, z0, z1, col):
    """A flat shape with a front and a back."""
    c.relief(T, pts, z1, col, .006, (z0 + z1) / 2); c.relief(T @ rot('Y', 180), [(-x, y) for x, y in pts], -z0, col, .006, -(z0 + z1) / 2)


def rule(c, n, center, half):
    """The balance: a rule over the rail, stud for stud, a red arrow on it over the weight with the green of the level around it, and under
    it a rod for the rider, which the game moves to the middle of the lift."""
    y, z = RULE
    long = n * STUD
    for x in (-ARM, long + ARM):
        P = at(x, .1, z)
        c.turned(P, [(.075, 0), (.075, .025), (.045, .05), (.026, .07), (.024, y - .2), (.036, y - .19), (.036, y - .165), (.024, y - .15), (.024, y + .02), (.04, y + .035), (.034, y + .07), (0, y + .09)], 12, 'brass')
    a, b = -ARM, long + ARM
    c.box(a, b, y - .06, y + .06, z - .012, z + .012, 'night', .006)
    c.box(a + .02, b - .02, y + .06, y + .076, z - .02, z + .024, 'brass', .005); c.box(a + .02, b - .02, y - .076, y - .06, z - .02, z + .024, 'brass', .005)
    F = at(0, y, z + .012)
    c.slab(F, .0, long, -.052, .052, 0, .006, 'enamel', 0)
    for k in range(2 * n + 1):
        x, big = k * STUD / 2, k % 2 == 1
        if abs(x - center) < half + .012: continue
        c.slab(F, max(.002, x - (.008 if big else .004)), min(long - .002, x + (.008 if big else .004)), -.052, .02 if big else -.018, .006, .0085, 'night', 0)
    for k in range(n * 10):
        x = (k + .5) * STUD / 10
        if k % 5 != 2 and abs(x - center) > half + .012: c.slab(F, x - .0022, x + .0022, -.052, -.036, .006, .0085, 'night', 0)
    # The green, with its two edges in brass.
    c.slab(F, center - half, center + half, -.058, .058, .004, .014, 'level', 0)
    for s in (-1, 1): c.slab(F, center + s * half - .005, center + s * half + .005, -.064, .064, .004, .02, 'brass', 0)
    A = F @ at(center, 0, 0)
    down = lambda k: [(0, .018 + .022 * k), (.105 - .03 * k, .2 - .012 * k), (-.105 + .03 * k, .2 - .012 * k)]
    solid_plate(c, A, down(0), -.03, .034, 'brass'); solid_plate(c, A, down(1), -.034, .042, 'signal')
    # The rod that the rider runs on.
    c.rod((a, y - .125, z), (b, y - .125, z), .012, 'steel', 8)
    for x in (a, b): c.ball(at(x, y - .125, z), .028, 'brass', 8)


def rider(c):
    """What runs along the rule: a brass wheel-block with a pointer that stands up over the rule's face. Its origin is on the rule's middle
    line, right over the middle of the lift."""
    T = at(0, 0, .012)
    c.box(-.05, .05, -.165, -.095, -.03, .04, 'brass', .012); c.rod((-.028, -.13, -.036), (-.028, -.13, .048), .02, 'steel', 10); c.rod((.028, -.13, -.036), (.028, -.13, .048), .02, 'steel', 10)
    pts = lambda k: [(0, .012 - .03 * k), (.105 - .03 * k, -.17 + .013 * k), (-.105 + .03 * k, -.17 + .013 * k)]
    c.relief(T, pts(0), .046, 'brass', .004, .03); c.relief(T, pts(1), .054, 'night', .003, .034)
    c.turned(at(0, -.165, .005), [(0, -.07), (.03, -.062), (.036, -.04), (.02, -.012), (.012, 0)], 12, 'copper')


# ---------------------------------------------------------------- the loads
def ring_eye(c, T, r=.06):
    """A lifting eye: a foot with bolts, and a ring that stands on it."""
    c.turned(T, [(r * 1.15, 0), (r * 1.15, r * .25), (r * .6, r * .5), (r * .4, r * .7)], 12, 'steel'); c.m.torus(r, r * .26, 16, 7, c.use('steel'), T @ at(0, r * 1.45, 0) @ rot('X', 90))


def shoe(c, x, y0, y1, z0, z1, s):
    """What runs on a guide post, at the load's end: two cheeks of brass and the block that the stops catch."""
    c.box(*sorted((x, x + s * .17)), y0, y1, z0, z1, 'steel', .015); c.box(*sorted((x - s * .01, x + s * .19)), y0 + .03, y1 - .03, z0 + .03, z1 + .012, 'brass', .01)
    c.rivet(at(0, 0, z1 + .012), x + s * .09, (y0 + y1) / 2, 0, .02, 'steel')


def tag(c, T, out, figures):
    """A weight in figures, front and back, on two feet on an arm of a rail. `out` is the way that it stands out over the arm's side."""
    for u in (-.14, .06): c.box(u * out - .03, u * out + .03, -.005, .1, -.025, .025, 'steel', .008, T)
    prof = [(-.22, .07), (.22, .07), (.22, .35), (.17, .4), (-.17, .4), (-.22, .35)]
    for F in (T, T @ rot('Y', 180)):
        c.relief(F, prof, .035, 'signal', .014); c.relief(F, [(-.19, .115), (.19, .115), (.19, .335), (-.19, .335)], .045, 'cream', .005, .03)
        for u in (-1, 1): c.rivet(F, u * .15, .092, .035, .013, 'brass'); c.rivet(F, u * .13, .366, .035, .013, 'brass')
        letters(c, F @ at(0, .225, .045), figures, .165, -.002, .01, 'night')


def tags(c, which, figures):
    """The weight at either end of a rail, out past its last stud: whatever stands on the rail or hangs under it is between the two, so
    that there is always one to be read. They stay clear of the levers beside them, also when the load rocks."""
    n, _, left, top, back = RIGS[which][:5]
    for s, x in ((-1, left - ARM), (1, left + n * STUD + ARM)): tag(c, at(x + s * .05, top + .1, back + .2), s, figures)


def crate(c):
    """Half a tonne to try a rig with: slabs of iron in a frame of oak, bound with iron, with its weight in figures that nobody misses."""
    w, h, d0, d1 = 1.0, 1.0, -.36, .47
    lift = .1
    c.box(-w + .03, w - .03, lift + .03, h - .03, d0 + .02, d1 - .02, 'beam2', 0)
    # Skids, and boards on every side that shows.
    for x in (-.72, 0, .72): c.box(x - .09, x + .09, 0, lift + .04, d0, d1, 'beam', .015)
    F, R, L, U = at(0, 0, d1), at(w, 0, 0) @ rot('Y', 90), at(-w, 0, 0) @ rot('Y', -90), flat_at(h)
    for k in range(4):
        a, b = lift + .06 + k * .2, lift + .06 + (k + 1) * .2
        for T, u in ((F, (-w + .1, w - .1)), (R, (-d1 + .08, -d0 - .02)), (L, (d0 + .02, d1 - .08))): c.slab(T, *u, a + .005, min(b, h - .09) - .005, -.02, .004 + .004 * (k % 2), ('oak4', 'spruce2', 'oak2', 'spruce2')[k], .008)
    for k in range(4):
        a, b = -d1 + .085 + k * .165, -d1 + .085 + (k + 1) * .165
        c.slab(U, -w + .1, w - .1, a + .005, b - .005, -.02, .006 + .003 * (k % 2), ('spruce2', 'oak4', 'spruce2', 'oak2')[k], .008)
    # The frame of angle iron: every edge, riveted.
    t, k = .1, .03
    for y0, y1 in ((lift, lift + t), (h - t, h)):
        c.slab(F, -w, w, y0, y1, -.03, k, 'sunny' if y0 == lift else 'blue', .012); c.rivets(F, -w + .06, (y0 + y1) / 2, w - .06, (y0 + y1) / 2, .235, k, .018, 'brass')
        for T, u in ((R, (-d1, -d0)), (L, (d0, d1))): c.slab(T, *u, y0, y1, -.03, k, 'blue', .012); c.rivets(T, u[0] + .06, (y0 + y1) / 2, u[1] - .06, (y0 + y1) / 2, .235, k, .018, 'brass')
    for a, b in ((-w, -w + t), (w - t, w)): c.slab(F, a, b, lift + t, h - t, -.03, k, 'blue', .012); c.rivets(F, (a + b) / 2, lift + .22, (a + b) / 2, h - .22, .2, k, .018, 'brass')
    for T, u in ((R, (-d1, -d1 + t)), (L, (d1 - t, d1))): c.slab(T, *u, lift + t, h - t, -.03, k, 'blue', .012)
    for a, b, p, q in ((-w, w, -d1, -d1 + t), (-w, w, -d0 - t, -d0), (-w, -w + t, -d1 + t, -d0 - t), (w - t, w, -d1 + t, -d0 - t)): c.slab(U, a, b, p, q, -.03, k, 'blue', .012)
    # Two bands of iron right around it, under the arms, with an eye on each.
    for s in (-1, 1):
        x = s * .72
        c.slab(F, x - .055, x + .055, lift, h + .03, 0, k + .012, 'steel', .01); c.slab(U, x - .055, x + .055, -d1 - .03, -d0, 0, k + .012, 'steel', .01)
        c.rivets(F, x, lift + .05, x, h - .05, .14, k + .012, .016, 'brass')
        ring_eye(c, at(x, h + k + .01, -.2), .062); ring_eye(c, at(s * .88, .2, d1 + .03) @ rot('X', 90), .045)
    for s in (-1, 1): shoe(c, s * (w + .03), .8, 1.0, -.1, .14, s)
    tags(c, 'crate', '500')
    # The front has a yellow foot, so that it is seen when it leaves the floor, and its figures are low, under the rail.
    # Its weight: on the lid for whoever looks down at the rail, and on the front.
    letters(c, U @ at(0, .1, 0), '500 kg', .33, .004, .0135, 'night'); c.slab(F, -.62, .62, .21, .51, 0, .02, 'cream', .008); letters(c, F @ at(0, .36, 0), '500 kg', .25, .016, .026, 'night')
    place(c, beam, **railing('crate'))


def spar(c):
    """The main spar of a wing on its way to be proved: laminated spruce, bound and trussed, deep where the engine hangs and light at its
    tip. The engine's mount is what makes it heavy, and it sits right over the third stud."""
    x0, x1, xm = -1.74, 1.57, -1.4 + 2.5 * STUD
    top = 1.04
    low = lambda x: .70 if x < xm else .70 + .15 * (x - xm) / (x1 - xm)
    side = [(x0, low(x0)), (xm, low(xm)), (x1, low(x1)), (x1, top), (x0, top)]
    # Laminations of two timbers, one over another.
    rows = 4
    for r in range(rows):
        lo, hi = (lambda x, r=r: low(x) + (top - low(x)) * r / rows + .002), (lambda x, r=r: low(x) + (top - low(x)) * (r + 1) / rows - .002)
        pts = [(x0, lo(x0)), (xm, lo(xm)), (x1, lo(x1)), (x1, hi(x1)), (xm, hi(xm)), (x0, hi(x0))]
        z = .115 + .006 * (r % 2)
        for T, m in ((at(0, 0, 0), 1), (at(0, 0, 0) @ rot('Y', 180), -1)): c.relief(T, [(m * x, y) for x, y in pts], z, ('spruce', 'oak4')[r % 2], .006)
    c.relief(flat_at(top - .02), [(x0, -.12), (x1, -.12), (x1, .12), (x0, .12)], .022, 'spruce', .006)
    c.box(x0, xm, .698, .715, -.115, .115, 'oak4', 0)
    # Hoops of brass, and a shoe of copper at each end.
    for x in (-1.2, .1, .62, 1.12): c.box(x - .03, x + .03, low(x) - .012, top + .012, -.135, .135, 'brass', .008); c.rivet(at(0, 0, .135), x, .5 * (low(x) + top), 0, .02, 'steel')
    for a, b in ((x0 - .01, x0 + .16), (x1 - .16, x1 + .01)): c.box(a, b, low((a + b) / 2) - .025, top + .025, -.15, .15, 'copper', .02); c.rivets(at(0, 0, .15), (a + b) / 2, low(a) + .06, (a + b) / 2, top - .05, .1, 0, .018, 'steel')
    # The mount: a red casting astride the spar, with a ring for an engine under it, and slabs of iron in place of the engine.
    M = at(xm, 0, 0)
    prof = [(-.34, .64), (.34, .64), (.34, 1.08), (.27, 1.2), (.27, 1.36), (.2, 1.43), (-.2, 1.43), (-.27, 1.36), (-.27, 1.2), (-.34, 1.08)]
    for s, T in ((1, M), (-1, M @ rot('Y', 180))): c.relief(T, prof, .2, 'signal', .022); c.relief(T, [(-.21, 1.13), (.21, 1.13), (.21, 1.37), (-.21, 1.37)], .212, 'cream', .006, .19); c.rivets(T, -.29, .7, .29, .7, .145, .2, .022, 'brass'); c.rivets(T, -.295, 1.04, -.295, .8, .12, .2, .022, 'brass'); c.rivets(T, .295, 1.04, .295, .8, .12, .2, .022, 'brass')
    letters(c, M @ at(0, 1.25, .212), '700', .17, -.002, .012, 'night')
    for y in (.42, .24, .06): c.box(xm - .30 + .02 * (y < .1), xm + .30 - .02 * (y < .1), y, y + .165, -.19, .19, {.42: 'night', .24: 'slate3', .06: 'sunny'}[y], .02); c.rivets(at(0, 0, .19), xm - .22, y + .082, xm + .22, y + .082, .44, 0, .024, 'steel')
    for s in (-1, 1): c.rod((xm + s * .13, .03, .205), (xm + s * .13, .72, .205), .017, 'steel', 8); c.turned(at(xm + s * .13, .02, .205), [(0, 0), (.032, 0), (.032, .035), (0, .035)], 6, 'brass', False)
    ring_eye(c, at(xm, 1.43, 0), .075)
    for s in (-1, 1): ring_eye(c, at(xm + s * .285, .12, .19) @ rot('X', 90), .04)
    # The truss: rods from the foot of the mount to both ends, with a screw of brass on each to tighten them.
    for z in (-.09, .09):
        for x, y in ((x0 + .1, .69), (x1 - .1, .82)):
            a, b = Vector((xm + (.3 if x > xm else -.3), .15, z)), Vector((x, y, z))
            c.rod(a, b, .013, 'steel', 6); m, d = a.lerp(b, .45), (b - a).normalized(); c.rod(m - d * .07, m + d * .07, .026, 'brass', 8)
    c.box(.56, .68, .47, .76, -.1, .1, 'oak3', .012)
    # Shoes that run on the posts behind it.
    for s in (-1, 1): c.bar([(s * 1.0, .9, -.1), (s * 1.0, .9, -.3)], .3, .14, 'blue2', (1, 0, 0), .2); shoe(c, s * 1.0 + .1, .8, 1.0, -.44, -.28, 1); shoe(c, s * 1.0 - .1, .8, 1.0, -.44, -.28, -1)
    letters(c, flat_at(top + .002) @ at(.62, 0, 0), '700 kg', .165, 0, .009, 'night'); letters(c, at(.36, .885, .121), '700 kg', .15, 0, .009, 'night')
    tags(c, 'spar', '700')
    place(c, beam, **railing('spar'))


def on_shutter(c):
    """What the great shutter carries besides its own iron: the lifting beam on two arms, a latch over the studs that are shut, the arm of the
    lever's stand, its weight in figures as tall as a child, and shoes at its sides that the stops catch."""
    R = railing('shutter')
    place(c, beam, **R); place(c, latch, frame=R['frame'])
    # An arm out to the stand of the lever, which goes up with all this.
    n, _, left, top, back = RIGS['shutter'][:5]
    c.bar([(left + n * STUD + ARM, top - .06, back + .12), (2.975, top - .06, back + .12)], .09, .1, 'blue', (0, 0, 1), .2); c.box(2.975 - .13, 2.975 + .13, top - .13, top + .0, back + .06, back + .2, 'copper', .015)
    F = at(0, 0, GATE[2] / 2 - .1)
    c.slab(F, -6.62, -2.98, .72, 1.86, 0, .125, 'cream', .02)
    for a, b, p, q in ((-6.7, -2.9, 1.86, 1.94), (-6.7, -2.9, .64, .72), (-6.7, -6.62, .72, 1.86), (-2.98, -2.9, .72, 1.86)): c.slab(F, a, b, p, q, 0, .16, 'brass', .01)
    letters(c, F @ at(-4.8, 1.31, .125), '1,900 kg', .74, -.002, .014, 'night')
    for u in (-6.5, -3.1):
        for v in (.84, 1.74): c.rivet(F, u, v, .125, .035, 'steel')
    # Under the pointer a band of red and cream runs down the shutter's foot: the line that its weight hangs on.
    B = at(0, 0, GATE[2] / 2)
    for k in range(4): c.relief(B, [(-.16, .03 + k * .115), (0, .09 + k * .115), (.16, .03 + k * .115), (.16, .088 + k * .115), (0, .148 + k * .115), (-.16, .088 + k * .115)], .012, ('signal', 'cream')[k % 2], 0)
    for x in (-1.405, 2.455): ring_eye(c, at(x, .2, .275) @ rot('X', 90), .05)
    for s in (-1, 1): c.box(*sorted((s * 10.02, s * 10.36)), 1.3, 1.5, .24, .56, 'steel', .02); c.box(*sorted((s * 10.05, s * 10.33)), 1.33, 1.47, .5, .585, 'brass', .012)
    c.box(-GATE[0] / 2 + .4, GATE[0] / 2 - .4, .45, GATE[1] - .45, -.03, .03, 'night', 0)  # no daylight between its slats


def latch(c):
    """The box over studs 5 and 6: cast iron with a bolt through it. The black bricks of the game are inside, and it is no wider than they are."""
    a, b = 4 * STUD + .003, 6 * STUD - .003
    m = (a + b) / 2
    for y0, y1 in ((.0, .565), (-.565, -.14)):
        c.box(a, b, y0, y1, -.012, .368, 'night2', .015)
        for y in (y0 + .012, y1 - .072): c.box(a - .001, b + .001, y, y + .06, -.018, .385, 'blue2', .012); c.rivets(at(0, 0, .385), a + .06, y + .03, b - .06, y + .03, .145, 0, .017, 'brass')
    F = at(m, .285, .368)
    c.relief(F, disc(.15, 20), .02, 'brass', .008); c.relief(F, disc(.125, 20), .026, 'signal', 0, .01); c.relief(F, [(-.085, -.024), (.085, -.024), (.085, .024), (-.085, .024)], .036, 'cream', .004, .01)
    G = at(m, -.35, .368)
    c.box(a + .06, b - .06, -.385, -.315, .37, .43, 'steel', .015); [c.box(x - .035, x + .035, -.41, -.29, .366, .45, 'copper', .01) for x in (a + .12, b - .12)]; c.turned(G @ at(.0, 0, .05) @ rot('X', 90), [(0, 0), (.028, 0), (.028, .05), (.04, .06), (.04, .09), (0, .1)], 12, 'brass')


# ---------------------------------------------------------------- the lever's stand
def stand(c):
    """A signalman's lever: two cheeks with a quadrant of brass, and behind them on a pillar the dial of the lift. Its origin is the foot of
    the lever and its front is +z."""
    c.box(-.21, .3, 0, .05, -.34, .3, 'slate2', .015); c.box(-.18, .27, .05, .085, -.31, .27, 'blue3', .01)
    for x, z in ((-.14, -.27), (.23, -.27), (-.14, .23), (.23, .23)): c.turned(at(x, .085, z), [(0, 0), (.026, 0), (.026, .02), (0, .026)], 6, 'brass', False)
    r, py = .5, PIVOT[1]
    lim = 33
    arc_ = lambda q, a, b, n=12: [(q * math.sin(math.radians(a + (b - a) * i / n)), q * math.cos(math.radians(a + (b - a) * i / n))) for i in range(n + 1)]
    for s in (-1, 1):
        # Seen from the side: z runs to the left or the right, y up from the pivot.
        S = at(s * .058, py, 0) @ rot('Y', s * 90)
        web = [(-.24, -.275), (.24, -.275), (.13, -.02)] + [(u, v) for u, v in arc_(r - .05, lim, -lim, 8)] + [(-.13, -.02)]
        c.relief(S, web, .02, 'blue', .006, -.018)
        c.relief(S, [(-.09, .1), (.09, .1), (.15, .33), (-.15, .33)], .024, 'blue3', .006, .01)
        c.relief(S, arc_(r + .035, -lim - 3, lim + 3) + arc_(r - .05, lim + 3, -lim - 3), .034, 'brass', .006, -.018)
        for a in range(-30, 31, 10): p, q = arc_(r - .005, a, a, 1)[0]; c.rivet(S, p, q, .034, .012, 'steel')
        c.hub(S @ at(0, 0, .018), .07, .05, 'brass'); c.rivets(S, -.16, -.23, .16, -.23, .16, .02, .016, 'brass')
    for a in (-27, 27): z, y = r * math.sin(math.radians(a * 1.18)), r * math.cos(math.radians(a * 1.18)); c.box(-.05, .05, py + y - .06, py + y + .02, z - .03, z + .03, 'copper', .01)
    # The pillar.
    x, y, z = DIAL
    c.turned(at(.215, .085, z - .02), [(.075, 0), (.075, .03), (.05, .06), (.034, .09), (.03, .5), (.042, .52), (.042, .56), (.03, .58), (.027, y - DIAL_R - .1)], 14, 'blue2')
    c.turned(at(.215, .085, z - .02), [(.044, .515), (.05, .52), (.05, .56), (.044, .565)], 14, 'brass', False)
    c.bar([(.215, y - DIAL_R - .04, z - .02), (.21, y - DIAL_R + .02, z - .03), (x + .04, y - .06, z - .05)], .06, .06, 'blue2', (0, 0, 1), .3)
    face(c, at(x, y, z))


def face(c, T):
    """The dial of the lift: from nothing on the left to enough at the top, in green, and on into the red of too much. A weight is cut in it."""
    r = DIAL_R
    c.turned(T @ rot('X', 90), [(0, -.075), (r * .8, -.07), (r, -.04), (r + .012, 0), (r + .012, .03), (r - .012, .045), (r - .03, .02)], 32, 'brass')
    c.relief(T, disc(r - .02, 32), .014, 'enamel', 0, -.01)
    def sector(a, b, q0, q1, col, z):
        n = max(2, round(abs(b - a) / 8)); g = lambda q, t: (q * math.sin(math.radians(t)), q * math.cos(math.radians(t)))
        c.relief(T, [g(q1, a + (b - a) * i / n) for i in range(n + 1)] + [g(q0, b - (b - a) * i / n) for i in range(n + 1)], z, col, 0, .008)
    R = r - .032
    sector(-SWEEP, -FREE, R * .84, R, 'sunny', .018); sector(FREE, SWEEP, R * .84, R, 'signal', .018); sector(-FREE, FREE, R * .66, R, 'level', .02)
    for k in range(11): a = -SWEEP + (SWEEP - FREE) * k / 10; sector(a - 1.3, a + 1.3, R * (.68 if k % 5 == 0 else .76), R * .985, 'night', .0225)
    for a in (-FREE, FREE): sector(a - 1.1, a + 1.1, R * .62, R, 'brass', .024)
    W = T @ at(0, -.125, 0)
    c.relief(W, [(-.055, -.045), (.055, -.045), (.04, .03), (-.04, .03)], .02, 'night', 0, .008); c.relief(W @ at(0, .042, 0), disc(.022, 12), .02, 'night', 0, .008); c.relief(W @ at(0, .042, 0), disc(.011, 10), .0225, 'enamel', 0, .008)
    c.kestrel(T @ at(0, r + .055, -.01), .17, 0, thick=.35); c.box(-.03, .03, r - .01, r + .05, -.02, .012, 'brass', .006, T)


def hand(c):
    """The dial's hand, straight up about its own axis."""
    L = DIAL_R - .05
    c.relief(at(0, 0, .028), [(-.012, -.06), (.012, -.06), (.014, .0), (.006, L * .72), (.022, L * .72), (0, L), (-.022, L * .72), (-.006, L * .72), (-.014, 0)], .012, 'signal2', .002, 0)
    c.turned(at(0, 0, .026) @ rot('X', 90), [(.034, 0), (.034, .016), (.02, .026), (0, .028)], 16, 'brass')


def lever(c):
    """The lever about its pivot: a red blade, a grip that hands have polished, and the catch that is squeezed to let it go."""
    rows = [[(-w, y, -d), (w, y, -d), (w, y, d), (-w, y, d)] for y, w, d in ((-.07, .02, .045), (.0, .026, .06), (.12, .024, .052), (.72, .018, .034), (.74, .018, .034))]
    c.skin(rows, 'signal', False)
    for y0, y1, w, d, col in ((.5, .59, .0235, .0445, 'cream'), (.70, .735, .025, .042, 'brass')): c.box(-w, w, y0, y1, -d, d, col, .006)
    c.turned(at(0, .735, 0), [(.02, 0), (.026, .02), (.022, .05), (.027, .13), (.025, .2), (.03, .225), (.04, .245), (.043, .27), (.034, .3), (0, .312)], 14, 'steel')
    c.bar([(0, .78, .062), (0, .84, .072), (0, .97, .066)], .022, .016, 'brass', (1, 0, 0), .3); c.box(-.014, .014, .755, .795, .02, .075, 'brass', .005)
    c.rod((0, .5, .06), (0, .79, .062), .008, 'steel', 6); c.box(-.03, .03, .44, .52, .03, .085, 'steel', .008)
    c.hub(at(0, 0, 0) @ rot('Y', 90), .055, .09, 'steel')


def catch(c):
    """A stop on a guide post: a finger of steel on a pin, reaching out along x. It swings up out of the way about its pin."""
    c.box(-.045, .045, -.1, .1, -.035, -.005, 'copper', .01); c.rivet(at(0, 0, -.005), 0, .078, 0, .014, 'steel'); c.rivet(at(0, 0, -.005), 0, -.078, 0, .014, 'steel')


def buffer(c):
    """What a stop has besides: a bar up the post, and a bracket at its end that the spring over the finger comes up against."""
    y = .1 + SPRING_TALL
    c.box(-.05, .05, .08, y + .06, -.035, -.01, 'blue3', .008); c.box(-.085, .085, y, y + .05, -.035, .1, 'signal', .012); c.box(-.095, .095, y + .05, y + .066, -.035, .11, 'brass', .005); c.rivet(at(0, 0, .1), 0, y + .025, 0, .018, 'brass')


def spring(c):
    """The spring of a stop, on its foot. The game makes it shorter as it is pressed."""
    n, turns, r = 60, 5, .055
    pts = [(r * math.cos(i * turns * math.tau / n), .02 + (SPRING_TALL - .04) * i / n, r * math.sin(i * turns * math.tau / n)) for i in range(n + 1)]
    for a, b in zip(pts, pts[1:]): c.rod(a, b, .015, 'sunny', 5)
    for y in (0, SPRING_TALL - .02): c.turned(at(0, y, 0), [(0, 0), (.075, 0), (.075, .02), (0, .02)], 12, 'steel', False)


def finger(c):
    rows = [(-.05, 0), (-.03, -.04), (.2, -.04), (.27, -.028), (.27, .0), (.2, .03), (.0, .05), (-.035, .035)]
    solid_plate(c, at(0, 0, .02), [(x, y + .04) for x, y in rows], -.022, .022, 'steel')
    c.relief(at(0, 0, .042), [(.12, .012), (.25, .012), (.25, .036), (.19, .06), (.12, .066)], .004, 'signal', 0, -.002)
    c.hub(at(0, .03, .02), .04, .07, 'brass')


def link(c):
    """One link of a chain, as long as the game lays them: upright, its middle at the origin."""
    c.link(Matrix(), LINK, 'steel')


# ---------------------------------------------------------------- made
def fitting(name, make, samples=32, reach=.5):
    """A model that moves about by itself, all of one material so that it is drawn in one go. The air lights it, so it has its own shade."""
    from forge import said
    from temple import finish, prune
    from temple_flat import part
    m = Mesh(); make(Rigger(m, 0))
    part(m, .003)
    prune(m, .05)
    said(finish(m, name, samples=samples, reach=reach, ao=True))


def rigs():
    """Everything of the rigs that is no part of the hall. The shutter carries its own share: skyworks_bay.py calls `on_shutter`."""
    fitting('skyworksCrate', crate, reach=.8); fitting('skyworksSpar', spar, reach=.8)
    for name, make in (('skyworksLever', stand), ('skyworksLeverArm', lever), ('skyworksDialHand', hand), ('skyworksRider', rider), ('skyworksCatch', catch), ('skyworksCatchFinger', finger), ('skyworksBuffer', buffer), ('skyworksSpring', spring), ('skyworksLink', link)): fitting(name, make)

