from pathlib import Path
import sys
root=Path(__file__).resolve().parent
sys.path.insert(0,str(root))
from miniatures import *

# The shoreline dips into the ravine and the downstream basin.
coast=[(-50,-14),(-47,-20),(-43,-23),(-38,-22),(-34.6,-19),(-34,-13),(-32.5,-7),(-33,0),(-30,2.3),(-28,0),(-28,-5),(-29,-11),(-28,-18),(-24,-23),(-20,-24.5),(-17,-30),(-11,-34),(-5,-35.5),(1,-34),(6,-30),(8,-27),(6,-25),(4,-22),(8,-20),(13,-21),(15,-17),(21,-13.8),(26,-11.7),(31,-13.5),(37,-11.4),(41,-8.2),(45,-7.2),(48.9,-2.4),(47,4.1),(50,9),(48,14),(44,18),(43,24.3),(38,28.7),(32,29),(29,33.1),(22,34.6),(18,33.6),(11,37),(4,36.5),(-3,33),(-7,34.2),(-14,32.3),(-23,33.3),(-27,31.1),(-33,31.8),(-38,29),(-39,25),(-43,22),(-44,19),(-40.9,14),(-42,10),(-47,6),(-49.4,1),(-52.1,-3),(-51,-8)]
def land(P,base=2.12,cliff='dirt',top='grass',beach=1):
    pp=smooth([(x,y,0) for x,y in P],5,True)
    pp=pp[:-1]
    normals=[]
    for j,v in enumerate(pp):
        q=pp[(j+1)%len(pp)]-pp[j-1]
        normals.append(V((q.y,-q.x,0)).normalized()*(U(.88,1.1)*beach))
    rings=[]
    for n,(dist,ht) in enumerate([(1.34,-.15),(1.17,.24),(.55,.46),(.2,1.),(.08,base-.23),(0,base)]):
        rings.append([tuple(p+v*dist+V((0,0,ht))) for p,v in zip(pp,normals)])
    loops(rings,top,['beach','sand','cliff',cliff,'grass2' if top=='grass' else top])
    for n,(dist,w,c) in enumerate([(3.7,3.8,'icewater'),(2.5,2.1,'lightwater'),(1.55,1.26,'shallows'),(1.28,.46,'wash')]):
        for j,t in enumerate(pp):
            last=pp[j-1]; dh=V((0,0,.007+n*.01));ext=.15+dist+w*.32
            dh.z+=(j%7)*.0012
            v=[last+dh,last+dh+normals[j-1]*ext,t+dh+normals[j]*ext,t+dh]
            for f1,f2,f3 in [(v[0],v[1],v[2]),(v[2],v[3],v[0])]:
                if (f2-f1).cross(f3-f1).z<0:f1,f2=f2,f1
                face([f1,f2,f3],c)
    return pp
box(0,0,-1,165,165,2,'water',r=0)
pp=land(coast)
def inside(x,y):
    flag=False
    for i,(a,b) in enumerate(coast):
        j,k=coast[i-1]
        if (b>y)!=(k>y) and x<((j-a)*(y-b)/(k-b)+a):flag=not flag
    return flag
for n in range(520):
    x,y=U(-59,59),U(-49,52)
    if inside(x,y):continue
    col=pick(['icewater','icewater','lightwater','lightwater','wash'])
    w=U(.48,2.33)
    angle=U(-.16,.16)
    box(x,y,.05,w,.108,.021,col,angle,0)
    if n%5==0: box(x+w*.75,y+.32,.05,w*.55,.07,.021,'wash',angle,0)
for n in range(82):
    pt=pick(pp)
    r=U(.48,1.8)
    x,y=pt.x+U(-3,3),pt.y+U(-3,3)
    if (x<-25 and y<5) or (x>12 and y<-6):continue
    if not inside(x,y):
        blob(x,y,-.15,r,pick(['slate','stone','pebble','warmrock']),h=U(.4,1.24))
        blob(x+r,y-.8,0,r*.47,'pebble')
def isle(x,y,k):
    pts=[]
    for n in range(11):
        a=n*tau/11
        rr=k*U(.82,1.14)
        pts.append((x+rr*cos(a),y+rr*.78*sin(a)))
    land(pts,1.85,'stone','grass',.54)
isle(33,-24,6.2)
for x,y,k in [(50,-21,2.3),(44,-25,2.1),(-45,30,2.2),(-51,24,2.5),(17,-37,1.9),(47,33,2.2),(-38,-34,2.2),(-23,-38,1.5),(-40,38,1.3)]:
    for j in range(4):
        blob(x+U(-2,2),y+U(-2,2),0,U(.5,1)*k,pick(['stone','slate','pebble']),h=U(.8,1.7))

# Circuit and four accessible sites.
road([(-6,2),(-12,4.2),(-20,5.6),(-29,5.5),(-36,5.4),(-41,1.9),(-43,-4)],base=2.21)
road([(-10,3.5),(-11,8),(-9,10),(-3,12.7),(2,19),(9.5,20)],base=2.205)
road([(4.2,6),(7,10),(10,15),(9,20),(14,27),(24,29),(32,25),(34,16),(36,9.7)],base=2.19)
road([(7,2),(15,3.5),(23,5),(30,4),(35,6.5),(37,12)],base=2.21)
road([(20,4.4),(25,0),(25,-4.8),(20,-7.8),(14,-9.7),(7,-8.6),(3.4,-5.6)],base=2.225)
road([(-6.5,-5),(-11,-10),(-13,-17),(-15,-22),(-12,-27),(-7,-28.8),(-4,-29)],base=2.23)
pole(0,1,2.12,.165,10.3,'rail',n=70)
pole(0,1,2.285,.06,9.8,'road',n=70)
pole(0,1,2.35,.07,6.72,'concrete',n=70)
for j in range(22):
    x,y=cos(j*tau/22),sin(j*tau/22)
    box(8.45*x,1+8.45*y,2.364,.12,1.12,.03,'paint',j*tau/22)
# Workshop and foreground aprons
box(0,1.65,2.35,13,8,.27,'stone')
box(0,1.4,4.74,11.95,6.82,4.64,'red')
box(0,1.4,5.45,12.03,6.96,.49,'white')
box(0,1.4,2.9,12.07,7,.94,'navy')
for x in [-3.9,0,3.9]:
    box(x,-2.11,4,3.52,.23,3.3,'navy')
    box(x,-2.25,3.92,3.07,.15,2.96,'dark')
    for n in range(5):
        box(x,-2.4,5.21-n*.46,3,.1,.38,'rail' if n!=2 else 'glass')
    box(x,-2.44,5.86,2.65,.17,.22,'light')
    box(x,-3.03,2.425,3.26,1.66,.08,'concrete')
    for k in [-1,1]:pole(x+k*1.45,-2.82,2.47,.79,.117,'gold')
box(0,1.4,7.05,12.72,7.64,.71,'wine')
box(0,1.4,7.5,12.63,7.62,.72,'roof')
for j in range(2):
    for i in range(5):pole(-4.91+i*2.46,-.17+j*3,7.85,.38,.81,'red',n=20)
for x in [-4.07,4.07]:
    for y in [3.75,1.96]:
        box(x,y,8.26,2,1.17,.27,'black')
        for dx in [-.61,0,.61]:box(x+dx,y,8.46,.46,1,.13,'navy')
# Gold gear over the doors
beam((0,-2.58,7.27),(0,-2.99,7.27),1.52,'yellow',n=24)
for a in range(8):
    angle=a*tau/8
    beam((cos(angle)*1.32,-2.77,7.27+sin(angle)*1.32),(cos(angle)*1.84,-2.77,7.27+sin(angle)*1.84),.4,'gold',n=4)
beam((0,-3,7.27),(0,-3.15,7.27),.73,'navy',n=20)
car(3.94,-4.42,2.45,-pi/2,'blue',1.14)
car(-4,-4.68,2.45,-pi/2,'orange',1.18)
for x,y,k,c in [(-15.3,5.55,0,'red'),(11,-9,.03,'blue'),(13.7,3.2,.24,'gold'),(26.08,-1.92,-1.6,'red'),(-13.8,-18.11,-2.,'teal')]:
    car(x,y,2.29,k,c,.82)
# Rivet's short delivery hill, just west of the clock hall. The loading
# mat, little teal van and orange bridge piers match the full-size yard.
road([(-16.1,-4.15,2.27),(-16.1,-1.32,2.27),(-16.1,1.5,4.43),(-16.1,4.41,4.43)],2.87,bridge=True,dotted=False)
for x in [-17.69,-14.51]:
    box(x,3.28,3.27,.4,2.17,2.18,'orange')
    box(x,3.06,4.63,.3,2.77,.4,'white')
    pole(x,3.68,4.42,2.19,.151,'red',n=10)
box(-16.1,3.68,6.44,3.57,.52,.62,'gold')
for i in range(7):
    box(-17.48+.46*i,3.68,6.79,.461,.53,.15,'black' if i%2 else 'white')
box(-16.1,-2.44,2.305,2.84,2.91,.085,'teal')
car(-16.1,-2.02,2.35,pi/2,'teal',1.06,True)
# Upper and lower plateaus
for script in ('west.py','north.py','east.py','south.py','trim.py'):
    if (root/script).is_file():exec(compile((root/script).read_text(),str(root/script),'exec'))
make()
