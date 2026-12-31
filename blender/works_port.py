"""Signal station, pier, quay crane and the circular training lock."""
from works_foundry import *
from works_cranes import crane
from works_ship import ship

def beacon():
    m=Shop()
    m.tube_at(INK,0,.41,0,3.419,.93,PAINT,24)
    m.tube_at(BRASS,0,.961,0,3.21,.236,n=24)
    for i in range(7):
        r=3.066-i*.164
        m.tube_at(0xFAF2CD if i%2==0 else RED,0,2.1+i*2.08,0,r,2.119,PAINT,24,top=r-.164)
        for k in range(3):
            m.parent=yaw(tau*k/3+.22*i)
            m.head(PETROL,0,2+i*2.08,r-.061,.41,.24,n=14)
            m.head(BRASS,0,2+i*2.08,r+.09,.324,.12,n=14)
            m.head(0x35769F,0,2+i*2.08,r+.156,.238,.06,GLASS,14)
    m.parent=Matrix.Identity(4)
    m.put(INK,0,1.52,3.119,1.544,2.773,.25,.085)
    m.put(PETROL,0,1.5,3.266,1.255,2.551,.184,.062)
    m.bead(BRASS,.424,1.57,3.412,.093,METAL)
    m.lamp(0,3.27,3.473,.328)
    for y,c,h,r in [(15.45,INK,.594,2.6),(15.761,BRASS,.228,2.73),(16.133,NAVY,.512,1.84),(17.665,0xCEE8CA,2.5,1.52),(18.943,BRASS,.163,1.922),(19.126,RED,.29,2.154)]:
        m.tube_at(c,0,y,0,r,h, BULB if y==17.665 else PAINT,24)
    for i in range(12):
        a=i*tau/12
        m.tube_at(INK,2.57*cos(a),16.393,2.57*sin(a),.051,1.29,n=7)
        m.tube_at(NAVY,1.548*cos(a),17.634,1.548*sin(a),.119,2.896,n=8)
    for y in [16.419,16.965]:m.halo(BRASS,0,y,0,2.57,.056,R=Matrix.Identity(4))
    m.tube_at(RED,0,19.97,0,2.019,1.564,PAINT,24,top=.313)
    m.tube_at(BRASS,0,20.867,0,.274,.329)
    m.tube_at(BRASS,0,22.219,0,.069,3.09)
    m.bead(BRASS,0,23.754,0,.152,METAL)
    for i in range(5):m.put(RED,i*.442+.22,22.893+.082*sin(i),.111*sin(i),.463,1.22-.202*i,.079,.021,PAINT,yaw(-.239*cos(i)))
    m.done('worksLight',15,2.5,True)
    m=Shop()
    m.tube_at(WINE,0,.344,0,.671,.51,PAINT,16,top=.62)
    m.tube_at(PORCELAIN,0,.732,0,.62,.293,PAINT,16,top=.516)
    m.tube_at(RED,0,.993,0,.46,.421,PAINT,16,top=.171)
    m.tube_at(INK,0,1.433,0,.056,.733,n=8)
    m.bead(HONEY,0,1.78,0,.168,BULB)
    m.done('worksBuoy',10,.79)
    m=Shop()
    m.halo(ORANGE,0,0,0,.518,.18,PAINT,n=24)
    for n in range(4):
        a=tau*n/4
        m.tube_at(PORCELAIN,.517*cos(a),.517*sin(a),0,.194,.266,PAINT,10,turn(a))
    m.done('worksRing',12,.72)

def landing():
    """Low rescue step, rubber fenders, a pair of bollards and dry stairs to the quay.
    Origin at the water-facing edge of the low deck. See engineering/channel.ts."""
    m=Shop()
    for x in [-3.54,-1.76,0,1.76,3.54]:
        m.put(WALNUT,x,.705,1.05,.238,.323,2.013,.017)
        for z in [.47,3.98]:
            m.tube_at(WALNUT,x,-1.52,z,.219,4.43,PAINT,12)
            m.tube_at(NAVY,x,.433,z,.246,.18,METAL,12)
    m.put(PETROL,0,.574,.207,7.8,.567,.267,.037)
    for j in range(15):
        lower=j<6
        rise=min(3,max(0,j-5))
        y=1.08+.204*rise
        z=(j+.5)*.354
        c=[PINE,0xD6974E,0xDC9A59,0xECAD66][j%4]
        m.put(c,0,y-.124,z,7.79,.248,.351,.025)
        for side in [-1,1]:
            for edge in [1.812,3.181]:
                m.tube_at(BRONZE,edge*side,y,z,.034,.026,n=6)
        if j==0 or 6<=j<=8:
            m.put(LEMON,0,y-.099,z-.159,7.8,.2,.061,.012)
    for s in [-1,1]:
        x=s*3.47
        m.put(OAK,x,1.17,3.731,.295,.623,2.905,.019)
        for z,k in [(.526,1.08),(4.28,1.69)]:
            m.tube_at(NAVY,x,k+.135,z,.184,.35,n=12)
            m.tube_at(BRASS,x,k+.345,z,.23,.096,n=12)
            m.tube_at(TURQUOISE,x,k+.405,z,.168,.041,BULB,12)
        for i in range(3):
            m.put(PORCELAIN,s*(3.174-i*.32),1.088,1.162,.155, .02,1.362,.004,PAINT,yaw(-s*.31))
        for x in [s*2.96,s*1.64]:
            m.put(RUBBER,x,.537,.039,.42,.785,.214,.078)
            m.put(STEEL,x,.541,-.066,.389,.105,.036,.014,METAL)
        # Handrails stop short of the boarding zone.
        for z,y in [(1.73,1.08),(3.294,1.69),(4.89,1.69)]:
            m.tube_at(PETROL,s*3.758,y+.448,z,.065,.958,n=10)
            m.tube_at(BRASS,s*3.758,y+.077,z,.12,.179,n=10)
        for y in [.51,.91]:
            m.bar(BRASS,(s*3.758,1.08+y,1.73),(s*3.758,1.69+y,3.294),.079)
            m.bar(BRASS,(s*3.758,1.69+y,3.294),(s*3.758,1.69+y,4.89),.079)
    m.done('worksLanding',12,1.06)

def lift_gauge():
    """A load line on the dock gives the float test its full fourteen meter scale."""
    m=Shop()
    m.put(PETROL,0,.36,0,1.372,.72,1.19,.07)
    m.put(LEMON,0,.71,0,1.425,.123,1.248,.025)
    m.put(NAVY,0,7.588,0,.613,14.26,.49,.051)
    for s in [-1,1]:
        m.tube_at(BRASS,s*.28,7.583,.159,.058,13.937,n=8)
    for i in range(1,15):
        m.put(PORCELAIN if i%2 else ORANGE,0,i,.259,.496,.129,.056,.01)
        if i%2==0 and i!=14:
            m.put(PETROL,0,i-.01,.296,.732,.614,.071,.021)
            m.type(str(i),0,i,.354,.219*len(str(i)),.376)
    m.put(PETROL,0,14,0,2.431,1.134,.62,.094)
    m.put(TURQUOISE,0,13.493,.328,2.39,.116,.131,.024,BULB)
    m.type('14 m',0,14.064,.365,1.857,.562,PORCELAIN)
    for s in [-1,1]:
        m.tube_at(INK,s*.943,14.625,0,.18,.18,n=10)
        m.bead(TURQUOISE,s*.943,14.716,0,.149,BULB)
    m.done('worksLoadLine',10,1.34,True)

def pier():
    m=Shop()
    for i in range(13):
        z=(i-6)*.437
        m.put([PINE,0xE1A062,0xC18242,0xDB9651][i%4],0,-.068,z,4.314,.243,.433,.025)
        for x in [-1.683,1.683]:m.tube_at(BRONZE,x,.048,z,.043,.034,n=6)
    for s in [-1,1]:
        x=2.076*s
        m.put(WALNUT,1.696*s,-.287,0,.204,.415,5.697,.018)
        m.put(OAK,x*.975,-.169,0,.224,.41,5.677,.031)
        m.tube_at(WALNUT,x,-2.893,0,.274,7.672,PAINT,12)
        for h,c in [(-.525,NAVY),(.336,BRASS),(.82,RED),(1.017,PORCELAIN)]:m.tube_at(c,x,h,0,.303,.167,n=12)
        m.halo(BRONZE,x,.556,0,.275,.073,R=Matrix.Identity(4),n=18)
    m.done('worksPier',10,1.04)
    m=Shop()
    m.put(INK,0,.174,0,6.18,.45,4.841,.069)
    m.put(TURQUOISE,0,1.812,0,5.93,2.99,4.461,.074)
    for i in range(20):
        x=(i-9.5)*.297
        m.put(TEAL,x,1.8,2.216,.077,2.91,.124,.012)
    for s in [-1,1]:
        m.put(PORCELAIN,s*2.966,1.907,2.204,.279,3.79,.255,.033)
        m.put(BLUE,s*1.923,2.1,2.319,1.48,1.452,.216,.057)
        for x in [-.328,.328]:m.put(0x6FC7E7,s*1.923+x,2.109,2.432,.584,1.218,.085,.018,GLASS)
    m.put(PORCELAIN,0,1.816,2.359,1.894,3.088,.182,.056)
    m.put(RED,0,1.79,2.448,1.58,2.954,.144,.036)
    m.bead(BRASS,.576,1.745,2.584,.106,METAL)
    m.put(NAVY,0,3.391,0,6.21,.384,4.694,.079)
    m.put(NAVY,0,3.84,0,6.14,1.016,2.63,.026)
    for i in [-1,1]:
        m.put(RED,0,4.221,1.323*i,6.782,.33,3.224,.044,PAINT,roll(i*.456))
        for j in range(8):
            m.put(SCARLET,(j-3.5)*.814,4.402,1.387*i,.148,.171,3.214,.031,PAINT,roll(i*.456))
    sign(m,'COAST GUARD',0,3.524,2.787,4.618,.837,NAVY)
    m.done('worksHut',14,2.34,True)

def dam():
    m=Shop()
    for y,c,h,d in [(2.763,STEEL,11.175,1.32),(2.312,BLUE,.508,1.531),(6.707,HONEY,.271,1.582),(8.679,INK,.663,1.788),(9.041,ZINC,.213,1.897)]:
        m.put(c,0,y,0,3.882,h,d,.057)
    m.put(ZINC,0,4.126,0,1.083,9.557,1.954,.061)
    for y in [1.532,6.7,8.412]:m.put(BLUE,0,y,0,1.212,.561,2.17,.038)
    for s in [-1,1]:
        m.put(TEAL,s*1.16,4.547,.711,1.078,7.514,.156,.032)
        m.head(INK,s*1.16,5.118,.846,.406,.284)
        m.head(TURQUOISE,s*1.16,5.118,1.021,.288,.147,BULB)
    m.tube_at(NAVY,0,9.602,0,.087,1.146,n=8)
    m.put(BRASS,0,10.09,0,4.006,.123,.124,.011)
    m.put(BRASS,0,9.643,0,4.006,.083,.107,.011)
    m.done('worksLock',10,1.858)
    m=Shop()
    for i in range(9):
        m.put(NAVY,0,i,0,1.68,1.02,.25,.02)
        m.put(RED if i>6 else PORCELAIN,-.45,i,.185,.619,.162,.165,.026)
        for j in range(3):m.put(BRASS,-.549,i+.25+j*.25,.17,.335,.058,.098,.009)
        m.type(str(i),.318,i,.211,.433,.59)
    m.done('worksGauge',8,1.05)
    m=Shop()
    m.tube_at(RED,0,4.523,0,1.28,9.046,PAINT,12)
    m.halo(HONEY,0,9.126,1.726,1.714,.221,n=24)
    m.tube_at(ORANGE,0,9.08,.95,1.282,1.9,PAINT,14,roll(pi/2))
    m.head(INK,0,9.044,1.901,1.171,.133)
    m.head(TURQUOISE,0,9.044,2.003,.93,.124,BULB)
    for y in [.28,2.66,5.471,8.143]:m.tube_at(INK,0,y,0,1.409,.305,n=14)
    m.done('worksInlet',10,1.78,True)

def port():
    beacon()
    pier()
    landing()
    lift_gauge()
    crane()
    ship()
    dam()
