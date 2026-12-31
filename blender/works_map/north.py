# A serrated snow line behind a switchback road.
def mountain(x,y,z,rx,ry,height,white=True):
    count=11
    off=U(0,2*pi)
    angles=[i*tau/count+off+U(-.12,.12) for i in range(count)]
    shape=[(rx*cos(a)*U(.9,1.04),ry*sin(a)*U(.81,1.06)) for a in angles]
    tilt=U(-.3,.3)*rx
    rings=[]
    for level,shrink in [(0,1.08),(.28,.81),(.57,.5),(.76,.32),(.96,.11),(1,.053)]:
        ring=[]
        for i,(xx,yy) in enumerate(shape):
            z0=level
            if level==.76:z0+=(-.119 if i%2 else .036)
            elif level>0:z0+=U(-.035,.035)
            k=shrink*U(.84,1.15)
            ring.append((x+tilt*level+xx*k,y+yy*k,z+z0*height))
        rings.append(ring)
    style=[['slate','stone','rock','slate'],['stone','slate','slate','rock'],['slate','pebble','stone'],['snow','snow','snow','snow2'] if white else ['pebble','slate','stone'],'snow' if white else 'stone']
    loops(rings,'snow' if white else 'grass',style)
for args in [(-26,24,1,9,7.8,17),(-17.75,24,1,10.5,10,26),(-6.65,24,1,9,8,18.5),(-.85,30.41,1,5.1,5.6,13),(-27.1,22.4,1,5.6,4.4,10.6,False),(-12.1,21.4,1,6.56,4.83,15.5),(-3.8,19.91,1,4.5,4.88,8.15,False)]:mountain(*args)
for x,y,r,h in [(-22,19.5,8.55,10.3),(-19,15.65,8.25,7.51),(-13,15.25,6.28,7.21),(-9.7,17,5.2,8.7)]:
    sh=[]
    for t,k in [(1,1.24),(h-.26,1),(h,.98)]:
        sh.append([(x+r*cos(i*tau/10)*k,y+.565*r*sin(i*tau/10)*k,t)for i in range(10)])
    loops(sh,'grass2',[['stone','slate','warmrock'],'meadow'])
P=road([(-11,7.5,2.29),(-15,9.82,3.38),(-21.7,9.37,4.99),(-27.28,10.32,6.32),(-27.39,13.26,7.55),(-22.89,14,8.43),(-14.4,13.1,9.64),(-8.79,13.98,10.64),(-7.32,16.67,11.48),(-10.26,18.31,12.29),(-17.52,16.7,13.66),(-23.92,17.65,14.48)],2.74,bridge=True)
for j in range(2,len(P)-2,2):
    q=P[j];p1=perp(P,j)
    guard=q+p1*(1.54 if P[j+1].x-q.x<0 else -1.54)
    pole(*guard,.61,.092,'white',n=5)
    pole(guard.x,guard.y,guard.z+.43,.22,.123,'red',n=5)
if True:
    q=P[32];car(*q,-.1,'safety',.86)
    q=P[8];car(*q,pi,'blue',.76)
box(-24,17.7,12,5.4,4.64,5,'stone');box(-24,17.7,14.6,5.58,4.7,.25,'green')
flag(-25.42,17.85,14.7,4.4,'red')
for i in range(3):
    striped(-22.84+i*.43,17.61,14.73,3,.46,'black' if i%2==0 else 'red',pi/2)
for y in [16,19.36]:pole(-22.42,y,14.76,1.7,.175,'safety')
for x,y,z,k in [(-24.6,15.2,10.3,.73),(-17,15.85,10.3,.66),(-19,15.63,10.3,.76),(-27.74,17.59,10.3,.6)]:pine(x,y,z,k)
for x,y,k in [(-33.22,15,1),(-29.65,14.05,.77),(-30.28,7.84,1.13),(-28,6.69,1.07),(-35.6,7.69,1.11),(-7,8,.76),(-14.2,6.7,.72),(-3.49,16.5,1.11),(-1.7,21,1.08),(-25.83,20,.77),(-35.9,25.4,1),(-36.56,27.61,.89)]:
    pine(x,y,2.12,k)
# Egg drop gantry, high platform and padded catch zone
x=-34.3;y=17.81
road([(-34,5.24),(-33.96,9.65),(-35,12.3),(-36,17.7)],w=2.54)
box(x,y,2.21,10.64,9,.35,'road')
for j in range(4):striped(x-4.31+j*2.8,y-4.49,2.32,2.4,.49,'gold')
pole(x,y-.32,2.38,.19,3,'safety',n=28)
pole(x,y-.32,2.57,.1,2.02,'white',n=28)
pole(x,y-.32,2.69,.1,.95,'red',n=28)
for k in [-1,1]:
    for m in [-1,1]:
        x0=x+3.96*k;y0=y+.955*m
        box(x0,y0,2.89,.97,.84,1.14,'white')
        box(x0,y0,9.5,.43,.43,13.8,'safety')
        for i in range(4):
            z=3.77+3*i
            beam((x0,y0,z),(x0,y0-m*1.91,z+3),.144,'gold',n=5)
            beam((x0,y0,z),(x0,y0-m*1.91,z),.12,'orange',n=5)
    box(x+k*3.96,y,16.26,.96,2.64,1.22,'red')
box(x,y,16.7,9.53,2.53,.92,'safety')
box(x,y,17.28,3.58,3.24,.6,'red')
for k in [-1,1]:beam((x+k*.75,y,17.1),(x+k*.55,y,11.8),.08,'black')
box(x,y,11.9,2.96,2.32,.4,'orange')
blob(x,y-.6,12.05,1.15,'white',h=2.55,n=12)
flag(x+4.1,y,17.07,2.7,'red')
# High Ridge cableway. Two cables curving back around the terminal wheels.
def cableway():
    ends=[V((-5.29,6.54,8.89)),V((-13.29,20.12,19.32))]
    for i,(x,y,z) in enumerate(ends):
        pole(x,y,2,z-2,.354,'coal')
        box(x,y,z+.46,4.88,2.51,.71,'red')
        box(x,y,z+.04,4.77,2.37,.29,'white')
        pole(x,y,z-.34,.28,1.38,'gold')
        box(x,y,z-3.393,4.95,2.455,.391,'navy')
        for d in [-1,1]:
            pole(x+2.168*d,y-.899,z-3.32,3.407,.134,'safety',n=6)
            pole(x+2.168*d,y-.899,z-3.99,.744,.172,'coal',n=6)
    for side in [-1,1]:
        a,b=[q+V((1.3*side,.38*side,-.2)) for q in ends]
        beam(a,b,.084,'black')
        for t,c in ([(.27,'red'),(.79,'safety')] if side<0 else [(.519,'teal')]):
            x,y,z=a.lerp(b,t)
            pole(x,y,z-1.17,1.24,.142,'black')
            box(x,y,z-1.15,2.39,1.91,.268,'white',-.27)
            box(x,y,z-1.853,2.213,1.76,1.24,'glass',-.27)
            box(x,y,z-2.71,2.29,1.841,.984,c,-.27)
            box(x,y,z-3.21,2.32,1.89,.15,'black',-.27)
            for u in [-1,0,1]:
                pole(x+u*.92-.227,y-.842-u*.255,z-2.39,1.2,.083,'white',n=6)
cableway()
