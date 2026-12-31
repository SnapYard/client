"""The engineering hall. Use a single lightmap from the paving stones up to the brass rim of each stack."""
from works_foundry import *
from works_hall import hall
from works_forge import forge
from foundry_inlay import details
from foundry_light import ROOMS
from temple import prune, settle, finish, GILT
from lightmap import by_rooms, unwrap


def stamp(m, block, x=0, y=0, z=0, angle=0, mirror=1):
    """Place a casting. Preserve the corner colors through the reflection of the west engine house."""
    transform = at(x, y, z) @ yaw(angle) @ Matrix.Diagonal((mirror, 1, 1, 1))
    idx = {v: m.bm.verts.new(transform @ v.co) for v in block.bm.verts}
    for f in block.bm.faces:
        loops = list(f.loops)
        if mirror < 0:
            loops.reverse()
        face = m.bm.faces.new([idx[l.vert] for l in loops])
        material = block.mats[f.material_index]
        face.material_index = m.slot({BULB:'glow', 'flame':'flame'}.get(material, 'ornament'))
        face.smooth = f.smooth
        for dest, src in zip(face.loops, loops):
            dest[m.col] = (*src[block.col][:3], GILT if material == METAL else 1)
    for e in block.bm.edges:
        if not e.smooth:
            m.bm.edges.get(tuple(idx[v] for v in e.verts)).smooth = False


def near():
    parts = {}
    Shop.capture = parts
    try:
        hall()
        forge()
        details()
    finally:
        Shop.capture = None
    m = Shop()
    def put(key, *pose):
        stamp(m, parts['works' + key], *pose)
    put('Roof')
    put('Tiles')
    put('Runner', 0, 0, 1.49)
    put('Desk', 0, .175, -2.84)
    put('Detail')
    for s in (-1, 1):
        put('Wing', 0, 0, 0, 0, s)
        put('Hearth', s * 3.64, .124, -4.38)
        for z in (-.963, 6.4):
            put('Column', s * 3.86, .126, z, pi if s > 0 else 0)
        for z in (-3.76, 2.67):
            put('Bench', s * 5, .095, z, -s * pi / 2)
        put('Box', s * 4.74, .09, 8.43, -.071 * s)
        put('Box', s * 4.81, 1.478, 8.43, .127 * s)
        put('Box', s * 4.18, .09, 9.65, -.4 * s)
    for p in parts.values():
        p.bm.free()
    return m


def distant():
    """Keep the broken roof line and the front clock visible from across the valley."""
    b = Shop()
    b.scroll(RED, 0, 6.4, 0, 6.4, .31, 15.98, n=16, mat=PAINT)
    b.scroll(BRASS, 0, 6.4, 7.3, 6.59, .61, .51, n=16)
    b.put(NAVY, 0, 5, -7.5, 13.75, 9.96, .77, 0)
    b.head(PETROL, 0, 6.11, -7.36, 6.28, .66, PAINT, 24)
    b.put(NAVY, 0, 7.98, 7.34, 12.41, 3.71, .45, 0)
    b.put(SCARLET, 0, 6.19, 8.8, 13.81, .35, 2.48, 0)
    b.put(BRASS, 0, 6.45, 8.8, 13.8, .19, 2.47, 0)
    sign(b, 'RIVET WORKS', 0, 7.57, 8.92, 12.01, 2.21, NAVY)
    for r, z, col in [(2.63, 7.64, INK), (2.48, 7.77, BRASS), (2.18, 8, PORCELAIN)]:
        b.head(col, 0, 11.24, z, r, .24, PAINT, 24)
    for n in range(12):
        a = n * pi / 6
        b.put(NAVY, 1.958*cos(a), 11.24+1.958*sin(a), 8.148, .3, .123, .064, 0, PAINT, turn(a))
    for s in (-1, 1):
        x = s * 10.95
        b.put(RED, x, 4.4, .19, 9.14, 8.8, 15.21, 0)
        b.put(WINE, x, .45, 0, 9.24, .9, 15.71, 0)
        b.put(NAVY, x, 8.61, 0, 9.26, 1.34, 16.11, 0)
        b.put(BRASS, x, 8.87, 0, 9.32, .24, 16.42, 0, METAL)
        for i in range(5):
            b.put(0x6BA2A7, s * (7.63 + 1.63*i), 4.58, 7.874, 1.33, 4.41, .17, 0)
        for i in range(7):
            b.put(0x55869B, s * 15.61, 4.68, -6 + 2*i, .43, 3.5, 1.55, 0)
        for j in range(2):
            x = s * (10.37 + 2.98*j)
            z = -4.28 + 3.47*j
            high = 8.71 - 2.77*j
            b.tube_at(RED, x, 9.17+high/2, z, 1.17, high+.68, PAINT, 12, top=.74)
            for i in range(3):
                u = (i+.74)/3
                b.tube_at(PORCELAIN, x, 9.5+high*u, z, 1.127-.32*u, .87, PAINT, 12)
            b.tube_at(NAVY, x, 9.57+high, z, .94, .55, PAINT, 12)
            b.put(RED, s * (6.38 + 8.98*j), 4.26, 7.81, 1.183, 8.56, 1.311, 0)
        b.tube_at(PETROL, s*3.86, 3.55, 6.4, .466, 6.8, PAINT, 8)
    m = Shop()
    stamp(m, b)
    b.bm.free()
    return m


def build():
    both = []
    for lod, make in enumerate((near, distant)):
        mesh = make()
        hidden = prune(mesh)
        settle(mesh)
        both.append(finish(mesh, f'foundry@{lod}', ao=False))
        tris = sum(len(p.vertices)-2 for p in both[-1].data.polygons)
        print(f'-- foundry@{lod}: {tris} triangles after {hidden} hidden faces removed', flush=True)
    unwrap(both, 2048, by_rooms(ROOMS))
