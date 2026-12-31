"""Post-processes exported GLBs with vertex-fetch ordering, 8-bit octahedral normals, 8-bit vertex colors and meshopt."""
import ctypes, json, struct
import numpy as np
from io_scene_gltf2.io.exp.meshopt import ENCODE_EXP_SHARED_VECTOR, EXP_FILTER_BITS, MeshoptEncoder

_ENC = None

def _encoder():
    global _ENC
    if _ENC is None:
        settings = {'gltf_meshopt_extension': 'EXT_meshopt_compression'}
        MeshoptEncoder.load_library(settings)
        _ENC = settings['meshopt_encoder']
    return _ENC

_CTYPE = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
_COMPS = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}

def _read_accessor(gltf, bin_data, acc_idx):
    acc = gltf['accessors'][acc_idx]
    bv = gltf['bufferViews'][acc['bufferView']]
    dtype = _CTYPE[acc['componentType']]
    comps = _COMPS[acc['type']]
    count = acc['count']
    off = bv.get('byteOffset', 0) + acc.get('byteOffset', 0)
    stride = bv.get('byteStride', comps * np.dtype(dtype).itemsize)
    if stride == comps * np.dtype(dtype).itemsize:
        arr = np.frombuffer(bin_data, dtype=dtype, count=count * comps, offset=off).reshape(count, comps)
        return np.ascontiguousarray(arr)
    raw = np.frombuffer(bin_data, dtype=np.uint8, count=count * stride, offset=off).reshape(count, stride)
    return np.ascontiguousarray(raw[:, :comps * np.dtype(dtype).itemsize].copy().view(dtype).reshape(count, comps))

def _encode_verts(enc, data, count, stride):
    bound = enc.encodeVertexBufferBound(count, stride)
    buf = (ctypes.c_ubyte * bound)()
    written = enc.encodeVertexBuffer(buf, bound, data.ctypes.data, count, stride)
    return bytes(buf[:written])

def pack_glb(path, copies={}):
    """Repacks an uncompressed GLB in place with vertex-fetch ordering, quantized normals/colors and EXT_meshopt_compression.
    `copies` says for a model which of its things stand in other places too (COPIES in lightmap.py): it gets a list of them, as points."""
    raw = open(path, 'rb').read()
    jlen = struct.unpack_from('<I', raw, 12)[0]
    gltf = json.loads(raw[20:20 + jlen].decode('utf-8'))
    boff = 20 + jlen
    blen = struct.unpack_from('<I', raw, boff)[0]
    bin_data = memoryview(raw)[boff + 8:boff + 8 + blen]

    enc = _encoder()
    new_bin = bytearray()
    new_bvs = []
    new_accs = []
    fallback_len = 0
    used_quant = False

    def add_meshopt(comp, uncomp_len, count, stride, mode, target, flt=None):
        nonlocal fallback_len
        off = len(new_bin)
        new_bin.extend(comp)
        while len(new_bin) % 4: new_bin.append(0)
        ext = {
            'buffer': 0, 'byteOffset': off, 'byteLength': len(comp),
            'byteStride': stride, 'count': count, 'mode': mode,
        }
        if flt: ext['filter'] = flt
        bv = {
            'buffer': 1, 'byteOffset': fallback_len, 'byteLength': uncomp_len,
            'target': target, 'extensions': {'EXT_meshopt_compression': ext},
        }
        if target == 34962: bv['byteStride'] = stride
        fallback_len += (uncomp_len + 3) & ~3
        new_bvs.append(bv)
        return len(new_bvs) - 1

    def add_raw(chunk, target=None, stride=None):
        off = len(new_bin)
        new_bin.extend(chunk)
        while len(new_bin) % 4: new_bin.append(0)
        bv = {'buffer': 0, 'byteOffset': off, 'byteLength': len(chunk)}
        if target is not None: bv['target'] = target
        if stride is not None: bv['byteStride'] = stride
        new_bvs.append(bv)
        return len(new_bvs) - 1

    rows_of = {node['mesh']: copies.get(node.get('extras', {}).get('name', node.get('name')), (0, [])) for node in gltf.get('nodes', []) if 'mesh' in node}
    for number, mesh in enumerate(gltf.get('meshes', [])):
        for prim in mesh['primitives']:
            attrs = prim['attributes']
            idx_acc = prim.get('indices')
            order = None
            idx = None
            ornament = 'material' in prim and gltf['materials'][prim['material']]['name'].split('.')[0] in ('ornament', 'rock')
            rows, repeated = rows_of.get(number, (0, []))
            if idx_acc is not None:
                idx = _read_accessor(gltf, bin_data, idx_acc).reshape(-1).astype(np.uint32)
                if 'TEXCOORD_0' in attrs and ornament:
                    # The light of ornament is numbered point by point, thing by thing. With the triangles in that order the numbers
                    # take next to no room.
                    uv = _read_accessor(gltf, bin_data, attrs['TEXCOORD_0'])
                    which = np.rint(uv[:, 1] * 65536).astype(np.int64) * 65536 + np.rint(uv[:, 0] * 65535).astype(np.int64)
                    idx = idx.reshape(-1, 3)
                    idx = np.ascontiguousarray(idx[np.argsort(which[idx].min(1), kind='stable')]).reshape(-1)
                _, first = np.unique(idx, return_index=True)
                order = idx[np.sort(first)]
                inv = np.empty(gltf['accessors'][attrs['POSITION']]['count'], dtype=np.uint32)
                inv[order] = np.arange(len(order), dtype=np.uint32)
                idx = np.ascontiguousarray(inv[idx])

            new_attrs = {}
            for name, ai in attrs.items():
                acc = dict(gltf['accessors'][ai])
                arr = _read_accessor(gltf, bin_data, ai)
                if order is not None: arr = np.ascontiguousarray(arr[order])
                vc = len(arr)
                acc['count'] = vc
                acc.pop('byteOffset', None)

                if name == 'POSITION' and acc['componentType'] == 5126 and acc['type'] == 'VEC3':
                    pos = np.ascontiguousarray(arr, dtype=np.float32)
                    acc['min'] = [float(v) for v in pos.min(axis=0)]
                    acc['max'] = [float(v) for v in pos.max(axis=0)]
                    flt = np.empty(vc * 12, dtype=np.uint8)
                    # Enough bits that the far end of a big model still moves in steps of 2 mm or less: thin layers
                    # 1 cm apart must not swap places. Small pieces keep the usual number, so their files do not change.
                    reach = float(np.abs(pos).max()) if vc else 0.0
                    bits = max(EXP_FILTER_BITS, min(16, 1 + int(np.ceil(np.log2(max(reach, 1e-3) / 0.002)))))
                    enc.encodeFilterExp(flt.ctypes.data, vc, 12, bits, pos.ctypes.data, ENCODE_EXP_SHARED_VECTOR)
                    comp = _encode_verts(enc, flt, vc, 12)
                    acc['bufferView'] = add_meshopt(comp, vc * 12, vc, 12, 'ATTRIBUTES', 34962, 'EXPONENTIAL')
                elif name == 'NORMAL' and acc['componentType'] == 5126 and acc['type'] == 'VEC3':
                    n4 = np.zeros((vc, 4), dtype=np.float32)
                    n4[:, :3] = arr
                    flt = np.empty(vc * 4, dtype=np.uint8)
                    enc.encodeFilterOct(flt.ctypes.data, vc, 4, 8, n4.ctypes.data)
                    comp = _encode_verts(enc, flt, vc, 4)
                    acc['componentType'] = 5120
                    acc['normalized'] = True
                    acc.pop('min', None); acc.pop('max', None)
                    acc['bufferView'] = add_meshopt(comp, vc * 4, vc, 4, 'ATTRIBUTES', 34962, 'OCTAHEDRAL')
                    used_quant = True
                elif name == 'COLOR_0' and acc['type'] == 'VEC4':
                    if acc['componentType'] == 5123:
                        c8 = np.ascontiguousarray(((arr.astype(np.uint32) * 255 + 32767) // 65535).astype(np.uint8))
                    elif acc['componentType'] == 5126:
                        c8 = np.ascontiguousarray(np.clip(np.rint(arr * 255.0), 0, 255).astype(np.uint8))
                    else:
                        c8 = np.ascontiguousarray(arr, dtype=np.uint8)
                    comp = _encode_verts(enc, c8, vc, 4)
                    acc['componentType'] = 5121
                    acc['normalized'] = True
                    acc.pop('min', None); acc.pop('max', None)
                    acc['bufferView'] = add_meshopt(comp, vc * 4, vc, 4, 'ATTRIBUTES', 34962)
                elif name.startswith('TEXCOORD') and acc['componentType'] == 5126 and arr.min() >= 0 and arr.max() <= 1:
                    uv = np.ascontiguousarray(np.rint(arr * 65535).astype(np.uint16))
                    if ornament and repeated:
                        # Which point of the light it is, as a whole number in two halves. src/render/copies.ts makes the rest of it.
                        which = np.rint(arr[:, 1] * rows - .5).astype(np.uint32) * 512 + np.floor(arr[:, 0] * 512).astype(np.uint32)
                        uv = np.ascontiguousarray(np.stack([which & 65535, which >> 16], 1).astype(np.uint16))
                    acc['componentType'] = 5123
                    acc['normalized'] = not (ornament and repeated)
                    acc.pop('min', None); acc.pop('max', None)
                    acc['bufferView'] = add_meshopt(_encode_verts(enc, uv, vc, 4), vc * 4, vc, 4, 'ATTRIBUTES', 34962)
                    used_quant = True
                else:
                    raw_bytes = arr.tobytes()
                    stride = arr.strides[0]
                    if stride % 4 == 0:
                        comp = _encode_verts(enc, arr, vc, stride)
                        acc['bufferView'] = add_meshopt(comp, len(raw_bytes), vc, stride, 'ATTRIBUTES', 34962)
                    else:
                        acc['bufferView'] = add_raw(raw_bytes, 34962)
                new_accs.append(acc)
                new_attrs[name] = len(new_accs) - 1
            prim['attributes'] = new_attrs

            if idx is not None:
                vc = len(order)
                ic = len(idx)
                u16 = vc <= 65535
                stride = 2 if u16 else 4
                bound = enc.encodeIndexBufferBound(ic, vc)
                buf = (ctypes.c_ubyte * bound)()
                written = enc.encodeIndexBuffer(buf, bound, idx.ctypes.data, ic)
                comp = bytes(buf[:written])
                bv = add_meshopt(comp, ic * stride, ic, stride, 'TRIANGLES', 34963)
                new_accs.append({'bufferView': bv, 'componentType': 5123 if u16 else 5125, 'count': ic, 'type': 'SCALAR'})
                prim['indices'] = len(new_accs) - 1

    for node in gltf.get('nodes', []):
        rows, table = copies.get(node.get('extras', {}).get('name', node.get('name')), (0, []))
        if not table: continue
        table = sorted(table, key=lambda c: c[3])
        away = np.ascontiguousarray([c[4] for c in table], dtype=np.float32)
        flt = np.empty(len(table) * 12, dtype=np.uint8)
        enc.encodeFilterExp(flt.ctypes.data, len(table), 12, 16, away.ctypes.data, ENCODE_EXP_SHARED_VECTOR)
        whence = np.ascontiguousarray([(a & 65535, (a >> 16) * 4 + turn, n, rows) for a, n, turn, _, _ in table], dtype=np.uint16)
        whither = np.ascontiguousarray([(b & 65535, b >> 16) for _, _, _, b, _ in table], dtype=np.uint16)
        attrs = {}
        for name, data, type_, comp, kind, flt_ in (('POSITION', flt, 'VEC3', 12, 5126, 'EXPONENTIAL'), ('_WHENCE', whence, 'VEC4', 8, 5123, None), ('_WHITHER', whither, 'VEC2', 4, 5123, None)):
            acc = {'bufferView': add_meshopt(_encode_verts(enc, data, len(table), comp), len(table) * comp, len(table), comp, 'ATTRIBUTES', 34962, flt_), 'componentType': kind, 'count': len(table), 'type': type_}
            if name == 'POSITION': acc['min'], acc['max'] = ([float(v) for v in f(axis=0)] for f in (away.min, away.max))
            new_accs.append(acc); attrs[name] = len(new_accs) - 1
        gltf['meshes'][node['mesh']]['primitives'].append({'attributes': attrs, 'mode': 0})
    gltf['bufferViews'] = new_bvs
    gltf['accessors'] = new_accs
    gltf['buffers'] = [{'byteLength': len(new_bin)}]
    if fallback_len:
        gltf['buffers'].append({'byteLength': fallback_len, 'extensions': {'EXT_meshopt_compression': {'fallback': True}}})
    exts = ['EXT_meshopt_compression'] + (['KHR_mesh_quantization'] if used_quant else [])
    gltf['extensionsUsed'] = exts
    gltf['extensionsRequired'] = exts

    jbytes = json.dumps(gltf, separators=(',', ':')).encode('utf-8')
    while len(jbytes) % 4: jbytes += b' '
    total = 12 + 8 + len(jbytes) + 8 + len(new_bin)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, total))
        f.write(struct.pack('<II', len(jbytes), 0x4E4F534A))
        f.write(jbytes)
        f.write(struct.pack('<II', len(new_bin), 0x004E4942))
        f.write(new_bin)
