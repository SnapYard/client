"""What stands about the temple, each a model of its own: the keepers and lions, obelisks, masts, fires, lamps, jars and treasure,
the stone door, and the tablet to find. temple_plan.py says what of each is solid."""
from temple_shapes import *
import temple_statues as statues, temple_treasure as goods
from temple_ornament import place


def tablet(c):
    """Lies flat with its picture up and its top to the north, like the other plans to find. The game turns it to face you."""
    place(c, goods.tablet, frame=rot('X', -90))


# What each is made by, and how far around a point things keep the light off it.
THINGS = {
    'obelisk': (goods.needle, {}, .5), 'brazier': (goods.brazier, {}, .25), 'firebowl': (goods.cauldron, {}, .3),
    'guardian': (statues.keeper, {}, .7), 'sunlion': (statues.lion, {}, .5), 'sunmast': (goods.mast, {}, .3),
    'urn': (goods.jar, {}, .25), 'lowjar': (goods.low_jar, {}, .2), 'offering': (goods.table, {}, .3), 'coffer': (goods.chest, {}, .3),
    'hoard': (goods.hoard, {}, .2), 'sunlamp': (goods.lamp, {'drop': 1.6}, .15), 'sunlampLong': (goods.lamp, {'drop': 5.9}, .15),
}


def build():
    from temple import Builder, finish, flatten, part, prune
    for name, (carve, how, reach) in THINGS.items():
        for lod in (0, 1):
            m = Mesh()
            carve(Builder(m, lod), **how)
            if lod: flatten(m, .1)
            else: part(m, .005); part(m, .005)
            prune(m, .08)
            ob = finish(m, f'{name}@{lod}', samples=20 if not lod else 10, reach=reach, ground=not name.startswith('sunlamp'))
            print(f'-- {name}@{lod}: {sum(len(p.vertices) - 2 for p in ob.data.polygons)} triangles', flush=True)
    for name, carve, reach in (('templeDoor', goods.door, .3), ('tablet', tablet, .2)):
        m = Mesh()
        carve(Builder(m, 0))
        prune(m, .08)
        finish(m, name, samples=20, reach=reach)
