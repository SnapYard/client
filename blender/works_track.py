"""Rivet Works. Starting gates, timing line, desert road hardware and demolition stands."""
from works_foundry import *

def track():
    m=Shop()
    # Surface at zero, local -Z forward. A repeating four meter plate.
    m.put(0x293C4D,0,-.255,0,8,.49,4.006,.032)
    m.put(0x41505C,0,-.052,0,7.512,.105,3.992,.013)
    for s in [-1,1]:
        for x,w,c in [(3.47,.102,PORCELAIN),(3.25,.066,HONEY),(2.79,.079,STEEL)]:
            m.put(c,s*x,.006,0,w,.014,3.98,0)
        m.put(0x333D47,s*1.13,.0015,0,.43,.012,4,0)
        for i in range(4):m.put(RED if i%2 else PORCELAIN,3.812*s,-.088,-1.5+i,.38,.298,.982,.016)
        m.put(ORANGE,s*4,-.14,0,.075,.164,3.89,.012)
    m.put(CREAM,0,.008,0,.118,.017,1.41,0)
    m.done('worksRoad',6,.42)
    m=Shop()
    for i in range(3):
        for s in [-1,1]:m.put(LEMON,1.12*s,.025,1.63-i*1.19,2.671,.029,.36,.012,DECAL,yaw(-.5*s))
    m.done('worksSpeed',4)
    m=Shop()
    for i in range(2):
        for j in range(16):m.put(PORCELAIN if (i+j)%2 else INK,.406*(j-7.5),.019,.406*(i-.5),.406,.024,.406,0)
    m.done('worksStripe',4)
    m=Shop()
    m.put(LEMON,0,0,0,7,.18,.31,.041)
    for i in range(15):m.put(NAVY,(i-7)*.45,.085,0,.21,.023,.28,.01)
    m.done('worksRib',4)

def gate(word,top):
    m=Shop()
    for s in [-1,1]:
        x=s*4.71
        m.put(INK,x,.39,0,1.31,.78,1.83,.091)
        m.put(top,x,2.91,0,.963,4.95,1.26,.071)
        m.put(STEEL,x,3.34,0,.683,4.21,1.28,.044,METAL)
        m.put(NAVY,x,3.36,0,.61,4.09,1.34,.036)
        for i in range(6):m.put(BRASS,x,1.809+i*.53,.689,.541,.106,.088,.021,METAL,turn(-.36*s))
        for h in [.74,1.05,5.0,6.18]:m.put(BRASS,x,h,0,1.195,.23,1.55,.037,METAL)
        m.put(top,x,5.639,0,1.17,1.14,1.44,.092)
        m.head(INK,x,5.62,.73,.446,.21)
        m.head(TURQUOISE if word=='Start' else HONEY,x,5.62,.866,.305,.126,BULB)
        m.tube_at(BRASS,x,7.04,0,.052,2.46,n=8)
        m.bead(PORCELAIN,x,8.31,0,.136)
        for j in range(4):
            m.put(top,x+s*(.23+.43*j),7.71+.151*sin(j*1.6),.152*sin(j*.9),.461,.97,.078,.017,PAINT,yaw(-s*.26*cos(j*.8)))
        m.bar(INK,(x,3.125,0),(s*2.613,5.39,0),.174)
        m.bar(ZINC,(x,3.219,.26),(s*2.814,5.409,.26),.058)
    m.put(top,0,5.64,0,8.59,1.05,1.29,.058)
    for h in [5.075,6.247]:m.put(BRASS,0,h,0,8.46,.173,1.32,.058,METAL)
    for i in range(14):
        x=(i-6.5)*.59
        for j in range(2):m.put(PORCELAIN if (j+i)%2 else INK,x,5.361+j*.49,0,.59,.49,1.33,0)
    for a in [0,pi]:
        m.parent=yaw(a)
        sign(m,word.upper(),0,5.67,.796,4.74,1.69,top)
    m.done('works'+word,14,2.3,True)

def fixtures():
    m=Shop()
    for x in [-1.76,1.76]:
        m.put(STEEL,x,.61,0,.17,1.28,.17,.012,METAL)
        m.put(INK,x,.135,0,.52,.36,.44,.031)
        m.put(BRASS,x,1.31,0,.289,.45,.24,.014)
        m.put(PORCELAIN,x,1.429,.124,.19,.127,.044,.014,BULB)
    for h,c in [(.58,RED),(1.12,PORCELAIN)]:m.put(c,0,h,0,4.29,.28,.16,.036)
    m.done('worksFence',8,1)
    m=Shop()
    m.put(NAVY,0,.185,0,1.29,.37,1.29,.026)
    m.tube_at(INK,0,5.34,0,.243,10.23,n=10,top=.152)
    for h in [.477,1.64,7.92,10]:m.tube_at(BRASS,0,h,0,.289,.3,n=10)
    m.put(STEEL,0,10.21,0,3.878,1.83,.52,.084,METAL)
    m.put(NAVY,0,10.21,.25,3.67,1.655,.298,.056)
    for i in range(5):
        for j in range(2):
            m.head(BRASS,(i-2)*.711,9.89+j*.686,.417,.298,.16)
            m.head(PORCELAIN,(i-2)*.711,9.89+j*.686,.515,.24,.12,BULB,12)
    m.done('worksFloodlight',9,1.4)
    m=Shop()
    m.tube_at(BRASS,0,2.56,0,.047,5.12,n=9)
    m.tube_at(RED,0,.28,0,.224,.56,n=10)
    m.bead(HONEY,0,5.21,0,.099)
    for i in range(5):m.put(SCARLET if i%2==0 else PORCELAIN,.33+.543*i,4.71+.094*sin(i),.139*sin(i),.56,1.21-i*.164,.1,.03,PAINT,yaw(-.204*cos(i)))
    m.done('worksPennant',8,1)
    m=Shop()
    m.put(INK,0,.48,0,1.36,.92,1.36,.068)
    m.tube_at(HONEY,0,.54,0,.86,.74,n=12)
    for h in [.19,.42,.66,.91]:m.tube_at(RUBBER,0,h,0,.884,.118,n=12)
    m.done('worksTires',7,.82,True)

def terrace():
    m=Shop()
    # One seven-meter section of stands. The roof spans its neighbors.
    for i in range(6):
        y=.51+.56*i;z=-.978*i
        m.put(BLUE,0,y*.5,z,7,y,1,.018)
        m.put(ICE,0,y,z,7,.132,1,.031)
        for j in range(6):
            x=1.023*(j-2.5)
            c=[RED,SCARLET,PORCELAIN,TEAL,0x1971C6,NAVY][i]
            m.put(c,x,y+.238,z,.92,.25,.82,.06)
            m.put(c,x,y+.485,z-.34,.916,.594,.173,.06,PAINT,roll(-.134))
    for x in [-3.18,3.18]:
        m.put(SCARLET,x,4.12,-5.398,.24,8.36,.331,.02,METAL)
        m.bar(BRASS,(x,5.48,-5.4),(x,8.74,-1.47),.124)
        m.put(BRASS,x,8.34,-3,.16,.16,6.36,.024,METAL,roll(-.196))
    m.put(RED,0,8.46,-3.02,7,.28,6.36,.039,PAINT,roll(-.196))
    m.put(INK,0,9,.051,7,.58,.31,.031)
    for i in range(11):m.head(CREAM,(i-5)*.62,9,.222,.104,.091,BULB,8)
    m.put(BLUE,0,.235,.676,7,.466,.413,.016)
    m.put(ICE,0,.48,.691,7,.073,.414,.016)
    for x in [-2.91,2.91]:m.tube_at(INK,x,.826,.815,.054,.758,n=8)
    for h in [.792,1.149]:m.put(BRASS,0,h,.815,7,.068,.071,.012,METAL)
    m.done('worksStand',8,1.9,True)
    m=Shop()
    for x in [-2.45,2.45]:
        m.put(INK,x,3.54,0,.382,7.1,.52,.031)
        m.bar(HONEY,(x,.56,0),(x*.4,3.78,0),.098)
    m.put(SCARLET,0,5.982,0,10.28,4.91,.72,.19)
    m.put(INK,0,5.98,.36,9.94,4.57,.24,.077)
    m.type('BREAKAWAY',0,6.78,.54,9.22,1.32,PORCELAIN,.075)
    m.type('Y A R D',0,5,.53,7.614,1.44,HONEY,.076,BULB)
    for s in [-1,1]:
        for i in range(20):m.head(HONEY,.472*(i-9.5),5.982+s*2.29,.558,.099,.059,BULB,8)
    m.done('worksDerby',12,1.52)
    for i,c in enumerate((SCARLET,LEMON,BLUE)):
        m=Shop()
        m.put(c,0,0,0,1.029,.462,.58,.04)
        for x in [-.34,0,.34]:m.tube_at(c,x,.237,0,.113,.063,PAINT,8)
        m.put(PORCELAIN if i!=1 else INK,0,.007,.294,.599,.121,.02,.006,PAINT,turn(.377))
        m.done('worksBrick'+str(i),7,.62)

def tracks():
    track()
    gate('Start',TEAL)
    gate('Finish',RED)
    fixtures()
    terrace()
