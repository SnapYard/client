"""Walks from the foundry. Porcelain lamps, hedges and tiled paths."""
from works_foundry import *

def clocklamp():
    m=Shop()
    for y,r,h,c in [(.18,.37,.36,NAVY),(.39,.294,.146,BRASS),(.71,.239,.56,PETROL),(.976,.236,.109,BRASS),(2.55,.107,3.2,NAVY),(3.297,.175,.113,COPPER),(4.085,.211,.213,BRASS)]:
        m.tube_at(c,0,y,0,r,h,n=10)
    for s in [-1,1]:
        m.bar(INK,(0,3.142,0),(.896*s,4.051,0),.057)
        m.lamp(1.09*s,3.726,0,.343)
    m.put(INK,0,4.147,0,2.792,.156,.221,.024)
    m.bead(HONEY,0,4.267,0,.189,METAL)
    m.done('worksLamp',7,1.1,True)

def hedge():
    m=Shop()
    m.put(INK,0,.217,0,5.73,.434,1.33,.061)
    m.put(RED,0,.56,0,5.59,.374,1.24,.032)
    m.put(BRASS,0,.692,0,5.64,.14,1.3,.017)
    m.put(PORCELAIN,0,.768,0,5.73,.137,1.36,.061)
    for i in range(8):
        j=i-3.5
        m.put(JADE,j*.69,1.02,0,.697,.577,1.232,.164)
        for a in [-1,1]:
            c=[0x84BB3C,0x569739,0x287D57,0x6CB041][(i*a)%4]
            m.put(c,j*.69,1.157+.119*sin(i),a*.315,.736,.567,.686,.131)
            m.tube_at(c,j*.69,1.418+.119*sin(i),a*.315,.176,.126,PAINT,8)
        for a in [-1,1]:
            if (i%2 and a==1):continue
            for b in [-1,1]:
                m.head(PORCELAIN if i%3 else SCARLET,j*.69+.074*b,1.266,.703+.055*a,.099,.058,PAINT,7)
        m.head(LEMON,j*.69,1.268,.809,.079,.065,PAINT,8)
    m.done('worksHedge',8,.91,True)

def lamprail():
    m=Shop()
    m.put(STEEL,0,-.092,0,3.448,.279,2.091,.063)
    m.put(0x748798,0,.045,0,2.948,.167,2.086,.019)
    for s in [-1,1]:
        m.put(HONEY,s*1.216,.136,0,.036,.023,2.089,.007)
        m.put(PETROL,s*1.554,.093,0,.288,.213,2.1,.023)
        m.studline(TURQUOISE,(s*1.554,.207,-.719),(s*1.554,.207,.719),4,.077)
        m.put(ICE,.303*s,.145,-.02,.74,.038,.116,.002,PAINT,yaw(-s*.5))
    m.done('worksWalk',6,.611,True)

def conifer():
    m=Shop()
    m.tube_at(WALNUT,0,.813,0,.518,2.45,PAINT,10,top=.324)
    for k,r in enumerate([1.99,1.673,1.18,.708]):
        y=1.714+1.21*k
        m.tube_at(0x155E55,0,y,0,r,.374,PAINT,10,top=r*.87)
        m.tube_at([0x19765B,0x388C50,0x41A362,0x65AC58][k],0,y+.77,0,r*.906,1.27,PAINT,10,top=r*.33)
        for i in range(10):
            a=tau*i/10
            m.tube_at(0x529652,r*.91*cos(a),y+.066,r*.91*sin(a),r*.091,.283,PAINT,6)
    m.tube_at(0x65AC58,0,7.014,0,.218,.274,PAINT,8)
    m.done('worksSpruce',7,2.1,True)

def walk():
    clocklamp()
    hedge()
    lamprail()
    conifer()
