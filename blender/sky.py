"""Renders a physically based sky with Cycles: it lights the whole world and gives the game its sun direction."""
import json, math, os
import bpy
import numpy as np

def render(out, kind=None):
    """`kind` is None for a clear day, 'desert' for a dusty one or 'dusk' for the last hour of light, with the sun low in the north."""
    desert, dusk = kind == 'desert', kind == 'dusk'; HIGH, TURN, name = (30, 125, 'sky-desert') if desert else (15, 28, 'sky-dusk') if dusk else (36, 125, 'sky')
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 24; sc.cycles.use_denoising = False
    w = bpy.data.worlds.new('sky'); sc.world = w; w.use_nodes = True; t = w.node_tree
    sky = t.nodes.new('ShaderNodeTexSky')
    kinds = [i.identifier for i in sky.bl_rna.properties['sky_type'].enum_items]
    sky.sky_type = next(k for k in ('MULTIPLE_SCATTERING', 'NISHITA', 'SINGLE_SCATTERING') if k in kinds)
    sky.sun_disc = False; sky.sun_elevation = math.radians(HIGH); sky.sun_rotation = math.radians(TURN)
    for key, v in (('altitude', 20), ('air_density', 1.0), ('aerosol_density', 3.2 if desert else 2.4 if dusk else .7), ('dust_density', 3.2 if desert else 2.4 if dusk else .7), ('ozone_density', .7 if desert else 1.6)):
        if hasattr(sky, key): setattr(sky, key, v)
    bg = next(n for n in t.nodes if n.type == 'BACKGROUND'); bg.inputs['Strength'].default_value = .12
    t.links.new(sky.outputs[0], bg.inputs['Color'])
    # A green-blue ground so light bounces up as it would from the island and sea.
    bpy.ops.mesh.primitive_plane_add(size=20000, location=(0, 0, -2)); m = bpy.data.materials.new('g'); m.use_nodes = True
    next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Base Color'].default_value = (.5, .3, .14, 1) if desert else (.16, .24, .12, 1); bpy.context.object.data.materials.append(m)
    cam = bpy.data.cameras.new('c'); ob = bpy.data.objects.new('c', cam); sc.collection.objects.link(ob); sc.camera = ob
    cam.type = 'PANO'
    for holder in (cam, getattr(cam, 'cycles', None)):
        if holder is not None and hasattr(holder, 'panorama_type'): holder.panorama_type = 'EQUIRECTANGULAR'; break
    ob.rotation_euler = (math.pi / 2, 0, -math.pi / 2)  # three.js puts +x at the center of an equirect
    r = sc.render; r.resolution_x, r.resolution_y, r.resolution_percentage = 512, 256, 100
    sc.view_settings.view_transform = 'Raw'
    r.image_settings.file_format = 'HDR'; r.filepath = os.path.join(out, name + '.hdr'); bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(r.filepath); W, H = im.size; a = np.empty(W * H * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(H, W, 4)[..., :3]  # bottom row first
    lum = a @ np.array([.2126, .7152, .0722]); j, i = np.unravel_index(np.argmax(lum), lum.shape)
    el, az = ((j + .5) / H - .5) * math.pi, ((i + .5) / W - .5) * math.tau
    el = math.radians(HIGH)
    json.dump(dict(sun=[math.cos(el) * math.cos(az), math.sin(el), math.cos(el) * math.sin(az)], peak=float(lum.max()), mean=float(lum[H // 2:].mean()), ground=float(lum[:H // 2].mean()), horizon=[float(v) for v in a[H // 2 + 6].mean(axis=0)]), open(os.path.join(out, name + '.json'), 'w'))
