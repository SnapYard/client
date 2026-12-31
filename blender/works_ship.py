"""A moored coastal freighter, quay fenders and the footbridge to both ship-side bays."""
from works_foundry import *

MARINE, DECK, HULL = 0x183D56, 0x26797B, 0x092D48


def hull(m):
    # Run the deck edge out in three chines, with a raked bow and a square transom.
    side = [(-18.97,2.951),(-17.14,4.369),(12.194,4.369),(16.41,3.553),(19.38,1.883),(21.07,.382)]
    for y, high, c, sx, sz in [
        (-5.019,-3.024,WINE,.959,.902),(-3.054,-2.428,RED,.989,.963),
        (-2.489,-.42,HULL,1,1),(-.49,-.309,LEMON,1.002,1.007),(-.348,-.085,INK,1.002,1.009),
        (-.163,-.011,DECK,1,1)]:
        m.tint=srgb(c)
        outline=[(s*sz*z,-x*sx) for s in (1,-1) for x,z in (side if s==1 else reversed(side))]
        m.prism(outline,y,high,PAINT,0 if m.distant else .042,seg=1,matrix=turn(pi/2))
    for s in (-1,1):
        m.parent=yaw(0 if s==1 else pi)
        for j in range(13):
            x=s*(-16.26+j*2.452)
            if j not in (2,3,4,9,10,11):
                m.head(STEEL,x,-1.313,4.364,.265,.076,n=12)
                m.head(0x4D9EB6,x,-1.313,4.411,.19,.064,GLASS,12)
            if j in (1,5,8):
                m.halo(RUBBER,x,-1.714,4.482,.579,.182,PAINT,n=18)
                m.bar(STEEL,(x-.229,-1.286,4.514),(x,-.204,4.322),.043)
        m.type('RIVET STAR',8.08*s,-1.4,4.391,5.966,.883,ICE,.064)
        for j in range(4):m.put(ICE,-9.591*s,-1.371-.293*j,4.381,.522 if j%2 else .25,.088,.043)
        m.parent=Matrix.Identity(4)
        for x in (-16.37,14.627,17.056):
            z=s*(3.262 if x<17 else 1.752)
            m.put(NAVY,x,.137,z,1.374,.191,.696,.038)
            for i in (-1,1):
                m.tube_at(BRASS,x+.33*i,.389,z,.184,.412,n=10)
                m.tube_at(INK,x+.33*i,.571,z,.258,.124,n=10)
        for i in range(3):
            x,z=side[2+i]
            u,v=side[3+i]
            for h in (.24,.833):
                m.bar(PORCELAIN,(x,h,s*(z-.073)),(u,h,s*(v-.073)),.068,PAINT)
            for t in [0,.5]:
                m.tube_at(ICE,x+(u-x)*t,.431,s*(z+(v-z)*t-.076),.063,.89,PAINT,7)
        for x0,x1 in [(-16.818,0),(0,12.31)]:
            if s==1:continue
            for h in (.42,.866):m.bar(ZINC,(x0,h,-4.21),(x1,h,-4.21),.061)
            for i in range(7):m.tube_at(ICE,x0+i*(x1-x0)/6,.447,-4.21,.046,.907,PAINT,7)
    m.tube_at(INK,21.046,.397,0,.133,.888,n=7)
    m.put(HONEY,0,.009,0,2.563,.023,.116,.009)
    for s in (-1,1):m.put(ICE,s*1.57,.007,.108,.137,.024,8.275,.006)


def wheelhouse(m):
    # Coordinates relative to the stern deckhouse. The bridge faces the bow.
    base=at(-14.353,0,0)
    m.parent=base
    m.put(ICE,0,1.76,0,5.48,3.504,6.154,.123)
    m.put(MARINE,0,.289,0,5.613,.571,6.264,.052)
    m.put(PORCELAIN,0,3.663,0,5.822,.389,7.544,.056)
    m.put(RED,0,3.539,0,5.879,.147,7.628,.03)
    m.put(INK,0,3.985,0,5.394,.44,6.714,.069)
    m.put(ICE,0,4.235,0,5.109,.459,6.698,.036)
    m.put(MARINE,0,4.997,0,4.907,1.394,6.551,.071)
    m.put(ICE,0,5.844,0,5.342,.452,6.983,.078)
    m.put(RED,0,6.066,0,5.536,.196,7.096,.048)
    m.put(MARINE,1.787,4.885,-.032,2.114,1.547,6.492,.071)
    m.put(ICE,2.652,4.325,-.032,.397,.824,6.808,.058)
    for s in (-1,1):
        m.parent=base @ yaw(0 if s==1 else pi)
        for j in range(4):
            x=(j-1.5)*1.186
            m.put(INK,x,5.057,3.299,1.13,1.157,.194,.039)
            m.put(0x5CADC9,x,5.075,3.412,.952,.94,.127,.035,GLASS)
            m.put(0xA6F5FE,x,5.391,3.479,.846,.145,.044,.012,GLASS)
        m.put(RED,1.283,1.587,3.099,1.242,2.373,.173,.067)
        m.head(ZINC,1.326,2.115,3.171,.341,.152,n=14)
        m.head(MARINE,1.326,2.115,3.258,.226,.114,GLASS,12)
        for x in (-1.934,-.659):
            m.head(MARINE,x,2.086,3.132,.438,.136,n=16)
            m.head(0x5CADC9,x,2.086,3.213,.325,.047,GLASS,16)
        m.halo(ORANGE,-1.364,.967,3.229,.408,.144,PAINT,n=16)
        for k in [-1,1]:
            m.tube_at(PORCELAIN,-1.364+k*.391,.967,3.236,.145,.19,PAINT,9)
        for i in range(5):m.tube_at(PORCELAIN,i*1.269-2.543,4.224,3.676,.047,.82,PAINT,6)
        m.bar(PORCELAIN,(-2.58,4.624,3.676),(2.58,4.624,3.676),.069)
        m.head(0x45EA69 if s>0 else RED,1.87*s,6.063,3.58,.163,.169,BULB)
    m.parent=base @ yaw(pi/2)
    for i in range(5):
        x=(i-2)*1.326
        m.put(INK,x,5.061,2.808,1.261,1.157,.195,.028)
        m.put(0x65BED6,x,5.061,2.923,1.083,.966,.118,.031,GLASS)
    for i in (-1,0,1):
        m.put(INK,i*1.578,1.906,2.741,1.036,1.716,.142,.064)
        for j in range(5):m.put(STEEL,i*1.578,1.255+.316*j,2.82,.93,.106,.113,.01)
    m.parent=base
    for y,r,h,c in [(6.381,1.097,.467,NAVY),(7.548,.926,2.137,RED),(8.072,.938,.534,PORCELAIN),
                    (8.749,1.002,.483,INK),(9.023,.723,.235,STEEL),(9.028,.674,.246,INK)]:
        m.tube_at(c,-1.221,y,.132,r,h,PAINT,18)
    m.tube_at(BRASS,1.247,8.336,0,.112,4.413,n=9)
    for z in (-1.628,1.628):
        m.bar(PORCELAIN,(1.252,6.235,z),(1.252,9.126,0),.052)
        m.tube_at(LEMON,1.247,7.782,z,.151,.315,BULB,9)
    m.bar(ICE,(1.247,7.655,-1.762),(1.247,7.655,1.762),.089)
    m.tube_at(ICE,1.247,10.265,0,.369,.387,n=14)
    m.parent=Matrix.Identity(4)


def quay():
    m=Shop()
    m.put(STEEL,0,-1.955,0,7.999,4.314,.533,.056)
    m.put(INK,0,.112,-.091,7.993,.262,.642,.031)
    for i in range(8):
        m.put(LEMON if i%2==0 else RUBBER,i-3.5,.181,-.115,.99,.161,.678,.016)
    for x in (-2.71,2.71):
        m.put(NAVY,x,-1.748,-.287,.646,3.664,.237,.036)
        m.put(INK,x,-1.736,-.419,.481,3.306,.216,.034)
        for j in range(4):
            m.put(RUBBER,x,-.431-.891*j,-.522,.459,.145,.171,.017)
    m.done('worksWaterfront',9,1.213)
    m=Shop()
    for i in range(11):
        m.put(STEEL if i%2 else BLUE,0,.245,.409*(i-5),3.427,.16,.41,.013)
    for s in (-1,1):
        x=s*1.672
        m.put(LEMON,x,.36,0,.147,.173,4.586,.029)
        for j in range(4):
            m.tube_at(ZINC,x,.736,(j-1.5)*1.422,.067,.964,n=8)
        for y in [.867,1.194]:m.bar(LEMON,(x,y,-2.269),(x,y,2.269),.067)
    m.done('worksGangway',8,1.14)
    m=Shop()
    for i in [0,1,2]:
        y=.356+i*.095
        m.bar(PINE,(1.624,y,-3.052),(0,y,.009),.059)
    m.tube_at(INK,0,.311,0,.296,.602,n=12)
    m.tube_at(HONEY,0,.607,0,.391,.137,n=12)
    m.done('worksTie',8,1.04)


def ship():
    m=Shop()
    hull(m)
    wheelhouse(m)
    m.tube_at(MARINE,15.227,2.289,0,.113,4.56,n=9)
    m.bar(INK,(15.263,3.621,0),(17.881,.127,.031),.032)
    m.lamp(15.24,4.631,0,.217)
    for k in range(6):
        m.put(RED if k<4 else PORCELAIN,15.241-.239*k,4.012+.076*sin(1.243*k),.093*cos(1.243*k),
              .281,.782-.091*k,.092,.009,PAINT,yaw(.292*sin(1.213*k)))
    for s in [-1,1]:
        m.tube_at(NAVY,12.716,.418,s*1.909,.603,.887,PAINT,14)
        m.tube_at(ICE,12.716,.884,s*1.909,.711,.324,PAINT,14)
        m.tube_at(BRASS,12.716,1.062,s*1.909,.442,.136,n=14)
    m.done('worksCoaster',12,2.614)
    m=Shop()
    m.tube_at(RED,0,.194,0,.271,.376,n=14)
    m.put(PORCELAIN,0,.476,0,2.657,.315,.445,.063)
    for x in (-1.233,1.233):m.put(RED,x,.476,.007,.216,.33,.471,.037)
    m.done('worksRadar',8,.547)
    quay()
