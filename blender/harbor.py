"""Shipwright's pier, channel markers, and the remains of a merchant brig."""
from kit import *
from parts import at, rot


def paint(m,c): m.tint=srgb(c)


BLUE, OCEAN, RED, CREAM = 0x043754, 0x008e9a, 0xf03624, 0xfff2cf
GOLD, TIMBER, DARK, ROPE = 0xffaf19, 0x7b3a24, 0x271f32, 0xe6964f


def wheel(m,T,D):
    paint(m,GOLD)
    m.torus(.541,.067,28 if D else 14,7 if D else 4,matrix=T)
    for k in range(8):
        q=T @ rot('Y',45*k)
        m.cyl(.042,0,.75,8,bevel=.006,matrix=q @ rot('Z',-90))
        if D:m.cyl(.065,.615,.752,10,bevel=.024,matrix=q @ rot('Z',-90))
    m.cyl(.163,-.109,.109,16,bevel=.019,matrix=T)
    paint(m,BLUE)
    m.cyl(.087,-.131,.131,12,matrix=T)


def ring(m,T):
    paint(m,RED)
    m.torus(.382,.102,28,8,matrix=T)
    for k in range(4):
        paint(m,CREAM)
        q=T @ rot('Y',45+k*90)
        m.cyl(.108,-.087,.087,12,matrix=q @ at(.38,0,0) @ rot('X',90))
    paint(m,ROPE)
    m.torus(.52,.023,20,5,matrix=T)


def lamp(m,x,y,z,D):
    T=at(x,y,z)
    paint(m,BLUE)
    m.cyl(.215,.0,.102,12,matrix=T)
    m.cyl(.245,.405,.605,12,r1=.08,matrix=T)
    paint(m,CREAM)
    m.cyl(.164,.096,.411,12,'glow',matrix=T)
    if D:
        paint(m,GOLD)
        for a in range(0,360,90):m.cyl(.019,.09,.427,6,matrix=T @ rot('Y',a) @ at(.16,0,0))


def pennant(m,T,D):
    paint(m,GOLD)
    m.cyl(.037,-.03,1.942,10,matrix=T)
    m.ball(.088,matrix=T @ at(0,1.95,0),seg=10,rings=5)
    paint(m,RED)
    m.prism([(0,1.04),(0,1.845),(1.54,1.625)],-.019,.019,bevel=.017,matrix=T)


def pier(m,D):
    rnd=random.Random(93)
    # +x goes to sea. Deck top is at 0. The working berth (+z) is deliberately open.
    paint(m,TIMBER)
    for z in (-1.25,1.25):m.box(-16.14,5.59,-.587,-.179,z-.119,z+.119,bevel=.019)
    for k in range(31):
        x=-15.75+k*.7
        paint(m,rnd.choice([0xbf713d,0xd78c4d,0xe29d53,0xbd6331,0xe19a50]))
        m.box(x-.34,x+.34,-.21,0,-1.75,1.75,bevel=.022,seg=2 if D else 1)
        if D:
            for side in [-1,1]:
                paint(m,0xa46039)
                for dx in [-.175,.175]:m.stud(x+dx,0,side*1.57,9)
                paint(m,0x80442c)
                m.cyl(.029,.001,.013,7,matrix=at(x,0,side*1.31))
    for j in [-15.74,-12.26,-8.75,-5.25,-1.75,1.75,5.25]:
        for side in (-1,1):
            z=side*1.59
            ht=.29 if side==1 and j>-6 and j<5 else .943
            paint(m,0x78432e)
            m.cyl(.193,-4.5,ht,12,matrix=at(j,0,z))
            for f in (-.73,ht-.28,ht-.12):
                paint(m,ROPE if f==ht-.28 else BLUE)
                m.cyl(.203,f,f+.102,12,matrix=at(j,0,z))
            paint(m,GOLD)
            m.cyl(.212,ht-.03,ht+.062,12,matrix=at(j,0,z))
            if abs(j-5.25)<.01 or j==-12.26:lamp(m,j,ht+.062,z,D)
            if j>-6:
                paint(m,0x212337)
                m.torus(.39,.14,16,7,matrix=at(j,-.731,side*1.81) @ rot('X',90))
            if j<5 and (side<0 or j<-9):
                paint(m,0xffcd77)
                m.rod((j,.717,z),(j+1.75,.551,z),.031,seg=7,mat='plastic')
                m.rod((j+1.75,.551,z),(j+3.49,.717,z),.031,seg=7,mat='plastic')
    # Gate with a two-sided wheel crest.
    for i in (-1,1):
        z=i*1.502
        paint(m,BLUE)
        m.box(-9.11,-8.396,0,3.66,z-.199,z+.199,bevel=.041)
        for h in [.09,.325,2.774,3.202]:
            paint(m,CREAM if h>.2 else RED)
            m.box(-9.13,-8.38,h,h+.11,z-.217,z+.217,bevel=.012)
        paint(m,TIMBER)
        m.rod((-8.75,2.72,z),(-8.75,3.565,i*.61),.093,mat='plastic')
        pennant(m,at(-8.75,3.59,z) @ rot('Y',i*17+90),D)
    paint(m,OCEAN)
    m.box(-9.19,-8.31,3.415,4.17,-1.947,1.947,bevel=.079)
    paint(m,CREAM)
    m.box(-9.225,-8.275,4.114,4.287,-2.015,2.015,bevel=.043)
    paint(m,BLUE)
    m.cyl(.813,-.508,.508,28,matrix=at(-8.75,3.898,0) @ rot('Z',90))
    for side in [-1,1]:wheel(m,at(-8.75+.612*side,3.898,0) @ rot('Z',90),D)
    if D:
        for x in [-1.785,-12.25]:ring(m,at(x,.961,-1.287) @ rot('X',90))
    pennant(m,at(.07,0,-1.6) @ rot('Y',94),D)


def buoy(m,D,green):
    c=0x19b776 if green else RED
    for y,h,r,r1,t in [(-.493,.62,.518,.84,c),(.112,.139,.858,.858,DARK),(.22,.219,.806,.606,c),
                         (.415,.195,.614,.473,CREAM),(.577,.095,.513,.494,c),(.655,.59,.194,.19,c)]:
        paint(m,t)
        m.cyl(r,y,y+h,16 if D else 9,r1=r1,matrix=at(0,0,0))
    lamp(m,0,1.19,0,D)


def signal(m):
    """A floating channel light. Its Fresnel lens takes the light color in-game."""
    for y,h,r,r1,c in [
        (-.75,.84,.86,1.22,BLUE),(.04,.25,1.28,1.28,DARK),(.25,.23,1.22,1.1,GOLD),
        (.45,.18,1.12,.83,CREAM),(.57,.16,.87,.84,BLUE),(.68,.25,.56,.47,GOLD),
        (.92,.69,.48,.335,BLUE),(1.54,.17,.37,.32,CREAM),(1.67,.21,.32,.39,RED),
        (1.85,.11,.56,.56,BLUE),(1.95,.084,.51,.51,GOLD),(2.82,.11,.56,.56,BLUE),
        (2.92,.29,.55,.16,GOLD),(3.19,.12,.15,.12,BLUE),
    ]:
        paint(m,c)
        m.cyl(r,y,y+h,24,r1=r1,bevel=.027)
    paint(m,GOLD)
    m.torus(.14,.032,24,6,matrix=at(0,3.39,0)@rot('X',90))
    for i in range(8):
        q=rot('Y',i*45)
        paint(m,DARK)
        m.cyl(.093,.68,.765,10,bevel=.017,matrix=q@at(.69,0,0))
        paint(m,CREAM)
        m.box(-.132,.132,.076,.257,1.241,1.303,bevel=.022,matrix=q)
        if i%2==0:
            paint(m,BLUE)
            m.cyl(.035,1.995,2.87,8,bevel=.008,matrix=q@at(.435,0,0))
            paint(m,GOLD)
            m.cyl(.043,2.54,2.65,8,matrix=q@at(.435,0,0))
    paint(m,CREAM)
    m.cyl(.317,2.03,2.835,20,'glow')
    for i in range(6):
        m.torus(.317,.037,18,6,'glow',at(0,2.13+i*.12,0))


def wreck(m,D):
    # A listed hull with an open split amidships and the remains of the mizzen.
    rng=random.Random(15)
    for side in (-1,1):
        for k in range(7):
            for j in range(-4,4):
                if j==-1 and side==1 or side==1 and abs(j)<2 and k>3: continue
                x=1.814*(j+.5)
                y=-.63+.407*k+.044*x*x
                z=(1.66+.127*k-.023*x*x)*side
                q=at(x,y,z) @ rot('Y',side*x*2.49) @ rot('Z',x*4.2) @ rot('X',side*13)
                paint(m, GOLD if k==5 else BLUE if k in [2,4] else rng.choice([0xa45228,0x914120,0x683722]))
                m.box(-.94,.943,-.2,.2,-.15,.15,bevel=.016,seg=1,matrix=q)
                if k==3 and D:
                    paint(m,GOLD)
                    m.torus(.174,.046,12,6,matrix=q @ at(0,0,side*.173) @ rot('X',90))
                    paint(m,DARK)
                    m.cyl(.15,0,.038,12,matrix=q @ at(0,0,side*.15) @ rot('X',-side*90))
    paint(m,TIMBER)
    m.box(-7.16,7.19,-.115,.208,-1.54,1.54,bevel=.06)
    for x in [-6.88,6.88]:m.box(x-.211,x+.221,0,4.215,-1.25,1.25,bevel=.069)
    T=at(2.39,0,-.315) @ rot('Z',-14) @ rot('X',-7)
    m.cyl(.282,-.5,11.57,12,r1=.137,matrix=T)
    m.cyl(.118,-3.45,3.45,12,matrix=T @ at(0,8.45,0) @ rot('Z',90))
    for i in [-1,1]:
        paint(m,ROPE)
        m.rod((2.47,.2,i*2.25),(4.65,9.18,-1.481),.041,mat='plastic')
        m.rod((i*6.79,3.83,.04),(4.65,9.18,-1.481),.038,mat='plastic')
    # Torn canvas in wind-bowed panels.
    for i in range(12):
        a=(i-6)*.465
        paint(m,CREAM if i not in (1,2,9,10) else RED)
        h=rng.uniform(2.61,4.51) if i!=4 else 1.221
        m.box(a,a+.467,-h,0,-.045,.039,bevel=.012,matrix=T @ at(0,8.423,.081) @ rot('X',-17))
    paint(m,GOLD)
    m.cyl(.63,9.45,10,16,r1=.903,matrix=T)
    pennant(m,T @ at(0,11.492,0) @ rot('Y',-80),D)
    wheel(m,at(-4.2,1.335,.32) @ rot('Z',71),D)
    if D:ring(m,at(4.462,2.521,2.02) @ rot('X',90))
