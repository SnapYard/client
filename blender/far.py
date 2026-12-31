"""Writes, beside a pack's models, the ones it is seen as from afar in a file of their own: <pack>-far.glb. The game starts a
destination with that file and fetches the whole pack as somebody comes near. It copies what pack.py made byte for byte, and
leaves the pack's own file as it is. It needs nothing but Python, so `python3 blender/far.py <pack>` works too."""
import json, os, struct, sys

FAR = '@1'
MESHOPT = 'EXT_meshopt_compression'


def _name(node): return node.get('extras', {}).get('name', node.get('name', ''))


def far_of(path):
    """Writes the far models of the packed GLB at `path`, those called `<name>@1`, to `<path>-far.glb`, and says where that is."""
    with open(path, 'rb') as f: raw = f.read()
    if raw[:4] != b'glTF': raise ValueError(f'{path} is not a GLB')
    jlen = struct.unpack_from('<I', raw, 12)[0]
    gltf = json.loads(raw[20:20 + jlen].decode('utf-8'))
    start = 20 + jlen + 8
    views, accessors, meshes, nodes, data, plain = [], [], [], [], bytearray(), 0

    def view(i):
        nonlocal plain
        v = json.loads(json.dumps(gltf['bufferViews'][i]))
        ext = v.get('extensions', {}).get(MESHOPT)
        if not ext: raise ValueError(f'{path} is not packed: write it with kit.export')
        chunk = raw[start + ext['byteOffset']:start + ext['byteOffset'] + ext['byteLength']]
        ext['byteOffset'] = len(data)
        data.extend(chunk)
        while len(data) % 4: data.append(0)
        v['byteOffset'] = plain
        plain += (v['byteLength'] + 3) & ~3
        views.append(v)
        return len(views) - 1

    def accessor(i):
        a = dict(gltf['accessors'][i])
        if 'sparse' in a: raise ValueError(f'{path} is not packed: write it with kit.export')
        a['bufferView'] = view(a['bufferView'])
        accessors.append(a)
        return len(accessors) - 1

    def mesh(i):
        m = json.loads(json.dumps(gltf['meshes'][i]))
        for p in m['primitives']:
            p['attributes'] = {k: accessor(a) for k, a in p['attributes'].items()}
            if 'indices' in p: p['indices'] = accessor(p['indices'])
        meshes.append(m)
        return len(meshes) - 1

    def node(i):
        n = dict(gltf['nodes'][i])
        if 'mesh' in n: n['mesh'] = mesh(n['mesh'])
        # A place is kept for it before its children take theirs, so that it comes first, as in the pack.
        at = len(nodes)
        nodes.append(n)
        if 'children' in n: n['children'] = [node(c) for c in n['children']]
        return at

    scene = gltf['scenes'][gltf.get('scene', 0)]
    top = [node(i) for i in scene.get('nodes', []) if _name(gltf['nodes'][i]).endswith(FAR)]
    out = {'asset': gltf['asset'], 'scene': 0, 'scenes': [{'name': scene.get('name', 'Scene'), **({'nodes': top} if top else {})}]}
    if top:
        out.update(nodes=nodes, meshes=meshes, accessors=accessors, bufferViews=views,
                   buffers=[{'byteLength': len(data)}, {'byteLength': plain, 'extensions': {MESHOPT: {'fallback': True}}}])
        for key in ('materials', 'extensionsUsed', 'extensionsRequired'):
            if key in gltf: out[key] = gltf[key]
    text = json.dumps(out, separators=(',', ':')).encode('utf-8')
    text += b' ' * (-len(text) % 4)
    chunks = struct.pack('<II', len(text), 0x4E4F534A) + text
    if top: chunks += struct.pack('<II', len(data), 0x004E4942) + bytes(data)
    to, part = path[:-4] + '-far.glb', path[:-4] + '-far.part.glb'
    # It takes its place only when it is whole: a game may be reading the old one.
    with open(part, 'wb') as f: f.write(b'glTF' + struct.pack('<II', 2, 12 + len(chunks)) + chunks)
    os.replace(part, to)
    return to


if __name__ == '__main__':
    assets = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'assets')
    for pack in sys.argv[1:]:
        made = far_of(os.path.join(assets, pack + '.glb'))
        print(f'{os.path.basename(made)}: {os.path.getsize(made)} bytes')
