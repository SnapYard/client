"""Sluice gates in the headwall above the Red Rock bridge. Local zero is the catwalk."""
from works_foundry import *


def sluice():
    m=Shop()
    # Hide the inlet behind each grate. The water comes out over the lip below it.
    for s in (-1,1):
        x=2.142*s
        m.put(NAVY,x,-2.36,-.176,3.807,4.696,1.719,.084)
        m.put(INK,x,-1.919,.731,3.631,2.752,.286,.036)
        m.put(BLUE,x,-.989,.93,3.572,1.386,.204,.019,METAL)
        for j in range(5):
            m.put(TEAL,x,-.523-j*.224,1.063,3.412,.156,.12,.023)
        for q in (-1,1):
            b=x+q*1.568
            m.put(BRASS,b,-1.342,1.151,.161,2.449,.171,.024)
            m.head(ZINC,b,-.509,1.263,.061,.06,n=6)
        m.put(INK,x,-1.596,1.222,3.512,.218,.151,.019)
        for j in range(7):
            m.put(HONEY,x+(j-3)*.477,-1.596,1.3,.218,.215,.051,.009,PAINT,turn(.479))
        m.put(COPPER,x,-2.754,.777,3.529,.326,1.454,.041)
        m.put(BRASS,x,-2.619,1.396,3.681,.159,.296,.028,METAL)
    for x in (-4.272,0,4.272):
        m.put(0x80503F,x,-5.34,.147,.891,11.35,2.049,.096)
        m.put(NAVY,x,-4.763,1.249,.644,10.421,.552,.051)
        for h in [-8.22,-5.212,-3.178,-.601]:
            m.put(BRASS,x,h,1.229,.866,.242,.682,.024)
            m.head(HONEY,x,h,1.606,.114,.079,n=6)
        m.put(ORANGE,x,.561,.968,.649,1.328,.736,.037)
        m.put(INK,x,1.269,.964,.792,.195,.813,.043)
        m.lamp(x,1.508,.979,.268)
    m.put(INK,0,-.173,.044,11.024,.547,2.813,.036)
    m.put(STEEL,0,.007,.164,10.961,.256,2.545,.038)
    m.put(BRASS,0,-.369,1.466,10.609,.132,.094,.023)
    for s in (-1,1):
        for h in [.531,1.032]:m.bar(LEMON,(.071*s,h,.991),(5.316*s,h,.991),.073)
        for i in [1,2,3,5]:
            m.tube_at(LEMON,s*1.063*i,.636,.991,.051,1.144,n=7)
    # A brass valve wheel and bolted hubs over the working slide gates.
    for x in (-2.13,2.13):
        m.head(NAVY,x,-.913,1.183,.532,.176,n=16)
        m.halo(HONEY,x,-.913,1.311,.424,.064,n=16)
        m.head(RED,x,-.913,1.312,.162,.11,n=10)
        for i in range(3):m.put(BRASS,x,-.913,1.316,.844,.078,.059,.009,METAL,turn(i*pi/3))
    m.done('worksSluice',12,1.494,True)
