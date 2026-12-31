# Reservoir with a spill gate. Only the water behind the dam rises.
rx,ry=-3.13,-18.85
def basin(k,h):
    return [(rx+8.84*k*cos(i*tau/40),ry+7.57*k*sin(i*tau/40),h) for i in range(40)]
loops([basin(1.02,1.86),basin(.94,4.12),basin(.93,5.75),basin(.96,5.88),basin(.96,6.31),basin(.846,6.31),basin(.846,5.38)],'lake',['slate','stone','rail','white','concrete','stone'])
def reservoir(u,v):
    return rx+8.84*u*cos(v),ry+7.57*u*sin(v)
for j in range(20):
    a=tau*j/20
    x,y=reservoir(.969,a)
    box(x,y,3.86,.76,.68,3.6,'rail',a)
    x,y=reservoir(.91,a)
    pole(x,y,6.31,.29,.24,'gold' if j%2==0 else 'white')
for j in range(40):
    x,y=reservoir(U(.07,.784),U(-pi,pi))
    box(x,y,5.43,U(.38,1.47),.105,.027,pick(['spray','lightwater','shallows']))
# A floating platform and red fill gauge
box(-5.32,-19.83,5.58,4.68,3.33,.37,'orange')
box(-5.32,-19.83,5.79,4.37,3.07,.18,'yellow')
for i in range(5):box(-5.32,-19.83+(i-2)*.55,5.94,4.02,.4,.21,'soft')
for j in range(8):box(-.55,-15.2,5.72+j*.56,.57,.69,.57,'white' if j%2==0 else 'red')
pole(-.55,-15.2,9.97,.24,.48,'light')
# Spillway dropping into the bay
for k in [-1,1]:
    x=3.55+k*1.8;y=-22.71+k*1.68
    box(x,y,4.57,1.64,1.9,5.24,'stone',-.79)
    box(x,y,7.41,1.72,2.03,.48,'red',-.79)
    pole(x,y,7.68,.42,.26,'light')
beam((1.9,-24.46,6.58),(5.35,-20.98,6.58),.49,'safety',n=4)
for i in range(9):
    k=(i-4)*.31
    a=V((3.02+k,-22.31+k,5.56))
    b=a+V((1.79,-1.66,-2.45))
    c=b+V((1.46,-1.2,-2.83))
    col='spray' if i%3==0 else 'shallows'
    beam(a,b,.42,col,n=7);beam(b,c,.41,col,n=7)
    blob(c.x,c.y,.05,U(.74,1.55),col,h=.76)
for i in range(4):
    pole(-3.9+i*.99,-26.43,2.25,2.53,.31,'white')
box(-2.41,-26.35,5.22,4.78,1.87,1.57,'navy')
box(-2.41,-26.35,5.64,4.9,2.11,.43,'red')
for x in [-4.05,-2.79,-1.53,-.28]:box(x,-27.33,5.12,1.03,.24,.45,'glass')
flag(-4.23,-26.39,5.96,2.45,'red')
road([(-10.95,-10.62,2.32),(-9.89,-11.89,3.04),(-8.99,-13.46,5.19),(-8.3,-14.27,6.34),(-7.26,-15.27,6.4)],w=2.78,bridge=True)
striped(-7.06,-15.38,6.48,3.29,.51,'black',.7)
# Rescue station, red roof on a jetty
road([(14,-9.43,2.26),(15.6,-12.33,2.31),(17.64,-14.45,2.33)],w=2.6)
def pier(a,b,w,z):
    u,v=V(a),V(b)
    delta=v-u
    count=round(delta.length/.57)
    yaw=atan2(delta.y,delta.x)
    for i in range(count):
        x,y=u+delta*((i+.5)/count)
        box(x,y,z-.18,delta.length/count-.052,w,.35,'soft' if i%2 else 'sand',yaw)
        if i%4==0 or i==count-1:
            for side in [-.43,.43]:
                x1=x-side*sin(yaw)*w;y1=y+side*cos(yaw)*w
                pole(x1,y1,0,z+.28,.19,'trunk')
                pole(x1,y1,z+.28,.15,.22,'white')
pier((17.84,-14.3),(17.84,-21.63),3.7,2.33)
pier((16.42,-21.77),(24.39,-21.77),2.22,2.29)
pier((29.11,-23.74),(25.81,-23.74),2.09,1.82)
def hut(x,y,z,k):
    box(x,y,z+1.47*k,5.12*k,3.79*k,2.99*k,'white')
    box(x,y,z+.27*k,5.37*k,3.92*k,.59*k,'navy')
    box(x,y-2.01*k,z+1.12*k,1.32*k,.31*k,2.27*k,'blue')
    for v in [-1,1]:
        box(x+v*1.68*k,y-1.94*k,z+1.74*k,1.01*k,.24*k,1*k,'glass')
        box(x+v*1.68*k,y-2.04*k,z+1.16*k,1.22*k,.33*k,.18*k,'red')
    g=[(y-2.35*k,z+2.93*k),(y+2.35*k,z+2.93*k),(y,z+4.46*k)]
    pts=[(x+2.95*k*u,yy,zz)for u in [-1,1]for yy,zz in g]
    poly(pts,[(0,2,1),(3,4,5),(0,1,4,3),(1,2,5,4),(2,0,3,5)],['wine','wine','red','red','roof'])
    box(x+1.75*k,y+.27*k,z+4.11*k,.73*k,.72*k,1.61*k,'white')
    box(x+1.75*k,y+.27*k,z+4.95*k,.84*k,.84*k,.27*k,'navy')
hut(11.36,-15.9,2.12,1.26)
flag(15.86,-16.9,2.12,5,'red')
# Red and white lighthouse
x,y,z=33.87,-24.23,1.83
pole(x,y,z,.63,3.03,'slate',n=16)
pole(x,y,z+.63,.33,2.83,'white',n=16)
for j in range(5):
    pole(x,y,z+.96+j*1.71,1.73,2.33-.18*j,'red' if j%2==0 else 'white',2.33-.18*(j+1),20)
for j in [0,1,2]:
    box(x,y-2.29+.36*j,z+1.95+j*3.43,.64,.18,.99,'navy')
pole(x,y,z+9.49,.58,1.61,'navy',2.4,20)
pole(x,y,z+10.07,.44,2.46,'white',n=20)
pole(x,y,z+10.42,2.6,1.29,'light',n=16)
for j in range(12):
    a=j*tau/12
    x1,y1=x+2.2*cos(a),y+2.2*sin(a)
    pole(x1,y1,z+10.51,.78,.068,'black',n=5)
    beam((x1,y1,z+11.24),(x+2.2*cos(a+tau/12),y+2.2*sin(a+tau/12),z+11.24),.072,'black',n=5)
    if j%2==0:pole(x+1.28*cos(a),y+1.28*sin(a),z+10.51,2.46,.092,'navy')
pole(x,y,z+13,.25,1.62,'navy',n=16)
pole(x,y,z+13.25,1.59,1.95,'red',.23,16)
pole(x,y,z+14.84,.96,.17,'gold')
hut(30.53,-25.66,1.89,.7)
for xx,yy in [(36.8,-24),(33.78,-27.46),(36.8,-22.3),(30,-21.7),(38,-23.2),(28.79,-25.79)]:
    blob(xx,yy,1.7,U(.53,1.05),'stone',h=.95)
for xx,yy in [(35.86,-21.86),(31.51,-21.73),(36.78,-25.54)]:pine(xx,yy,1.8,.71)
# Lifeboat
def cutter(x,y,a,k=1,c='red',sail=False):
    def pt(i,j,h):
        return (x+k*(cos(a)*i-sin(a)*j),y+k*(sin(a)*i+cos(a)*j),h*k)
    shell=[(-2.6,-1.1),(.65,-1.1),(2.04,-.74),(3.15,0),(2.04,.74),(.65,1.1),(-2.6,1.1)]
    rings=[[pt(i*f,j*f,z) for i,j in shell] for f,z in [(.8,-.18),(.96,.5),(1.03,.88),(1.03,1.12),(.91,1.12)]]
    loops(rings,'navy',[c,'white',c,'white'])
    if sail:
        beam(pt(0,0,1),pt(0,0,6.7),.081*k,'black')
        for i in [-1,1]:
            face([pt(0,0,6.57 if i==-1 else 5.54),pt(0,0,1.54),pt(i*2.62,.16,1.5)],c if i==1 else 'white')
    else:
        box(*pt(.04,0,1.51),2.16*k,1.62*k,.92*k,'white',a)
        box(*pt(.23,0,1.93),1.59*k,1.57*k,.66*k,'glass',a)
        box(*pt(.16,0,2.33),1.94*k,1.69*k,.25*k,c,a)
        box(*pt(.1,0,2.6),.49*k,.57*k,.32*k,'blue',a)
    for i in [-1,1]:
        beam(pt(-2.31,i*1.17,.12),pt(-4.28,i*1.81,.12),.128*k,'spray',.058)
cutter(21.37,-18.27,-.37,1.11,'orange')
cutter(48.53,-11.62,.21,.92,'red',True)
cutter(-38.06,-27.52,-.45,1.08,'yellow',True)
for x,y in [(20.9,-26.67),(25.66,-27.54),(24.62,-15.25),(29.69,-17.4),(10.56,-27.33)]:
    pole(x,y,.02,.54,.56,'red',.38)
    pole(x,y,.56,.35,.38,'white',.24)
    pole(x,y,.91,.32,.24,'red',.16)
