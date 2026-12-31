"""Everything the figure can wear or carry. Each kind is a file of models of its own, public/assets/wardrobe/<kind>.glb, made
from blender/wardrobe_<kind>.py, and CLOTHES in src/core/look/files.ts lists them. To add a piece, find the script for its
slot and put an `@item` in it; wardrobe_shapes.py explains how, and has the shapes to build it from.
"""
import importlib
from figure_body import PIVOT
from fitting import Fitted
from wardrobe_shapes import ITEMS

# The kinds that are made from other scripts than the one that has their name.
SCRIPTS = dict(gliders=('gliders', 'glider_canopy'))


def build(kind):
    """Models everything of one kind, and gives the names of its scripts."""
    # By name and not at the top: blender/made.ts takes what a script imports as what each of its models is built from.
    names = SCRIPTS.get(kind, (f'wardrobe_{kind}',))
    for name in names:
        importlib.import_module(name)
    mine = [i for i in ITEMS if i[3] in names]
    for name, bones, draw, _, way in mine:
        for bone in bones:
            m = Fitted(bone, way)
            try:
                draw(m, bone)
            except Exception as e:
                raise RuntimeError(f'{name}@{bone}: {e}') from e
            m.finish(f'{name}@{bone}', origin=PIVOT[bone], samples=20, reach=.3)
    print(kind, len(mine), 'items')
    return names
