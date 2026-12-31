"""Photographs the bricks that the game's windows and buttons are made of. Every image tiles by whole studs."""
import math, os
import bpy
from mathutils import Vector
import title as T

PX = 64  # pixels per stud
BRICKS = dict(red=0xE0200F, yellow=0xFFC20E)

def shoot(out, name, w, h, center, tilt, px=PX):
    sc = bpy.context.scene; cam = sc.camera; cam.data.type = 'ORTHO'; cam.data.ortho_scale = max(w, h)
    d = Vector((0, -math.cos(tilt), math.sin(tilt))); cam.location = Vector(center) + d * 40; cam.rotation_euler = (math.pi / 2 - tilt, 0, 0)
    r = sc.render; r.resolution_x, r.resolution_y, r.resolution_percentage = round(w * px), round(h * px), 100
    r.image_settings.file_format = 'WEBP'; r.image_settings.color_mode = 'RGBA'; r.image_settings.quality = 90
    r.filepath = os.path.join(out, name + '.webp'); bpy.ops.render.render(write_still=True)

def build(out):
    out = os.path.join(out, 'ui'); os.makedirs(out, exist_ok=True)
    sc = bpy.context.scene; T.light(sc, sun=True); sc.render.film_transparent = True
    cam = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', cam); sc.collection.objects.link(o); sc.camera = o
    kit = T.Kit()
    # Window rim, straight from above: corners, and a four-stud brick along each side.
    y = T.plastic('rim', 0xFFD21C)
    for a in (0, 5):
        for b in (0, 5): kit.brick(a, a, b, b, 0, 1, y); kit.studs([(a, b)], 1, y)
        kit.brick(1, 4, a, a, 0, 1, y); kit.studs([(x, a) for x in range(1, 5)], 1, y)
        kit.brick(a, a, 1, 4, 0, 1, y); kit.studs([(a, x) for x in range(1, 5)], 1, y)
    shoot(out, 'rim', 6, 6, (2.5, 2.5, 0), math.pi / 2); kit.clear()
    # Baseplate: a slab far larger than the picture, so light and shadow repeat exactly.
    p = T.plastic('plate', 0x1450A4); kit.slab(24, 24, p); kit.studs([(x, z) for x in range(-6, 8) for z in range(-6, 8)], 0, p)
    shoot(out, 'plate', 2, 2, (.5, .5, 0), math.pi / 2); kit.clear()
    # Buttons, seen from the front and a little above.
    e, tall = math.radians(18), 1.6; low = -.5 * math.sin(e)
    up = Vector((0, math.sin(e), math.cos(e)))
    def button(name, material, studs, px):
        kit.brick(0, studs - 1, 0, 0, 0, tall, material, .06, 0)
        kit.studs([(x, 0) for x in range(studs)], tall, material)
        center = Vector(((studs - 1) / 2, 0, 0)) + up * (1 + low)
        shoot(out, 'brick-' + name, studs, 2, center, e, px); kit.clear()

    for name, color in BRICKS.items():
        button(name, T.plastic(name, color), 4, PX)
    # The opening and the guide use whole bricks at double resolution. Never stretch the middle studs.
    red = T.plastic('start', BRICKS['red'])
    for studs in (5, 6, 8):
        button('red-' + str(studs), red, studs, PX * 2)
    import panel_art
    panel_art.parts(kit, shoot, out)
