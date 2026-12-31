# An open, banked dirt oval in the old quarry.
X,Y=21.25,16.7
def oval(rx,ry,z,i=0):
    return [(X+rx*cos((j+i)*tau/52),Y+ry*sin((j+i)*tau/52),z) for j in range(52)]
loops([oval(11.68,10.04,1.99),oval(11.4,9.8,2.84),oval(11.19,9.6,3)],'road',['stone','rail'])
def ring(a,b,c,d,z1,z2,cols):
    pp=oval(a,b,z1);qq=oval(c,d,z2)
    for k in range(52):
        face([pp[k-1],qq[k-1],qq[k],pp[k]],cols[(k//2)%len(cols)])
ring(8.72,7,10.99,9.35,3,3.95,['navy'])
for j in range(4):
    inner=9.14+j*.52
    ring(inner,inner-1.72,inner+.43,inner-1.29,3.18+j*.28,3.32+j*.28,['blue','blue','red','white','red','blue'])
    ring(inner+.43,inner-1.29,inner+.43,inner-1.29,3.3+j*.28,3.5+j*.28,['navy'])
ring(11.16,9.44,11.43,9.73,4.25,4.81,['white','red'])
ring(11.45,9.75,11.42,9.72,2.85,4.8,['red','white'])
ring(8.79,7.08,8.3,6.59,3.23,3.47,['yellow','black'])
ring(8.3,6.59,8.23,6.52,3.47,3.07,['coal'])
for a,b in [(5.64,4.3),(5.32,4),(4.89,3.6),(4.6,3.2)]:
    v=oval(a,b,3.05,U(0,35))
    path([V(q) for q in v[:37]],.16,'black')
for i in range(2):
    box(21.6,16.9,3.09,.48,4.91,.1,'safety',i*1.57+.75)
for x,y,c,r in [(15.6,15.8,'red',.3),(18,20.94,'yellow',-1.06),(26.47,17.3,'blue',3.28),(22.63,12.5,'lime',1.76)]:
    car(x,y,3.23,r,c,1.19)
for x,y in [(11.1,22.61),(30.6,22.5),(11.1,10),(31,10)]:
    pole(x,y,2.3,6.5,.173,'coal')
    box(x,y,8.7,2.93,.33,1.34,'black')
    for n in range(4):
        for j in range(2):box(x+(n-1.5)*.662,y-.19,8.7+(j-.5)*.57,.52,.16,.42,'light')
for i in range(8):
    a=.47+i*.34
    flag(X+11.47*cos(a),Y+9.57*sin(a),4.77,2.02,'red' if i%2 else 'gold')
box(21.87,7.31,3.25,5.33,2.2,2.32,'blue')
box(21.87,7.11,4.46,5.41,2.76,.44,'white')
box(21.87,6.07,3.31,4.13,.31,2.07,'black')
striped(21.87,5.9,4.03,4.36,.44,'black')
# Industrial port and cargo test pad.
box(39.69,4.75,2.19,14.06,24,.34,'rail')
box(35,-1.09,2.26,21,11.37,.31,'concrete')
for i in range(4):box(38.4,2+i*4,2.38,14.7,.076,.026,'stone')
for x,y,r in [(33.64,-.93,3.94),(41.8,9.22,3.08)]:
    pole(x,y,2.42,.1,r,'road',n=32)
    pole(x,y,2.52,.07,r*.88,'yellow',n=32)
    pole(x,y,2.6,.09,r*.8,'coal',n=32)
    for side in [-1,1]:box(x+side*r*.242,y,2.73,r*.15,r,.11,'white')
    box(x,y,2.73,r*.49,r*.164,.11,'white')
def container(x,y,z,c):
    box(x,y,z+.78,4.27,1.85,1.51,c)
    for i in range(7):box(x+(i-3)*.576,y-.94,z+.82,.096,.144,1.31,c)
    for i in range(7):box(x+(i-3)*.576,y,z+1.57,.13,1.78,.08,c)
for x,y,z,c in [(42,-4.7,2.35,'navy'),(42,-2.3,2.35,'red'),(42,-2.3,3.96,'blue'),(37.6,-4.78,2.35,'orange'),(43,15.13,2.38,'teal'),(42.8,17.4,2.26,'gold'),(43,15.06,3.99,'red')]:
    container(x,y,z,c)
# Bright lattice crane
def crane(x,y,z,rot=0,mirror=1,paint='red'):
    def pt(a,b,h):
        return (x+mirror*(a*cos(rot)-b*sin(rot)),y+(a*sin(rot)+b*cos(rot)),z+h)
    def pole1(a,b,k,c='gold'):beam(pt(*a),pt(*b),k,c,n=6)
    pole(x,y,z,1.41,1.7,'stone',n=10)
    pole(x,y,z+1.42,.24,1.44,'black')
    for i in [-1,1]:
        for j in [-1,1]:
            pole1((i,j,1.63),(i*.65,j*.65,11.3),.177,'safety')
            for lev in range(4):
                h=1.59+lev*2.31
                pole1((i*.79,j*.79,h),(-i*.79,j*.79,h+2.31),.095)
                pole1((i*.79,j*.79,h),(i*.79,-j*.79,h+2.31),.095)
        pole1((i*.63,0,11.79),(0,0,15.02),.145)
    pole1((-4.05,0,11.49),(8.77,0,11.49),.55,'safety')
    pole1((-4.05,0,12.54),(8.77,0,12.54),.18)
    for n in range(-4,9):pole1((n,0,11.69+(.81 if n%2 else 0)),(n+1,0,11.69+(.81 if (n+1)%2 else 0)),.128)
    for end in [-3.77,4.33,8.65]:pole1((0,0,15),(end,0,12.6),.058,'black')
    pole1((7.8,0,11.8),(7.8,0,6.61),.094,'black')
    box(*pt(-3.08,0,11.27),2,2.1,1.56,'coal',rot*mirror)
    box(*pt(.05,.05,10.52),2.3,2.39,1.54,'gold',rot*mirror)
    box(*pt(.16,-.15,10.47),2.15,2.23,.9,'glass',rot*mirror)
    for i in [-1,1]:pole1((7.8,0,6.64),(7.8+i*1.38,0,5.3),.086,'coal')
    box(*pt(7.8,0,4.56),3.34,1.87,1.59,paint,rot*mirror)
    box(*pt(7.8,0,5.46),3.54,1.91,.221,'gold',rot*mirror)
    for i in [-1,1]:box(*pt(7.8+i,-.005,4.56),.19,1.96,1.7,'white',rot*mirror)
    flag(*pt(0,0,14.9),2.59,'red')
crane(45.1,2.99,2.45,-.29)
crane(38.5,17.37,2.12,.05,paint='teal')
for x,y,dx,dy in [(30.73,-6.11,10,.26),(45.65,.84,.26,10),(37.01,4.34,11,.26),(28.5,1.05,.25,5)]:
    box(x,y,2.479,dx,dy,.089,'gold')
# A little forklift
car(28.01,-3.9,2.46,-pi*.37,'yellow',1,True)
for x,y in [(42,23.7),(37.8,26.73),(31.79,22.27),(19.07,29),(24,28.9)]:pine(x,y,2.15,.78)
# Rivet Star lies just under the lower crane. Red waterline, white wheelhouse and two stacks.
def coaster(x,y):
    edge=[(-.22,-8.65),(1.48,-7.25),(2.16,-5.54),(2.16,6.95),(1.8,7.43),(-1.8,7.43),
          (-2.16,6.95),(-2.16,-5.54),(-1.48,-7.25)]
    hull=[[(x+u*k,y+v*k,h) for u,v in edge] for k,h in [(.87,-.16),(.96,.73),(.99,1.86),(1,2.01)]]
    loops(hull,'road',['red','navy','white'])
    for u in [-1,1]:
        beam((x+1.9*u,y-5.62,2.13),(x+1.91*u,y+3.11,2.13),.12,'white')
        beam((x+1.9*u,y-5.62,2.13),(x,y-8.11,2.13),.12,'white')
    box(x,y+5.54,3.12,3.62,3.11,2.38,'white')
    box(x,y+5.39,4.07,3.87,3.49,.25,'red')
    box(x,y+5.3,4.87,3.86,2.46,1.31,'white')
    for u in range(3):box(x+1.17*(u-1),y+4,4.89,1,.19,.71,'glass')
    box(x,y+5.28,5.57,4.03,2.87,.31,'red')
    pole(x,y+5.12,5.6,1.99,.118,'black')
    box(x,y+5.04,7.12,1.7,.39,.24,'white')
    for h,c in enumerate(['navy','red','black']):pole(x-.95,y+6.19,5.68+h*.52,.52,.55,c)
    for u,v,c in [(-.87,1.39,'blue'),(.87,1.39,'safety'),(-.87,-2.94,'teal'),(.87,-2.94,'red')]:
        box(x+u,y+v,2.72,1.65,4.01,1.33,c)
        for j in range(7):box(x+u,y+v+.541*(j-3),3.433,1.63,.094,.084,c)
    pole(x,y-6.02,2.1,1.96,.119,'navy')
coaster(53.42,7.72)
