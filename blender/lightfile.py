"""Mixes the layers that bake.py kept, and writes them small enough to send: `<name>.light` files, which src/render/baked/
reads. `node blender/build.mjs mix:<pack>` does only this, in seconds, after a change to how strong each layer is.

A file is the letters LITE, the length of a header (4 bytes, low first), the header as JSON, then bytes that zlib squeezed.

  map  The light on surfaces, only for the texels that show. First which those are, a bit each, row by row. Then its brightness Y at
       half the size each way, in steps of log2(1 + a * Y) * k, about 1.4% each, which even in the dark is too fine to see as bands.
       Then at a quarter of the size its color, log2(red / Y) and log2(blue / Y), `hue` steps to a doubling: an eye sees where
       light ends far better than where its color does. Then at half the size a bit for each texel that the sun can reach, and at
       a quarter how much of the light is the fires', 0 to `parts`: that part breathes. Last, at the full size, how far Y is from
       what the half size says when it is spread smoothly, in steps of `fine` of the above, a byte each: nearly all of them 0, but
       at the edges of shadows. Each number of a picture is written as how far it is from a guess, folded to 0, -1, 1, -2 ...
  points  The light at points, one after the other, each beside those near it: brightness, its two colors, how much of it is the
       fires', and a bit each for the sun. All as above.
  air  A grid of cells. For each of six ways out (+x -x +y -y +z -z) four pictures of all of them: brightness and the two
       colors as above, and how much of the sky a side facing that way sees, 0 to 127. Then how much of the light in each cell
       is the fires'. Each layer of the block is a picture.

The guess comes from the neighbors to the left, above, and above to the left: the lesser of the first two, the greater, or
left + above - corner, whichever lies between. Without the corner it is the middle of the two, with one of them that one, and
with none the last number before. Numbers that had all three come first, then the others: the low bytes of all, then the high."""
import json, os, struct, zlib
import numpy as np
import whose
from bake import KEEP, LIGHTS, OUT, grid
from lightmap import WIDE

A, K, HUE, FINE, PARTS = 64, 48, 16, 4, 8
# At points the light runs evenly from one to the next, so that steps of 4%, and of 9% in color, cannot be seen there.
K_POINTS, HUE_POINTS, PARTS_POINTS = 16, 8, 4
LUMA = np.array([.2126, .7152, .0722], np.float32)


MADE = {}  # what is written and waits to take its place


def write(name, header, raw):
    head = json.dumps(header, separators=(',', ':')).encode()
    path = os.path.join(KEEP, name + '.light')
    with open(path, 'wb') as f: f.write(b'LITE' + struct.pack('<I', len(head)) + head + zlib.compress(raw, 9))
    MADE[path] = os.path.join(OUT, name + '.light')
    print(f'-- {name}.light: {os.path.getsize(path) / 1024:.0f} KB', flush=True)


def plane(v, used):
    """A picture of whole numbers as bytes: see the top."""
    v = v.astype(np.int32)
    V, U = np.pad(v, ((1, 0), (1, 0))), np.pad(used, ((1, 0), (1, 0)))
    left, above, corner = V[1:, :-1], V[:-1, 1:], V[:-1, :-1]
    l, a, c = U[1:, :-1], U[:-1, 1:], U[:-1, :-1]
    last = np.zeros_like(v); last[used] = np.concatenate([[0], v[used][:-1]])
    all_ = np.clip(left + above - corner, np.minimum(left, above), np.maximum(left, above))
    off = v - np.where(l & a, np.where(c, all_, (left + above) >> 1), np.where(l, left, np.where(a, above, last)))
    fold = np.where(off < 0, -2 * off - 1, 2 * off).astype(np.uint16)
    good = l & a & c
    fold = np.concatenate([fold[used & good], fold[used & ~good]])
    return (fold & 255).astype(np.uint8).tobytes() + (fold >> 8).astype(np.uint8).tobytes()


def hue(part, y, steps): return np.clip(np.rint(np.log2((part + 1e-3) / (y + 1e-3)) * steps), -127, 127)


def halve(pixels, used):
    h, w = used.shape
    k = used.reshape(h // 2, 2, w // 2, 2).astype(np.float32)
    n = k.sum((1, 3))
    return (pixels.reshape(h // 2, 2, w // 2, 2, -1) * k[..., None]).sum((1, 3)) / np.maximum(n, 1)[..., None], n > 0


def smooth(half, some):
    """A picture at twice the size, each texel from the four round it that count, the nearest most: 9, 3, 3 and 1 parts of 16."""
    h, w = half.shape
    v, k = np.pad(half * some, 1).astype(np.float32), np.pad(some, 1).astype(np.float32)
    y, x = np.arange(h * 2) // 2 + 1, np.arange(w * 2) // 2 + 1
    dy, dx = np.arange(h * 2) % 2 * 2 - 1, np.arange(w * 2) % 2 * 2 - 1
    total, much = 0, 0
    for a, wy in ((0, 3), (1, 1)):
        for b, wx in ((0, 3), (1, 1)):
            at = np.ix_(y + dy * a, x + dx * b)
            total, much = total + v[at] * wy * wx, much + k[at] * wy * wx
    return total / np.maximum(much, 1)


def part(fire, whole, parts=PARTS):
    """How much of the light is the fires', 0 to `parts`."""
    return np.rint(np.clip(fire @ LUMA / np.maximum(whole @ LUMA, 1e-4), 0, 1) * parts)


def put_map(name, pixels, fire, used, lit, extra):
    h, w = used.shape
    small, some = halve(pixels, used)
    y = np.log2(1 + A * (pixels @ LUMA)) * K
    rough = np.rint(halve(y[..., None], used)[0][..., 0]).astype(np.int32)
    off = (y - smooth(rough, some)) / FINE
    # What is hardly anything is nothing, or grain would take more room than shadows.
    off = np.where(np.abs(off) < .7, 0, np.clip(np.rint(off), -127, 127)).astype(np.int8)
    raw = np.packbits(used).tobytes() + plane(rough, some)
    glow, calm = halve(halve(fire, used)[0], some)
    tiny = halve(small, some)[0]
    for c in (0, 2): raw += plane(hue(tiny[..., c], tiny @ LUMA, HUE), calm)
    raw += np.packbits(lit).tobytes() + plane(part(glow, tiny), calm)
    write(name, {'kind': 'map', 'size': [w, h], 'a': A, 'k': K, 'hue': HUE, 'parts': PARTS, 'fine': FINE, **extra}, raw + off[used].tobytes())


def put_points(name, light, fire, lit, extra):
    n = len(light)
    rows = max(1, -(-n // WIDE))
    pad = lambda v: np.concatenate([v, np.zeros((rows * WIDE - n, *v.shape[1:]), v.dtype)])
    light, fire, lit = pad(light), pad(fire), pad(lit)
    line, every, y = lambda v: plane(v[None], every), np.ones((1, len(light)), bool), light @ LUMA
    raw = line(np.rint(np.log2(1 + A * y) * K_POINTS)) + line(hue(light[:, 0], y, HUE_POINTS)) + line(hue(light[:, 2], y, HUE_POINTS)) + line(part(fire, light, PARTS_POINTS))
    write(name, {'kind': 'points', 'size': [WIDE, rows], 'a': A, 'k': K_POINTS, 'hue': HUE_POINTS, 'parts': PARTS_POINTS, **extra}, raw + np.packbits(lit).tobytes())


def put_air(name, light, fire, open_, n, plan, extra):
    k, steps, raw = 16, 8, b''
    every = np.ones(light.shape[1:3], bool)
    layers = lambda v: b''.join(plane(v[z], every) for z in range(n[2]))
    for side in range(6):
        rgb = light[..., side, :]
        y = rgb @ LUMA
        for v in (np.rint(np.log2(1 + A * y) * k), hue(rgb[..., 0], y, steps), hue(rgb[..., 2], y, steps), np.rint(open_[..., side] * 127)): raw += layers(v)
    raw += layers(part(fire.mean(-2), light.mean(-2)))
    write(name, {'kind': 'air', 'size': n, 'low': plan.LOW, 'high': plan.HIGH, 'a': A, 'k': k, 'hue': steps, 'parts': PARTS, **extra}, raw)


def pool(k): return k.reshape(k.shape[0] // 2, 2, k.shape[1] // 2, 2).any((1, 3))


def grade(light, plan, name):
    """A layer as the painter wants it: see LIFT, DEEPEN and MOST in bake.py. It goes by how bright a place is and nothing else, so that
    the picture, the points and the air still agree wherever they meet."""
    y = light @ LUMA
    more, faint = getattr(plan, 'LIFT', {}).get(name, (0, 1))
    power, middle = getattr(plan, 'DEEPEN', {}).get(name, (0, 1))
    light = light * np.minimum(1, getattr(plan, 'MOST', np.inf) / np.maximum(light.max(-1), 1e-5))[..., None]
    return light * (1 + more * np.exp(-y / faint))[..., None] * np.minimum((np.maximum(y, 1e-5) / middle) ** power, 1.4)[..., None]


def layers(pack):
    """What the last bake kept, and the stamp of the model that it was baked from: None if that was before stamps were kept."""
    kept = np.load(os.path.join(KEEP, pack + '.npz'))
    return kept, int(kept['model']) if 'model' in kept else None


def mix(pack, info, plan, models):
    """Writes the light of a pack whose `.glb` is `models`, and puts it all in place together. It writes nothing if the kept layers
    were baked from another model."""
    kept, baked = layers(pack)
    place = lambda name: os.path.join(OUT, name + '.light')
    places = {place(info['air']): b''}
    for of in info['of']: places.update({place(of['map'][0]): np.packbits(kept[of['site'] + ' known'][::-1]).tobytes(), place(of['map'][1]): b'', place(of['points']): b''})
    wrong = whose.why_not(pack, models, baked, places)
    if wrong: raise SystemExit(wrong)
    extra = {'model': whose.stamp(models)}
    with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'place.json')) as f: extra['turn'] = json.load(f)['turn']
    tint = {name: np.array(plan.MIX[name], np.float32) for name in LIGHTS}
    def light(what):
        each = {name: grade(kept[f'{what} {name}'].astype(np.float32), plan, name) * tint[name] for name in LIGHTS}
        return sum(each.values()) + np.array(getattr(plan, 'FILL', (0, 0, 0)), np.float32), each['fire']
    for of in info['of']:
        site = of['site']
        # What comes first in Blender is the bottom row, and in the game the top one.
        pixels, fire = (v[::-1] for v in light(site + ' map'))
        known, lit = kept[site + ' known'][::-1], pool(kept[site + ' lit'][::-1])
        full, half = of['map']
        put_map(full, pixels, fire, known, lit, extra)
        small, some = halve(pixels, known)
        put_map(half, small, halve(fire, known)[0], some, pool(lit), extra)
        put_points(of['points'], *light(site + ' points'), kept[site + ' points lit'], extra)
    n, _ = grid(plan.LOW, plan.HIGH, plan.CELLS)
    air, fire = light('air')
    open_, shut = kept['air open'].astype(np.float32)[..., 0], kept['air shut'].astype(np.float32)[..., 0].mean(-1)
    whole = fill(np.concatenate([air, open_[..., None], fire], -1).reshape(*shut.shape, 42), shut < .3).reshape(*shut.shape, 6, 7)
    put_air(info['air'], whole[..., :3], whole[..., 4:], whole[..., 3], n, plan, extra)
    MADE[models] = os.path.join(OUT, pack + '.glb')
    for made, place in MADE.items():
        if made != place: os.replace(made, place)
    MADE.clear()


def fill(cells, known):
    """Cells inside walls say what the nearest cells outside them do."""
    cells, known = np.where(known[..., None], cells, 0).astype(np.float32), known.copy()
    while not known.all():
        total, count = np.zeros_like(cells), np.zeros(known.shape, np.float32)
        for axis in range(3):
            for way in (1, -1):
                k = np.roll(known, way, axis); edge = [slice(None)] * 3; edge[axis] = 0 if way > 0 else -1; k[tuple(edge)] = False
                total += np.roll(cells, way, axis) * k[..., None]; count += k
        new = ~known & (count > 0)
        if not new.any(): break
        cells[new] = total[new] / count[new][:, None]; known |= new
    return cells
