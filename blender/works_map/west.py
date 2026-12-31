# A deep creek between two separate tablelands. Drivers can always circle behind the cliffs.
def mesa(P,h):
    points=smooth([(x,y,0) for x,y in P],3,True)[:-1]
    cx=sum(p.x for p in points)/len(points);cy=sum(p.y for p in points)/len(points)
    rings=[]
    for u,w in [(.05,1.14),(.42,1.035),(.49,1.046),(.53,1.006),(.74,.98),(.8,.993),(.957,.94),(1,.90)]:
        a=h*u
        rings.append([(cx+(p.x-cx)*w,cy+(p.y-cy)*w,a) for p in points])
    loops(rings,'rust3',['rust1','rust3','rust2',['rust1','rust2','rust2'],'soft','rust2','rust4'])
mesa([(-49,-12),(-45,-18),(-40,-20),(-36,-17),(-35,-12),(-36,-8),(-34,-4),(-34,0),(-38,1.5),(-42,-1.8),(-45,-5)],7)
mesa([(-28,-13),(-26,-18),(-20,-19),(-17,-15),(-16,-9),(-19,-4),(-19,0),(-23,1.87),(-28,0),(-27,-5),(-25,-8)],7)
def hoodoo(x,y,r,z,h):
    base=U(0,tau)
    P=[(r*cos(base+tau*i/7)*U(.82,1.09),r*sin(base+tau*i/7)*U(.86,1))for i in range(7)]
    rings=[[(x+a*w,y+b*w,z+u*h)for a,b in P]for u,w in [(0,1.17),(.15,1),(.4,.58),(.58,.5),(.65,.58),(.68,.51),(.86,.54),(.89,.79),(.97,.75),(1,.67)]]
    loops(rings,'rust4',['rust','rust1','rust2','soft','rust3','rust1','rust4','rust2','soft'])
for x,y,k,t,z in [(-47.2,-9,2,7.2,5.1),(-43.7,-8,1.54,7.1,3.6),(-25,-16.35,1.55,7,3.7),(-22,-15.7,1.07,7,2),(-21,-5.32,1.04,7,3.4),(-40,10,2.2,2.1,6.6),(-44,7.1,1.9,2.1,4.3),(-40,-20,2.58,2.1,4.9),(-28,-21,1.72,.02,3.5),(-47,-17.83,2.4,2.1,4.2),(-24,-21,1.64,2.1,4.3)]:
    hoodoo(x,y,k,t,z)
# Roads from the bypass to the raised launch and bridgehead.
road([(-43.55,3,2.18),(-43.9,.6,3.54),(-42,-2,6.15),(-40.7,-4.25,7.12),(-39.91,-8.64,7.12),(-41,-12.45,7.12)],w=2.85,bridge=True)
road([(-9,-1.5,2.34),(-12.3,-5,3.7),(-16,-10,6.18),(-19.1,-12,7.15),(-24,-12,7.15)],w=3.49,bridge=True)
road([(-21.2,5.31,2.25),(-21.75,2.55,4.95),(-22.44,-1.27,7.19),(-24.3,-2.1,7.19),(-27.95,-2.16,7.19)],w=2.65,bridge=True)
road([(-40.71,-2.3),(-38,-2.08),(-34,-2.08)],w=2.53,base=7.18)
# Heads of the incomplete bridge
for x,sign in [(-34,1),(-28,-1)]:
    box(x-sign*.34,-2.1,6.76,1.3,4,1,'concrete')
    striped(x-sign*.16,-2.1,7.26,3.8,.44,'black',pi/2)
    for y in [-4,.02]:
        box(x,y,5,.66,.66,5,'stone')
        pole(x,y,7.55,.77,.18,'gold');pole(x,y,8.33,.3,.16,'light')
car(-37.7,-2.12,7.26,.04,'blue',1.27,True)
# A distinct chevron launch and checkerboard landing
face([(-25.19,-14.15,9.1),(-20,-14.15,7.23),(-20,-9.86,7.23),(-25.19,-9.86,9.1)],'dark')
for y in [-14.21,-9.82]:
    face([(-25.22,y,7),(-20,y,7),(-20,y,7.24),(-25.22,y,9.11)],'orange')
    beam((-25.2,y,9.17),(-20,y,7.32),.18,'gold',n=6)
    flag(-25.25,y,9,2.55,'yellow')
for x in [-21.3,-22.92,-24.49]:
    for sign in [-1,1]:
        def point(x,y):return (x,y,7.32+(-20-x)*.36)
        face([point(x,-12),point(x+1.06,-12+sign*1.68),point(x+1.73,-12+sign*1.68),point(x+.67,-12)],'gold')
box(-39.81,-12.14,7.094,9.12,5.16,.2,'road')
for i in range(8):
    for j in range(3):box(-36.2-j*.58,-14.16+i*.58,7.23,.58,.58,.07,'white' if (i+j)%2 else 'black')
for y in [-14.69,-9.67]:
    striped(-40.25,y,7.2,8.82,.38)
    flag(-36.5,y,7.48,2.7)
car(-18.39,-11.81,7.28,pi-.22,'red',1.14)
for x,y in [(-38,-6),(-42.7,-15.61),(-22.91,-8.2),(-18.8,-14.51),(-24.77,-4.88),(-39,-17.06)]:
    pole(x,y,7,1.73,.266,'pine',n=6)
    beam((x,y,7.77),(x+.67,y,7.77),.18,'pine')
    pole(x+.67,y,7.68,.88,.19,'pine',n=6)
# Rapids at the head of the ravine.
for j in range(7):
    x=-32.45+j*.41
    beam((x,2.23,2.66),(x,.16,.16),.31,'spray' if j%2==0 else 'shallows',n=6)
    blob(x,.1,0,.72,'spray',h=.69)
for i in range(32):
    x,y=U(-32,-30.1),U(-18.8,-.82)
    box(x,y,.12,U(.18,.74),.13,.065,'spray')
# Sandstone arch above the finish and the two sluice gates upstream.
def window():
    for s in [-1,1]:
        x,y=-41.24+s*2.63,-12.15+s*2.329
        layers=[(0,1.81),(.71,1.585),(1.697,1.175),(3.055,1.112),(4.413,1.42),(4.771,1.39)]
        loops([[(x+r*cos(tau*j/7),y+.83*r*sin(tau*j/7),7+h) for j in range(7)] for h,r in layers],
              'rust4',['rust1','rust2','rust3','rust2','soft'])
    for u in range(-2,3):
        t=u*.382
        box(-41.24+t*2.63,-12.15+t*2.329,11.06-.365*u*u/4,1.716,1.634,1.08+.23*abs(u),'rust2',.723,.18)
        box(-41.24+t*2.63,-12.15+t*2.329,11.76-.365*u*u/4,1.497,1.53,.384,'rust4',.723,.102)
window()
box(-31.21,1.22,3.53,5.92,1.73,6.91,'navy')
box(-31.21,1.22,7.01,6.16,1.771,.39,'safety')
for s in [-1,1]:
    x=-31.21+s*1.246
    box(x,.29,5.99,2.11,.47,.36,'gold')
    for j,c in enumerate(['spray','lightwater','shallows','spray']):
        u=x+.434*(j-1.5)
        beam((u,.22,5.881),(u,-1.04,.247),.256,c,n=6)
    pole(-31.21+s*2.77,1.193,7.13,.74,.129,'black')
    pole(-31.21+s*2.77,1.193,7.87,.39,.22,'light')
