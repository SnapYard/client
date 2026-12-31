"""The Cinder Forge. forge_plan.py has the measurements, forge_kit.py its colors and its small parts. The outside is in
forge_shell.py (walls, roof and the rock around them), forge_front.py (toward the sea), forge_towers.py (what stands over it) and
forge_land.py (the way in from the beach), and the mountain over the dock in forge_rock.py. In the hall each great thing has a file.
forge_dock_plan.py measures the dock behind it, forge_cave.py has its rock, and forge_dock.py and forge_yard.py what is built in it.
forge_light.py says how all three are lit."""
import os
from forge_plan import *
from forge_rock import mountain
from kit import *
from forge_kit import Smith

HERE = os.path.dirname(os.path.abspath(__file__))


def outside(c):
    from forge_front import front
    from forge_land import land
    from forge_shell import shell
    from forge_towers import towers
    for make in (shell, front, towers, land):
        before = len(c.m.bm.faces); make(c); print(f'-- {make.__name__}: {len(c.m.bm.faces) - before} faces', flush=True)


def hall(c):
    from forge_fall import lava_fall
    from forge_floor import floor
    from forge_furnace import furnace
    from forge_roof import roof
    from forge_sluice import west_wall
    from forge_stoves import stoves
    from forge_things import things
    from forge_walls import walls
    for make in (floor, walls, west_wall, furnace, stoves, lava_fall, roof, things):
        before = len(c.m.bm.faces); make(c); print(f'-- {make.__name__}: {len(c.m.bm.faces) - before} faces', flush=True)


def said(ob): print(f'-- {ob.name}: {sum(len(p.vertices) - 2 for p in ob.data.polygons)} triangles', flush=True)


def coarse(m, least=2.6, thin=.3):
    """Takes out of a far model every thing that is small, or so thin that it is less than a pixel from out at sea."""
    from temple import things
    m.bm.faces.index_update(); m.bm.normal_update()
    gone = []
    for _, faces in things(m, [i for i, k in enumerate(m.mats) if k in ('flame', 'lava', 'glow')]):
        p = [v.co for f in faces for v in f.verts]
        size = sorted(max(q[k] for q in p) - min(q[k] for q in p) for k in range(3))
        if size[2] < least or len(faces) > 1 and size[1] < thin: gone += faces
    bmesh.ops.delete(m.bm, geom=gone, context='FACES')


def finished(name, carve, lods=(0, 1), move=None, **shading):
    """A model in the finished manner, near and far: plain colors, nothing that lies too close over another thing, and nothing that
    nobody can see."""
    from temple import finish, prune, settle
    from temple_flat import flatten, part
    out = []
    for lod in lods:
        m = Mesh()
        carve(Smith(m, lod))
        if move is not None: m.bm.transform(move)
        if lod: coarse(m); flatten(m, .1)
        else: part(m, .005); part(m, .005)
        gone = prune(m)
        settle(m)
        out.append(finish(m, f'{name}@{lod}' if len(lods) > 1 else name, **{'ao': False, **shading}))
        said(out[-1]); print(f'-- {gone} hidden faces left out', flush=True)
    return out


def build():
    from forge_sluice import gate, opened
    from lightmap import by_rooms, unwrap
    models = []
    for k, (tiles, _, middle) in enumerate(rocks()): models.append(('forgeRock' + 'ABCDEF'[k], lambda m, tiles=tiles: mountain(m, tiles), middle))
    for name, make, (x, z) in models:
        for lod in (0, 1):
            m = Mesh()
            m.step = 3.2 if not lod else 6  # how large a face may be
            make(m)
            m.inside = True
            for v in m.bm.verts: v.co.x -= x; v.co.z -= z
            said(m.finish(f'{name}@{lod}', tinted=True, samples=32, reach=2.6))
    from forge_light import ROOMS
    from forge_dock import dock
    for name, carve in (('forge', outside), ('forgeHall', hall), ('forgeDock', dock)): unwrap(finished(name, carve, move=Matrix.Translation((-CENTER[0], 0, -CENTER[1]))), 2048, by_rooms(ROOMS))
    # The sluice gate is a door, so it is one model, as wide along x as a door is, with the side that faces the hall to +z. What shows
    # where it stood is beside it, from the same place.
    finished('forgeGate', gate, (0,), samples=32, reach=1.2, ao=True)
    x, y, z = GATE[:3]
    finished('forgeGateOpen', opened, (0,), Matrix.Rotation(-math.pi / 2, 4, 'Y') @ Matrix.Translation((-x, -y, -z)))
    write(os.path.join(HERE, '..', 'islands', 'models', 'forge.json'))
