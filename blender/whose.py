"""Whether the layers that a bake kept belong to a model as it is now. Light that was baked from other models lies in the wrong
places, and nothing else would notice: the game trusts what the `.light` files say of the model they are for. Plain Python, so that
it can be tested without Blender."""
import json, os, struct, zlib


def stamp(path):
    """A model file told in one number: what each `.light` file says of the model it is for."""
    with open(path, 'rb') as f: return zlib.crc32(f.read())


def light(path):
    """The model that a `.light` file is for, and what it holds."""
    with open(path, 'rb') as f: b = f.read()
    n = struct.unpack('<I', b[4:8])[0]
    return json.loads(b[8:8 + n])['model'], zlib.decompress(b[8 + n:])


def which(waiting, placed, baked):
    """The model file to mix kept layers for. A bake that ended before its light was mixed leaves its models `waiting` beside the
    layers: they are the ones, if they are what the layers were baked from. One that ended even before it kept its layers leaves
    models that have none."""
    return waiting if baked is not None and os.path.exists(waiting) and stamp(waiting) == baked else placed


def why_not(pack, models, baked, places):
    """Why the kept layers of a pack cannot be mixed for the file `models`, in a plain sentence, or None if they can.

    `baked` is the stamp of the model they were baked from. A bake from before that was kept has None. Then the `.light` files
    in place tell: they must be for this very model, and mixed from these very layers. `places` has every one of them, and what
    it starts with if it is a picture that came from these layers: which of its texels show, which no mixing changes."""
    now, again = stamp(models), f'Bake it again: node blender/build.mjs light:{pack}'
    if baked is not None:
        return None if baked == now else f'{pack}.glb is not the model that the light kept on this computer was baked from. {again}'
    for path, start in places.items():
        if not os.path.exists(path): return f'Nothing says which model the light kept on this computer was baked from, and {os.path.basename(path)} is missing. {again}'
        model, raw = light(path)
        if model != now: return f'{pack}.glb has changed since {os.path.basename(path)} was made. {again}'
        if not raw.startswith(start): return f'{os.path.basename(path)} was not made from the light kept on this computer. {again}'
    return None
