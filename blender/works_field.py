"""Proving ground architecture, from the viaduct footings to the mountain drop tower."""
from works_foundry import *

def zigzag(m,x1,x2,y,z,h,n=6,material=BRASS):
    for j in range(n):
        f=(x2-x1)/n
        m.bar(material,(x1+j*f,y+(j%2)*h,z),(x1+(j+1)*f,y+((j+1)%2)*h,z),.104)

def platform(m,outer):
    for i,(r,c) in enumerate([(1,INK),(.957,BRASS),(.918,STEEL),(.865,BLUE)]):
        m.tube_at(c,0,.037+.026*i,0,r*outer,.127,PAINT,48)
    for j in range(24):
        a=tau*j/24
        m.put(CREAM if j%3 else LEMON,.808*outer*cos(a),.191,-.808*outer*sin(a),outer*.053,.029,.134,.006,DECAL,yaw(a))
    for j in range(8):
        a=tau*j/8
        m.tube_at(PORCELAIN,outer*.939*cos(a),.159,outer*.939*sin(a),.147,.082,BULB,8)

def pads():
    m=Shop()
    platform(m,6.36)
    for x in [-1.52,1.52]:m.put(PORCELAIN,x,.204,0,.776,.044,5.78,.02)
    m.put(PORCELAIN,0,.2,0,2.56,.034,.758,.016)
    m.done('worksHelipad',9,1.7)
    m=Shop()
    platform(m,5.3)
    for i,c in enumerate((PORCELAIN,RED,PORCELAIN,RED)):
        m.tube_at(c,0,.181+.014*i,0,3.41-i*.847,.028,PAINT,40)
    m.done('worksTarget',7,1.4)
    m=Shop()
    for s in [-1,1]:
        x=s*.417
        m.put(INK,x,.137,0,.531,.27,3.74,.053)
        m.put(SCARLET,x,.28,0,.58,.18,3.87,.024)
        for t in [-1,1]:
            m.bar(STEEL,(x,.22,1.46*t),(x,.676,-1.41*t),.085)
            m.head(BRASS,x,.416,.068,.104,.132)
        m.put(INK,x,.683,0,.548,.166,3.8,.037)
        for j in range(9):m.put(HONEY,x,.771,(j-4)*.412,.505,.033,.219,.006,DECAL,yaw(-.374))
    for z in [-1.2,1.2]:m.put(RED,0,.67,z,1.18,.192,.363,.031)
    m.done('worksJack',9,1.5)

def tower():
    m=Shop()
    for s in [-1,1]:
        x=s*5.49
        m.put(BLUE,x,.45,0,2.41,.916,2.43,.151)
        m.put(RED,x,1.02,0,2.1,.623,2.12,.057)
        for dx in [-.724,.724]:
            for z in [-.71,.71]:
                m.put(LEMON,x+dx,13.97,z,.269,26.24,.268,.029)
        for j in range(9):
            y=j*2.88+.922
            m.put(TEAL,x,y,0,1.819,.224,1.802,.025)
            for h in [-.613,.613]:
                m.bar(ORANGE,(x-.63,y,h),(x+.63,y+2.792,h),.13)
                m.bar(BRASS,(x+.63,y,h),(x-.63,y+2.792,h),.124)
                m.bar(BRASS,(x+h,y,-.62),(x+h,y+2.81,.62),.124)
        m.put(NAVY,x+1.09*s,11.21,0,.712,21.154,.189,.031)
        for i in range(21):
            yy=1.216+i
            m.put(RED if i%5 else PORCELAIN,x+s*1.09,yy,.148,.58 if i%5==0 else .344,.092,.116,.011)
            if i%5==0:m.type(str(i),x+s*1.109,yy+.379,.15,.253 if i<10 else .467,.33)
        m.put(RED,x,26.4,0,2.244,1.56,2.57,.083)
        m.lamp(x,25.298,1.34,.375)
        m.tube_at(RED,x,27.348,0,.241,.431,BULB,10)
    for y in [25.9,27.02]:m.put(HONEY,0,y,0,10.41,.285,1.78,.056,METAL)
    zigzag(m,-5,5,25.99,.724,.965,10,ORANGE)
    sign(m,'EGG DROP',0,26.815,1.105,8.39,1.828,RED)
    m.put(NAVY,0,25.738,0,3.97,.288,1.76,.059)
    ladder(m,5.485,.56,1.11,24.28)
    m.done('worksTower',11,2.8,True)
    m=Shop()
    for x in [-.512,.512]:
        m.tube_at(INK,x,2.045,0,.042,4.09,n=7)
        m.halo(BRASS,x,.12,0,.175,.057,n=14)
    m.done('worksSling',9,.65)

def terminal():
    m=Shop()
    m.put(NAVY,0,.072,0,6,.23,4.78,.081)
    for i in range(7):m.put(0x8D9C9E,0,.18,(i-3)*.644,5.83,.073,.62,.009)
    m.put(RED,0,1.78,-1.911,5.641,3.52,.349,.072)
    for i in range(14):
        x=(i-6.5)*.396
        m.put(SCARLET,x,1.829,-1.693,.36,3.12,.125,.032)
    for x in [-2.65,2.65]:
        m.put(PETROL,x,1.92,-1.453,.422,3.734,1.37,.083)
        m.put(NAVY,x,2.05,-.766,.29,3.18,.16,.041)
        m.bar(BRASS,(x,1.88,-.709),(x,3.596,1.076),.098)
        for y in [.213,.492,3.117]:m.put(BRASS,x,y,-1.409,.52,.172,1.57,.036,METAL)
        m.lamp(x,2.784,-.539,.189)
    for y,c,w,d in [(3.59,NAVY,6.26,4.12),(3.863,BRASS,6.432,4.25),(4.05,RED,6.5,4.38)]:
        m.put(c,0,y,-.341,w,.26,d,.05)
    for i in range(8):
        x=(i-3.5)*.761
        m.tube_at(SCARLET,x,4.22,.926,.24,.249,PAINT,12)
        m.tube_at(SCARLET,x,4.22,-1.696,.24,.249,PAINT,12)
    for i in range(15):m.put(LEMON if i%2 else INK,(i-7)*.384,.243,1.945,.274,.035,.434,.009,PAINT,yaw(-.42))
    m.done('worksStation',12,2.22,True)
    m=Shop()
    for s in [-1,1]:
        m.tube_at(RED,s*2.37,2.047,0,.119,4.098,n=10)
        for y in [.5,1.75,3.56]:m.tube_at(BRASS,s*2.37,y,0,.156,.18,n=10)
    sign(m,'RIVET WORKS',0,3.46,0,5.776,1.22,RED)
    m.tube_at(BRASS,0,4.337,0,.119,1.146,n=8)
    gearScale=.8
    m.parent=at(0,4.924,0)
    gear(m,gearScale,12)
    m.done('worksBoard',12,1.04)

def foundations():
    m=Shop()
    m.put(BLUE,0,-.679,0,7.19,1.386,2.423,.099)
    for j in range(5):
        x=1.42*(j-2)
        m.put(STEEL,x,-4.874,0,1.368,8.713,1.82,.082)
        m.put(ZINC,x,-.306,0,1.384,.393,2.562,.044)
    m.put(NAVY,0,-1.397,0,7.355,.364,2.54,.051)
    for s in [-1,1]:
        x=s*2.809
        m.put(WINE,x,-3.596,.106,.61,7.12,2.432,.055)
        for j in range(6):
            y=1.64-j*1.358
            m.put(PORCELAIN if j%2 else RED,x,y,1.17,.294,1.321,.26,.021)
        m.lamp(x,2.396,1.17,.273)
        m.bar(BRASS,(x,-3.96,.974),(x,-.08,2.134),.148)
        m.put(RED,x,-.194,1.58,.414,.377,1.714,.034)
    m.done('worksAnchor',11,2.4)

def field():
    pads()
    tower()
    terminal()
    foundations()
