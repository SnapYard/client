"""Works out the light on a landmark, and in the air around it, with Cycles. `node blender/build.mjs light:<pack>` runs it.

The scene is the place itself, as blender/dump-place.ts wrote it down: the ground, all that stands there, the sun and the sky,
in the meters of the landmark. Each kind of light is baked by itself ("layers"), in units where 1 is a white surface as bright
as a sky of brightness 1, so that they can be mixed anew in a second (`mix:<pack>`) without baking again:

  sky    the sky, and all its bounces
  sun    the sun's bounces only. Direct sun is not baked: the game draws it, with its moving shadows
  fire   lamps where the flames are
  stone  everything in the model that is made of the material `glow` or `lava`
  lit    where the sun falls straight in. The game draws no sun where it cannot, so none creeps through a crack
  open   how much of the sky can be seen
  shut   how much of what is round a point is the inside of something: such a point lies in a wall, and what it says is void

What gives light is every face made of `glow` (stone), every site named in FLAMES (fire) and every lamp in LAMPS (fire). A
module `<pack>_light.py` holds all that is said about one pack, in the landmark's own meters:

  ROOMS      its rooms, as boxes (x0, x1, y0, y1, z0, z1). Their light is kept finest
  WALLS      solid boxes for the insides of thick walls and roofs, so that no light creeps through cracks between stones
  OPENINGS   boxes cut out of WALLS: windows, slots, and whatever is set deep into a wall. Doorways need none if no wall fills them
  FLAMES     for a model that burns, how high its flame is, how big, its color and its strength in watts
  LAMPS      more lamps: where, how big, color, watts
  STRONGER   boxes in which FLAMES are so many times stronger
  LEAVE_OUT  models at the destination that cast no shadow and give no light here, for things that move or are taken away
  SAMPLES    rays for each texel, for each layer
  BOUNCES    optional: how often a layer's light is thrown on, 8 if nothing is said. With fewer, pools of light stay pools
  MIX        how strong each layer is, red, green and blue
  LIFT       optional: for a layer, (more, faint): light much fainter than `faint` comes out 1 + more times as strong
  DEEPEN     optional: for a layer, (power, middle): darker below `middle` and a little brighter above, the more so the greater the
             power. It parts pools of firelight from the dim between them, where bare physics fills a pale room evenly
  MOST       optional: the most light that a place gets from a layer, for the few that lie right beside a lamp: far past white
  FILL       optional: a little light that is everywhere, red, green and blue, for the color of the deepest shadow
  LOW, HIGH, CELLS   the block of air whose light is kept, and the size of its cells

What a model needs, for its light to come out clean:

  - Walls and roofs at least 20 cm thick, or a box in WALLS. Light finds every crack: stones that only touch let it through.
  - What a face is made of says how it is lit (blender/lightmap.py has the whole rule):
      `plastic`   big plain faces: walls, floors, ceilings, shafts. Their light is a picture
      `ornament`  whatever is carved, inlaid or raised, in faces up to half a meter. Their light is kept at their points
      `glow`      gives light, as strong as MIX says for stone
      `lava`      gives light like `glow`, redder. What it is painted with says how it runs (src/render/lava.ts)
      `flame`     moves in the game. Casts no shadow, and its light comes from FLAMES
      `cloth`     moves in the game, where the light in the air is what lights it. Casts a shadow where it hangs at rest
  - No two faces in the same place looking the same way. Set an ornament 1 cm or more in front of what it lies on.
  - Faces look outwards. One seen from behind counts as the inside of a wall: its light is thrown away and filled in from beside.
  - Rooms are closed but for real openings. The sky comes in by itself through any hole that goes right through. Leave the way
    of a door that moves open: the door is not in the bake.
  - Points have the plain colors of the stones, with no shadows painted in (`finish(..., ao=False)`).
  - The near model is `name@0` and the far one `name@1`, and `unwrap` lays both out together. A landmark may be several models
    in one place, such as a shell and what is in it: call `unwrap` once for each, and name each in the pack's `light`. They light
    each other, near ones with near ones and far with far. Other models of the pack have no light of their own: the light in the
    air is what lights them.

The rest, from the layout of the faces on, is worked out from the model as it is: nothing has to be done by hand when it changes.
To see it quickly: `FINE=0.06 node blender/build.mjs light:<pack>`, then `npm run scenes -- templeLight` for the temple.
`DEVICE=METAL` before either traces the rays on a Mac's graphics card, some six times as fast for a whole bake (`device` below)."""
import hashlib, json, math, os
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.kdtree import KDTree
import kit, lightmap, whose

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'public', 'assets')
KEEP = os.path.join(HERE, '.light')
LIGHTS = ('sky', 'sun', 'fire', 'stone')
SIDES = ((1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1))
up = lambda x, y, z: (x, -z, y)  # from the game's meters to Blender's


def device():
    """What traces the rays: the processor, or with `DEVICE=METAL` (or OPTIX, CUDA, HIP, ONEAPI) every graphics card of that kind."""
    kind = os.environ.get('DEVICE', 'CPU').upper()
    if kind == 'CPU': return 'CPU'
    p = bpy.context.preferences.addons['cycles'].preferences
    here = [k[0] for k in p.get_device_types(bpy.context) if k[0] != 'NONE']
    if kind not in here: raise SystemExit(f'DEVICE={kind}: this Blender has {", ".join(here) or "no graphics card"}. Leave DEVICE out for the processor')
    p.compute_device_type = kind
    p.refresh_devices()
    for d in p.devices: d.use = d.type == kind
    print('-- rays on ' + ', '.join(d.name for d in p.devices if d.use), flush=True)
    return 'GPU'


class Studio:
    def __init__(self, place):
        self.place, self.scene, self.surfaces, self.targets = place, bpy.context.scene, [], {}
        s = self.scene
        s.render.engine = 'CYCLES'
        s.render.threads_mode, s.render.threads = 'FIXED', int(os.environ.get('THREADS', 4))
        c = s.cycles
        c.device, c.use_adaptive_sampling, c.use_denoising = device(), False, False
        c.max_bounces = c.diffuse_bounces = 8
        c.sample_clamp_indirect, c.sample_clamp_direct = 12, 0
        c.caustics_reflective = c.caustics_refractive = False
        s.render.bake.margin, s.render.bake.use_clear = 0, True
        self.sky(); self.sun()

    # ---- what shines
    def sky(self):
        w = self.scene.world = bpy.data.worlds.new('sky'); w.use_nodes = True
        t = w.node_tree
        self.air = next(n for n in t.nodes if n.type == 'BACKGROUND')
        at, turn, self.painted = (t.nodes.new(k) for k in ('ShaderNodeTexCoord', 'ShaderNodeMapping', 'ShaderNodeTexEnvironment'))
        turn.inputs['Rotation'].default_value = (0, 0, self.place['turn'])
        self.painted.image = bpy.data.images.load(os.path.join(OUT, self.place['sky']['map'] + '.hdr'))
        self.painted.image.colorspace_settings.name = 'Non-Color'
        t.links.new(at.outputs['Generated'], turn.inputs['Vector']); t.links.new(turn.outputs[0], self.painted.inputs[0])

    def sun(self):
        place = self.place['sun']
        lamp = bpy.data.lights.new('sun', 'SUN')
        size = max(place['color'])
        lamp.color, lamp.angle = [v / size for v in place['color']], .009
        self.sunny = size
        self.sunlamp = ob = bpy.data.objects.new('sun', lamp)
        a, (x, y, z) = self.place['turn'], place['from']
        way = Vector(up(x * math.cos(a) - z * math.sin(a), y, x * math.sin(a) + z * math.cos(a)))
        ob.rotation_euler = way.to_track_quat('Z', 'Y').to_euler()
        self.scene.collection.objects.link(ob)

    def lamps(self, lamps):
        """Each is a place, how big it is, its color and its strength."""
        self.fires = []
        for at, size, color, power in lamps:
            lamp = bpy.data.lights.new('fire', 'POINT')
            lamp.shadow_soft_size, lamp.color = size, color
            ob = bpy.data.objects.new('fire', lamp); ob.location = up(*at)
            self.scene.collection.objects.link(ob); self.fires.append((lamp, power))

    # ---- what is lit
    def surface(self, name, glow=None, plain=None, paint=None, small=False):
        """A dull surface in the colors of its points, or in one color, or painted from above like the ground."""
        m = bpy.data.materials.new(name); m.use_nodes = True
        t = m.node_tree; t.nodes.clear()
        out, dull, bright, both = (t.nodes.new(k) for k in ('ShaderNodeOutputMaterial', 'ShaderNodeBsdfDiffuse', 'ShaderNodeEmission', 'ShaderNodeAddShader'))
        color = dull.inputs['Color']
        if plain: color.default_value = (*plain, 1)
        elif paint: self.painting(t, color, *paint)
        else:
            col = t.nodes.new('ShaderNodeVertexColor'); col.layer_name = 'Col'; t.links.new(col.outputs[0], color)
        bright.inputs['Color'].default_value = (*(glow or (0, 0, 0)), 1); bright.inputs['Strength'].default_value = 0
        t.links.new(dull.outputs[0], both.inputs[0]); t.links.new(bright.outputs[0], both.inputs[1])
        # For `shut`: white where the bake starts from, and past that only the backs of faces can be seen.
        path, face, ask, white, back = (t.nodes.new(k) for k in ('ShaderNodeLightPath', 'ShaderNodeNewGeometry', 'ShaderNodeMixShader', 'ShaderNodeBsdfDiffuse', 'ShaderNodeEmission'))
        white.inputs['Color'].default_value = (1, 1, 1, 1)
        t.links.new(face.outputs['Backfacing'], back.inputs['Strength'])
        t.links.new(path.outputs['Ray Depth'], ask.inputs[0]); t.links.new(white.outputs[0], ask.inputs[1]); t.links.new(back.outputs[0], ask.inputs[2])
        black = t.nodes.new('ShaderNodeBsdfDiffuse'); black.inputs['Color'].default_value = (0, 0, 0, 1)
        open_ = t.nodes.new('ShaderNodeMixShader')
        t.links.new(path.outputs['Ray Depth'], open_.inputs[0]); t.links.new(white.outputs[0], open_.inputs[1]); t.links.new(black.outputs[0], open_.inputs[2])
        image = t.nodes.new('ShaderNodeTexImage'); t.nodes.active = image
        self.surfaces.append(dict(material=m, tree=t, out=out, lit=both, shut=ask, open=open_, bright=bright, glows=bool(glow), image=image, small=small))
        return m

    def nothing(self):
        """What light goes through as if it were not there."""
        m = bpy.data.materials.new('nothing'); m.use_nodes = True
        t = m.node_tree; t.nodes.clear()
        out, clear, image = (t.nodes.new(k) for k in ('ShaderNodeOutputMaterial', 'ShaderNodeBsdfTransparent', 'ShaderNodeTexImage'))
        t.links.new(clear.outputs[0], out.inputs[0])
        return m

    def painting(self, t, color, side, half, middle, paint):
        im = bpy.data.images.new('ground', side, side); im.colorspace_settings.name = 'sRGB'
        rgb = np.asarray(paint, np.float32).reshape(side, side, 3) / 255
        im.pixels.foreach_set(np.concatenate([rgb, np.ones((side, side, 1), np.float32)], 2).ravel()); im.update()
        where, at, tex = (t.nodes.new(k) for k in ('ShaderNodeNewGeometry', 'ShaderNodeMapping', 'ShaderNodeTexImage'))
        # Back to the world's own directions, and from there to the tiles, whose rows run south.
        a = self.place['turn']; at.vector_type = 'POINT'
        k = .5 / half
        at.inputs['Rotation'].default_value = (0, 0, a); at.inputs['Scale'].default_value = (k, k, k)
        flip = t.nodes.new('ShaderNodeMapping'); flip.inputs['Scale'].default_value = (1, -1, 1); flip.inputs['Location'].default_value = (.5, .5, 0)
        x, _, z = middle
        off = t.nodes.new('ShaderNodeVectorMath'); off.operation = 'SUBTRACT'; off.inputs[1].default_value = up(x, 0, z)
        tex.image, tex.interpolation = im, 'Closest'
        t.links.new(where.outputs['Position'], off.inputs[0]); t.links.new(off.outputs[0], at.inputs[0]); t.links.new(at.outputs[0], flip.inputs[0])
        t.links.new(flip.outputs[0], tex.inputs[0]); t.links.new(tex.outputs[0], color)

    def mesh(self, name, points, faces, material):
        me = bpy.data.meshes.new(name); me.from_pydata([up(*p) for p in points], [], faces); me.materials.append(material); me.update()
        ob = bpy.data.objects.new(name, me); self.scene.collection.objects.link(ob)
        return ob

    def stand(self, models, lit, leave_out=()):
        """Everything that stands there, each made by its own recipe. The models of the landmark are given back, near and far."""
        plain = self.surface('plain')
        made = {'glow': self.surface('glow', glow=(1, .58, .16)), 'ornament': self.surface('ornament', small=True), 'rock': self.surface('rock', small=True), 'flame': self.nothing(), 'lava': self.surface('lava', glow=(1, .4, .08), plain=(.05, .02, .02))}
        for ob in models.values():
            for i, slot in enumerate(ob.data.materials): ob.data.materials[i] = made.get(slot.name.split('.')[0], plain)
        for s in self.place['sites']:
            source = models.get(s['model'] + '@0')
            if not source or s['model'] in leave_out: continue
            ob = bpy.data.objects.new(source.name, source.data)
            ob.matrix_world = kit.TO_BLENDER @ Matrix.Translation(s['at']) @ Matrix.Rotation(s['turn'], 4, 'Y') @ Matrix.Scale(s['scale'], 4) @ kit.TO_BLENDER.inverted()
            self.scene.collection.objects.link(ob)
        g = self.place['ground']
        i = g['indices']
        self.mesh('ground', np.asarray(g['positions']).reshape(-1, 3).tolist(), np.asarray(i).reshape(-1, 3).tolist(), self.surface('ground', paint=(g['side'], g['half'], g['middle'], g['paint'])))
        sand, far = self.place['sand'], 3000
        self.mesh('sand', [(-far, sand['y'], far), (far, sand['y'], far), (far, sand['y'], -far), (-far, sand['y'], -far)], [(0, 1, 2, 3)], self.surface('sand', plain=sand['color']))
        for n, p in enumerate(self.place['pieces']):
            key = tuple(p['color'])
            m = self.targets.get(key) or self.targets.setdefault(key, self.surface(f'piece {n}', plain=key))
            self.mesh('piece', p['corners'], [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], m)
        both = [[models[f'{site}@{k}'] for site in lit] for k in (0, 1)]
        for ob in both[0] + both[1]: self.scene.collection.objects.link(ob)
        return both

    def walls(self, boxes, inset=.045):
        """Fills solid walls in, or light would find its way through cracks that nobody sees."""
        m = self.surface('fill', plain=(.02, .02, .02))
        for x0, x1, y0, y1, z0, z1 in boxes:
            e = inset
            if min(x1 - x0, y1 - y0, z1 - z0) < 3 * e: continue
            x0, x1, y0, y1, z0, z1 = x0 + e, x1 - e, y0 + e, y1 - e, z0 + e, z1 - e
            p = [(x, y, z) for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)]
            self.mesh('fill', p, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], m)

    # ---- baking
    def switch(self, layer):
        """Lights only what belongs to a layer."""
        t, sky = self.scene.world.node_tree, self.air.inputs['Color']
        for l in list(sky.links): t.links.remove(l)
        if layer == 'sky': t.links.new(self.painted.outputs[0], sky)
        else: sky.default_value = (1, 1, 1, 1)
        self.air.inputs['Strength'].default_value = {'sky': self.place['sky']['strength'], 'open': 1}.get(layer, 0)
        self.sunlamp.data.energy = self.sunny if layer in ('sun', 'lit') else 0
        for lamp, power in self.fires: lamp.energy = power if layer == 'fire' else 0
        for s in self.surfaces:
            s['tree'].links.new(s[layer if layer in ('open', 'shut') else 'lit'].outputs[0], s['out'].inputs[0])
            s['bright'].inputs['Strength'].default_value = 10 if s['glows'] and layer == 'stone' else 0
        self.scene.cycles.max_bounces = self.scene.cycles.diffuse_bounces = 1 if layer in ('open', 'shut') else self.bounces.get(layer, 8)

    def bake(self, ob, layer, wide, high, samples):
        """The light on an object, bottom row first, with whether each texel is on it."""
        im = bpy.data.images.new('bake', wide, high, alpha=True, float_buffer=True)
        im.colorspace_settings.name = 'Non-Color'
        # Faces lit at their points have no place in this picture, and get one that nobody looks at.
        self.spare = getattr(self, 'spare', None) or bpy.data.images.new('spare', 4, 4)
        for s in self.surfaces: s['image'].image = self.spare if s['small'] else im
        self.switch(layer)
        self.scene.cycles.samples = samples
        for o in self.scene.objects: o.select_set(o is ob)
        bpy.context.view_layer.objects.active = ob
        bpy.ops.object.bake(type='DIFFUSE', pass_filter={'sun': {'INDIRECT'}, 'lit': {'DIRECT'}}.get(layer, {'DIRECT', 'INDIRECT'}), margin=0, use_clear=True)
        a = np.empty(wide * high * 4, np.float32); im.pixels.foreach_get(a)
        bpy.data.images.remove(im)
        return a.reshape(high, wide, 4)

    def specks(self, at, facing, half=.004, off=.004):
        """A speck at each point, facing its way, that nothing else sees. Side by side they are baked like any surface."""
        n = len(at)
        wide = math.ceil(math.sqrt(n)); high = math.ceil(n / wide)
        turn = lambda v: np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1).astype(np.float64)
        o = turn(facing); o /= np.linalg.norm(o, axis=1)[:, None]
        a = np.cross(o, np.where(np.abs(o[:, 2:]) < .8, (0, 0, 1), (1, 0, 0))); a /= np.linalg.norm(a, axis=1)[:, None]
        b, middle = np.cross(o, a), turn(at) + o * off
        co = np.stack([middle + (a * p + b * q) * half for p, q in ((-1, -1), (1, -1), (1, 1), (-1, 1))], 1)
        me = bpy.data.meshes.new('specks')
        me.vertices.add(n * 4); me.vertices.foreach_set('co', co.astype(np.float32).ravel())
        me.loops.add(n * 4); me.loops.foreach_set('vertex_index', np.arange(n * 4, dtype=np.int32))
        me.polygons.add(n); me.polygons.foreach_set('loop_start', np.arange(0, n * 4, 4, dtype=np.int32))
        uv, i = me.uv_layers.new(name='light'), np.arange(n)
        x, y = i % wide, i // wide
        square = np.stack([np.stack([(x + p) / wide, (y + q) / high], 1) for p, q in ((0, 0), (1, 0), (1, 1), (0, 1))], 1)
        uv.data.foreach_set('uv', square.astype(np.float32).ravel())
        self.speck = getattr(self, 'speck', None) or self.surface('speck', plain=(1, 1, 1))
        me.materials.append(self.speck); me.update(calc_edges=True); me.validate()
        ob = bpy.data.objects.new('specks', me); self.scene.collection.objects.link(ob)
        for see in ('visible_camera', 'visible_diffuse', 'visible_glossy', 'visible_transmission', 'visible_shadow', 'visible_volume_scatter'): setattr(ob, see, False)
        return ob, wide, high

    def denoise(self, pixels):
        """Smooths what is left of the grain, keeping the edges of shadows."""
        high, wide = pixels.shape[:2]
        im = bpy.data.images.new('grain', wide, high, alpha=True, float_buffer=True); im.colorspace_settings.name = 'Non-Color'
        im.pixels.foreach_set(np.concatenate([pixels, np.ones((high, wide, 1), np.float32)], 2).astype(np.float32).ravel()); im.update()
        path = os.path.join(KEEP, 'grain.exr')
        s, r = self.scene, self.scene.render
        im.filepath_raw, im.file_format = path, 'OPEN_EXR'; im.save()
        bpy.data.images.remove(im)
        im = bpy.data.images.load(path); im.colorspace_settings.name = 'Non-Color'
        t = bpy.data.node_groups.new('smooth', 'CompositorNodeTree')
        t.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor')
        a, d, o = t.nodes.new('CompositorNodeImage'), t.nodes.new('CompositorNodeDenoise'), t.nodes.new('NodeGroupOutput')
        a.image = im; d.inputs['HDR'].default_value = True
        t.links.new(a.outputs[0], d.inputs[0]); t.links.new(d.outputs[0], o.inputs[0])
        s.compositing_node_group = t; s.view_settings.view_transform = 'Raw'
        if not s.camera: s.camera = bpy.data.objects.new('eye', bpy.data.cameras.new('eye')); s.collection.objects.link(s.camera)
        r.resolution_x, r.resolution_y, r.resolution_percentage = wide, high, 100
        r.image_settings.file_format, r.image_settings.color_depth = 'OPEN_EXR', '32'
        r.filepath = os.path.join(KEEP, 'smooth.exr'); s.cycles.samples = 1
        for l in s.view_layers: l.use = False
        bpy.ops.render.render(write_still=True)
        for l in s.view_layers: l.use = True
        s.compositing_node_group = None; bpy.data.node_groups.remove(t); bpy.data.images.remove(im)
        im = bpy.data.images.load(r.filepath); im.colorspace_settings.name = 'Non-Color'
        out = np.empty(wide * high * 4, np.float32); im.pixels.foreach_get(out); bpy.data.images.remove(im)
        return np.maximum(0, out.reshape(high, wide, 4)[..., :3])


def cut(box, hole):
    """What is left of a solid box around a hole in it, as boxes."""
    if any(hole[k] >= box[k + 1] or hole[k + 1] <= box[k] for k in (0, 2, 4)): return [box]
    out, box = [], list(box)
    for axis in range(3):
        for side in (0, 1):
            k, h = axis * 2 + side, hole[axis * 2 + side]
            if h > box[k] if side == 0 else h < box[k]:
                part = box[:]; part[k ^ 1] = h; out.append(tuple(part)); box[k] = h
    return out


def spread(pixels, known, rounds=None):
    """Fills what is not known from the nearest texels that are, a ring at a time."""
    pixels, known = np.where(known[..., None], pixels, 0).astype(np.float32), known.copy()
    n = 0
    while not known.all() and (rounds is None or n < rounds):
        total, count = np.zeros_like(pixels), np.zeros(known.shape, np.float32)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (1, -1), (-1, 1), (-1, -1)):
            k = np.roll(known, (dy, dx), (0, 1))
            if dy: k[0 if dy > 0 else -1] = False
            if dx: k[:, 0 if dx > 0 else -1] = False
            total += np.roll(pixels, (dy, dx), (0, 1)) * k[..., None]; count += k
        new = ~known & (count > 0)
        if not new.any(): break
        pixels[new] = total[new] / count[new][:, None]; known |= new; n += 1
    return pixels


def grid(low, high, cell):
    n = [round((b - a) / c) for a, b, c in zip(low, high, cell)]
    z, y, x = np.meshgrid(*(np.arange(k) + .5 for k in n[::-1]), indexing='ij')
    return n, np.stack([low[0] + x * cell[0], low[1] + y * cell[1], low[2] + z * cell[2]], -1).reshape(-1, 3).astype(np.float32)


def flames(place, plan):
    """A lamp in everything at the destination that burns."""
    out = []
    for s in place['sites']:
        if s['model'] not in plan.FLAMES or s['model'] in plan.LEAVE_OUT: continue
        high, size, color, watts = plan.FLAMES[s['model']]
        x, y, z = s['at']
        for (x0, x1, y0, y1, z0, z1), more in plan.STRONGER:
            if x0 < x < x1 and y0 - 1 < y < y1 and z0 < z < z1: watts *= more
        out.append(((x, y + high * s['scale'], z), size * s['scale'], color, watts))
    return out


def even(at, facing, apart, known, layers):
    """Smooths what is left of the grain at points, each with those beside it that face its way, and gives points in the dark
    inside of something the light of the nearest that are not."""
    tree, where = KDTree(max(1, int(known.sum()))), np.flatnonzero(known)
    for i in where: tree.insert(at[i], i)
    tree.balance()
    if not len(where): return layers
    beside, weight = np.zeros((len(at), 10), np.int64), np.zeros((len(at), 10), np.float32)
    for i in range(len(at)):
        found = tree.find_n(at[i], 10)
        if not known[i]: beside[i, 0], weight[i, 0] = found[0][1], 1; continue
        for n, (_, j, far) in enumerate(found):
            same = float(facing[i] @ facing[j])
            if same > .8: beside[i, n], weight[i, n] = j, math.exp(-(far / apart[i]) ** 2) * (same - .8) * 5
    weight /= np.maximum(weight.sum(1), 1e-6)[:, None]
    return {name: (v[beside] * weight[..., None]).sum(1) for name, v in layers.items()}


def fingerprint(ob):
    """A model told in a few letters: its shape, and where its faces and points lie in the pictures."""
    h = hashlib.sha1()
    for data, what, n, kind in ((ob.data.vertices, 'co', 3, np.float32), (ob.data.loops, 'vertex_index', 1, np.int32)):
        a = np.empty(len(data) * n, kind); data.foreach_get(what, a); h.update(np.round(a, 4).tobytes())
    for a in lightmap.LAID[ob.name][:3]: h.update(np.round(np.asarray(a, np.float64), 4).tobytes())
    return np.array(h.hexdigest())


def bake(pack, build, plan):
    """Bakes every layer and keeps them in blender/.light, for `lightfile` to mix. `ONLY_LIT=temple` bakes that model alone and
    keeps the rest, and the air, from the last bake: for a change that throws no light on them. Kept models must not have changed."""
    import time
    os.makedirs(KEEP, exist_ok=True)
    with open(os.path.join(HERE, 'place.json')) as f: place = json.load(f)
    fine, small = float(os.environ.get('FINE', 1)), float(os.environ.get('SIZE', 1))
    lightmap.LAID.clear(); lightmap.WHOLE.clear(); build()
    made = whose.stamp(os.path.join(KEEP, pack + '.glb'))  # build() has just written it
    models = {ob.name: ob for ob in kit.DONE}
    for name, mesh in lightmap.WHOLE.items(): models[name].data = mesh
    s = Studio(place)
    s.bounces = getattr(plan, 'BOUNCES', {})
    near, far = s.stand(models, place['lit'], plan.LEAVE_OUT)
    boxes = list(plan.WALLS)
    for hole in plan.OPENINGS: boxes = [b for box in boxes for b in cut(box, hole)]
    s.walls(boxes); s.lamps(flames(place, plan) + plan.LAMPS)
    prints = {'print ' + ob.name: fingerprint(ob) for ob in near + far}
    only, path = [n for n in os.environ.get('ONLY_LIT', '').split(',') if n], os.path.join(KEEP, pack + '.npz')
    lit_now = only or place['lit']
    out, started = {}, time.time()
    if only:
        assert set(only) <= set(place['lit']), f'no such model in {place["lit"]}'
        with np.load(path) as old: out = {k: old[k] for k in old.files}
        for ob in near + far:
            site = ob.name.split('@')[0]
            if site not in only and str(out.get('print ' + ob.name)) != str(prints['print ' + ob.name]): raise SystemExit(f'{ob.name} is not as it was baked: bake everything')
    out.update(prints, model=np.array(made))
    def layer(ob, name, w, h, samples):
        t = time.time(); a = s.bake(ob, name, w, h, max(4, round(samples * fine)))
        print(f'-- {ob.name} {name}: {time.time() - t:.0f}s, {np.nanmean(a[..., :3]):.3f} on average', flush=True)
        return np.nan_to_num(a, nan=0, posinf=0, neginf=0)
    # The far models are baked by themselves, for their walls lie just inside the near ones'.
    shot, dots = {}, {}
    for group, others, samples in ((far, near, .5), (near, far, 1)):
        for ob in others: ob.hide_render = True
        for ob in group: ob.hide_render = False
        for ob in group:
            if ob.name.split('@')[0] not in lit_now: continue
            size, at, facing, apart = lightmap.LAID[ob.name]
            res = int(size * small)
            shut = layer(ob, 'shut', res, res, 24)
            known = (shut[..., 3] > .5) & (shut[..., 0] < .3)
            shot[ob.name] = known, layer(ob, 'lit', res, res, 48)[..., 0] > .004, {name: layer(ob, name, res, res, plan.SAMPLES[name] * samples)[..., :3] for name in LIGHTS}
            if not len(at): dots[ob.name] = np.zeros(0, bool), {name: np.zeros((0, 3), np.float32) for name in LIGHTS}; continue
            p, w, h = s.specks(at, facing); p.name = ob.name + ' points'
            read = lambda name, n: layer(p, name, w, h, n)[..., :3].reshape(-1, 3)[:len(at)]
            known, lit = read('shut', 32)[:, 0] < .3, read('lit', 48)[:, 0] > .004
            # Nothing knows the neighbors of a point as well as the picture's smoothing does, so points get more rays.
            dots[ob.name] = lit, even(at, facing, apart, known, {name: read(name, plan.SAMPLES[name] * samples * 1.5) for name in LIGHTS})
            bpy.data.objects.remove(p)
    if not only:
        n, points = grid(plan.LOW, plan.HIGH, plan.CELLS)
        ob, w, h = s.specks(np.repeat(points, 6, 0), np.tile(np.array(SIDES, np.float64), (len(points), 1)), .02, .02)
        ob.name = 'air'
        for name in ('shut', 'open') + LIGHTS:
            a = layer(ob, name, w, h, {'shut': 32, 'open': 256}.get(name, 1.5 * plan.SAMPLES.get(name, 0) / fine ** .5))[..., :3].reshape(-1, 3)[:len(points) * 6]
            out['air ' + name] = a.reshape(n[2], n[1], n[0], 6, 3).astype(np.float16)
    for site in lit_now:
        both = [shot[f'{site}@{k}'] for k in (0, 1)]
        known = both[0][0] | both[1][0]
        out[site + ' known'], out[site + ' lit'] = known, both[0][0] & both[0][1] | both[1][0] & both[1][1]
        for name in LIGHTS:
            pixels = np.zeros((*known.shape, 3), np.float32)
            for k, _, layers in both: pixels[k] = layers[name][k]
            out[f'{site} map {name}'] = s.denoise(spread(pixels, known, 12)).astype(np.float16)
            out[f'{site} points {name}'] = np.concatenate([dots[f'{site}@{k}'][1][name] for k in (0, 1)]).astype(np.float16)
        out[site + ' points lit'] = np.concatenate([dots[f'{site}@{k}'][0] for k in (0, 1)])
    np.savez(path, **out)
    print(f'-- baked in {time.time() - started:.0f}s', flush=True)
