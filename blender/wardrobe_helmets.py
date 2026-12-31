"""Helmets: hard hats, plumes and armor. Sealed helmets, masks and hoods live in wardrobe_masks.py."""
from head_shapes import *


@item('head/hardhat', 'head')
@lean
def _(m, _b):
    crown = bowl(.206, 1.475, 1.5, .17, 2.3)  # no higher: seated, it just clears a roof ten plates over the seat
    m.lathe([(0, 1.6), (.192, 1.5), (.196, 1.47)] + crown, 48)
    m.lathe([(.19, 1.464), (.232, 1.46), (.24, 1.467), (.236, 1.476), (.19, 1.492)], 48)
    peak(m, .222, 1.476, .075, 74, .008, .014, dip=.014)
    # Three ribs run back over the crown, the middle one highest.
    top = [q for q in crown if q[0] < .19]
    strap(m, top, .015, .02, bevel=.007)
    for s in (-1, 1):
        strap(m, [(r, y - .012) for r, y in top[:-1]], .013, .018, bevel=.006, x=s * .072)
    careful(m)
    m.zone = 'trim'
    # Recessed work lamp, a high-visibility stripe around the brim and cooling slots.
    band(m, [(.212, 1.5), (.211, 1.523)], .009)
    band(m, [(.21, 1.49), (.211, 1.499)], .009, mat='dark')
    for s in (-1, 1):
        for a in (44, 57, 70):
            M = facing(.2, 1.566, s * a, 12)
            m.box(-.011, .011, -.008, .007, -.026, .026, 'dark', .005, matrix=M)
        M = facing(.226, 1.483, s * 87)
        m.cyl(.034, -.027, .01, 6, 'main', .006, M)
        m.cyl(.021, 0, .014, 10, 'steel', .005, M)
    A = at(0, 1.562, -.205) @ rot('X', 10)
    with stiff(m, 0, 1.562, -.2):
        m.box(-.085, .085, -.047, .047, -.017, .032, 'dark', .02, seg=3, matrix=A)
        seal(m, A @ at(0, 0, -.018), .046, 'trim', 'steel', 16)
        m.cyl(.023, 0, .008, 14, 'glow', .003, A @ at(0, 0, -.045) @ FLIP)
        for s in (-1, 1):
            tack(m, A @ at(s * .066, 0, -.018), .008, 'steel')


@item('head/great', 'head')
@lean
def _(m, _b):
    """Riveted plates that narrow to the jaw, an open sight between two bands, and a ridged roof."""
    low = [(.23, 1.183), (.233, 1.19), (.222, 1.215), (.225, 1.3), (.23, 1.372)]
    band(m, low, .016)
    roof = [(.236, 1.41), (.237, 1.424), (.232, 1.5), (.224, 1.59), (.216, 1.618), (.196, 1.634), (.1, 1.664), (.004, 1.68)]
    band(m, roof, .016)
    arc(m, [(.226, 1.36), (.226, 1.42)], 74, 286, .016, 36, bevel=0)
    band(m, [(.21, 1.35), (.21, 1.43)], .006, mat='dark', bevel=0)
    m.zone = 'trim'
    band(m, [(.2, 1.176), (.236, 1.182), (.24, 1.192), (.236, 1.202)], .012)
    band(m, [(.234, 1.352), (.238, 1.36), (.238, 1.374), (.233, 1.38)], .014)
    band(m, [(.239, 1.408), (.244, 1.416), (.244, 1.432), (.239, 1.44)], .014)
    # The cross: down the face, up over the roof and across it.
    face = [(.236, 1.19), (.224, 1.217), (.226, 1.3), (.236, 1.355), (.24, 1.4), (.24, 1.43), (.238, 1.5), (.232, 1.59)]
    strap(m, face[:-2], .021, .009, back=False)
    strap(m, roof[1:], .021, .009)
    strap(m, roof[1:], .017, .007, turn=90)
    careful(m)
    for s in (-1, 1):
        for r in range(4):
            for c in range(3):
                a = s * (17 + c * 9 + r % 2 * 4.5)
                m.cyl(.0078, -.004, .0022, 10, 'dark', .0008, facing(.2235 + r * .002, 1.243 + r * .026, a))
    for y, r in ((1.424, .246), (1.366, .24)):
        rivets(m, r, y, range(20, 341, 40), .0085)
    plate(m, star(.045, .02, 4), .012, matrix=at(0, 1.516, -.244), bevel=.003)


def visor(m):
    """A rolled faceplate. Cut the sight and all eight vents in the same cylinder."""
    b, walls, sides = bmesh.new(), bmesh.new(), bmesh.new()
    columns = []
    vents = (12, 26, 40, 54)
    # Only the round ends need the close spacing.
    angles = sorted(set(range(-84, 85, 3)) | {
        sign * (c + d) for c in (*vents, 60) for d in range(-3, 4) for sign in (-1, 1)
    })
    for a in angles:
        # The round ends are part of the edge of each opening.
        d = min(abs(abs(a) - c) for c in vents)
        end = .012 * math.sqrt(max(0, 1 - (d / 3) ** 2))
        sight = .014 * math.sqrt(max(0, 1 - (max(0, abs(a) - 60) / 3) ** 2))
        profile = [(.229, 1.197), (.236, 1.202), (.248, 1.227), (.251, 1.24),
                   (.251, 1.263 - end), (.251, 1.319 + end), (.251, 1.348),
                   (.25, 1.383 - sight), (.25, 1.406 + sight),
                   (.247, 1.445), (.238, 1.477), (.233, 1.482)]
        columns.append([b.verts.new(polar(r, y, a)) for r, y in profile])
    for i, (p, q) in enumerate(zip(columns, columns[1:])):
        a = abs(angles[i] + angles[i + 1]) / 2
        for j in range(len(p) - 1):
            if (j == 7 and a < 63) or (j == 4 and any(abs(a - c) < 3 for c in vents)):
                continue
            b.faces.new((p[j], p[j + 1], q[j + 1], q[j]))
    # Turn each cut edge inwards, keeping the reflections on the faceplate undisturbed.
    inner = {}
    for edge in b.edges:
        if edge.is_boundary:
            loop = edge.link_loops[0]
            p, q = loop.vert, loop.link_loop_next.vert
            # The plate's own edges are bright, and what is cut into it is dark.
            cut = all(1.23 < v.co.y < 1.42 and v not in columns[0] and v not in columns[-1] for v in (p, q))
            w = walls if cut else sides
            for v in (p, q):
                if (v, w) not in inner:
                    x, y, z = v.co
                    inner[v, w] = w.verts.new(v.co), w.verts.new((x * .9, y, z * .9))
            w.faces.new((inner[q, w][0], inner[p, w][0], inner[p, w][1], inner[q, w][1]))
    m.add(b)
    m.add(walls, 'dark')
    m.add(sides)
    arc(m, [(.235, 1.234), (.235, 1.443)], -72, 72, .009, mat='dark', bevel=.002)

    for y in (1.361, 1.428):
        arc(m, [(.254, y - .006), (.254, y + .006)], -64, 64, .008, 30, 'gold', bevel=.002)
    arc(m, [(.233, 1.199), (.25, 1.234), (.257, 1.26), (.257, 1.434), (.236, 1.489)],
        -2.8, 2.8, .016, 4, 'gold', bevel=.003)
    arc(m, [(.235, 1.199), (.24, 1.207)], -84, 84, .011, 36, 'gold', bevel=.002)


@item('head/knight', 'head')
@ajar
def _(m, _b):
    band(m, [(.227, 1.188), (.227, 1.33)] + bowl(.227, 1.47, 1.47, .194, 2.25), .014)
    band(m, [(.232, 1.188), (.232, 1.201)], .014, mat='gold', bevel=.002)
    band(m, [(.231, 1.45), (.231, 1.466)], .01, mat='gold', bevel=.002)
    visor(m)
    careful(m)
    for s in (-1, 1):
        mount = facing(.245, 1.398, s * 82)
        m.cyl(.049, -.021, .009, 24, 'gold', .004, mount)
        m.cyl(.037, .005, .015, 20, 'main', .004, mount)
        m.cyl(.016, .013, .021, 8, 'gold', .002, mount)
        rivets(m, .226, 1.227, [s * a for a in (100, 121, 142, 163)], .009, 'gold')
    seal(m, at(0, 1.497, -.228) @ rot('X', 13), .039, 'trim', 'gold', 6)

    # A centered plume swept back from a brass funnel on a ridge.
    strap(m, bowl(.228, 1.49, 1.49, .176, 2.25), .012, .012, 'gold')
    m.lathe([(0, 1.655), (.05, 1.655), (.046, 1.664), (.02, 1.676), (.017, 1.686), (.03, 1.712), (.02, 1.712), (0, 1.7)],
            6, 'gold')
    for i in (-1, 0, 1):
        x, h = i * .043, abs(i) * .042
        sweep(m, [(0, 1.684, 0), (x * .72, 1.794 - h, .041), (x, 1.843 - h, .157),
                  (x * 1.22, 1.79 - h, .275), (x * .8, 1.668 - h, .334), (x * .5, 1.575 + h, .367)],
              [.018, .04, .046, .038, .025, .002], 10, 'trim', n=4, flat=.73, wide=(1, 0, 0))


@item('head/viking', 'head')
@ajar
def _(m, _b):
    crown = bowl(.216, 1.45, 1.48, .19, 2.2)
    band(m, crown, .014)
    m.zone = 'trim'
    band(m, [(.222, 1.434), (.228, 1.44), (.23, 1.485), (.222, 1.494)], .014)
    strap(m, crown[2:], .017, .009)
    strap(m, crown[2:], .017, .009, turn=90)
    # A low spike where the two straps cross.
    m.lathe([(0, 1.672), (.038, 1.67), (.034, 1.682), (.016, 1.692), (.008, 1.715), (0, 1.735)], 8)
    careful(m)
    with stiff(m, 0, 1.44, -.224):
        nose = [(-.034, 1.5), (-.022, 1.41), (-.027, 1.352), (0, 1.326), (.027, 1.352), (.022, 1.41), (.034, 1.5)]
        plate(m, nose[::-1], .016, matrix=at(0, 0, -.232), bevel=.005)
        seal(m, at(0, 1.488, -.238), .038, 'red', 'trim', 4)
    for s in (-1, 1):
        with stiff(m, s * .212, 1.55, 0):
            A = facing(.212, 1.55, s * 90, 8)
            m.cyl(.052, -.02, .03, 20, matrix=A)
            sweep(
                m,
                [(s * .22, 1.56, 0), (s * .33, 1.57, -.01), (s * .4, 1.66, -.03), (s * .385, 1.8, -.06)],
                [.044, .04, .026, .002], 14, 'white', n=6,
            )
            for y, r in ((.023, .052), (.04, .047), (.058, .044)):
                m.torus(r, .005, 16, 6, 'trim' if y != .04 else 'leather', A @ at(0, y, 0))
        for i in range(3):
            a = s * (21 + i * 16)
            B = Matrix.Translation(polar(.216, 1.52, a)) @ rot('Y', -a) @ rot('X', 8)
            plate(m, [(-.018, 0), (0, .028), (.018, 0), (0, .009)], .008, 'trim', B, .002)
    rivets(m, .231, 1.463, [a for a in range(24, 341, 24) if abs(a - 180) > 5], .008)
    # A back guard of overlapping plates, hung from the band, with room for hair.
    for i in range(3):
        y = 1.246 + i * .062
        arc(m, [(.24 + i * .001, y), (.222 + i * .003, y + .084)], 104, 256, .012, 22, 'main')
        arc(m, [(.243 + i * .001, y - .003), (.242 + i * .001, y + .012)], 104, 256, .012, 22, 'trim')


@item('head/samurai', 'head')
@lean
def _(m, _b):
    band(m, bowl(.215, 1.47, 1.49, .175, 2.2), .014)
    for i in range(12):
        a = i * 30 + 15
        sweep(
            m, [polar(.217, 1.49, a), polar(.2, 1.572, a), polar(.13, 1.645, a), polar(.03, 1.667, a)],
            [.006, .006, .004], 6,
        )
    # A pointed gold flower where the ribs meet.
    m.lathe([(0, 1.662), (.052, 1.658), (.046, 1.669), (.026, 1.674), (.018, 1.69), (.006, 1.71), (0, 1.722)], 12, 'gold')
    band(m, [(.219, 1.474), (.222, 1.48), (.219, 1.496)], .01, mat='gold')
    arc(m, [(.292, 1.456), (.262, 1.478), (.21, 1.498)], -64, 64, .012, 26)  # brim
    arc(m, [(.296, 1.452), (.291, 1.463)], -64, 64, .012, 26, 'gold', bevel=.002)
    for i in range(4):
        m.zone = 'main' if i % 2 == 0 else 'trim'
        arc(m, [(.262 + i * .024, 1.4 - i * .05), (.226 + i * .02, 1.462 - i * .05)], 66, 294, .012)
    with stiff(m, 0, 1.53, -.215):
        m.cyl(.034, -.02, .02, 8, 'gold', matrix=at(0, 1.53, -.222) @ rot('X', -78))
        for s in (-1, 1):
            sweep(
                m, [(s * .01, 1.532, -.238), (s * .1, 1.6, -.24), (s * .14, 1.73, -.225), (s * .112, 1.86, -.2)],
                [.017, .023, .019, .002], 8, 'gold', flat=.4, n=6,
            )


@item('head/spartan', 'head')
@lean
def _(m, _b):
    """Both eyes and the mouth are clear between the cheek plates."""
    rows = [
        (.222, 1.183, 17), (.224, 1.2, 18), (.227, 1.24, 20), (.228, 1.29, 22), (.228, 1.322, 24), (.228, 1.336, 31),
        (.228, 1.348, 38), (.228, 1.37, 42), (.228, 1.4, 43), (.228, 1.424, 40), (.228, 1.44, 32), (.228, 1.45, 18),
        (.228, 1.454, 0),
    ]
    crown = bowl(.228, 1.462, 1.462, .19, 2.25)
    shell(m, rows + [(r, y, 0) for r, y in crown])
    for edge in rim(rows):
        sweep(m, edge, [.0085, .0085], 8, 'trim', n=2)
    m.zone = 'main'
    strap(m, crown[6:], .016, .022, bevel=.006)
    m.zone = 'trim'
    # A fan of swept plumes set in the brass rail. Each is a blade, broad at the helmet and thin at its edge, so that from the front
    # the crest comes to a point.
    for i in range(16):
        t = -58 + i * 12
        A = at(0, 1.45, 0) @ rot('X', t)
        fin(m, [(-.023, .174), (.029, .177), (.038, .222), (-.022, .217)], lambda y: .045, 'gold', A, .005)
        r = .338 + .029 * math.cos(math.radians(t))
        fin(
            m, [(-.023, .205), (.025, .204), (.05, .27), (.081, r - .012), (.036, r), (-.006, r - .012), (-.016, .27)],
            lambda y, r=r: .004 + .038 * max(0, min(1, (r - y) / (r - .205))) ** 1.25, 'trim', A, .003,
        )
    careful(m)
    arc(m, [(.233, 1.46), (.231, 1.478)], 3, 357, .013, 48, 'gold')
    arc(m, [(.227, 1.187), (.23, 1.2)], 21, 339, .013, 44, 'trim')
    for s in (-1, 1):
        seal(m, at(0, 1.4, 0) @ rot('Y', -s * 86) @ at(0, 0, -.228), .046, 'trim', 'gold')
        for k in range(4):
            a = s * (38 + k * 15)
            m.cyl(.0105, -.004, .007, 10, 'gold', .003, facing(.228, 1.236, a))
            m.box(-.008, .008, -.006, .002, -.03, .03, 'dark', .005, matrix=facing(.229, 1.292, a))
    with stiff(m, 0, 1.44, -.226):
        nose = [(-.026, 1.48), (-.015, 1.41), (-.021, 1.335), (0, 1.312), (.021, 1.335), (.015, 1.41), (.026, 1.48)]
        plate(m, nose[::-1], .018, matrix=at(0, 0, -.234), bevel=.005)
        seal(m, at(0, 1.482, -.238), .034, 'trim', 'gold', 6)
