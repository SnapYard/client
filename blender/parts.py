"""Every buildable part, from the same catalog the physics engine uses. The recipes are in parts_bricks.py,
parts_vehicles.py, parts_flying.py, parts_landmarks.py, parts_racing.py, parts_pit.py, parts_marine.py, parts_barque.py,
parts_barque_deck.py, parts_barque_dress.py, parts_barque_helm.py, parts_barque_skirt.py, parts_sunwall.py, parts_ironclad_hull.py,
parts_ironclad_house.py, parts_ironclad_bridge.py, parts_ironclad_crest.py, parts_ironclad_dress.py, parts_casting.py,
parts_windhover_hull.py, parts_windhover_wings.py, parts_windhover_dress.py and parts_windhover_works.py. Register each in RECIPES,
on a line of its own in alphabetical order, so that two new shapes do not meet on one line.
"""
from parts_shared import *
from parts_bricks import *
from parts_vehicles import *
from parts_flying import *
from parts_landmarks import *
from parts_racing import *
from parts_pit import *
from parts_marine import *
from parts_barque import barque_bow, barque_hull, barque_stern
from parts_barque_deck import barque_oar, barque_pavilion, barque_rail, hover, sun_disc, sun_lantern
from parts_barque_dress import barque_brazier, barque_dais, barque_deck, barque_deck_end, barque_runner, barque_standard
from parts_barque_helm import barque_outrigger, barque_side_drive, barque_throne, helm, sun_drive
from parts_barque_skirt import barque_skirt
from parts_barque_trim import trimmed
from parts_sunwall import sun_stone, sun_tile, sun_tile_corner, sunwall_board, sunwall_edge, sunwall_lotus, sunwall_sun
from parts_ironclad_hull import ironclad_bow, ironclad_hull, ironclad_stern
from parts_ironclad_house import iron_wheel, ironclad_citadel, ironclad_funnel, ironclad_helm
from parts_ironclad_bridge import ironclad_boat, ironclad_crane, ironclad_mast, ironclad_tower
from parts_ironclad_crest import ironclad_crest
from parts_ironclad_dress import (
    ironclad_bollards, ironclad_cowl, ironclad_ensign, ironclad_hatch, ironclad_lantern, ironclad_rudder,
    ironclad_screw, ironclad_turret, ironclad_windlass, rudder_blade, screw_blades,
)
from parts_casting import cast_plate, casting_corner, casting_edge, crucible, mould_bed
from parts_windhover_hull import windhover_cockpit, windhover_prow, windhover_stern, windhover_waist
from parts_windhover_wings import windhover_crest, windhover_fin, windhover_outer, windhover_tail, windhover_tip, windhover_wing
from parts_windhover_works import (
    windhover_core, windhover_engine, windhover_jet, windhover_lamp, windhover_retro, windhover_screen, windhover_seat,
    windhover_stacks, windhover_streamer, windhover_talon, windhover_yoke,
)

RECIPES = dict(
    antigravity=antigravity,
    arch=arch,
    awning=awning,
    axle=axle,
    balloon=balloon,
    barque_bow=barque_bow,
    barque_brazier=barque_brazier,
    barque_dais=barque_dais,
    barque_deck=barque_deck,
    barque_deck_end=barque_deck_end,
    barque_hull=barque_hull,
    barque_oar=barque_oar,
    barque_outrigger=barque_outrigger,
    barque_pavilion=barque_pavilion,
    barque_rail=barque_rail,
    barque_runner=barque_runner,
    barque_side_drive=barque_side_drive,
    barque_skirt=barque_skirt,
    barque_standard=barque_standard,
    barque_stern=barque_stern,
    barque_throne=barque_throne,
    bigdome=bigdome,
    bonnet=bonnet,
    boulder=boulder,
    box=box,
    bumper=bumper,
    cage=cage,
    chequers=chequers,
    cladding=cladding,
    cockpit=cockpit,
    column=column,
    cone=cone,
    curve=curve,
    dish=dish,
    dome=dome,
    door=door,
    dragonfly=dragonfly,
    dunehood=dunehood,
    duneroof=duneroof,
    duneside=duneside,
    emblem=emblem,
    engine=engine,
    fence=fence,
    fender=fender,
    fin=fin,
    flood=flood,
    foglight=foglight,
    frog=frog,
    gallery=gallery,
    grille=grille,
    hover=hover,
    invslope=invslope,
    jack=jack,
    jerrycan=jerrycan,
    lamp=lamp,
    landing=landing,
    lantern=lantern,
    lightbar=lightbar,
    marine_arch=marine_arch,
    marine_bow=marine_bow,
    marine_deck=marine_deck,
    marine_rail=marine_rail,
    marine_screen=marine_screen,
    nose=nose,
    outboard=outboard,
    outrigger=outrigger,
    panel=panel,
    pontoon=pontoon,
    propeller=propeller,
    pylon=pylon,
    quarter=quarter,
    racepanel=racepanel,
    rail=rail,
    rollbar=rollbar,
    roof=roof,
    round=round_,
    rudder=rudder,
    seat=seat,
    shutter=shutter,
    signal=signal,
    skid=skid,
    skiffnose=skiffnose,
    slit=slit,
    slope=slope,
    spiral=spiral,
    spoiler=spoiler,
    stairs=stairs,
    station=station,
    sun_disc=sun_disc,
    sun_drive=sun_drive,
    sun_lantern=sun_lantern,
    sun_stone=sun_stone,
    sun_tile=sun_tile,
    sun_tile_corner=sun_tile_corner,
    sunwall_board=sunwall_board,
    sunwall_edge=sunwall_edge,
    sunwall_lotus=sunwall_lotus,
    sunwall_sun=sunwall_sun,
    thruster=thruster,
    toolbox=toolbox,
    truss=truss,
    tyrestack=tyrestack,
    weight=weight,
    wheel=wheel,
    window=window,
    windscreen=windscreen,
    wing=wing,
)
for name in ('barque_bow', 'barque_hull', 'barque_stern', 'barque_pavilion', 'barque_throne', 'barque_outrigger', 'barque_side_drive', 'barque_rail',
             'barque_dais', 'barque_deck', 'barque_deck_end', 'barque_runner', 'barque_oar', 'barque_standard', 'barque_brazier', 'barque_skirt', 'sun_disc', 'sun_drive', 'sun_lantern', 'hover'):
    RECIPES[name] = trimmed(RECIPES[name], seams=name in ('barque_deck', 'barque_deck_end', 'barque_runner', 'barque_dais'))
IRONCLAD = dict(
    ironclad_boat=ironclad_boat,
    ironclad_bollards=ironclad_bollards,
    ironclad_bow=ironclad_bow,
    ironclad_citadel=ironclad_citadel,
    ironclad_cowl=ironclad_cowl,
    ironclad_crane=ironclad_crane,
    ironclad_crest=ironclad_crest,
    ironclad_ensign=ironclad_ensign,
    ironclad_funnel=ironclad_funnel,
    ironclad_hatch=ironclad_hatch,
    ironclad_helm=ironclad_helm,
    ironclad_hull=ironclad_hull,
    ironclad_lantern=ironclad_lantern,
    ironclad_mast=ironclad_mast,
    ironclad_rudder=ironclad_rudder,
    ironclad_screw=ironclad_screw,
    ironclad_stern=ironclad_stern,
    ironclad_tower=ironclad_tower,
    ironclad_turret=ironclad_turret,
    ironclad_windlass=ironclad_windlass,
)


def worn(recipe):
    """The same recipe, with bare metal along the cut edges of its plates."""
    def draw(m, d, D):
        m.worn = D
        recipe(m, d, D)
    return draw


RECIPES.update({name: worn(trimmed(recipe)) for name, recipe in IRONCLAD.items()})
CASTING = dict(
    cast_plate=cast_plate,
    casting_corner=casting_corner,
    casting_edge=casting_edge,
    crucible=crucible,
    mould_bed=mould_bed,
)
RECIPES.update({name: trimmed(recipe, seams=True) for name, recipe in CASTING.items()})
WINDHOVER = dict(
    windhover_cockpit=windhover_cockpit,
    windhover_core=windhover_core,
    windhover_crest=windhover_crest,
    windhover_engine=windhover_engine,
    windhover_fin=windhover_fin,
    windhover_jet=windhover_jet,
    windhover_lamp=windhover_lamp,
    windhover_outer=windhover_outer,
    windhover_prow=windhover_prow,
    windhover_retro=windhover_retro,
    windhover_screen=windhover_screen,
    windhover_seat=windhover_seat,
    windhover_stacks=windhover_stacks,
    windhover_stern=windhover_stern,
    windhover_streamer=windhover_streamer,
    windhover_tail=windhover_tail,
    windhover_talon=windhover_talon,
    windhover_tip=windhover_tip,
    windhover_waist=windhover_waist,
    windhover_wing=windhover_wing,
)
RECIPES.update({name: trimmed(recipe) for name, recipe in WINDHOVER.items()})
# What moves on a piece besides the piece itself.
EXTRA = dict(
    ironclad_helm=iron_wheel,
    ironclad_rudder=rudder_blade,
    ironclad_screw=screw_blades,
    windhover_seat=windhover_yoke,
)
LINKED = dict(
    hinge=hinge,
    turntable=turntable,
)


def build(d):
    """One object per link and detail level, named id#link@lod."""
    for lod in (0, 1):
        for link in range(d['links']):
            m = Mesh()
            if d['mesh'] in LINKED:
                LINKED[d['mesh']](m, d, lod == 0, link)
            else:
                RECIPES[d['mesh']](m, d, lod == 0)
            big = d['w'] * d['d'] >= 48
            m.finish(f"{d['id']}#{link}@{lod}", samples=(20 if big else 40) if lod == 0 else 16, reach=.45)
        for i in range(d.get('shutter', 0)):
            shutter_leaf(d, lod == 0, i).finish(f"{d['id']}#{i+1}@{lod}", samples=18, reach=.22)
        if d['mesh'] == 'axle' and d['p']['spring']:
            sides = (1,) if d['p']['spring'] == 1 else (-1, 1)
            for i, side in enumerate(sides):
                upright(d, lod == 0, side).finish(f"{d['id']}#{2*i+1}@{lod}", samples=24, reach=.16)
                coil(d, lod == 0, side).finish(f"{d['id']}#{2*i+2}@{lod}", samples=16, reach=.09)
        if d['mesh'] in ('outboard','rudder'):
            (screw if d['mesh'] == 'outboard' else blade)(d,lod == 0).finish(f"{d['id']}#1@{lod}", samples=20, reach=.13)
        if d['mesh'] == 'seat':
            steering(d, lod == 0).finish(f"{d['id']}#1@{lod}", samples=24, reach=.2)
        if d['mesh'] == 'barque_throne':
            helm(d, lod == 0).finish(f"{d['id']}#1@{lod}", samples=24, reach=.2)
        if d['mesh'] in EXTRA:
            EXTRA[d['mesh']](d, lod == 0).finish(f"{d['id']}#1@{lod}", samples=24, reach=.2)
        if d['mesh'] == 'propeller':
            blades(d, lod == 0).finish(f"{d['id']}#1@{lod}", samples=16, reach=.2)
        if d['mesh'] == 'balloon':
            envelope(d, lod == 0).finish(f"{d['id']}#1@{lod}", ao=False, weld=False)
            rope(d, lod == 0).finish(f"{d['id']}#2@{lod}", ao=False)
