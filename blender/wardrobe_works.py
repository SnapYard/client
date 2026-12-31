"""Rivet's presentation wrench and the station master's winged clock helmet."""
from wardrobe_shapes import *
from wardrobe_shared import DUMMY_RIGHT


def gear(m, p, r, thick, count, teeth='gold'):
    m.cyl(r*.88, -thick, thick, count*3, teeth, r*.05, p@FLIP)
    for i in range(count):
        f=p @ rot('Z', 360*i/count)
        m.box(-r*.16, r*.16, r*.763, r, -thick, thick, teeth, r*.044, matrix=f)
    m.cyl(r*.677, -.003, .002, count*3, 'dark', .0016, p@at(0, 0, -thick)@FLIP)
    m.torus(r*.579, r*.067, count*3, 6, 'trim', p@at(0, 0, -thick-.002)@FLIP)
    m.cyl(r*.312, -.005, .005, 8, teeth, .0012, p@at(0, 0, -thick-.003)@FLIP)


@item('held/goldtool', 'handR')
def wrench(m, _bone):
    # The same silhouette as the handle in the door medallion.
    p=DUMMY_RIGHT @ rot('Y', 76)
    # As thick where the hand is as the hollow of the hand.
    m.cyl(.0407, -.108, .108, 18, 'dark', .004, p)
    for i in range(7):
        m.torus(.0385, .004, 18, 6, 'trim' if i in (0,6) else 'main', p@at(0, -.093+i*.031, 0))
    m.box(-.035,.035,.101,.399,-.02,.02,'main',.008,matrix=p)
    m.torus(.051,.019,24,8,'main',p@at(0,-.176,0)@FLIP)
    m.torus(.048,.006,24,6,'trim',p@at(0,-.176,-.016)@FLIP)
    for y in [-.128,.101,.132,.302]:
        m.box(-.042,.042,y-.008,y+.009,-.027,.027,'gold',.005,matrix=p)
    plate(m,[(-.039,.325),(.039,.325),(.102,.389),(.127,.461),(.113,.524),
             (.082,.571),(.054,.575),(.054,.489),(.025,.467),(-.03,.467),(-.054,.489),
             (-.054,.575),(-.082,.571),(-.113,.524),(-.127,.461),(-.102,.389)],.054,'main',p,.008)
    for a in [0,180]:
        q=p@rot('Y',a)
        m.box(-.018,.018,.155,.278,-.024,-.009,'trim',.005,matrix=q)
        for i in range(3):
            m.box(-.012,.012,-.005,.005,-.011,0,'gold',.002,matrix=q@at(0,.184+i*.033,-.018)@rot('Z',28))
        gear(m,q@at(0,.38,-.026),.064,.012,10)
        for s in [-1,1]:
            for i in [0,1]:
                m.cyl(.008,-.002,.007,8,'trim',.0015,q@at(s*(.098-.008*i),.452+i*.045,-.027)@FLIP)


def wing(m,s):
    frame=at(s*.225,1.546,-.006) @ rot('Y',-90*s)
    # Each feather rises separately from a common brass hub.
    for i in range(3):
        pts=[(-.054*s,-.028),(.065*s,-.029),((.187+.043*i)*s,.016+i*.052),
             ((.216+.033*i)*s,.077+i*.053),(.034*s,.034),(-.041*s,.037)]
        # Local x runs along the side of the helmet.
        p=frame @ at(0,.034*i,-.012*i)
        plate(m,pts,.028,'main',p,.004)
        plate(m,[(x*.79,y*.69) for x,y in pts],.009,'gold',p@at(0,.011,-.016),.002)
    gear(m,frame@at(0,-.019,-.044),.073,.014,9,'main')


@item('head/clocksmith', 'head')
def clocksmith(m, _bone):
    m.lathe([(.193,1.455),(.229,1.46),(.234,1.485),(.207,1.506),(.216,1.564),
             (.197,1.635),(.144,1.702),(.065,1.732),(0,1.735)],42,'trim')
    m.cyl(.212,1.479,1.583,42,'dark',.006)
    for y,r in [(1.469,.231),(1.501,.219),(1.577,.214)]:
        m.torus(r,.009,42,6,'main',at(0,y,0))
    m.box(-.155,.155,1.461,1.481,-.302,-.141,'main',.008)
    m.box(-.136,.136,1.479,1.491,-.285,-.155,'trim',.004)
    for s in [-1,1]:
        wing(m,s)
        for j in range(5):
            m.cyl(.012,-.004,.006,8,'gold',.002,facing(.216,1.535,s*(40+j*26)))
        for j in [18,51]:
            sweep(m,[tuple(polar(r,y,s*j))for r,y in [(.213,1.574),(.21,1.613),(.166,1.685),
                  (.117,1.715),(.05,1.737)]],[.009,.009],7,'main',n=2)
    # A gear lies flat where the ribs meet, under a drop of brass.
    gear(m,at(0,1.739,0)@rot('X',90),.062,.008,10,'main')
    m.ball(.03,'gold',at(0,1.745,0)@scale(1,.75,1),16,10)
    # Ten past ten, like the clock on the station.
    q=at(0,1.596,-.225)@rot('X',10)
    m.cyl(.107,-.069,.015,32,'main',.006,q@FLIP)
    m.cyl(.088,.014,.02,32,'white',.001,q@FLIP)
    m.torus(.079,.004,32,6,'gold',q@at(0,0,-.021)@FLIP)
    for i in range(12):
        m.box(-.004,.004,.059,.071,-.023,-.018,'dark',.001,matrix=q@rot('Z',30*i))
    for n,L in [(60,.048),(-62,.067)]:
        m.box(-.005,.005,-.012,L,-.031,-.022,'dark',.002,matrix=q@rot('Z',n))
    m.cyl(.011,.025,.037,12,'gold',.002,q@FLIP)
