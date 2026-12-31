"""High Ridge aerial railway. The carriage runs on the wire and the coach is hung from a swivel."""
from works_foundry import *

from works_crew import pane, rider


def coach(i,body,stripe):
    # Origin at the middle of the cabin, 3.611 m below the rope.
    m=Shop()
    m.put(RUBBER,0,-1.349,0,2.339,.289,3.268,.108)
    m.put(body,0,-.668,0,2.549,1.271,3.52,.173)
    for s in [-1,1]:
        for z in [-1.615,-.55,.55,1.615]:
            m.put(BLUE,s*1.18,.516,z,.172,1.38,.138,.018)
        for x in [-1.15,0,1.15]:m.put(NAVY,x,.516,s*1.672,.094,1.35,.14,.018)
        for y in [-.073,1.142]:
            m.put(INK,0,y,s*1.694,2.431,.126,.146,.022)
            m.put(INK,s*1.218,y,0,.14,.126,3.422,.018)
    rider(m,at(.705,0,-1.071) @ yaw(1.951),i)
    rider(m,at(-.663,0,1.08) @ yaw(-1.18),i+1)
    rider(m,at(.512,0,1.096) @ yaw(-.196),i+3)
    rider(m,at(-.494,0,-1.079) @ yaw(3.17),i+2)
    m.put(PORCELAIN,0,-.23,0,2.58,.193,3.55,.063)
    m.put(stripe,0,-1.139,0,2.559,.229,3.565,.094)
    m.put(body,0,1.266,0,2.665,.307,3.673,.098)
    m.put(ICE,0,1.454,0,2.691,.195,3.719,.091)
    for s in [-1,1]:
        m.parent = yaw(0 if s>0 else pi)
        pane(m,0,.525,1.682,2.365,1.202)
        for x in [-.849,.849]:
            m.head(NAVY,x,-.712,1.774,.187,.069)
            m.head(HONEY if s<0 else RED,x,-.712,1.835,.126,.076,BULB)
        m.head(stripe,0,-.694,1.774,.336,.046,PAINT,16)
        m.head(NAVY,0,-.694,1.816,.281,.061,PAINT,16)
        for a in [0,pi/3,2*pi/3]:
            m.put(PORCELAIN,0,-.694,1.861,.432,.058,.039,.011,PAINT,turn(a))
        m.parent = yaw(s*pi/2)
        pane(m,0,.523,1.21,3.168,1.21)
        for x in [-.539,.539]:
            m.put(stripe,x,-.65,1.288,.048,1.011,.06,.011)
            m.put(STEEL,x,1.573,0,.211,.141,2.053,.022,METAL)
        m.put(NAVY,0,-1.328,1.296,1.259,.077,.281,.03,METAL)
        m.put(NAVY,0,-.691,1.298,.823,.551,.057,.034)
        m.put(BRASS,0,-.692,1.329,.756,.493,.02,.008)
    m.parent = Matrix.Identity(4)
    for s in [-1,1]:
        m.bar(BRASS,(0,1.593,s*1.037),(0,2.12,0),.095)
        m.put(STEEL,0,1.573,s*1.036,.769,.136,.248,.025)
    # Outboard C hanger clears the guide wheels and terminal rim.
    m.bar(INK,(0,2.103,0),(.62,2.571,0),.126)
    m.put(INK,.62,3.145,0,.229,1.411,.284,.033)
    m.put(BRASS,.62,3.126,0,.272,.351,.359,.046,METAL)
    m.bar(INK,(.62,3.773,0),(0,3.773,0),.116)
    m.tube_at(HONEY,.641,3.773,0,.152,.257,METAL,12,turn(pi/2))
    m.done('worksCoach'+str(i),14,1.784)


def numbers():
    if Shop.distant: return
    for n in range(6):
        m=Shop()
        for s in [-1,1]:
            m.parent=yaw(s*pi/2)
            m.type('0'+str(n+1),0,-.695,1.354,.527,.337,INK,.026,DECAL)
        m.done('worksNumber'+str(n),3,.19)


def roller():
    m=Shop()
    m.put(BLUE,0,.219,0,.321,.262,1.461,.061,METAL)
    for z in [-.56,.56]:
        m.tube_at(INK,0,.204,z,.188,.156,METAL,12,turn(pi/2))
        m.tube_at(STEEL,.113,.204,z,.13,.13,METAL,10,turn(pi/2))
    m.done('worksGrip',8,.362)
    m=Shop()
    m.tube_at(INK,0,0,0,.281,.171,METAL,14,turn(pi/2))
    for j in [-1,1]:
        m.tube_at(LEMON,.113*j,0,0,.315,.051,PAINT,14,turn(pi/2))
        m.tube_at(STEEL,.151*j,0,0,.104,.077,METAL,10,turn(pi/2))
        m.put(RED,.148*j,0,.19,.023,.081,.235,.009)
    m.done('worksRoller',8,.56)


def mast():
    m=Shop()
    m.tube_at(STEEL,0,.831,0,.961,1.721,PAINT,10,top=.81)
    m.tube_at(BLUE,0,7.154,0,.464,11.59,PAINT,12,top=.302)
    for y in [2.1,9.212,11.42]:m.tube_at(LEMON,0,y,0,.489,.432,n=12)
    for s in [-1,1]:
        m.bar(STEEL,(0,10.49,0),(s*2.261,12.314,0),.121)
    if not m.distant: ladder(m,0,1.557,.469,10.46)
    m.done('worksPylon',10,1.719,True)
    m=Shop()
    m.put(RED,0,-.813,0,5.908,.422,.641,.082)
    for s in [-1,1]:
        m.put(NAVY,s*2.457,-.408,0,.232,.345,2.192,.039)
        for z in [-.756,0,.756]:
            m.tube_at(STEEL,s*2.623,-.319,z,.079,.786,METAL,10,turn(pi/2))
        m.put(LEMON,s*2.688,-.882,0,.377,.176,.656,.031)
    m.done('worksYoke',9,1.182)
    m=Shop()
    m.put(INK,0,0,0,.091,.091,1.004,0,METAL)
    m.done('worksCable',4)


def flywheel():
    m=Shop()
    m.halo(RED,0,0,0,2.575,.19,PAINT,Matrix.Identity(4),52)
    for y in [-.166,.166]:
        m.halo(HONEY,0,y,0,2.596,.114,METAL,Matrix.Identity(4),52)
    m.tube_at(BRASS,0,0,0,.561,.475,METAL,18)
    for n in range(8):
        m.parent=yaw(n*pi/4)
        m.put(RED,1.471,0,0,2.167,.254,.242,.055)
        m.tube_at(ZINC,2.37,.127,0,.111,.072,METAL,8)
    m.done('worksReturn',11,1.37)


def depot(high):
    m=Shop()
    # Raised platforms. The line enters through the open back and returns around the center shaft.
    m.put(INK,0,.319,0,2.726,.72,2.86,.147)
    m.tube_at(PETROL,0,6.742,0,.821,12.918,PAINT,14)
    for y in [.823,6.832,10.728,12.811]:m.tube_at(LEMON,0,y,0,.901,.33,PAINT)
    m.tube_at(INK,0,13.876,0,.428,1.364)
    for side in [-1,1]:
        x=side*4.975
        for s in [-1,1]:
            z=s*4.428
            m.put(STEEL,x,.394,z,1.193,1.199,1.204,.141)
            m.put(BLUE,x,7.749,z,.463,14.514,.506,.048)
            for y in [1.031,6.947,8.136,14.221]:m.put(LEMON,x,y,z,.636,.25,.652,.043)
            m.bar(BRASS,(x,5.398,z),(x-side*2.017,7.602,z),.142)
            m.bar(BLUE,(x,1.034,z),(x,7.588,-z),.138)
            m.bar(RED,(.23,2.617,0),(x,7.674,z),.148)
            m.lamp(x,14.234,z+.157,.25)
        m.put(WINE,x,8.882,0,.198,1.681,8.732,.051)
        m.put(SCARLET,x,9.72,0,.273,.211,8.964,.062)
        m.put(NAVY,x,14.316,0,.237,.352,9.817,.061)
        for z in [-1.68,1.68]:m.put(STEEL,x,11.84,z,.181,4.894,.17,.033)
        for s in [-1,1]:
            m.bar(RED,(x,12.98,s*4.39),(x,14.537,s*2.92),.164)
            m.put(HONEY,x*1.03,8.64,s*3.946,.074,1.089,.152,.026)
        m.parent=yaw(side*pi/2)
        sign(m,'HIGH RIDGE',0,8.878,5.041,6.013,1.274,BLUE)
        m.parent=Matrix.Identity(4)
    m.put(BLUE,0,7.723,0,10.718,.529,10.121,.079)
    m.put(ZINC,0,8.013,0,10.649,.123,10.056,.034)
    for i in range(22):
        m.put(LEMON if i%2 else INK,(i-10.5)*.444,7.793,5.073,.409,.266,.06,.008,PAINT,turn(-.254))
    for h,c,w,d in [(14.799,NAVY,11.15,10.617),(15.139,RED,11.23,10.776),(15.41,ICE,11.264,10.894)]:
        m.put(c,0,h,0,w,.387,d,.084)
    for i in range(12):
        for z in [-4.372,4.372]:m.tube_at(ICE,(i-5.5)*.849,15.731,z,.27,.316,PAINT,11)
    m.put(NAVY,0,8.72,4.987,10.143,1.251,.142,.037)
    m.put(HONEY,0,9.385,4.987,10.302,.128,.214,.036,METAL)
    for s in [-1,1]:
        m.bar(RED,(4.967*s,12.657,5.01),(3.064*s,14.727,5.01),.178)
        m.head(HONEY,4.561*s,8.862,5.108,.232,.169,BULB)
        m.lamp(s*4.14,14.19,5.093,.247)
        for j in range(3):
            m.put(HONEY,s*(1.39+j*.57),8.767,5.074,.37,.594,.094,.013,METAL,turn(-s*.34))
    m.head(BRASS,0,8.748,5.113,.782,.21,METAL,18)
    m.head(BLUE,0,8.748,5.274,.688,.135,PAINT,18)
    for a in [0,pi/3,pi*2/3]:
        m.put(ICE,0,8.748,5.377,1.044,.112,.084,.019,PAINT,turn(a))
    m.parent=yaw(pi)
    sign(m,'SUMMIT' if high else 'VALLEY',0,15.224,5.501,7.394,1.365,BLUE if high else RED)
    m.parent=Matrix.Identity(4)
    sign(m,'SUMMIT' if high else 'VALLEY',0,14.857,5.549,7.369,1.437,BLUE if high else RED)
    if not m.distant:ladder(m,-4.53,.722,4.911,6.673)
    m.done('worksSummit' if high else 'worksValley',13,2.373,True)


def trains():
    for i,palette in enumerate([(LEMON,RED),(SCARLET,PORCELAIN),(TEAL,HONEY)]):coach(i,*palette)
    numbers()
    roller()
    mast()
    flywheel()
    depot(False)
    depot(True)
