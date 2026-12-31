import json, os, sys, time
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
OUT = os.path.join(HERE, '..', 'public', 'assets')
PACKS = sorted(f[:-5] for f in os.listdir(os.path.join(HERE, '..', 'islands', 'models')) if f.endswith('.json'))
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else ['parts', 'figure', 'wardrobe', 'scenery', 'voyage', 'desert', 'eagle', 'siege', 'course', 'foes', 'castle', 'arena', 'stadium', 'works', 'sky', 'sky-desert', 'sky-dusk', 'textures', 'title', 'interface'] + PACKS
import bpy, kit

def step(name, make):
    if name not in ARGS: return
    t = time.time(); kit.reset(); make(); print(f'== {name}: {time.time() - t:.1f}s', flush=True)

def ran():
    """A set that gets the name of every script here as something in it runs, from now on or since sys.monitoring.restart_events()."""
    mon, names = sys.monitoring, set()
    def started(code, _):
        where, name = os.path.split(code.co_filename)
        if os.path.abspath(where) == HERE: names.add(name[:-3])
        return mon.DISABLE  # once is enough, and costs next to nothing
    mon.use_tool_id(mon.PROFILER_ID, 'pieces')
    mon.register_callback(mon.PROFILER_ID, mon.events.PY_START, started)
    mon.set_events(mon.PROFILER_ID, mon.events.PY_START)
    return names

def parts():
    import parts as P
    shard, count = (int(v) for v in os.environ.get('SHARD', '0/1').split('/'))
    only = [v for v in os.environ.get('ONLY', '').split(',') if v]
    # Deal the costly parts out evenly.
    todo = sorted((d for d in json.load(open(os.path.join(HERE, 'catalog.json')))['parts'] if not only or d['id'] in only), key=lambda d: -d['w'] * d['d'])
    os.makedirs(os.path.join(OUT, 'parts'), exist_ok=True)
    used = ran()
    for d in todo[shard::count]:  # a file each, so that two people adding pieces never change the same one
        used.clear(); sys.monitoring.restart_events()
        P.build(d); kit.export(os.path.join(OUT, 'parts', d['id'] + '.glb')); kit.clear()
        print(f"-- ran parts/{d['id']}: {' '.join(sorted(used - {'build_assets'}))}", flush=True)  # for made.ts
def figure():
    import figure as F; F.build(); kit.export(os.path.join(OUT, 'figure.glb'))
def wardrobe():
    import wardrobe as W
    os.makedirs(os.path.join(OUT, 'wardrobe'), exist_ok=True)
    for kind in os.environ['KINDS'].split(','):  # a file each, so that a hat and a sword never change the same one
        kit.reset(); scripts = W.build(kind); kit.export(os.path.join(OUT, 'wardrobe', kind + '.glb'))
        print(f"-- ran wardrobe/{kind}: wardrobe {' '.join(scripts)}", flush=True)  # for made.ts
def scenery():
    import scenery as S; S.build(); kit.export(os.path.join(OUT, 'scenery.glb'))
def sky():
    import sky as K; K.render(OUT)
def sky_desert():
    import sky as K; K.render(OUT, 'desert')
def voyage():
    import voyage as V; V.build(); kit.export(os.path.join(OUT, 'voyage.glb'))
def pack(name):
    """A pack of landmarks: whatever build() in blender/<name>.py makes."""
    import importlib, far
    importlib.import_module(name).build(); kit.export(os.path.join(OUT, name + '.glb'))
    # What it looks like from afar, in a file of its own: the game starts with that one.
    far.far_of(os.path.join(OUT, name + '.glb'))

def light(pack, again=True):
    """Bakes the light of a pack's landmark. Its models are made and written first, so that both belong together."""
    import importlib, bake, far, lightfile, whose
    plan = importlib.import_module(f'{pack}_light')
    with open(os.path.join(HERE, '..', 'islands', 'models', pack + '.json')) as f: info = json.load(f)['light']
    # The new models wait beside the kept layers until their light is ready. Then all change places with the old ones at once.
    new, placed = (os.path.join(d, pack + '.glb') for d in (bake.KEEP, OUT))
    def build():
        os.makedirs(bake.KEEP, exist_ok=True)
        importlib.import_module(pack).build(); kit.export(new)
        for ob in kit.DONE: bpy.context.scene.collection.objects.unlink(ob)
    if again: bake.bake(pack, build, plan)
    models = new if again else whose.which(new, placed, lightfile.layers(pack)[1])
    if models == new and not again: print(f'-- {pack}.glb from the last bake is put in place with its light', flush=True)
    lightfile.mix(pack, info, plan, models)
    far.far_of(placed)
def desert():
    import desert as D; D.build(); kit.export(os.path.join(OUT, 'desert.glb'))
def eagle():
    import eagle as E; E.build(); kit.export(os.path.join(OUT, 'eagle.glb'))
def siege():
    import siege as G; G.build(); kit.export(os.path.join(OUT, 'siege.glb'))
def course():
    import course as C; C.build(); kit.export(os.path.join(OUT, 'course.glb'))
def foes():
    import foes as F; F.build(); kit.export(os.path.join(OUT, 'foes.glb'))
def castle():
    import castle as A; A.build(); kit.export(os.path.join(OUT, 'castle.glb'))
def arena():
    import arena as R; R.build(); kit.export(os.path.join(OUT, 'arena.glb'))
def works():
    import works as W; W.build(); kit.export(os.path.join(OUT, 'works.glb'))
def stadium():
    import stadium as S; S.build(); kit.export(os.path.join(OUT, 'stadium.glb'))
def sky_dusk():
    import sky as K; K.render(OUT, 'dusk')
def textures():
    import textures as T; T.build(OUT)
def interface():
    import interface as I; I.build(OUT)
def title():
    import title as N; N.build(OUT)
OWN = dict(parts=parts, figure=figure, wardrobe=wardrobe, scenery=scenery, voyage=voyage, desert=desert, eagle=eagle, siege=siege, course=course, foes=foes, castle=castle, arena=arena, stadium=stadium, works=works, sky=sky, textures=textures, title=title, interface=interface, **{'sky-desert': sky_desert, 'sky-dusk': sky_dusk})
for n, f in OWN.items(): step(n, f)
for a in ARGS:
    if a not in OWN and ':' not in a: step(a, lambda: pack(a))
    if a.startswith(('light:', 'mix:')): step(a, lambda: light(a.split(':')[1], a.startswith('light:')))
