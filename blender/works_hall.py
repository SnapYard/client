"""A working railway foundry. The crane spans an open nave between two identical engine houses."""
from works_foundry import *

def arch(m,x,y,z,r):
    for offset,h,w,c in [(0,.21,.5,BRONZE),(.22,.39,.4,SCARLET),(.52,.22,.56,BRASS)]:
        m.scroll(c,x,y,z,r+offset,h,w,n=30,mat=METAL if c!=SCARLET else PAINT)
    for i in range(13):
        a=(i+.5)*pi/13
        m.head(HONEY,x+(r+.22)*cos(a),y+(r+.22)*sin(a),z+.235,.092,.12,METAL,6)

def headworks():
    m=Shop()
    # Front and rear trusses, double roof and a glazed clerestory.
    for sign_z in [1,-1]:
        z=7.3*sign_z
        for i in range(20):
            a=pi*(i+.5)/20
            if sign_z>0:
                # Open skylights between the trusses. A narrow lead mullion spans the middle of each.
                roof=[(-7.99,7.99)]
                if 3<=i<=6:
                    roof=[(-7.99,-2.11),(-.19,2.72),(4.61,7.99)]
                    for lo,hi in [(-2.11,-.19),(2.72,4.61)]:
                        for u in [lo,(lo+hi)/2,hi]:
                            m.put(BRASS,6.44*cos(a),6.4+6.44*sin(a),u,.224,1.087,.09,.008,METAL,turn(a))
                        for j in [-1,1]:
                            b=a+j*pi/40
                            m.put(BRONZE,6.43*cos(b),6.4+6.43*sin(b),(lo+hi)/2,.24,.07,hi-lo,.016,METAL,turn(b))
                for lo,hi in roof:
                    m.put(SCARLET if i%2==0 else RED,6.4*cos(a),6.4+6.4*sin(a),(lo+hi)/2,.29,1.065,hi-lo,.022,PAINT,turn(a))
            for dy,c in [(.22,COPPER),(.38,BRASS)]:
                m.put(c,(6.4+dy)*cos(a),6.4+(6.4+dy)*sin(a),z,dy+.17,1.095,.31,.021,METAL,turn(a))
        arch(m,0,6.4,z,6.05)
        if sign_z==1:
            m.head(PETROL,0,9.23,z-.35,3.18,.22,PAINT,32)
            m.put(NAVY,0,7.97,z,12.41,3.71,.45,.095)
            m.put(TEAL,0,7.59,z+.23,12.25,2.5,.17)
            for i in range(22):
                m.put(0x74969B if i%2 else 0x58818B,(i-10.5)*.536,9.01,z+.25,.44,1.22,.1,.024,GLASS)
            sign(m,'RIVET WORKS',0,7.57,8.92,12.01,2.21,NAVY)
            for yy,c in [(6.11,WINE),(6.28,SCARLET),(6.42,BRASS)]:
                m.put(c,0,yy,8.8,13.8,.19,2.46,.049,METAL if c==BRASS else PAINT)
            for j in range(19):m.head(PORCELAIN,(j-9)*.71,6.18,10.056,.071,.048,BULB,8)
            for j in [-1,1]:
                m.bar(BRASS,(5.65*j,6.32,10),(5.65*j,8.12,8.94),.046)
                for n in range(3):m.put(BRASS,j*(3.32+.48*n),10.03+n*.36,7.76,1.02,.098,.13,.024,METAL)
            # Dial, applied hour indices and pivot. The hands are separate pieces.
            for radius,zz,c,k in [(2.63,7.64,INK,METAL),(2.48,7.77,BRASS,METAL),(2.31,7.91,PETROL,PAINT),(2.18,7.98,CREAM,DECAL),(1.66,8.03,PORCELAIN,DECAL)]:
                m.head(c,0,11.24,zz,radius,.25,k,48)
            for n in range(60):
                a=tau*n/60
                m.put(NAVY,1.958*cos(a),11.24+1.958*sin(a),8.148,.31 if n%5==0 else .125,.092 if n%5==0 else .044,.064,.007,PAINT,turn(a))
            m.halo(BRASS,0,11.24,8.13,1.65,.068)
            m.head(INK,0,11.24,8.3,.24,.17,METAL)
            m.head(BRASS,0,11.24,8.415,.16,.13,METAL)
    for z in [-4.8,-2.36,.07,2.5,4.85]:
        m.scroll(BRONZE,0,6.4,z,6.16,.28,.31,n=18)
        for i in [-1,1]:
            m.bar(BRASS,(0,11.03,z),(i*5.44,8.48,z),.066)
        m.tube_at(INK,0,11.25,z,.06,2.77,n=8)
        m.lamp(0,9.83,z,.39)
    m.put(NAVY,0,5.09,-7.6,13.8,10.2,.67)
    m.head(NAVY,0,6.11,-7.56,6.29,.62,PAINT,36)
    for n in range(13):m.put(TEAL,n-6,5,-7.236,.88,9.9,.19)
    for i in [-1,1]:
        for j in range(3):
            m.tube_at(COPPER,i*(4.5+.47*j),4.51,-6.92,.189,8.88,n=12)
            for h in [.6,3.6,7.3]:
                m.tube_at(BRASS,i*(4.5+.47*j),h,-6.92,.23,.22,n=10)
    sign(m,'ENGINEERING',0,2.53,-6.34,7.4,.92)
    m.done('worksRoof',18,3.6)

def wing():
    m=Shop()
    # Four deep cornices. Continuous light band between a pair of raised ribs.
    m.put(WINE,10.95,4.24,.22,8.71,8.48,14.96,.12)
    for h,w,d,c in [(.42,.84,15.5,NAVY),(.96,.23,15.63,BRASS),(1.26,.46,15.37,RED),(7.37,.64,15.58,NAVY),(7.79,.21,15.78,BRASS),(8.02,.27,15.95,TEAL),(8.45,.63,16.23,SCARLET),(8.87,.26,16.42,HONEY),(9.11,.34,16.16,NAVY)]:
        m.put(c,10.95,h,0,9.26,w,d,.063,METAL if c in [BRASS,HONEY] else PAINT)
    for i in range(5):
        x=7.63+1.63*i
        m.put(RED,x,4.5,7.7,1.62,6.3,.23)
        m.put(NAVY,x,4.58,7.834,1.46,4.53,.15,.064)
        for a in [-1,1]:
            for j in range(3):
                m.put(0x76B7BD if (i+j)%2 else 0x6E9BA7,x+.33*a,3.21+j*1.37,7.94,.554,1.24,.08,.026,GLASS)
        for h in [2.25,6.94]:m.put(CREAM,x,h,8,1.55,.18,.35)
    # Cast star medallion and vertical enamel insets, fluted skirts.
    for x in [6.38,15.36]:
        m.put(BRICK_RED,x,4.26,7.8,1.13,8.56,1.24,.1)
        m.put(NAVY,x,3.93,8.484,.75,7.42,.21,.04)
        for u in [-1,1]:m.put(BRASS,x+u*.44,4.21,8.43,.072,7.38,.154,.017,METAL)
        for y,h,c in [(.51,1.02,NAVY),(1.06,.22,BRASS),(1.36,.37,SCARLET),(6.77,.25,BRASS),(7.24,.64,PETROL),(7.63,.16,HONEY),(8.22,.96,WINE),(8.82,.26,BRASS)]:
            m.put(c,x,y,7.94,1.51,h,1.65,.055,METAL if c in [HONEY,BRASS] else PAINT)
        for j in range(6):
            m.head(BRASS,x,2+j*.65,8.601,.112,.088,n=8)
        m.put(BRONZE,x,5.84,8.76,.16,.18,.98)
        m.lamp(x,5.25,9.05,.414)
    for i in range(7):
        z=-6+i*2
        m.put(RED,15.37,4.13,z,.42,6.08,1.92)
        m.put(SCARLET,15.61,4.13,z+1,.28,6.16,.24)
        m.put(NAVY,15.63,4.68,z,.17,3.6,1.7)
        for k in range(3):
            m.put(0x55869B,15.75,4+k*.93,z,.088,.81,1.46,.02,GLASS)
        m.put(BRASS,15.8,2.92,z,.28,.09,1.67,.01,METAL)
    # Sliding hoist track and shop windows facing the nave.
    for n in range(6):
        z=-5.8+n*2.25
        m.put(TEAL,6.49,3.34,z,.31,6.68,2.14)
        for y in [2.61,4.22,5.48]:
            m.put(NAVY,6.25,y,z,.21,1.22,1.95,.013)
            m.put(0x6C9298,6.1,y,z,.11,1.05,1.74,.022,GLASS)
        m.tube_at(COPPER,6.09,3.88,z+1.08,.18,7.45,n=12)
        if n%2==0:
            m.lamp(5.74,4.77,z,.32)
    for y in [1.66,6.36,7.16]:
        m.put(BRASS,6.09,y,-.22,.34,.28,14.9,.043,METAL)
    # Twin chimney heads with walkways and red warning beacons.
    for j in range(2):
        x=10.37+2.98*j;z=-4.28+j*3.47
        high=8.71-j*2.77
        m.tube_at(STEEL,x,9.74,z,1.56,1.1,n=20)
        m.tube_at(RED,x,9.5+high/2,z,1.08,high,PAINT,20,top=.76)
        for i in range(3):
            u=(i+.74)/3
            m.tube_at(PORCELAIN,x,9.5+high*u,z,1.116-.32*u,.86,PAINT,20)
        m.tube_at(NAVY,x,9.57+high,z,.91,.46,n=20)
        m.tube_at(INK,x,9.84+high,z,.62,.14,PAINT,16)
        m.halo(BRASS,x,9.79+high,z,.85,.11,R=Matrix.Identity(4))
    for i in range(5):
        x=7.6+i*1.56
        for z in [3.5,5.74]:m.tube_at(SCARLET,x,9.45,z,.51,.39,PAINT,16)
    m.done('worksWing',16,3.3,True)

BRICK_RED=0xCE341D

def flooring():
    m=Shop()
    # The yard is paved over the studs. The circular inlay leads through the entrance.
    for j in range(28):
        for i in range(12):
            c=[0x889AA4,0x9EADB4,0x94A2A8][(17*j+5*i+j//3)%3]
            if i in (0,11):c=PETROL
            if i in (5,6) and j<13:c=0x5B727A
            m.put(c,i-5.5,.012,j-6.84,.989,.139,.994,.013)
    for side in [-1,1]:
        for x,c,w in [(5.06,BRASS,.085),(4.86,BLUE,.22),(4.65,CREAM,.078),(1.68,HONEY,.14)]:
            m.put(c,x*side,.089,6.32,w,.025,26.7,.005,METAL if c==BRASS else PAINT)
        for i in range(21):
            m.put(PETROL,4.31*side,.089,i*1.19-5,.34,.02,.34,0,PAINT,yaw(pi/4))
        for i in range(7):
            x=side*3.27;z=(i*2.12)-4.52
            m.put(NAVY,x,.097,z,1.44,.02,1.75,0)
            for j in range(6):m.put(STEEL,x,.111,z+j*.26-.66,1.3,.03,.13,0,METAL)
            if i%2==0:m.lights.append((Vector((side*5.6,2.5,z)),5,True))
    for c,r,h in [(INK,3.28,.1),(BRASS,3.13,.12),(NAVY,2.99,.14),(TEAL,2.64,.15),(BLUE,1.97,.161),(BRASS,.97,.172),(PETROL,.79,.19)]:
        m.tube_at(c,0,h,12,r,.021,PAINT,64)
    for j in range(12):
        a=tau*j/12
        m.put(CREAM if j%3==0 else HONEY,2.81*cos(a),.168,12-2.81*sin(a),.21,.018,.11,0,PAINT,yaw(a))
        m.put(BRASS,1.38*cos(a),.176,12-1.38*sin(a),1.29,.022,.21,0,METAL,yaw(a))
    m.done('worksTiles',6,1)

def bench():
    m=Shop()
    m.put(NAVY,0,.55,0,2.93,1.12,1.23,.1)
    for i in range(4):
        m.put(SCARLET,0,.26+i*.22,.628,2.72,.18,.088,.026)
        m.put(ZINC,0,.3+i*.22,.71,1,.071,.1,.02,METAL)
    m.put(OAK,0,1.16,0,3.19,.2,1.41,.05)
    for i in range(4):m.put(PINE if i%2 else OAK,0,1.27,(i-1.5)*.33,3.09,.055,.326,.008)
    for x in [-1.22,1.22]:
        m.tube_at(STEEL,x,1.78,-.57,.073,1.13,n=8)
    m.put(TEAL,0,1.93,-.62,2.53,1.21,.08,.014)
    for i in range(9):
        x=(i-4)*.237
        for j in range(4):m.head(INK,x,1.55+j*.26,-.57,.028,.014,PAINT,6)
        if i<5:
            m.put(ZINC,x,1.91,-.53,.07,.56+i*.044,.06,.016,METAL)
            m.halo(BRASS,x,2.19+i*.022,-.52,.08,.026,n=10)
    m.put(INK,.78,1.86,-.53,1.05,.38,.07)
    for j in range(4):
        x=.39+j*.239
        m.tube_at([RED,LEMON,TEAL,ICE][j],x,1.97,-.414,.092,.33,n=8)
        m.tube_at(STEEL,x,1.57,-.41,.027,.47,n=8)
    m.put(ICE,0,1.321,0,1.43,.033,.72,0,PAINT,yaw(.19))
    m.put(BLUE,0,1.347,0,1.38,.036,.68,0,PAINT,yaw(.19))
    for x in [-1,1]:
        m.tube_at(RED,x,.137,.47,.129,.25,n=12)
        m.tube_at(ZINC,x,.046,.51,.08,.076,n=8)
    m.done('worksBench',20,1.32,True)

def clock():
    for i in range(2):
        m=Shop()
        l=1.43 if i==0 else 1.03
        m.put(NAVY,0,l*.391,0,.145,l*1.22,.093,.032,METAL)
        m.put(RED,0,l-.084,.02,.228,.228,.113,.02,PAINT,turn(pi/4))
        m.done('worksHand'+str(i))

def hall():
    headworks()
    wing()
    flooring()
    movable()

def movable():
    bench()
    clock()
    m=Shop()
    gear(m,1)
    m.done('worksWheel',18,.75)
    m=Shop()
    crate(m,0,0,0)
    m.done('worksBox',15,1.4,True)
