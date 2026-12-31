"""The horde, built about the pivots in src/render/foes/rigs.ts.
Each moving piece gets a close casting and a cheaper version for across the valley.
"""

from foes_goblins import *
from foes_big import *
from foes_wild import *
from foes_support import *
from foes_stone import *


# ---------------------------------------------------------------- what flies about


def arrow(m, lod):
    tint(m, WOOD)
    m.rod((0, 0, .35), (0, 0, -.35), .014, 'plastic', 8)
    tint(m, IRON)
    m.lathe([(0, 0), (.035, 0), (0, .13)], 8, matrix=T(0, 0, -.34) @ rot('X', -90))
    for i in range(3):
        tint(m, (BONE, RED, RED)[i])
        m.box(-.004, .004, .01, .07, .2, .36, bevel=0, matrix=rot('Z', i * 120))


def rock(m, lod):
    tint(m, 0x3A302C)
    m.ball(1, seg=14, rings=9)
    for i in range(9):
        tint(m, (0x51433B, 0x2B2320)[i % 2])
        a, b = i * 2.4, math.asin(-.85 + i * .21)
        M = rot('Y', math.degrees(a)) @ rot('X', math.degrees(b))
        m.box(-.35, .35, .72, 1.08, -.35, .35, bevel=.06, matrix=M @ rot('X', -90))


def snare(m, lod):
    tint(m, IRON)
    m.torus(.62, .06, 36, 10)
    m.cyl(.2, -.02, .06, 20, bevel=.02)
    for i in range(16):
        cone(m, .06, 0, .3, rot('Y', i * 22.5) @ T(0, .02, -.62) @ rot('X', 14), BONE, 8)


def soldiers():
    for name in ('runt', 'goblin', 'archer'):
        yield name + '-head', gob_head(name)
        yield name + '-body', gob_body(name)
        yield name + '-armL', gob_arm(name, -1)
        yield name + '-armR', gob_arm(name)
    yield 'goblin-leg', gob_leg
    yield 'shaman-head', shaman_head
    yield 'shaman-body', shaman_body
    yield 'shaman-armL', gob_arm('shaman', -1)
    yield 'shaman-armR', shaman_arm
    yield 'sapper-body', gob_body('sapper')
    yield 'sapper-head', bomb
    yield 'sapper-arm', gob_arm('sapper')
    yield 'rider-body', rider_body
    yield 'rider-head', gob_head('rider')
    yield 'rider-armR', spear_arm
    yield 'rider-leg', wolf_leg
    yield 'wolf-head', wolf_head
    yield 'wolf-tail', wolf_tail
    yield 'brute-head', brute_head
    yield 'brute-body', brute_body
    yield 'brute-leg', brute_leg
    yield 'brute-bare', brute_arm(-1, shield=False)
    yield 'ogre-head', ogre_head
    yield 'ogre-body', ogre_body
    for kind, giant in (('troll', False), ('giant', True)):
        yield kind + '-head', stone_head(giant)
        yield kind + '-body', stone_body(giant)
        yield kind + '-leg', stone_leg(giant)
        for side, s in (('L', -1), ('R', 1)):
            yield kind + '-arm' + side, stone_arm(s, giant)
            yield kind + '-plate' + side, stone_plate(s, giant)
    yield 'bat-body', bat_body
    yield 'bat-head', bat_head
    for side, s in (('L', -1), ('R', 1)):
        yield 'brute-arm' + side, brute_arm(s)
        yield 'ogre-arm' + side, brute_arm(s, True, False)
        yield 'bat-arm' + side, bat_wing(s)
        yield 'bat-tip' + side, bat_wing(s, True)


def build():
    for name, f in soldiers():
        for lod in (0, 1):
            m = Mesh()
            m.far = bool(lod)
            f(m, lod)
            reach = .72 if name.startswith(('giant', 'troll')) else .34
            m.finish(f'foe-{name}@{lod}', tinted=True, samples=12 if lod else 26, reach=reach)
    for name, f in (('arrow', arrow), ('rock', rock), ('snare', snare)):
        m = Mesh()
        m.far = False
        f(m, 0)
        m.finish(f'foe-{name}@0', tinted=True, samples=20, reach=.1 if name == 'arrow' else .35)
    # Simplify the small castings after baking. A first pass has already omitted inlay and tiny parts.
    for o in DONE:
        if not o.name.endswith('@1'):
            continue
        links = bpy.context.scene.collection.objects
        links.link(o)
        d = o.modifiers.new('thin', 'DECIMATE')
        d.ratio = .46
        dg = bpy.context.evaluated_depsgraph_get()
        thin = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
        o.modifiers.clear()
        o.data = thin
        thin.name = o.name
        links.unlink(o)
