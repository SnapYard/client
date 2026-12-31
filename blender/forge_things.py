"""What people work with in the hall: the keeper's desk and patterns, the bench under the tools, the anvil, bins, molds, and
finished castings that wait to go out. Each stands on its own origin, and `STANDS` in forge_plan.py says where it is and what of it is solid."""
from forge_kit import *
from forge_plan import *
from forge_floor import FLAT
from forge_furnace import skip

METALS = 'steel', 'bronze2', 'iron2', 'gun'  # what lies about: never the colors of the casting floor


def desk(c):
    """A drawing desk, tilted, with the plans of a ship on it, a stool, a lamp and rolled drawings in a tub. Whoever works at it stands at +z."""
    for s in (-1, 1):
        c.bar([(s * .78, .02, -.36), (s * .78, .95, .1)], .09, .09, 'iron2', (1, 0, 0), .2); c.bar([(s * .78, .02, .42), (s * .78, 1.12, .1)], .09, .09, 'iron2', (1, 0, 0), .2)
        c.bar([(s * .78, .05, -.45), (s * .78, .05, .5)], .12, .1, 'iron2', (1, 0, 0), .2); c.gear(at(s * .84, .98, .08) @ rot('Y', 90), .2, 10, .06, 'brass', 'brass', 4)
    c.bar([(-.78, .34, .08), (.78, .34, .08)], .08, .08, 'brass', (0, 0, 1), .3)
    T = at(0, 1.1, .05) @ rot('X', -58)  # its board: x across, y up the slope, z out of it
    c.box(-1.05, 1.05, -.62, .66, -.06, 0, 'wood2', .02, T); c.box(-1.05, 1.05, -.68, -.6, -.04, .06, 'brass', .015, T)
    # Ornament, not plastic: so small a sheet is lit better at its corners than by a few dots of a picture.
    for G, u0, u1, v0, v1, z in ((T, -.92, .5, -.5, .56, .012), (T @ rot('Z', -9), .35, .95, -.3, .52, .02)):
        for i in range(4):
            for j in range(3): c.sheet(G, [(u0 + (u1 - u0) * (i + e) / 4, v0 + (v1 - v0) * (j + f) / 3) for e, f in ((0, 0), (1, 0), (1, 1), (0, 1))], z, 'paper')
    line = lambda pts, w=.02, col='ink', G=T: c.ribbon(G, pts, w, .024, col, .016)
    # A ship from the side, and from above.
    line([(-.82, .22), (-.7, .1), (.2, .1), (.38, .24), (-.82, .22)]); line([(-.55, .24), (-.55, .42), (-.1, .42), (.02, .25)]); line([(-.38, .42), (-.38, .52), (-.28, .52), (-.28, .42)]); line([(-.86, .05), (.44, .05)], .008, 'red')
    line([(-.8, -.22)] + [(x / 10, -.22 + .15 * math.sqrt(max(0, 1 - ((x + 2) / 6) ** 2))) for x in range(-7, 4)] + [(.4, -.22)]); line([(.4, -.22)] + [(x / 10, -.22 - .15 * math.sqrt(max(0, 1 - ((x + 2) / 6) ** 2))) for x in range(3, -8, -1)] + [(-.8, -.22)]); line([(-.86, -.22), (.46, -.22)], .008, 'red')
    c.ring(T @ rot('Z', -9) @ at(.65, .2, .024), .2, .02, .01, 'ink', 18); c.ring(T @ rot('Z', -9) @ at(.65, .2, .024), .09, .015, .01, 'red', 12)
    c.bar([(-.9, -.56, .03), (.6, -.56, .03)], .05, .02, 'brass', (0, 1, 0), 0, T); c.bar([(.1, .1, .03), (.42, -.42, .03)], .05, .02, 'wood', (.8, .5, 0), 0, T)  # a rule and a set square
    # The lamp on an arm.
    c.pipe([(-1.0, .98, .55), (-1.0, 2.05, .55), (-.35, 2.05, .2)], .03, 'brass', 7, .2, None)
    L = at(-.35, 1.9, .2); c.turned(L, [(.24, -.12), (.2, 0), (.07, .13), (0, .15)], 14, 'verdi'); c.turned(L, [(0, -.1), (.22, -.12)], 14, 'coping'); c.turned(L, [(0, -.09), (.07, -.05), (.07, .01), (0, .03)], 8, 'glow')
    S = at(.1, 0, .98); c.turned(S, [(.2, .64), (.23, .66), (.23, .72), (0, .74)], 14, 'leather'); c.rod((.1, .06, .98), (.1, .64, .98), .035, 'steel')
    for k in range(4): a = k * math.pi / 2 + .5; c.bar([(.1, .2, .98), (.1 + .27 * math.cos(a), .02, .98 + .27 * math.sin(a))], .05, .05, 'iron2', (0, 0, 1), .2)
    B = at(1.35, 0, .2); c.turned(B, [(.2, 0), (.24, .5), (.27, .52), (.27, .57), (.22, .57), (.2, .1), (0, .1)], 14, 'wood'); c.turned(B, [(.215, .12), (.245, .13), (.25, .2), (.22, .21)], 14, 'brass', False); c.turned(B, [(.23, .4), (.26, .41), (.265, .47), (.23, .48)], 14, 'brass', False)
    for k, (u, v, h) in enumerate(((-.08, .04, 1.05), (.07, .08, .95), (.03, -.09, 1.12), (-.1, -.08, .88))): c.rod((1.35 + u * .6, .1, .2 + v * .6), (1.35 + u * 1.7, h, .2 + v * 1.7), .045, 'paper' if k != 2 else 'ink', 9)


def patterns(c):
    """A rack of wooden pattern pieces: wheels, a ship's hull in halves, and rectangles like the ones that the floor asks for."""
    w, d = 1.05, .34
    for x in (-w, w):
        for z in (-d, d): c.bar([(x, 0, z), (x, 1.65, z)], .08, .08, 'iron2', (1, 0, 0), .2)
    for y in (.3, .95, 1.6): c.box(-w - .05, w + .05, y - .05, y, -d - .05, d + .05, 'wood2', .015); c.box(-w - .06, w + .06, y - .045, y - .005, -d - .07, -d - .05, 'brass', 0)
    c.bar([(-w, .3, d), (w, 1.6, d)], .05, .03, 'iron2', (0, 0, 1), 0)
    for x, r, n in ((-.75, .27, 14), (-.1, .22, 12)): c.gear(at(x, .3 + r, 0) @ rot('Y', 0), r, n, .12, 'wood', 'wood2', 5, 'wood2')
    c.turned(at(.62, .3, 0), [(.3, 0), (.3, .1), (.14, .16), (.14, .38), (.26, .44), (.26, .5), (0, .5)], 16, 'wood')
    for x, wide, high in ((-.82, .3, .45), (-.36, .42, .28), (.12, .28, .42), (.66, .5, .28)):  # cut like what the crucibles pour, and left bare
        c.box(x - wide / 2, x + wide / 2, .95, .95 + high, -.09, .09, 'wood', .02); c.slab(at(0, 0, -.09) @ rot('Y', 180), -x - wide / 2 + .05, -x + wide / 2 - .05, 1.0, .95 + high - .05, 0, .015, 'wood2', .008)
        for i in range(1, round(wide / .14)): c.box(x - wide / 2 + i * .14 - .006, x - wide / 2 + i * .14 + .006, .99, .95 + high - .04, -.115, -.09, 'soot', 0)
    c.skin([[(-.95 + 1.5 * t, 1.6 + .26 + .1 * t * t, -.02 + s) for s in (-.17 * math.sin(math.pi * min(1, .12 + t * .9)), .17 * math.sin(math.pi * min(1, .12 + t * .9)))] + [(-.95 + 1.5 * t, 1.62, s) for s in (.05, -.05)] for t in (k / 7 for k in range(8))], 'wood', True)
    c.gear(at(.85, 1.6 + .24, 0), .24, 10, .1, 'wood', 'wood2', 4, 'wood2')


def stack(c, k=0):
    """Finished castings on a pallet, bound to go out: cogs, wheels for the carts, cogs on edge, or the bronze rings of portholes. They are
    in the metal's own colors, for the four of the casting floor are on nothing but its crucibles and what those pour."""
    for x in (-.36, .36): c.box(x - .06, x + .06, 0, .1, -.55, .55, 'wood', .015)
    c.box(-.5, .5, .1, .15, -.56, .56, 'wood2', .015)
    flat = lambda x, y, z, turn=0: at(x, y, z) @ rot('X', 90) @ rot('Z', turn)
    if k == 0:
        for i, r in enumerate((.48, .46, .4, .32)): c.gear(flat(0, .24 + i * .18, 0, i * 9), r, 22 - i * 3, .16, ('iron2', 'steel')[i % 2], 'steel', 5)
    elif k == 1:
        for x in (-.25, .25):
            for z in (-.27, .27):
                for i in range(3 if x < 0 or z < 0 else 2): c.turned(at(x, .15 + i * .2, z), [(0, 0), (.24, 0), (.24, .05), (.2, .07), (.2, .17), (.13, .17), (.11, .11), (.07, .11), (.07, .19), (0, .19)], 16, ('steel', 'gun')[i % 2])
    elif k == 2:
        for z in (-.5, .5):
            for x in (-.42, .42): c.bar([(x, .15, z), (x, .72, z)], .06, .06, 'wood', (1, 0, 0), .2)
        for x in (-.42, .42): c.bar([(x, .5, -.53), (x, .5, .53)], .05, .05, 'wood', (1, 0, 0), .2)
        for i in range(4): c.gear(at(0, .58, -.36 + i * .24) @ rot('Z', i * 7), .4, 18, .12, ('bronze2', 'iron2')[i % 2], 'steel', 6)
    else:
        for i in range(5): c.ring(flat(0, .22 + i * .135, 0), .46 - .012 * (i % 2), .13, .115, ('bronze2', 'brass')[i % 2], 24)
        c.hub(flat(0, .3, 0) @ rot('X', 180), .26, .3, 'steel')
    if k in (0, 3):
        y = (.88, .84)[k > 0]
        for x in (-.12, .12): c.bar([(x, .12, -.57), (x, y, -.3), (x, y, .3), (x, .12, .57)], .05, .016, 'soot', (1, 0, 0), 0)


def molds(c):
    """Ingot molds in two rows on a bed of sand. In three of them the metal still glows."""
    c.box(-1.3, 1.3, 0, .2, -.62, .62, 'iron', .03); c.box(-1.24, 1.24, .19, .225, -.56, .56, 'sand', .01)
    for i in range(5):
        for s in (-1, 1):
            T = at(-1.0 + i * .5, .22, s * .28)
            c.skin([[(-.2, 0, -.22), (.2, 0, -.22), (.2, 0, .22), (-.2, 0, .22)], [(-.17, .2, -.2), (.17, .2, -.2), (.17, .2, .2), (-.17, .2, .2)], [(-.12, .2, -.15), (.12, .2, -.15), (.12, .2, .15), (-.12, .2, .15)], [(-.1, .12, -.13), (.1, .12, -.13), (.1, .12, .13), (-.1, .12, .13)]], 'gun', False, T)
            hot = (i + (s > 0)) % 4 == 1
            c.flat([T @ Vector((x, .165, z)) for x, z in ((-.12, -.15), (.12, -.15), (.12, .15), (-.12, .15))], 'hot' if hot else METALS[(i * 2 + (s > 0)) % 4], (0, 1, 0))


def bench(c):
    """Against the east wall: a heavy table with a vice, and over it the tools of the trade in a rack, tongs beside skimmers."""
    w = 1.7
    c.box(-w, w, .84, .98, 0, .85, 'wood2', .025); c.box(-w - .02, w + .02, .85, .96, .85, .9, 'iron2', .015)
    for x in (-w + .15, 0, w - .15): c.box(x - .08, x + .08, 0, .84, .08, .22, 'iron2', .02); c.box(x - .08, x + .08, 0, .84, .62, .78, 'iron2', .02)
    c.box(-w + .1, w - .1, .22, .28, .1, .76, 'wood', .02)
    for x, h, col in ((-1.2, .34, 'verdi2'), (-.62, .26, 'red2'), (.55, .3, 'iron2')): c.box(x - .24, x + .24, .28, .28 + h, .2, .66, col, .03); c.box(x - .26, x + .26, .28 + h - .06, .28 + h, .18, .68, 'brass', .015)
    V = at(-1.15, .98, .7); c.box(-.12, .12, 0, .22, -.12, .06, 'gun', .03, V); c.box(-.16, .16, .16, .3, -.08, .0, 'steel', .02, V); c.box(-.16, .16, .16, .3, .06, .14, 'steel', .02, V); c.rod(V @ Vector((0, .12, 0)), V @ Vector((0, .12, .34)), .03, 'steel'); c.rod(V @ Vector((-.14, .12, .32)), V @ Vector((.14, .12, .32)), .016, 'brass', 6)
    c.turned(at(.2, .98, .45), [(.16, 0), (.18, .03), (.1, .08), (.1, .22), (.17, .3), (.16, .34), (0, .3)], 14, 'copper'); c.gear(at(.8, 1.03, .45) @ rot('X', 90), .24, 14, .1, 'brass', 'brass', 5); c.box(1.2, 1.55, .98, 1.12, .25, .6, 'verdi', .03)
    # The board over it.
    c.box(-w, w, 1.42, 3.05, -.02, .06, 'wood', .02)
    for y in (1.5, 2.95): c.box(-w - .03, w + .03, y - .05, y + .05, .05, .11, 'iron2', .015); c.rivets(Matrix(), -w + .15, y, w - .15, y, .5, .11, .035, 'brass')
    tools = (tongs, hammer, skimmer, tongs, hammer, skimmer, tongs)
    for i, tool in enumerate(tools): tool(c, at(-1.42 + i * .475, 2.82, .13), 1 + .08 * (i % 3))


def tongs(c, T, s):
    for k in (-1, 1): c.bar([(k * .1 * s, 0, 0), (k * .07 * s, -.62 * s, 0), (-k * .05 * s, -.84 * s, 0), (-k * .09 * s, -.98 * s, 0), (-k * .01 * s, -1.12 * s, 0)], .035, .035, 'gun', (0, 0, 1), .2, T)
    c.hub(T @ at(0, -.73 * s, .01), .04, .06, 'brass')


def hammer(c, T, s):
    c.bar([(0, -.02, 0), (0, -1.0 * s, 0)], .045, .05, 'wood2', (1, 0, 0), .3, T); c.box(-.17, .17, -.16, .0, -.06, .07, 'steel', .025, T)


def skimmer(c, T, s):
    c.bar([(0, 0, 0), (0, -.9 * s, 0)], .032, .032, 'steel', (1, 0, 0), .3, T); c.turned(T @ at(0, -1.0 * s, 0) @ rot('X', 90), [(0, -.01), (.13, .0), (.14, .035), (0, .02)], 14, 'copper')


def anvil(c):
    c.turned(Matrix(), [(.4, 0), (.37, .1), (.35, .52), (.36, .56), (0, .56)], 14, 'wood')
    for y in (.1, .42): c.turned(Matrix(), [(.365, y), (.4, y + .01), (.4, y + .07), (.36, y + .08)], 14, 'iron2', False)
    c.skin([[(-.24, .56, -.17), (.24, .56, -.17), (.24, .56, .17), (-.24, .56, .17)], [(-.2, .64, -.13), (.2, .64, -.13), (.2, .64, .13), (-.2, .64, .13)], [(-.12, .72, -.08), (.12, .72, -.08), (.12, .72, .08), (-.12, .72, .08)], [(-.13, .78, -.09), (.13, .78, -.09), (.13, .78, .09), (-.13, .78, .09)], [(-.32, .86, -.12), (.3, .86, -.12), (.3, .86, .12), (-.32, .86, .12)], [(-.32, .99, -.12), (.3, .99, -.12), (.3, .99, .12), (-.32, .99, .12)]], 'gun', False)
    c.skin([[(.3, .88 + .05 * math.sin(t) + .04, .11 * math.cos(t)) for t in (k * math.tau / 8 for k in range(8))], [(.52, .95 + .035 * math.sin(t), .07 * math.cos(t)) for t in (k * math.tau / 8 for k in range(8))], [(.72, .985 + .006 * math.sin(t), .012 * math.cos(t)) for t in (k * math.tau / 8 for k in range(8))]], 'steel')
    c.box(-.32, .3, .985, 1.0, -.118, .118, 'steel', .006); c.box(-.1, .16, 1.0, 1.05, -.04, .04, 'hot', .01)
    hammer(c, at(-.16, 1.08, .1) @ rot('Z', 78) @ rot('Y', 20), .62)


def trough(c):
    """Water to quench in, in a trough of planks bound with iron."""
    c.box(-.85, .85, .08, .7, -.36, .36, 'wood', .03); c.box(-.77, .77, .69, .705, -.28, .28, 'verdi2', 0)
    for x in (-.6, 0, .6): c.box(x - .05, x + .05, .05, .73, -.39, .39, 'iron2', .015)
    for x in (-.65, .65): c.box(x - .1, x + .1, 0, .1, -.34, .34, 'iron2', .02)
    c.box(-.88, .88, .68, .76, .33, .4, 'brass', .015); c.box(-.88, .88, .68, .76, -.4, -.33, 'brass', .015)


def bins(c):
    """Coal and ore in boxes of plate against the wall, heaped up at the back. The wall is at -z."""
    rnd = random.Random(12)
    for k, load in enumerate(('coal', 'ore', 'coal')):
        T = at(-1.42 + k * 1.42, 0, .62)
        for s in (-1, 1): c.relief(T @ at(s * .68, 0, 0) @ rot('Y', 90 * s), [(-.62, 0), (.62, 0), (.62, 1.5), (-.62, .75)] if s < 0 else [(-.62, 0), (.62, 0), (.62, .75), (-.62, 1.5)], .04, 'iron2', .015, -.03)
        c.plate(T, -.72, .72, 0, .78, .58, .06, 'iron2', .3, .045, .08, .02, 'brass'); c.box(-.74, .74, .76, .83, .56, .68, 'steel', .02, T)
        c.skin([[(-.66, .2, .56), (.66, .2, .56), (.66, .74, .56), (-.66, .74, .56)], [(-.66, .2, -.6), (.66, .2, -.6), (.66, 1.42, -.6), (-.66, 1.42, -.6)]], load, False, T)
        for i in range(20 if not c.lod else 3):
            z, r = rnd.uniform(-.5, .48), rnd.uniform(.09, .17)
            c.turned(T @ at(rnd.uniform(-.55, .55), 1.06 - z * .58, z) @ rot('Y', rnd.random() * 90) @ rot('X', rnd.random() * 60), [(0, -r * .7), (r, -r * .3), (r * .8, r * .5), (0, r * .8)], 6, load, False)


def derrick(c):
    """The hand crane at the quay, with a hook over the water. It reaches out along +z."""
    c.turned(Matrix(), [(.36, 0), (.36, .1), (.24, .18), (.2, .5), (.13, .56), (.11, 3.4), (.15, 3.44), (.15, 3.56), (0, 3.6)], 16, 'red2')
    for y in (.52, 1.9, 3.3): c.turned(Matrix(), [(.12, y), (.16, y + .02), (.16, y + .1), (.12, y + .12)], 16, 'brass', False)
    c.lattice((0, 1.5, .2), (0, 4.6, 2.3), .3, .14, 'red2', (0, .7, -.7), .36, .05); c.bar([(0, 3.5, 0), (0, 4.6, 2.25)], .05, .05, 'steel', (1, 0, 0), .2)
    c.turned(at(0, 4.6, 2.36) @ rot('Z', 90), [(0, -.07), (.2, -.07), (.16, 0), (.2, .07), (0, .07)], 14, 'brass')
    c.chain((0, 4.5, 2.56), (0, 3.3, 2.56), .2); c.hook(at(0, 3.32, 2.56), .55)
    c.box(-.24, .24, 1.0, 1.4, -.34, -.08, 'iron2', .03); c.gear(at(.3, 1.2, -.27) @ rot('Y', 90), .3, 14, .08, 'iron2', 'brass', 5); c.bar([(.36, 1.2, -.27), (.44, 1.2, -.27), (.44, .84, -.38), (.62, .84, -.38)], .05, .05, 'steel', (0, 1, 0), .2)


def brazier(c):
    """Fire in a basket on three legs, for hands that work by the water."""
    for k in range(3): a = k * math.tau / 3 + .5; c.bar([(.42 * math.cos(a), 0, .42 * math.sin(a)), (.2 * math.cos(a), .5, .2 * math.sin(a)), (.36 * math.cos(a), 1.08, .36 * math.sin(a))], .07, .06, 'iron2', (-math.sin(a), 0, math.cos(a)), .2)
    c.turned(Matrix(), [(0, .62), (.22, .64), (.42, .98), (.48, 1.02), (.48, 1.1), (.4, 1.1), (.34, .98), (0, .92)], 18, 'iron'); c.turned(Matrix(), [(.47, 1.03), (.51, 1.03), (.51, 1.09), (.47, 1.09)], 18, 'brass', False); c.turned(Matrix(), [(.19, .46), (.24, .47), (.24, .54), (.19, .55)], 14, 'brass', False)
    rnd = random.Random(5)
    for k in range(9 if not c.lod else 3): a, r = k * 2.4, .1 + .2 * rnd.random(); c.turned(at(r * math.cos(a), 1.02, r * math.sin(a)) @ rot('X', k * 40), [(0, -.08), (.11, -.03), (.09, .06), (0, .1)], 6, ('coal', 'ember', 'embers')[k % 3], False)
    c.flame(at(0, 1.0, 0), .85)


def lantern(c):
    """A post at the edge of the quay, with a lamp on an arm over the water, along +z."""
    c.turned(Matrix(), [(.24, 0), (.24, .1), (.15, .18), (.13, .5), (.08, .56), (.07, 2.7), (.1, 2.74), (.1, 2.84), (0, 2.95)], 12, 'iron2')
    for y in (.52, 1.5, 2.7): c.turned(Matrix(), [(.08, y), (.12, y + .02), (.12, y + .08), (.08, y + .1)], 12, 'brass', False)
    c.pipe([(0, 2.3, 0), (0, 2.78, .28), (0, 2.78, .75)], .035, 'brass', 7, .25, None); c.lamp(at(0, 2.78, .72), .3, .06)


def cart(c): skip(c, 0, .08, 0, 'ore', 1.12)


def plates_cart(c):
    """A low truck with a few plain ingots of each metal."""
    c.box(-.62, .62, .26, .36, -.46, .46, 'wood2', .02); c.box(-.66, .66, .27, .35, .46, .5, 'iron2', .015); c.box(-.66, .66, .27, .35, -.5, -.46, 'iron2', .015)
    for x in (-.42, .42):
        for z in (-.42, .42): c.turned(at(x, .16, z) @ rot('X', 90), [(0, -.04), (.16, -.04), (.16, .04), (0, .04)], 14, 'gun')
    for k, (x, z, n) in enumerate(((-.31, -.22, 4), (.31, -.22, 2), (-.31, .23, 3), (.31, .23, 5))):
        for i in range(n): c.box(x - .28, x + .28, .37 + i * .075, .435 + i * .075, z - .2, z + .2, METALS[k], .012)
    c.bar([(.64, .3, 0), (.95, .5, 0), (1.05, 1.0, 0)], .05, .05, 'steel', (0, 0, 1), .2); c.bar([(1.05, 1.0, -.26), (1.05, 1.0, .26)], .06, .06, 'wood', (1, 0, 0), .3)


def things(c):
    for name, x, z, turn, k, _ in STANDS: place(c, globals()[name], x, FLOOR, z, turn, **k)
