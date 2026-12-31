"""The mountain over the Cinder Forge's dock, from outside. forge_cave.py has the cave in it."""
from forge_plan import *
from kit import *

GRAY = {'basalt': 0x443B50, 'cinder': 0x6D3941}
# A fourth channel under .15 makes a color shine by itself in the game, in that color.
HOT = {'lava': (1.0, .1, .006, .08), 'fire': (1.0, .36, .035, .08)}


def lay(m, quads, color):
    """Flat faces in one color, each with points of its own, cut up so that shade can fall across them."""
    s, rgba = m.slot('plastic'), HOT.get(color) or (*srgb(GRAY[color]), 1)
    for quad in quads:
        p = [Vector(q) for q in quad]
        nu = max(1, math.ceil(max((p[1] - p[0]).length, (p[2] - p[3]).length) / m.step - .01))
        nv = max(1, math.ceil(max((p[3] - p[0]).length, (p[2] - p[1]).length) / m.step - .01))
        at = lambda u, v: p[0].lerp(p[1], u).lerp(p[3].lerp(p[2], u), v)
        for i in range(nu):
            for j in range(nv):
                f = m.bm.faces.new([m.bm.verts.new(at(u / nu, v / nv)) for u, v in ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))])
                f.material_index, f.smooth = s, False
                for l in f.loops: l[m.col] = rgba


def mountain(m, tiles):
    """Some tiles of the terraces over the dock, which are the island's own, down to the ground around them."""
    top = rock()
    def beside(i, j):
        if (i, j) in top: return top[i, j][0]
        if j < J0: return RIM_NORTH[i - I0 + 1] * BRICK - .6
        if j >= J1: return RIM_SOUTH[i - I0 + 1] * BRICK - .6
        return RIM_WEST[j - J0 + 1] * BRICK - .6 if i < I0 else 14
    parts = {}
    for i, j in sorted(tiles):
        h, hot = top[i, j]
        x0, x1, z0, z1 = i * TILE - AT[0], (i + 1) * TILE - AT[0], j * TILE - AT[1], (j + 1) * TILE - AT[1]
        middle = hot and off_river((i + .5) * TILE, (j + .5) * TILE) < .8
        rocky = 'cinder' if h > 31 + 1.2 * noise(i * .3, j * .3, 2) else 'basalt'
        out = parts.setdefault('fire' if middle else 'lava' if hot else rocky, [])
        out.append([(x0, h, z0), (x0, h, z1), (x1, h, z1), (x1, h, z0)])
        for (a, b), (p, q) in (((1, 0), ((x1, z1), (x1, z0))), ((-1, 0), ((x0, z0), (x0, z1))), ((0, 1), ((x0, z1), (x1, z1))), ((0, -1), ((x1, z0), (x0, z0)))):
            low = beside(i + a, j + b)
            if low < h - .01: parts.setdefault('lava' if hot else rocky, []).append([(p[0], low, p[1]), (q[0], low, q[1]), (q[0], h, q[1]), (p[0], h, p[1])])
    for color, faces in parts.items(): lay(m, faces, color)
