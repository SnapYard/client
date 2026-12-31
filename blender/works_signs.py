"""Two-sided enamel fingerboards and matching arrival signs for the workshops."""
import json
from works_foundry import *

# Enamel and a lighter edge stripe for Rivet, Red Rock, High Ridge, Shipyard and Rescue Bay.
colors = [(0x175237, 0x8BC748), (0x8A231E, SCARLET), (0x123A71, 0x439BE5),
           (0x542552, 0xD3679A), (0x00515B, 0x2CCFC1)]
boss = 2.66


def relief(m, color, outline, x, y, z, depth, material=PAINT):
    m.tint = srgb(color)
    m.prism(outline, -depth/2, depth/2, material, 0 if m.distant else .012, seg=1,
            matrix=at(x, y, z) @ yaw(pi/2))


def blank(m, w, h, z, depth, color, mat=PAINT):
    # Clipped corners and broad rails keep the silhouette at island scale.
    a = .158
    outline = [(-w+a, h), (w-a, h), (w, h-a), (w, a-h),
               (w-a, -h), (a-w, -h), (-w, a-h), (-w, h-a)]
    relief(m, color, outline, 0, 0, z, depth, mat)


def parcel(m):
    relief(m, PORCELAIN, [(-.306, .14), (0, .3), (.306, .14), (0, -.01)], -boss, 0, .302, .045, DECAL)
    for side, shade in [(-1, HONEY), (1, BRASS)]:
        points = [(side*.026, -.046), (side*.3, .095), (side*.3, -.15), (side*.026, -.301)]
        relief(m, shade, points, -boss, 0, .302, .045, DECAL)
    m.put(INK, -boss, .142, .328, .323, .047, .021, .003, PAINT, turn(-.48))


def title(job, name, number, district):
    m = Shop()
    enamel, stripe = colors[district]
    blank(m, 3.29, .647, .066, .146, NAVY)
    blank(m, 3.235, .594, .141, .084, BRASS, METAL)
    blank(m, 3.171, .537, .19, .065, enamel)
    for side in [-1, 1]:
        x = side*boss
        m.head(BRASS, x, 0, .214, .488, .082, METAL, 24)
        m.head(INK, x, 0, .248, .443, .078, PAINT, 24)
        if not m.distant:
            m.put(stripe, 0, side*.448, .224, 4.063, .055, .036, .008)
            for s in [-1, 1]:
                m.head(HONEY, x+side*.348, s*.395, .227, .049, .05, n=6)
    if not m.distant:
        if number == 0:
            parcel(m)
        elif number == 1:
            one = [(-.17, .15), (-.033, .28), (.073, .28), (.073, -.18), (.165, -.18),
                   (.165, -.279), (-.152, -.279), (-.152, -.18), (-.04, -.18), (-.04, .113), (-.117, .056)]
            relief(m, HONEY, one, -boss, 0, .307, .048, DECAL)
        else:
            m.type(str(number), -boss, 0, .307, .372, .569, HONEY)
        m.type(name, 0, 0, .247, min(4.121, len(name)*.423), min(.613, 8.65/len(name)), PORCELAIN, .066)
    m.done('worksTitle'+job.capitalize(), 8, .82)


def fittings():
    m = Shop()
    arrow = [(0, .373), (.342, .036), (.235, -.071), (.09, .069),
             (.09, -.337), (-.09, -.337), (-.09, .069), (-.235, -.071), (-.342, .036)]
    relief(m, HONEY, arrow, 0, 0, 0, .067, DECAL)
    m.done('worksGuideArrow', 6, .48)
    m = Shop()
    m.put(HONEY, -.208, -.003, 0, .053, .579, .048, .01, METAL)
    for i in range(4):
        for j in range(3):
            m.put(PORCELAIN if (i+j)%2 == 0 else SCARLET, -.127+i*.111, .181-j*.116, 0,
                  .112, .117, .054, .003, DECAL)
    m.done('worksTitleFlag', 6, .53)


def mast(rows):
    m = Shop()
    top = 2.65 + (rows-1)*1.349 + .647
    for y, h, r, color in [(.17, .34, .526, INK), (.347, .09, .481, BRASS),
                            (.527, .292, .382, PETROL), (.719, .151, .319, BRASS),
                            ((top+.6)/2, top-.4, .128, NAVY), (1.793, .135, .229, COPPER),
                            (1.915, .19, .181, BRASS), (top+.066, .172, .272, BRASS)]:
        m.tube_at(color, 0, y, 0, r, h, n=12)
    for s in [-1, 1]:
        m.bar(BRASS, (0, 1.21, 0), (s*1.287, 2.048, 0), .077)
        m.bar(PETROL, (s*.689, 1.67, 0), (s*.689, 2.052, 0), .079)
    m.lamp(0, top+.461, 0, .319)
    m.bead(HONEY, 0, top+.854, 0, .127, METAL)
    m.done('worksGuidePost'+str(rows), 8, 1.19, True)



def trail(district, color):
    # Inset enamel chevrons on the studded path. Point down local -Z like the plaza tiles.
    m = Shop()
    for width, rise, thick, bottom, top, shade in [
        (.67, .38, .45, -.035, .081, INK), (.598, .338, .304, .064, .103, color),
    ]:
        edge = [(0, rise/2+thick/2), (width, (thick-rise)/2), (width, -(thick+rise)/2),
                (0, (rise-thick)/2), (-width, -(thick+rise)/2), (-width, (thick-rise)/2)]
        m.tint = srgb(shade)
        m.prism(edge, -top, -bottom, PAINT, .009 if not m.distant else 0, seg=1, matrix=roll(-pi/2) @ yaw(pi/2))
    m.done('worksGuideTrail'+str(district), 6, .26)


def pier():
    m = Shop()
    m.tube_at(INK, 0, .5, 0, .49, 1, n=10)
    for y in [.2, .52, .84]:
        m.tube_at(COPPER, 0, y, 0, .519, .058, n=10)
    m.tube_at(BRASS, 0, .967, 0, .57, .06, n=10)
    m.done('worksGuidePier', 6, .45)


def signs():
    with open(os.path.join(os.path.dirname(__file__), 'catalog.json')) as f:
        for number, (job, name, district) in enumerate(json.load(f)['workshops']):
            title(job, name.upper(), number, district)
    for rows in [1, 2, 3]:
        mast(rows)
    fittings()
    pier()
    for district, (_, stripe) in enumerate(colors):
        if district:
            trail(district, stripe)
