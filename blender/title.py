"""Builds the game's name out of bricks and photographs it, cut out, for the menu."""
import math, os, random
import bpy
from mathutils import Matrix, Vector

FONT = {
    'S': ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
    'N': ['#...#', '##..#', '##..#', '#.#.#', '#..##', '#..##', '#...#'],
    'A': ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
    'P': ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
    'Y': ['#...#', '#...#', '##.##', '.###.', '..#..', '..#..', '..#..'],
    'R': ['####.', '#...#', '#...#', '####.', '#.##.', '#..##', '#...#'],
    'D': ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
}
WORD, STEP, HIGH = 'SNAPYARD', 6, 1.7
HUES = [0xE0200F, 0xFFC20E, 0x8CC414, 0xF6F5F0, 0xF57A0A, 0x36A2EA, 0xFFC20E, 0xE0200F]

def srgb(h): return tuple(((c / 255 + .055) / 1.055) ** 2.4 if c > 10 else c / 3294.6 for c in (h >> 16 & 255, h >> 8 & 255, h & 255))
def plastic(name, hexed):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*srgb(hexed), 1); b.inputs['Roughness'].default_value = .24
    if 'Coat Weight' in b.inputs: b.inputs['Coat Weight'].default_value = .25
    return m
def smooth(o, width):
    b = o.modifiers.new('b', 'BEVEL'); b.width = width; b.segments = 3; b.limit_method = 'ANGLE'
    for p in o.data.polygons: p.use_smooth = True
    n = o.modifiers.new('n', 'WEIGHTED_NORMAL'); n.keep_sharp = True

class Kit:
    """Bricks one stud to the meter, z up."""
    def __init__(self):
        self.made, self.shapes = [], {}
        bpy.ops.mesh.primitive_cube_add(size=1); self.cube = bpy.context.object.data; bpy.data.objects.remove(bpy.context.object)
        bpy.ops.mesh.primitive_cylinder_add(radius=.3, depth=.22, vertices=48); self.stud = bpy.context.object.data; bpy.data.objects.remove(bpy.context.object)
    def put(self, mesh, at, width):
        o = bpy.data.objects.new('x', mesh); o.location = at; bpy.context.scene.collection.objects.link(o); smooth(o, width); self.made.append(o); return o
    def brick(self, x0, x1, y0, y1, z0, z1, mat, bevel=.05, wobble=.0025):
        me = self.cube.copy(); gap = .018; me.materials.append(mat); c = Vector(((x0 + x1) / 2, (y0 + y1) / 2, 0))
        for v in me.vertices: v.co = Vector((((x1 - x0 + 1) / 2 - gap) * (1 if v.co.x > 0 else -1), ((y1 - y0 + 1) / 2 - gap) * (1 if v.co.y > 0 else -1), z1 if v.co.z > 0 else z0))
        self.put(me, c, bevel).rotation_euler = tuple(random.gauss(0, wobble) for _ in range(3))  # hand-pressed, so never perfectly true
    def studs(self, cells, z, mat):
        if mat.name not in self.shapes: d = self.stud.copy(); d.materials.append(mat); self.shapes[mat.name] = d
        for x, y in cells: self.put(self.shapes[mat.name], (x, y, z + .1), .04)
    def slab(self, w, h, mat):
        me = self.cube.copy(); me.materials.append(mat); o = self.put(me, (.5, .5, -.2), .02); o.scale = (w, h, .4)
    def clear(self):
        for o in self.made: bpy.data.objects.remove(o)
        self.made = []

def light(sc, sun=False):
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND'); bg.inputs['Color'].default_value = (.82, .91, 1, 1); bg.inputs['Strength'].default_value = .42
    for loc, power, color, size in (((-10, 11, 17), 2.7, (1, .96, .88), .16), ((7, -18, 9), 2.5, (.97, .98, 1), .5)):
        l = bpy.data.lights.new('l', 'SUN'); l.energy = power; l.color = color; l.angle = size
        o = bpy.data.objects.new('l', l); o.rotation_euler = (-Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(o)
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 40; sc.cycles.use_denoising = True; sc.view_settings.view_transform = 'Standard'

def build(out):
    random.seed(4)
    sc = bpy.context.scene; light(sc); sc.render.film_transparent = True; kit = Kit()
    navy, total = plastic('navy', 0x12356F), len(WORD) * STEP - 1; full = set()
    for i, ch in enumerate(WORD):
        mat = plastic(f'l{i}', HUES[i])
        left = {(i * STEP + c - (total - 1) / 2, 3 - r) for r, row in enumerate(FONT[ch]) for c, v in enumerate(row) if v == '#'}; full |= left
        while left:  # always lay the longest brick that still fits, up to six studs
            runs = []
            for x, y in left:
                for dx, dy in ((1, 0), (0, -1)):
                    n = 1
                    while n < 6 and (x + dx * n, y + dy * n) in left: n += 1
                    runs.append((n, dx, y, -x))
            n, dx, y, x = max(runs); at = [(-x + k * dx, y - k * (1 - dx)) for k in range(n)]; left -= set(at)
            kit.brick(at[0][0], at[-1][0], at[-1][1], at[0][1], .4, HIGH, mat); kit.studs(at, HIGH, mat)
    # A dark plate that follows the letters one stud out, so the name reads over any sky.
    back = {(x + a, y + b) for x, y in full for a in (-1, 0, 1) for b in (-1, 0, 1)}
    for y in range(-4, 5):
        row = sorted(x for x, v in back if v == y); start = row[0]
        for k, x in enumerate(row):
            if k + 1 == len(row) or row[k + 1] != x + 1:
                kit.brick(start, x, y, y, 0, .4, navy, .02, 0); start = row[k + 1] if k + 1 < len(row) else 0
    kit.studs(back - full, .4, navy)
    cam = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', cam); sc.collection.objects.link(o); sc.camera = o
    cam.lens_unit = 'FOV'; cam.angle = math.radians(38); far = 53 / 2 / math.tan(math.radians(19))
    d = Vector((-.1, -.5, 1)).normalized(); o.location = d * far
    x = Vector((0, 1, 0)).cross(d).normalized(); up = d.cross(x)
    o.rotation_euler = (Matrix((x, up, d)).transposed() @ Matrix.Rotation(math.radians(-2.5), 3, 'Z')).to_euler()
    r = sc.render; r.resolution_x, r.resolution_y, r.resolution_percentage = 1800, 480, 100
    r.image_settings.file_format = 'WEBP'; r.image_settings.color_mode = 'RGBA'; r.image_settings.quality = 90; r.filepath = os.path.join(out, 'title.webp'); bpy.ops.render.render(write_still=True)
