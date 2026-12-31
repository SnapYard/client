"""The Skyworks and Kestrel Rock. skyworks_plan.py has the hall's measurements and skyworks_rock.py those of the rock; skyworks_kit.py has
colors and small parts. The outside is in skyworks_shell.py and skyworks_front.py, the hall in skyworks_roof.py (all that is over one's
head), skyworks_floor.py, skyworks_walls.py, skyworks_things.py and skyworks_craft.py (what flies), the bay behind the shutter and the shutter in skyworks_bay.py,
the rock in skyworks_crag.py with what grows on it in skyworks_growth.py and what is built on it in skyworks_climb.py, and what stands about outside in skyworks_land.py. skyworks_light.py says how it is lit."""
import os
import numpy as np
from forge import coarse, said
from kit import *
from skyworks_kit import Rigger
from skyworks_plan import BACK, CENTER, FLOOR, HALF, MOUTH, OPENING, SHUT, apse, write
from skyworks_rock import PARTS

HERE = os.path.dirname(os.path.abspath(__file__))


def made(makers):
    """One model out of several makers, with a line on each."""
    def all_of(c):
        c = Rigger(c.m, c.lod)
        for make in makers:
            before = len(c.m.bm.faces); make(c); print(f'-- {make.__name__}: {len(c.m.bm.faces) - before} faces', flush=True)
    return all_of


def backing(m, name):
    """A plain dark sheet close under the floor, put in when what nobody sees is gone already: where two floor pieces meet there can be a
    crack of a millimeter, for corners are rounded when the pack is written, and the land would sparkle through it."""
    from skyworks_front import APRON, RIM
    y, wide = FLOOR + .006, MOUTH[0] + RIM + .25
    box = lambda w, a, b: [(-w, a), (w, a), (w, b), (-w, b)]
    sheets = {'skyworksHall': (box(HALF, SHUT, 0), box(OPENING[0], BACK, SHUT)), 'skyworksBay': (apse(24),), 'skyworks': (box(wide, 0, APRON - .02),)}
    for ring in sheets.get(name, ()): Rigger(m, 0).flat([(x - CENTER[0], y, z - CENTER[1]) for x, z in ring], 'night', (0, 1, 0))


def finished(name, carve, lods=(0, 1), move=None, **shading):
    """As the forge's: plain colors, nothing too close over another thing, and nothing that nobody can see. But the floor stays in the one
    plane that it is laid in (`level` in skyworks_floor.py)."""
    from skyworks_field import FIELD
    from temple import finish, prune, settle
    from temple_flat import flatten, part
    laid = lambda f: f.normal.y > .95 and all(FLOOR < v.co.y < FLOOR + .03 for v in f.verts)
    for lod in lods:
        m = Mesh(); carve(Rigger(m, lod))
        if move is not None: m.bm.transform(move)
        keep = m.bm.faces.layers.int.get('keep')
        fine = [f for f in m.bm.faces if f[keep]] if keep and not lod else []
        stone, aside = m.slot('rock'), m.slot('cloth')
        # The recesses between the layers of the rock are thinner than what `prune` can look into, so it passes them by.
        for f in fine: f.material_index = aside
        if lod:
            # `coarse` leaves out whatever is under 2.6 m, and the things beside the way are all smaller than that.
            if name not in FIELD: coarse(m)
            flatten(m, .1)
        else: part(m, .005, laid); part(m, .005, laid)
        gone = prune(m)
        for f in fine: f.material_index = stone
        if not lod: backing(m, name)
        settle(m)
        out = finish(m, f'{name}@{lod}' if len(lods) > 1 else name, **{'ao': False, **shading})
        said(out); print(f'-- {gone} hidden faces left out', flush=True)
        yield out


def on_rock(rule):
    """Out on the rock the light is kept at the corners of its blocks, some of which are four meters long."""
    def density(p, n, ob):
        x, y, z = p[0] + CENTER[0], p[1], p[2] + CENTER[1]
        near = y < 32 and (abs(x) < 15.3 and -82 < z < 4.5 or abs(x) < 18.7 and -2 < z < 4.5)
        return rule(p, n, ob) if near or ob.name.endswith('@1') else 2.8
    return density


def build():
    from lightmap import by_rooms, unwrap
    from skyworks_bay import bay, shutter
    from skyworks_climb import climb
    from skyworks_crag import foot, rock
    from skyworks_gallery import beside
    from skyworks_growth import growth
    from skyworks_craft import aloft
    from skyworks_field import makers as field
    from skyworks_floor import floor
    from skyworks_front import front
    from skyworks_land import makers
    from skyworks_light import ROOMS
    from skyworks_rigs import rigs
    from skyworks_roof import roof
    from skyworks_shell import shell
    from skyworks_things import things
    from skyworks_walls import walls
    drawn = []
    def crag(c):
        before = len(c.m.bm.faces); ledges = rock(c)
        # What is bumped into is taken from the stone as it is drawn close by.
        if not c.lod: c.m.bm.faces.ensure_lookup_table(); drawn.extend([tuple(f.verts[k].co) for k in (0, n, n + 1)] for f in c.m.bm.faces[before:] for n in range(1, len(f.verts) - 1))
        growth(c, [l for l in ledges if not beside(*l[:3])])
    for k, (name, (x, z), *_) in enumerate(PARTS):
        for lod in (0, 1):
            m = Mesh()
            foot(Rigger(m, lod), k)
            m.inside = True
            for v in m.bm.verts: v.co.x -= x; v.co.z -= z
            said(m.finish(f'{name}@{lod}', tinted=True, samples=32, reach=2.6))
    for name, parts in (('skyworks', (shell, front, crag, climb)), ('skyworksHall', (floor, walls, things)), ('skyworksRoof', (roof, aloft)), ('skyworksBay', (bay,))):
        unwrap(list(finished(name, made(parts), move=Matrix.Translation((-CENTER[0], 0, -CENTER[1])))), 2048, on_rock(by_rooms(ROOMS)))
    list(finished('skyworksShutter', made((shutter,)), (0,), samples=32, reach=1.2, ao=True))
    rigs()
    for name, make in {**makers(), **field()}.items(): list(finished(name, made((make,)), samples=32, reach=1.2, ao=True))
    write(os.path.join(HERE, '..', 'islands', 'models', 'skyworks.json'), np.array(drawn))
