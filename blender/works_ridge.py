"""High Ridge. Split log rescue lodge, and mountain emblem."""
from works_foundry import *
from works_cable import trains

def lodge():
    m=Shop()
    m.put(0x536070,0,.142,0,9.84,.641,6.841,.074)
    m.put(WALNUT,0,2.89,0,9.422,5.12,6.31,.08)
    for n in range(13):
        y=.558+n*.388
        m.put(OAK if n%3 else 0x9E562C,0,y,0,9.683,.359,6.519,.068)
        for x in [-4.031,4.031]:
            m.head(PINE,x,y,3.28,.157,.114,PAINT,8)
    for x in [-3.212,3.212]:
        m.put(NAVY,x,2.52,3.319,2.294,2.621,.205,.032)
        for i in [-1,1]:
            for j in [-1,1]:
                m.put(0xFFB33A if i==j else 0xECB256,x+.442*i,2.52+j*.481,3.432,.81,.89,.113,.044,GLASS)
        for y in [1.21,3.69]:m.put(ICE,x,y,3.53,2.45,.224,.583,.074)
    m.put(INK,0,2.088,3.31,2.49,3.616,.396,.088)
    m.put(RED,0,2.05,3.5,2.081,3.392,.26,.027)
    for x in [-.619,0,.619]:
        m.put(0x7AD6E0,x,2.713,3.688,.563,1.252,.126,.03,GLASS)
        m.put(WINE,x,1.166,3.668,.521,1.311,.184,.031)
    for x in [-1.552,1.552]:
        m.bar(INK,(x,3.72,3.181),(x,3.72,3.88),.073)
        m.lamp(x,3.39,3.912,.292)
    m.head(BRASS,.731,1.973,3.822,.113,.126)
    sign(m,'HIGH RIDGE',0,4.576,3.513,6.306,.94,WINE)
    for i in range(11):
        m.put(RED,0,5.4+i*.321,0,9.706-i*.848,.36,6.525,.026)
    for s in [-1,1]:
        r=turn(-s*.654)
        for h,col in [(6.79,BLUE),(7.09,ICE)]:
            m.put(col,s*2.668,h,0,7.59,.357,8.33,.079,PAINT,r)
        for i in range(6):
            m.tube_at(ICE,s*(3.993+.25*i),5.54-.123*i,4.196,.03,.97+sin(3*i)*.434,PAINT,7,top=.126)
        for i in range(8):
            m.bead(PORCELAIN,s*5.59,4.969,i-3.47,.569,PAINT,8,(.72,.44,1.098))
        for y in [1.879,3.92]:
            m.put(BRONZE,s*4.79,y,0,.231,.195,6.757,.063)
    m.head(BRASS,0,6.711,3.418,1.018,.24,METAL,20)
    m.head(PETROL,0,6.711,3.556,.941,.191,PAINT,20)
    for a in [0,pi/3,pi*2/3]:m.put(ICE,0,6.711,3.66,1.362,.13,.125,.024,METAL,turn(a))
    m.put(0x743D2F,-3.086,7.022,.4,1.078,4.42,1.398,.055)
    m.put(ICE,-3.086,9.249,.4,1.36,.331,1.71,.096)
    m.done('worksLodge',13,2.3,True)


def ridge():
    lodge()
    trains()
