"""Red Rock road fittings. The steelwork is cut from the same profile as the driving surface."""
import json
from works_foundry import *


def beam(m,a,b,wide,deep,c):
    x,y,z = Vector(a).lerp(Vector(b),.5)
    r = atan2(b[1]-a[1],a[2]-b[2])
    m.put(c,x,y,z,wide,deep,(Vector(b)-Vector(a)).length+.036,.019,METAL,roll(r))


def ramp():
    m=Shop()
    with open(os.path.join(os.path.dirname(__file__), 'catalog.json')) as f:
        spans = json.load(f)['ramp']
    for i,(d,h) in enumerate(spans):
        m.put(BLUE,0,h-.149,-d,7.791,.272,.332,.028,METAL)
        for s in [-1,1]:
            x = 3.499*s
            m.put(STEEL,x,.055,-d,.974,.216,.961,.057)
            m.put(INK,x,.192,-d,.762,.142,.708,.041,METAL)
            # The red web of a post ends inside its two orange flanges, on every side: only one of them is ever at the surface.
            m.put(RED,x,h*.5-.01,-d,.375,h-.12,.3,.021,METAL)
            for k in [-1,1]:
                m.put(ORANGE,x,h*.5,-d+.164*k,.44,h,.076,.009,METAL)
            if i:
                m.put(NAVY,x,.371,-d,.495,.329,.502,.031)
                m.put(BRASS,x,.542,-d,.512,.103,.541,.017,METAL)
            if h>1:
                m.bar(STEEL,(-x,.24,-d-s*.081),(x,h-.211,-d-s*.081),.069)
        if not i:continue
        prev,low = spans[i-1]
        for s in [-1,1]:
            x = 3.501*s
            beam(m,(x,.263,-prev),(x,.263,-d),.28,.202,RED)
            beam(m,(x,low-.182,-prev),(x,h-.185,-d),.329,.339,RED)
            for v in [0,.292]:
                beam(m,(x,low-v,-prev),(x,h-v,-d),.469,.081,ORANGE)
            beam(m,(x,.228,-prev),(x,h-.19,-d),.182,.172,LEMON)
            if i>1:
                beam(m,(x-.207*s,low-.213,-prev),(x-.207*s,.257,-d),.159,.147,BRASS)
                m.put(INK,3.749*s,h-.219,-d,.082,.449,.529,.014,METAL)
                m.tube_at(HONEY,3.801*s,h-.224,-d,.119,.082,METAL,8,turn(pi/2))
    _,high=spans[-1]
    for y in [.284,high-.183]:
        m.put(INK,0,y,-50.022,7.54,.268,.44,.023)
        for n in range(11):
            m.put(LEMON,(n-5)*.646,y,-50.25,.291,.252,.087,.012,PAINT,turn(.32))
    for s in [-1,1]:
        m.put(INK,s*3.875,high-.06,-49.997,.496,.698,.627,.067)
        m.tube_at(ORANGE,s*4.117,high-.023,-49.942,.22,.149,METAL,12,turn(pi/2))
        m.tube_at(HONEY,s*4.21,high-.023,-49.942,.151,.097,BULB,12,turn(pi/2))
    m.done('worksTrestleJump',14,1.872,True)
    m=Shop()
    # A single chevron casting repeats along each four-meter deck module.
    m.tint=srgb(LEMON)
    for z in [-1,1]:
        m.prism([(-2.434,.913),(0,-.556),(2.434,.913),(2.434,.428),(0,-1.041),(-2.434,.428)],
                -.019,.019,DECAL,0,seg=1,matrix=at(0,.011,z) @ roll(pi/2) @ yaw(pi/2))
    m.done('worksLaunch',4)


def canyon_board():
    m=Shop()
    for s in [-1,1]:
        x=3.119*s
        m.put(WALNUT,x,1.854,0,.372,3.781,.422,.043)
        m.put(STEEL,x,.288,0,.53,.641,.561,.044)
        for y in [.629,1.031,3.927]:m.put(BRASS,x,y,0,.44,.126,.488,.027,METAL)
    m.put(WALNUT,0,2.599,0,7.438,2.649,.617,.127)
    m.put(BRASS,0,2.625,.301,7.22,2.461,.153,.067,METAL)
    m.put(WINE,0,2.625,.378,7.057,2.299,.09,.038)
    m.type('RED ROCK',0,2.927,.46,5.456,.792)
    m.type('C A N Y O N',0,1.989,.46,4.504,.542,HONEY)
    for s in [-1,1]:
        for y in [1.816,3.342]:m.head(BRASS,s*3.234,y,.45,.099,.074,METAL,7)
        m.put(HONEY,s*2.774,1.966,.441,.516,.064,.066,.009)
    # Enamel setting sun and a tiny pair of mesas above the name.
    m.head(BRONZE,0,3.47,.078,1.335,.415,n=24)
    m.head(BRASS,0,3.47,.278,1.23,.084,n=24)
    m.head(ORANGE,0,3.47,.344,1.124,.061,PAINT,24)
    m.head(LEMON,0,3.866,.383,.55,.054,BULB,18)
    for x,h,w in [(-.811,.214,.44),(-.48,.609,.368),(-.197,.424,.171),(.452,.24,.961),(.719,.384,.238)]:
        m.put(WINE,x,3.604+h/2,.422,w,h,.069,.023)
    m.put(BRASS,0,3.633,.441,3.003,.076,.088,.029,METAL)
    m.done('worksCanyon',12,1.5,True)
