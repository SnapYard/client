"""The loading cradle and the supports below the delivery run."""
from works_foundry import *

def wrench(m,x,z,s):
    m.parent=at(x,.153,z)@yaw(s*.51)
    m.put(ZINC,0,0,0,.123,.077,.851,.031,METAL)
    m.put(STEEL,0,.039,.012,.068,.014,.503,.006,METAL)
    m.halo(ICE,0,0,.448,.119,.046,METAL,Matrix.Identity(4),16)
    m.put(ZINC,0,0,-.399,.26,.078,.132,.033,METAL)
    for k in [-1,1]:
        m.put(ICE,k*.127,0,-.478,.087,.08,.22,.028,METAL,yaw(-k*.21))
    m.parent=Matrix.Identity(4)

def loading():
    m=Shop()
    # A recessed steel jig. Only the rubber treads meet the tires.
    m.put(INK,0,-.051,0,6.18,.148,5.94,.066)
    m.put(STEEL,0,.016,0,6.08,.036,5.86,.015,METAL)
    m.put(NAVY,0,.037,0,5.86,.023,5.69,.009)
    m.put(0x194358,0,.051,0,3.82,.012,5.47,.005)
    # The grid is on the same pitch as the deck. Keep it fainter than real studs.
    for i in range(-5,6):m.put(0x35728A,.35*i,.057,0,.012,.004,5.25,0)
    for i in range(-7,8):m.put(0x35728A,0,.0575,.35*i,3.65,.004,.012,0)
    for s in [-1,1]:
        # Steel wings, frosted strips and raised brass fasteners.
        m.put(RED,2.46*s,.055,0,1.09,.093,5.64,.04)
        m.put(WINE,2.535*s,.084,0,.771,.059,5.38,.024)
        m.put(BLUE,2.535*s,.095,0,.698,.048,5.29,.019)
        m.put(INK,2.043*s,.096,0,.183,.065,4.48,.023)
        for j in [-1,0,1]:
            m.put(ZINC,2.043*s,.13,j*1.44,.132,.036,1.362,.014,METAL)
            m.put(0xAAE9FC,2.043*s,.15,j*1.44,.082,.033,1.276,.014,BULB)
            m.lights.append((Vector((2.03*s,.414,j*1.44)),1.42,False))
        m.put(INK,s*1.147,.057,0,.473,.023,4.83,.01)
        for i in range(30):
            m.put(0x344959,s*1.147,.069,i*.158-2.29,.411,.012,.074,.004)
        for i in range(17):
            m.put(ICE,s*1.734,.065,(i-8)*.262,.151 if i%4==0 else .067,.013,.026,0)
        for t in [-1,1]:
            x,z=s*2.045,t*2.524
            m.tube_at(INK,x,.104,z,.134,.063,n=12)
            m.tube_at(HONEY,x,.147,z,.097,.066,n=6)
            m.put(BRONZE,x,.182,z,.139,.009,.021,.003,METAL,yaw(t*s*.55))
            m.lights.append((Vector((s*1.39,.484,t*2.609)),1.59,True))
            # Socket trays at each corner.
            for k in range(3):
                r=.088+.014*k
                z=t*(2.38-.298*k)
                m.tube_at(STEEL,s*2.53,.16,z,r,.093,n=10)
                m.tube_at(ZINC,s*2.53,.217,z,r*.874,.056,n=10)
                m.tube_at(INK,s*2.53,.246,z,r*.59,.016,n=6)
        m.put(BRASS,0,.053,s*2.752,3.777,.046,.211,.014)
        for i in range(12):
            m.put(INK,(i-5.5)*.301,.078,s*2.752,.138,.011,.209,.004,PAINT,yaw(-.47*s))
        wrench(m,s*2.543,s*.964,s)
        # A pair of insulated drivers held in the tray by a brass clip.
        for q in [-1,1]:
            x=2.523*s+.148*q
            m.put(ZINC,x,.169,-s*.799,.048,.051,1.301,.016,METAL)
            m.tube_at(HONEY if s*q==1 else TURQUOISE,x,.211,-s*.451,.09,.58,PAINT,10,roll(pi/2))
            m.tube_at(INK,x,.211,-s*.754,.075,.113,PAINT,10,roll(pi/2))
        m.put(BRASS,2.526*s,.217,-s*1.161,.559,.063,.1,.02,METAL)
    # Pair of chevrons toward the hill and a dark recess under the chassis.
    for s in [-1,1]:
        m.put(HONEY,s*.232,.073,-2.404,.555,.019,.085,.006,PAINT,yaw(-s*.44))
        for t in [-1,1]:
            for a,b in [(.16,.034),(.032,.177)]:
                m.put(HONEY,s*(1.548-a/2),.072,t*(2.33-b/2),a,.016,b,.004)
    m.put(0x12283A,0,.062,0,1.54,.018,3.94,.007)
    m.done('worksLoading',20,.87)

def trestle():
    # One open frame. Height scales with the road. The columns and beam have separate solid boxes so the passage below stays open.
    m=Shop()
    m.put(NAVY,0,4.638,0,9.96,.381,1.018,.041)
    m.put(BRASS,0,4.628,0,9.99,.113,1.037,.023,METAL)
    for s in [-1,1]:
        x=3.647*s
        m.put(PETROL,x,2.263,0,.711,4.481,.782,.073)
        m.put(TURQUOISE,x,2.413,0,.346,3.75,.803,.051)
        m.put(INK,x,.328,0,1.327,.661,1.352,.063)
        for h in [.674,4.171]:
            m.put(ORANGE,x,h,0,1.006,.347,1.055,.05)
            m.put(BRASS,x,h+.151,0,1.026,.091,1.073,.026,METAL)
            for z in [-.546,.546]:
                for dx in [-.316,.316]:m.head(PORCELAIN,x+dx,h,z,.072)
        m.put(BRONZE,s*2.82,3.741,0,.247,2.338,.611,.044,METAL,turn(s*.788))
        for z in [-.53,.53]:
            for k in range(5):m.head(ZINC,s*(.842+k*.93),4.655,z,.082)
    m.done('worksTrestle',10,1.38,True)
