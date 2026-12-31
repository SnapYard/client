"""Red Rock. Wind-cut fins, a sandstone window and the courses of rock exposed by the river."""
from random import Random
from works_foundry import *

# The softer red beds weather back under the pale capstones.
SHALE, REDBED, SIENNA, RUST = 0x823629, 0xA34127, 0xB84725, 0xCA562D
CLAY, SUN, HIDE, SAND = 0xD96232, 0xEB773A, 0xF6924B, 0xFFB961
STONE = 'sandstone'


def slab(m, seed, x, z, bottom, height, w, d, c, taper=.89, shift=0, tilt=0):
    """Irregular horizontal plan, chipped edges, sloping sides and a shallow sunlit bevel."""
    rnd = Random(seed)
    a, b = w/2, d/2
    outline = [(-.98, -.48), (-.71, -.94), (.19, -1), (.83, -.81), (1, -.32),
               (.95, .53), (.62, .96), (-.34, 1), (-.87, .72), (-1, .23)]
    size = [(u + rnd.uniform(-.048, .048), v + rnd.uniform(-.069, .069)) for u,v in outline]
    lip = min(.128, height*.18, .067*min(w,d))
    rings = [(0, .965, .64), (lip, 1, .79), (height-lip, taper, .99), (height, taper-.06, 1.12)]
    if m.distant:
        size = [size[i] for i in [0,1,3,5,6,8]]
        rings = [(0, 1, .78), (height, taper, 1.)]
    bm = m.bm
    def side(vertices, values, gain):
        face = bm.faces.new(vertices)
        face.material_index=m.slot(STONE)
        color = srgb(c)
        for loop, value in zip(face.loops, values):
            loop[m.col] = (*[min(1., chan*gain*value) for chan in color],1.)
    strips = []
    for h, size_at, shade in rings:
        verts = []
        for u,v in size:
            xx = x + a*u*size_at + shift*h/height
            yy = bottom + h + tilt*u
            zz = z + b*v*size_at
            verts.append(bm.verts.new(m.parent @ Vector((xx, yy, zz))))
        if strips:
            prev, low = strips[-1]
            for i in range(len(size)):
                side([prev[i-1], verts[i-1], verts[i], prev[i]], [low,shade,shade,low], rnd.uniform(.94,1.047))
        strips.append((verts, shade))
    side(strips[0][0], [.63]*len(size), 1)
    side(list(reversed(strips[-1][0])), [1.07]*len(size), 1)


def beds(m, seed, rows, z=0):
    # y of next break, center, width, depth, color, taper, lateral drift
    floor = -.65
    for i,(y,x,w,d,c,taper,drift) in enumerate(rows):
        slab(m,seed*41+i,x,z,floor-.079,y-floor+.079,w,d,c,taper,drift,.055*sin(seed))
        floor = y


def agave(m, x, y, z, scale):
    if m.distant: return
    for j in range(9):
        a = j*2.4
        m.parent = at(x,y,z) @ yaw(a) @ turn(.45+.41*(j%3))
        m.tint = srgb([0x307160,0x629954,0x9EB43D][j%3])
        m.prism([(-.19*scale,0),(-.1*scale,.61*scale),(0,scale),(.11*scale,.56*scale),(.2*scale,0)],
                -.042*scale,.042*scale,PAINT,.013,seg=1,matrix=m.parent)
    m.parent = Matrix.Identity(4)


def pear(m,x,y,z,s):
    if m.distant: return
    for i,(dx,dy,angle,r) in enumerate([(0,.39,-.1,.44),(-.27,.91,.61,.34),
                                       (.27,1.07,-.46,.426),(.7,1.38,-.96,.29),(.23,1.67,.16,.288)]):
        m.parent = at(x+dx*s,y+dy*s,z) @ turn(angle)
        m.bead([0x267354,0x55A04E,0x418D47][i%3],0,0,0,r*s,PAINT,9,(.7,1,.45))
        if i in (1,3,4):
            m.tube_at(0xD51740,0,r*s,0,.109*s,.174*s,PAINT,7,top=.139*s)
            m.tube_at(LEMON,0,(r+.096)*s,0,.059*s,.081*s,PAINT,7)
    m.parent = Matrix.Identity(4)


def scree(m,seed,x,z,width):
    if m.distant: return
    rnd=Random(seed)
    for i in range(11):
        w=rnd.uniform(.12,.63)
        slab(m,seed+i,x+width*rnd.uniform(-.5,.5),z+rnd.uniform(-.51,.51),
             -.18,w*.7+.16,w*1.45,w,rnd.choice([RUST,SIENNA,HIDE,CLAY,SUN]),.72,.045,.038)


def needle():
    m=Shop()
    beds(m,1,[
        (1.27,0,7.024,6.562,REDBED,.81,-.24),
        (3.84,-.29,5.74,5.019,CLAY,.88,.18),
        (4.18,-.23,5.28,4.71,HIDE,.99,.03),
        (4.83,-.16,4.829,4.34,RUST,.91,.14),
        (7.99,-.28,4.71,4.15,CLAY,.76,-.16),
        (8.65,-.47,3.46,3.481,SIENNA,.85,-.11),
        (9.86,-.58,4.47,4.161,SUN,.96,-.097),
        (10.13,-.71,4.26,4.041,HIDE,.96,0)])
    # An adjoining spur broke away along a deep fissure, leaving a fin on the shaded side.
    beds(m,4,[(1.23,2.24,3.54,4.07,REDBED,.94,.17),
              (3.81,2.35,2.814,3.64,RUST,.85,.17),
              (4.18,2.52,2.64,3.16,SUN,.92,0),
              (6.88,2.55,2.13,2.95,CLAY,.74,-.13),
              (7.43,2.33,2.297,2.31,HIDE,.96,.08)],-.7)
    slab(m,7,-2.113,-.86,.56,6.23,1.649,2.238,SIENNA,.542,-.169,.204)
    slab(m,21,-2.262,-.73,6.48,1.23,1.341,1.696,SUN,.847,.113,-.09)
    slab(m,53,-.69,1.469,5.323,.419,3.244,1.069,SUN,.993,-.241,-.167)
    slab(m,17,-1.13,1.803,.35,4.25,1.43,1.769,SIENNA,.62,.37)
    slab(m,19,-2.59,.94,.19,2.59,1.81,2.179,RUST,.74,.09)
    slab(m,23,-.06,-.347,10.014,1.319,2.657,2.811,CLAY,.849,.246,.056)
    slab(m,24,.12,-.28,11.222,.374,2.469,2.872,HIDE,.967,.128,-.049)
    for x in [-1.571,-.87]:
        m.tube_at(HIDE,x,10.14,1.037,.221,.21,STONE,10)
    pear(m,-1.22,1.19,2.53,.756)
    agave(m,2.39,.04,2.726,.963)
    scree(m,1,-.1,3.56,6.28)
    m.done('worksButteNeedle',17,3.1,True)


def saddle():
    m=Shop()
    beds(m,11,[(1.48,-.13,9.73,5.84,REDBED,.89,.08),
               (2.94,-.24,8.64,5.31,RUST,.84,-.354),
               (3.51,-.56,7.84,4.68,SUN,.97,0),
               (5.97,-1.43,5.14,4.073,CLAY,.91,-.44),
               (6.439,-1.837,5.27,4.09,HIDE,.943,0)])
    slab(m,17,2.6,.16,3.177,1.238,2.196,2.457,RUST,.68,-.16,.185)
    slab(m,8,-2.2,1.763,.0,3.23,2.568,2.15,SIENNA,.696,-.48,.176)
    slab(m,6,.41,2.2,.01,2.09,2.54,1.65,CLAY,.791,-.31,.12)
    for x in [-2.2,-1.5,-.8]:m.tube_at(HIDE,x,6.5,0,.232,.188,STONE,10)
    pear(m,.87,3.47,1.076,1)
    agave(m,-2.23,3.16,1.96,.74)
    agave(m,1.57,0,3.17,1.16)
    scree(m,5,.32,3.049,7.7)
    m.done('worksButteShelf',15,2.66,True)


def window():
    # Sandstone jambs and the remains of a harder shelf over the landing lane.
    m=Shop()
    beds(m,16,[(1.34,-9.85,8.6,7.172,REDBED,.89,.01),
               (5.91,-9.61,7.279,5.66,CLAY,.84,-.01),
               (6.65,-9.686,6.69,5.45,SUN,.97,.15),
               (10.523,-9.36,6.41,5.13,RUST,.86,.49),
               (13.86,-9.29,6.61,5.186,CLAY,.87,.191),
               (14.402,-9.51,6.02,4.85,HIDE,.94,.127)])
    beds(m,7,[(1.47,10.71,9.62,7.12,REDBED,.94,.015),
              (5.8,10.83,8.349,6.169,RUST,.89,-.41),
              (6.49,10.19,7.92,5.604,SUN,.989,-.05),
              (9.4,9.81,7.03,5.17,SIENNA,.88,.07),
              (11.15,9.91,7.74,5.5,CLAY,.975,-.108),
              (14.13,10.254,7.37,5.073,CLAY,.812,-.338),
              (15.74,10.01,5.891,4.33,SIENNA,.91,.27),
              (16.63,10.194,6.232,4.749,SUN,.884,.13)])
    # A broken, vaulted silhouette rather than a flat lintel. The concave outline is in the XY plane.
    face=[(-9.71,7.2),(-6.947,7.11),(-5.21,9.32),(-3.63,10.74),(-.77,11.615),
          (2.55,11.277),(4.84,10.149),(6.38,7.549),(10.47,8.4),(10.432,13.433),
          (5.86,14.116),(1.37,13.592),(-2.83,13.98),(-9.61,13.64)]
    m.tint=srgb(RUST)
    m.prism(face,-2.1,2.127,STONE,0 if m.distant else .18,seg=1,matrix=yaw(pi/2))
    slab(m,73,-1.211,0,13.17,1.044,14.721,4.173,SUN,.954,.037,-.214)
    slab(m,86,4.38,0,13.376,1.535,7.017,4.597,CLAY,.828,.264,.166)
    slab(m,27,-6.11,.143,13.804,1.021,6.38,4.37,HIDE,.91,-.144,-.15)
    # Narrow rock fins, two broken strata and a flake over the exposed arch.
    for s in [-1,1]:
        m.parent = yaw(pi if s<0 else 0)
        for i,(x,y,w,h,c,t) in enumerate([
            (-5.84,10.37,4.77,.71,CLAY,.64),(-3.99,11.38,3.206,.38,SUN,.216),
            (-6.848,11.12,3.056,1.93,CLAY,-.082),(.276,12.41,6.189,.361,CLAY,-.272),
            (4.411,11.59,4.911,.73,CLAY,-.452),(6.724,10.131,3.44,.961,SIENNA,-.438),
            (5.277,12.41,5.274,.249,SUN,-.256),(-1.346,13.012,5.719,.218,SUN,.113)]):
            slab(m,68+i,x,2.064,y,h,w,.673,c,.916,.147,t*s)
        m.parent=Matrix.Identity(4)
    slab(m,7,-7.878,-.283,13.738,1.652,3.612,4.679,SUN,.889,.413,.074)
    slab(m,9,-6.881,-.153,14.991,.656,2.923,4.183,HIDE,.878,.071,-.212)
    slab(m,8,6.351,.531,14.361,1.04,3.257,3.039,SUN,.937,-.096,.243)
    slab(m,6,12.15,-.61,14.42,3.399,2.893,3.041,CLAY,.802,.091,-.133)
    slab(m,16,11.96,-.67,17.681,.61,2.837,3.091,HIDE,.944,.214,-.105)
    agave(m,12.71,11.027,2.53,1.046)
    agave(m,-7.46,6.511,2.029,.99)
    for x,w,h in [(-11.1,2.36,9.788),(-8.08,1.04,6.017),(11.78,2.42,10.61),(7.95,1.41,7.744),(13.88,2.416,4.32)]:
        slab(m,57,x,2.544,-.39,h,w,2.269,SIENNA,.71,-.13,.28)
        slab(m,36,x-.15,2.64,h-.58,.573,w*.887,1.829,SUN,.94,.09,.181)
    for x in [-10.42,-9.72,9.5,10.2,10.9]:
        m.tube_at(HIDE,x,14.46 if x<0 else 16.69,-.14,.237,.216,STONE,10)
    agave(m,8,.26,3.3,1.36)
    pear(m,-9.75,.02,3.836,1.176)
    scree(m,4,-9.717,3.93,7.5)
    scree(m,79,10.678,3.91,8.4)
    m.done('worksButteWindow',18,4.5,True)


def riverwall(n):
    # Recessed courses are darker and narrower. The back is buried in the voxel bank.
    m=Shop()
    rand=Random(33+n)
    y=-13.86
    for i,(high,c) in enumerate([(-9.459,SHALE),(-7.3,REDBED),(-6.66,SIENNA),(-5.45,RUST),
                                 (-4.87,SUN),(-2.695,SIENNA),(-1.224,CLAY),(-.534,SUN),(-.284,HIDE)]):
        z=-1.36+rand.random()*.349
        top=high+.163*sin(i+n)
        if m.distant and i in (2,3,6,7):continue
        slab(m,44+n*13+i,rand.uniform(-.27,.25),z,y-.187,top-y+.187,7.961,
             4.12+.39*sin(n+i*1.68),c,.975,.058,.138*sin(i+1))
        y=top
    for x in ([] if m.distant else (-2.36,.17,2.47)):
        y=-rand.uniform(1.65,8)
        w=rand.uniform(1.12,2.718)
        slab(m,54+n,x,-.13,-13.23,13.23+y,w,2.89,REDBED if x<0 else SIENNA,.627,.24,.132)
        slab(m,36+n,x+.163,-.07,y-.22,.47,w*.805,2.18,SUN,.945,.167,.146)
    m.done('worksBank'+str(n),13,2.87)


def desert_garden():
    m=Shop()
    for i,(x,z,y,w,d,c) in enumerate([(-.7,-.15,.734,1.637,1.541,RUST),
                                     (-.53,-.11,1.037,1.441,1.104,SUN),
                                     (.8,.1,.349,1.687,1.177,CLAY),
                                     (-1.33,.7,.42,1.014,.755,REDBED)]):
        floor=.581 if i==1 else -.22
        slab(m,51+i,x,z,floor,y-floor,w,d,c,.726,.099,-.078)
    pear(m,.67,.27,-.136,1.367)
    agave(m,-.216,.009,.78,.961)
    agave(m,1.373,.014,.541,.42)
    scree(m,23,0,1.17,3.27)
    m.done('worksGarden',9,1.337,True)


def canyon():
    desert_garden()
    needle()
    saddle()
    window()
    for i in range(3):riverwall(i)
