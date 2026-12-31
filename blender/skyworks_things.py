"""What the riggers have about them: crates, drums, tables, propellers, bolts of canvas, instruments, and the works of the shutter. Each
stands on its own origin with its front to +z: `STANDS` in skyworks_plan.py says where it is and what of it is solid."""
from skyworks_kit import *
from skyworks_craft import engine, hull, kite, wing
from skyworks_testbay import testbay


def crate(c, w=.7, h=1.0, d=.6, col=0, lid=True):
    A, B = ('oak2', 'oak4', 'spruce')[col % 3], ('beam', 'oak3', 'oak')[col % 3]
    c.box(-w, w, 0, h, -d, d, A, .015)
    if c.lod: return
    for T, u in ((at(0, 0, d), w), (at(0, 0, -d) @ rot('Y', 180), w), (at(w, 0, 0) @ rot('Y', 90), d), (at(-w, 0, 0) @ rot('Y', -90), d)):
        for a, b, p, q in ((-u, u, 0, .13), (-u, u, h - .13, h), (-u, -u + .13, .13, h - .13), (u - .13, u, .13, h - .13)): c.slab(T, a, b, p, q, 0, .04, B, .01)
        c.relief(T, [(-u + .13, .13), (-u + .26, .13), (u - .13, h - .26), (u - .13, h - .13), (u - .26, h - .13), (-u + .13, .26)], .035, B, .008)
        for s in (-1, 1):
            for y in (.065, h - .065): c.rivet(T, s * (u - .07), y, .04, .025, 'steel')
    for x in (-w * .5, 0, w * .5): c.box(x - .006, x + .006, h, h + .004, -d + .03, d - .03, 'beam2', 0)


def crates(c):
    """Goods from the quay under the first kite."""
    for x, y, z, t, w, h, d, k in ((-1.1, 0, -.6, 3, .85, 1.15, .75, 0), (.75, 0, -.7, -4, .75, .95, .7, 1), (-1.05, 1.15, -.65, 12, .62, .85, .55, 2), (2.1, 0, -.7, 6, .5, .7, .5, 2), (2.05, .7, -.75, -14, .42, .6, .42, 1)): place(c, crate, x, y, z, t, w=w, h=h, d=d, col=k)
    if c.lod: return
    c.turned(at(.7, .95, -.7) @ rot('Y', 20), [(0, 0), (.42, 0), (.46, .08), (.42, .16), (.46, .24), (.42, .32), (.3, .34), (.28, .1), (0, .1)], 18, 'canvas2')
    c.kestrel(at(-1.1, .56, .16) @ rot('Y', 3), .36, 0, 'signal2', 'signal2', 'signal2', .15)


def drum(c, col='signal'):
    r = .36
    c.turned(Matrix(), [(0, 0), (r, 0), (r, .32), (r + .025, .34), (r, .37), (r, .68), (r + .025, .7), (r, .73), (r, 1.06), (r - .03, 1.08), (r - .05, 1.03), (0, 1.03)], 18, col)
    if not c.lod: c.turned(at(.18, 1.03, 0), [(.06, 0), (.06, .04), (0, .05)], 8, 'brass')


def drums(c):
    for x, z, col in ((-.75, -.5, 'signal'), (.08, -.55, 'blue2'), (.92, -.45, 'signal'), (-.3, .3, 'aqua')): place(c, drum, x, 0, z, 40 * x, col=col)
    if not c.lod: c.turned(at(.62, 0, .45), [(0, 0), (.2, 0), (.24, .3), (.21, .3), (.17, .04), (0, .04)], 12, 'steel'); c.m.torus(.22, .012, 14, 4, c.use('steel'), at(.62, .33, .45) @ rot('X', 60))


def table(c):
    """The drawing table, tilted, with a plan on it, a rule, a pair of compasses, and a small wind-tunnel bird of brass."""
    w = 1.55
    for x in (-w + .2, w - .2): c.box(x - .07, x + .07, 0, .95, -.45, -.31, 'beam', .02); c.box(x - .07, x + .07, 0, .8, .55, .69, 'beam', .02); c.box(x - .05, x + .05, .2, .3, -.4, .6, 'oak3', .01)
    P = at(0, .98, .1) @ rot('X', 12)
    c.box(-w, w, -.05, .04, -.75, .75, 'oak2', .02, P); c.box(-w, w, .04, .08, .7, .75, 'brass', .005, P)
    F = P @ at(0, .045, 0) @ rot('X', -90)
    c.slab(F, -1.2, .75, -.6, .6, 0, .01, 'blueprint', 0)
    if c.lod: return
    for s in (-1, 1): c.ribbon(F @ at(-.25, .05, .012), [(s * .05, .1), (s * .45, .28), (s * .8, .05), (s * .4, -.02), (s * .05, -.08)], .02, .003, 'chalk')
    c.ribbon(F @ at(-.25, .05, .012), [(0, .42), (.06, .2), (.03, -.36), (-.03, -.36), (-.06, .2), (0, .42)], .018, .003, 'chalk')
    c.slab(F @ rot('Z', 8), -.9, .5, -.46, -.36, .012, .03, 'spruce', .005); c.slab(F @ at(1.12, .2, 0) @ rot('Z', -6), -.26, .26, -.32, .32, 0, .012, 'cream', 0)
    for s in (-1, 1): c.bar([F @ Vector((.45, .36, .06)), F @ Vector((.45 + s * .09, .08, .02))], .018, .018, 'brass', (0, 1, 0), 0)
    c.turned(at(1.25, 1.12, -.4), [(.1, 0), (.12, .02), (.03, .05), (.02, .3), (0, .3)], 10, 'brass'); c.kestrel(at(1.25, 1.5, -.4) @ rot('X', -70), .3, 0, thick=.4)
    c.bar([(-w + .1, 1.0, -.6), (-w + .1, 1.75, -.55), (-w + .55, 1.95, -.2)], .035, .035, 'brass', (0, 0, 1)); c.bowl(at(-w + .55, 1.95, -.2), .2, 'signal')
    for x, h, t in ((-.4, .9, 6), (-.25, 1.1, -5), (-.1, .8, 9)): c.rod(at(x, .02, -.62) @ Vector((0, 0, 0)), at(x + t * .01, h, -.62) @ Vector((0, 0, 0)), .04, 'cream', 8)
    # A stool.
    c.turned(at(.1, .62, 1.0), [(0, -.02), (.2, -.02), (.22, .02), (.2, .06), (0, .07)], 14, 'signal2'); [c.bar([(.1 + .12 * u, .6, 1.0 + .12 * v), (.1 + .22 * u, 0, 1.0 + .22 * v)], .04, .04, 'beam', (0, 0, 1), 0) for u, v in ((1, 1), (-1, 1), (1, -1), (-1, -1))]


def dope(c):
    c.turned(Matrix(), [(0, .5), (.3, .5), (.3, .56), (0, .56)], 14, 'oak3', False)
    for k in range(3): a = k * 2.1; c.bar([(.2 * math.cos(a), .5, .2 * math.sin(a)), (.3 * math.cos(a), 0, .3 * math.sin(a))], .05, .05, 'beam', (0, 1, .1), 0)
    for x, z, col in ((-.1, .05, 'signal'), (.13, -.06, 'cream')): c.turned(at(x, .56, z), [(0, 0), (.09, 0), (.09, .2), (.075, .2), (.075, .16), (0, .16)], 12, 'steel'); c.turned(at(x, .725, z), [(.073, 0), (0, .002)], 10, col)
    if not c.lod: c.bar([(.13, .7, -.06), (.2, 1.0, -.1)], .03, .02, 'oak4', (0, 0, 1), 0)


def instruments(c):
    """Rigger Wren's own bench: a wall of brass that tells what the wind does. Dials, tubes, a barograph under glass, a telescope."""
    w = 3.1
    c.box(-w, w, 0, .95, -1.05, .35, 'oak3', .03); c.box(-w - .06, w + .06, .95, 1.04, -1.1, .45, 'beam', .025); c.box(-w - .02, w + .02, .05, .15, .35, .4, 'brass', .01)
    if not c.lod:
        for i in range(6):
            for j in range(3): x = -w + .52 + i * 1.03; y = .3 + j * .23; c.slab(at(x, y, .35), -.46, .46, -.1, .1, 0, .03, 'oak2', .012); c.ball(at(x, y, .4), .025, 'brass', 6)
    B = at(0, 0, -.78)
    c.box(-w + .1, w - .1, 1.04, 3.0, -.2, 0, 'night', .03, B)
    for a, b, p, q in ((-w + .05, w - .05, 2.96, 3.1), (-w + .05, w - .05, 1.04, 1.12)): c.slab(B, a, b, p, q, -.2, .08, 'brass', .02)
    for k, (x, y, r) in enumerate(((0, 2.1, .62), (-1.25, 2.3, .4), (1.25, 2.3, .4), (-2.15, 2.4, .33), (2.15, 2.4, .33), (-.95, 1.5, .24), (.95, 1.5, .24), (-1.75, 1.55, .27), (1.75, 1.55, .27), (-2.5, 1.6, .24), (2.5, 1.6, .24))): c.gauge(B @ at(x, y, .01), r, 70 - k * 41)
    c.turned(B @ at(0, 3.1, -.05), [(.5, 0), (.44, .1), (0, .12)], 16, 'brass'); c.kestrel(B @ at(0, 3.75, .0), .85, 0, thick=1.2)
    if c.lod: return
    c.box(-.3, .3, 3.1, 3.4, -.95, -.8, 'brass', .02)
    c.turned(at(-2.2, 1.04, -.1), [(.24, 0), (.24, .05), (.2, .08), (.05, .12), (.03, .5), (0, .5)], 14, 'brass')
    for r, t in ((.26, 0), (.23, 60), (.2, 120)): c.m.torus(r, .014, 24, 5, c.use('brass'), at(-2.2, 1.75, -.1) @ rot('Y', t) @ rot('X', 90))
    c.ball(at(-2.2, 1.75, -.1), .09, 'aqua', 12)
    c.box(-1.4, -.5, 1.04, 1.1, -.35, .15, 'oak4', .01); c.turned(at(-1.2, 1.28, -.1) @ rot('Z', 90), [(0, -.02), (.14, -.02), (.14, .3), (0, .3)][::1], 16, 'cream'); c.bar([(-.6, 1.12, -.1), (-.75, 1.35, .02), (-1.2, 1.36, .05)], .02, .02, 'signal', (0, 1, 0), 0)
    for k in range(5): c.turned(at(-.02 + k * .16, 1.04, -.15), [(.05, 0), (.05, .03), (.028, .05), (.028, .55 + .1 * (k % 3)), (0, .58 + .1 * (k % 3))], 8, ('aqua', 'signal', 'sunny', 'cream', 'aqua')[k])
    S = at(1.55, 1.04, -.05)
    for k in range(3): a = k * 2.094; c.bar([S @ Vector((0, .42, 0)), S @ Vector((.26 * math.cos(a), 0, .26 * math.sin(a)))], .035, .035, 'beam', (0, 1, .1), 0)
    c.turned(S @ at(0, .48, 0) @ rot('Y', 65) @ rot('X', 78), [(0, -.5), (.045, -.5), (.05, -.1), (.065, -.08), (.065, .2), (.085, .22), (.085, .55), (.1, .56), (.1, .62), (.07, .62), (0, .56)], 14, 'brass')
    c.box(2.2, 2.7, 1.04, 1.1, -.25, .15, 'signal2', .01); c.box(2.23, 2.68, 1.1, 1.16, -.22, .13, 'cream', .005); c.box(2.15, 2.62, 1.16, 1.24, -.24, .1, 'blue', .01, at(.05, 0, 0))
    c.bar([(-3.0, 1.04, -.2), (-3.0, 1.9, -.25), (-2.7, 2.15, .0)], .035, .035, 'brass', (0, 0, 1)); c.bowl(at(-2.7, 2.15, .0), .2, 'blue')
    c.bar([(3.0, 1.04, -.2), (3.0, 1.9, -.25), (2.7, 2.15, .0)], .035, .035, 'brass', (0, 0, 1)); c.bowl(at(2.7, 2.15, .0), .2, 'blue')


def globe(c):
    """The winds of the world on a globe in a ring of brass."""
    for k in range(3): a = k * 2.094 + .4; c.bar([(.12 * math.cos(a), .5, .12 * math.sin(a)), (.42 * math.cos(a), .06, .42 * math.sin(a)), (.5 * math.cos(a), 0, .5 * math.sin(a))], .07, .07, 'beam', (0, 1, .1))
    c.turned(Matrix(), [(.1, .3), (.13, .4), (.08, .55), (.05, .62), (0, .62)], 12, 'brass')
    M = at(0, 1.12, 0) @ rot('Z', 23)
    c.ball(M, .46, 'aqua', 24); c.m.torus(.53, .025, 32, 6, c.use('brass'), at(0, 1.12, 0)); c.m.torus(.5, .022, 32, 6, c.use('brass'), M @ rot('X', 90)); c.rod(M @ Vector((0, -.56, 0)), M @ Vector((0, .58, 0)), .02, 'brass', 6)
    if c.lod: return
    for lat, lon, s in ((20, 30, .2), (35, 60, .16), (-15, 80, .18), (5, 150, .22), (40, 200, .2), (-30, 230, .15), (15, 290, .17), (-10, 335, .12), (60, 120, .14)):
        a, b = math.radians(lat), math.radians(lon); d = Vector((math.cos(a) * math.cos(b), math.sin(a), math.cos(a) * math.sin(b)))
        T = M @ Matrix.Translation(d * .458) @ Vector((0, 0, 1)).rotation_difference(d).to_matrix().to_4x4(); c.relief(T, [(s * (.8 + .35 * math.sin(k * 2.3 + lat)) * math.cos(k * math.tau / 9), s * .7 * (.8 + .3 * math.cos(k * 1.9)) * math.sin(k * math.tau / 9)) for k in range(9)], .008, 'spruce', 0, -.03)


def machine(c, s=1):
    """The works that lift the shutter, one on each side: a drum for the chain, two wheels, and weights in a frame up the wall."""
    c.box(-1.9, 1.9, 0, .3, -2.6, 2.6, 'slate2', .05); c.box(-1.75, 1.75, .3, .42, -2.45, 2.45, 'blue3', .03)
    for z in (-1.7, 1.5):
        for x in (-1.15, 1.15): c.bar([(x * 1.2, .42, z), (x * .35, 2.2, z)], .3, .2, 'blue', (0, 0, 1))
        c.box(-.5, .5, 1.95, 2.45, z - .16, z + .16, 'blue2', .04); 
    c.rod((0, 2.2, -2.2), (0, 2.2, 2.3), .11, 'steel', 12)
    c.turned(at(0, 2.2, 0) @ rot('X', 90), [(0, -1.1), (.95, -1.1), (.95, -.98), (.7, -.95), (.7, .95), (.95, .98), (.95, 1.1), (0, 1.1)], 22, 'blue2')
    if not c.lod:
        for k in range(11): c.m.torus(.74, .055, 22, 5, c.use('steel'), at(0, 2.2, -.8 + k * .16) @ rot('X', 90))
    c.gear(at(0, 2.2, 1.95), 1.65, 36, .22, 'signal', 'brass', 8); c.gear(at(-s * 1.05, .98 + .25, 2.0), .52, 12, .24, 'blue2', 'brass', 5)
    c.gear(at(0, 2.2, -2.05), .8, 20, .16, 'blue2', 'steel', 6)
    if c.lod: return
    c.rivets(at(0, 0, 2.45), -1.6, .36, 1.6, .36, .4, 0, .05, 'brass')
    T = at(-s * 1.55, .42, 1.1)
    c.bar([T @ Vector((0, 0, 0)), T @ Vector((-s * .1, 1.5, 0))], .06, .1, 'steel', (0, 0, 1)); c.ball(T @ at(-s * .1, 1.56, 0), .09, 'signal', 10)


def weights(c, s=1):
    """What balances the shutter: blocks of iron that run in a frame up the wall, and the chain that comes to them from the works."""
    c.box(-.85, .85, 0, .3, -1.0, 1.0, 'slate2', .05); c.box(-.75, .75, .3, .42, -.9, .9, 'blue3', .03)
    for z in (-.72, .72): c.ibeam((0, .42, z), (0, 8.0, z), .22, .3, 'blue', (1, 0, 0), .05)
    c.box(-.2, .2, 8.0, 8.3, -.9, .9, 'blue2', .03)
    for k in range(7): c.box(-.42, .42, 2.2 + k * .37, 2.53 + k * .37, -.56, .56, ('signal', 'cream')[k % 2], .04)
    if c.lod: return
    c.chain((0, 4.85, 0), (0, 8.6, 0), .3, 'steel'); c.gear(at(0, 8.75, 0), .42, 12, .14, 'blue2', 'brass', 5)
    c.rivets(at(0, 0, .9), -.6, .36, .6, .36, .3, 0, .05, 'brass')


def works(c):
    """The two winches of the shutter, on balconies of iron over it, with their chains to the weights and down into the wall."""
    x, y, z = WINCH
    for s in (-1, 1):
        c.box(*sorted((s * 6.3, s * 10.9)), y - .2, y, SHUT + .02, SHUT + 3.5, 'blue3', .03); c.box(*sorted((s * 6.25, s * 10.95)), y - .34, y - .06, SHUT + 3.42, SHUT + 3.58, 'blue2', .03); c.box(*sorted((s * 6.25, s * 10.95)), y - .06, y + .01, SHUT + 3.44, SHUT + 3.62, 'brass', .01)
        for u in (6.6, 8.6, 10.6): c.bar([(s * u, y - .2, SHUT + 3.2), (s * u, y - 1.15, SHUT + .5)], .16, .2, 'blue', (1, 0, 0))
        for h in (.55, 1.05): c.bar([(s * 6.35, y + h, SHUT + 3.5), (s * 10.85, y + h, SHUT + 3.5)], .06, .06, 'brass', (0, 1, 0), 0)
        for k in range(6): c.bar([(s * (6.35 + .9 * k), y, SHUT + 3.5), (s * (6.35 + .9 * k), y + 1.08, SHUT + 3.5)], .07, .07, 'blue2', (0, 0, 1), 0)
        place(c, machine, frame=at(s * x, y, z) @ Matrix.Diagonal((.8, .8, .62, 1)), s=s)
        if c.lod: continue
        c.chain((s * (x + .5), y + 1.75, z), (s * 11.7, FLOOR + 9.1, z), .3, 'steel'); c.chain((s * (x - .75), y + 1.7, z - .9), (s * (x - .75), y, z - .9), .3, 'steel')


def kites(c):
    """A rack of kites and the reels for their lines."""
    c.bar([(-2.4, 0, -.4), (-2.4, 2.1, -.5)], .09, .09, 'beam'); c.bar([(2.4, 0, -.4), (2.4, 2.1, -.5)], .09, .09, 'beam')
    for y in (.45, 1.3, 2.05): c.bar([(-2.5, y, -.42), (2.5, y, -.42)], .07, .09, 'oak2', (0, 1, 0))
    for k, (x, cols, a) in enumerate(((-1.75, ('sailred', 'sail'), (1.0, 1.45)), (-.6, ('sailblue', 'sailsun'), (1.1, 1.6)), (.65, ('sailsun', 'sail'), (1.0, 1.5)), (1.8, ('sailnight', 'sailred'), (1.05, 1.55)))): place(c, kite, frame=at(x, .95 + .1 * (k % 2), -.18) @ rot('X', -12) @ rot('Z', (-8, 6, -4, 9)[k]), a=a, cols=cols, tail=0)
    if c.lod: return
    c.box(-1.6, 1.6, .3, .38, .1, .7, 'oak3', .015); [c.box(x - .05, x + .05, 0, .3, .15, .65, 'beam', .01) for x in (-1.4, 1.4)]
    for k in range(5): c.turned(at(-1.2 + k * .6, .55, .4) @ rot('X', 90), [(0, -.16), (.17, -.16), (.17, -.12), (.1, -.1), (.13, 0), (.1, .1), (.17, .12), (.17, .16), (0, .16)], 14, ('signal', 'cream', 'aqua', 'sunny', 'signal')[k])


def sandbags(c):
    for k, (x, y, z, t) in enumerate(((-.5, 0, -.25, 4), (.35, 0, -.25, -8), (-.1, 0, .32, 86), (-.05, .24, -.1, 12), (.55, 0, .35, 30))): c.turned(at(x, y + .13, z) @ rot('Y', t) @ rot('Z', 90) @ Matrix.Diagonal((.55, 1, 1, 1)), [(0, -.42), (.18, -.38), (.24, -.15), (.24, .15), (.18, .38), (0, .42)], 10, ('canvas2', 'canvas')[k % 2])


def props(c):
    """Propellers: a row that hangs on the wall's rack, and one laid on the block where it is carved."""
    c.box(-2.7, 2.7, 0, .12, -1.2, -.5, 'oak3', .02)
    for x in (-2.55, 2.55): c.bar([(x, 0, -.85), (x, 3.15, -1.0)], .12, .12, 'beam')
    for y in (.75, 2.35): c.bar([(-2.7, y, -.9), (2.7, y, -.9)], .1, .12, 'oak2', (0, 1, 0))
    for k, (x, n, r, tip) in enumerate(((-1.95, 2, 1.12, 'signal'), (-.95, 2, 1.25, 'aqua'), (.35, 4, .95, 'sunny'), (1.75, 3, .92, 'signal'))): c.prop(at(x, 1.5, -.72) @ rot('Z', (4, -5, 20, 0)[k]), r, n, ('oak4', 'spruce', 'oak', 'spruce2')[k], tip)
    for x in (-1.0, 1.0): c.box(x - .2, x + .2, 0, .72, .35, .8, 'beam', .03)
    c.box(-1.5, 1.5, .72, .84, .25, .9, 'oak2', .02); c.prop(at(0, .98, .58) @ rot('X', -90) @ rot('Z', 90), 1.4, 2, 'spruce', 'spruce2')
    if c.lod: return
    for x, t in ((-.9, 20), (.8, -35)): c.box(-.13, .13, .84, .92, -.04, .04, 'oak4', .01, at(x, 0, .8) @ rot('Y', t)); c.box(-.03, .03, .86, .9, .04, .16, 'steel', .004, at(x, 0, .8) @ rot('Y', t))
    for k in range(24): c.box(-.04, .04, 0, .012, -.02, .02, 'spruce', 0, at(c.rnd.uniform(-1.5, 1.5), .001, c.rnd.uniform(.2, 1.1)) @ rot('Y', c.rnd.random() * 180))


def bench(c):
    """A workbench with a board of tools behind it."""
    w = 2.75
    c.box(-w, w, .84, .97, -.85, .55, 'oak2', .025); c.box(-w - .02, w + .02, .86, .95, .55, .6, 'brass', .01)
    for x in (-w + .15, 0, w - .15): c.box(x - .1, x + .1, 0, .84, -.7, .45, 'beam', .03)
    c.box(-w + .1, w - .1, .25, .31, -.7, .45, 'oak3', .015)
    c.box(-w + .1, w - .1, 1.1, 2.5, -1.0, -.92, 'blue3', .02); c.box(-w, w, 2.5, 2.58, -1.0, -.7, 'oak3', .015)
    if c.lod: return
    B = at(0, 0, -.92)
    for k in range(13):
        x = -2.4 + k * .4; h = .32 + .12 * (k % 3)
        c.slab(B, x - .025, x + .025, 2.3 - h, 2.3, 0, .05, 'oak4' if k % 2 else 'signal', .008)
        if k % 3 == 0: c.slab(B, x - .13, x + .13, 2.3 - h - .1, 2.3 - h, 0, .07, 'steel', .01)
        elif k % 3 == 1: c.relief(B @ at(x, 2.3 - h - .06, 0), disc(.09, 12), .04, 'steel', .008)
        else: c.relief(B, [(x - .05, 2.3 - h), (x + .05, 2.3 - h), (x + .02, 1.55), (x - .02, 1.55)], .03, 'steel', .005)
    for k in range(9): c.turned(at(-2.3 + k * .56, 2.58, -.85), [(0, 0), (.09, 0), (.09, .16), (.05, .2), (.05, .24), (0, .25)], 10, ('aqua', 'brass', 'signal', 'cream', 'copper')[k % 5])
    c.box(-2.3, -1.9, .97, 1.2, .1, .5, 'blue', .03); c.box(-2.3, -1.9, .97, 1.2, .56, .68, 'blue', .03); c.rod((-2.1, 1.05, .3), (-2.1, 1.05, .92), .03, 'steel', 8); c.rod((-2.3, 1.05, .9), (-1.9, 1.05, .9), .018, 'brass', 6)
    c.turned(at(-.4, .97, .05), [(.22, 0), (.22, .05), (.05, .08), (.05, .3), (.3, .34), (.3, .4), (0, .4)], 16, 'steel'); c.gear(at(.55, 1.0, .05) @ rot('X', 90), .26, 14, .06, 'brass', 'brass', 5); c.gear(at(1.0, 1.0, -.2) @ rot('X', 90), .17, 10, .06, 'copper', 'brass', 4)
    c.box(1.5, 2.3, .97, 1.25, -.35, .15, 'signal2', .02); c.bar([(1.65, 1.25, -.1), (1.65, 1.38, -.1), (2.15, 1.38, -.1), (2.15, 1.25, -.1)], .03, .03, 'steel', (0, 0, 1), 0)
    for x, h, col in ((-1.6, .42, 'signal'), (-.6, .34, 'aqua'), (.7, .45, 'cream'), (1.7, .36, 'blue2')): c.box(x - .32, x + .32, .31, .31 + h, -.45, .25, col, .02)
    for x in (-1.3, 1.3): c.bar([(x, 2.5, -.75), (x, 2.75, -.4), (x, 2.65, -.1)], .035, .045, 'brass', (1, 0, 0)); c.bowl(at(x, 2.65, -.1), .25, 'signal')


def bolts(c):
    """Bolts of canvas on their rack, and one that is drawn out over the cutting table."""
    for x in (-2.6, 2.6):
        for z in (-1.1, -.2): c.bar([(x, 0, z), (x, 2.7, z)], .11, .11, 'beam')
    for j, y in enumerate((.35, 1.05, 1.75, 2.45)):
        for x in (-2.6, 2.6): c.bar([(x, y - .2, -1.15), (x, y - .2, -.15)], .09, .09, 'beam', (1, 0, 0))
        for k in range(2 if j < 3 else 1): c.turned(at(0, y, -.9 + k * .48 + .1 * (j == 3)) @ rot('Z', 90), [(0, -2.5), (.06, -2.5), (.06, -2.25), (.21, -2.25), (.21, 2.25), (.06, 2.25), (.06, 2.5), (0, 2.5)], 14, ('canvas', 'signal', 'cream', 'aqua', 'canvas2', 'sunny', 'canvas')[j * 2 + k])
    c.box(-2.0, 2.0, .8, .88, .15, 1.0, 'oak2', .02); [c.box(x - .06, x + .06, 0, .8, .25, .9, 'beam', .02) for x in (-1.8, 1.8)]
    c.cloth(lambda u, v: (-1.7 + 3.4 * v, .9 + .012 * math.sin(v * 14) if u < .7 else .9 - (u - .7) * 2.0, .2 + 1.2 * min(u, .7) + .03 * math.sin(v * 11) * u), 8, 10, 'sailred')
    if not c.lod: [c.bar([(.4, .93, .55), (.4 + s * .05, .93, .55), (.4 + s * .2, .93, .8)], .03, .015, 'steel', (0, 1, 0), 0) for s in (-1, 1)]


def things(c):
    makers = globals()
    for what, x, z, turn, k, _ in STANDS: place(c, makers[what], x, FLOOR, z, turn, **k)
    works(c); testbay(c)
