# Cap on the old deck. All new scenery rides on its frame.
JUNGLE=['175a52','206346','0c7045','218046','479d3d','54b145','a2ce39']
def bush(x,y,z,s=1,n=6):
 for j in range(n):
  u=U(0,2*pi)
  q=s*U(.6,1.3)
  dx=s*U(.04,.48)*cos(u);dy=s*U(.04,.48)*sin(u)
  box(x+dx,y+dy,z+q*.19,q*.22,q*.16,q*U(.76,1.12),pick(JUNGLE[2:]),s*.035,Z(u)@Y(U(.14,1.29)))
 if r()<.22:box(x,y,z+s*.61,.4*s,.4*s,.52*s,pick(['f56b39','ebb336','f4858e','fff181']),.14)
def palm(x,y,z,ht=5,a=0):
 p=V((x,y,z-.31))
 slant=U(.27,.69)
 for i in range(7):
  scale=ht/7*(1.11-.044*i)
  v=V((cos(a)*slant*(1-i/9),sin(a)*slant*(1-i/9),.96))*ht/7
  link(p,p+v*1.08,scale*.52,pick(['885333','aa6d3e','76543a']))
  link(p,p+v*.18,scale*.64,'624631')
  p+=v
 for j in range(10):
  t=j*2.39
  g=U(.87,1.2)*ht
  h=p.copy()
  pal=pick(JUNGLE[1:5]) if j<5 else pick(JUNGLE[3:7])
  for k in range(4):
   angle=.63-.35*k+.13*(1 if j>4 else -1)-.04*j%3*.03
   nn=Z(t)@Y(-angle)
   v=nn@V((.124*g,0,0))
   box(*(h+v*.5),.14*g,[.097,.143,.101,.058][k]*g,.036*g,pal,.026*g,nn)
   h+=v
 for j in range(3):box(p.x+ht*.046*cos(j*2.1),p.y+ht*.046*sin(j*2.1),p.z-.067*ht,ht*.083,ht*.092,ht*.102,'9e5929',.13)
def tree(x,y,z,s=6,bright=False):
 box(x,y,z+s*.33,.16*s,.14*s,.78*s,pick(['694739','63412f','6d4c34']),.084*s,Z(U(-1,1))@Y(U(-.12,.12)))
 for i in range(6):
  a=i*tau/6+r()*.7; dx=cos(a)*s*.32;dy=sin(a)*s*.32
  if i==5:dx=dy=0
  pt=(x+dx,y+dy,z+s*(.66+r()*.28+.31*(i==5)))
  link((x,y,z+s*.38),pt,.08*s,'885b3e')
  rot=Z(U(-.27,.27))
  k=pick([2,3,4])+(1 if bright else 0)
  box(*pt,.55*s,.57*s,.39*s,JUNGLE[k-1],.105*s,rot)
  box(pt[0]+s*.03,pt[1],pt[2]+s*.135,.54*s,.535*s,.266*s,JUNGLE[k],.075*s,rot)
  box(pt[0],pt[1],pt[2]+s*.275,.427*s,.406*s,.094*s,JUNGLE[k+1],.032*s,rot)
def vine(x,y,z,s=1):
 v=V((x,y,z))
 c=pick(JUNGLE[0:3])
 for j in range(round(U(3,13))):
  vv=v+V((U(-.24,.24)*s,U(-.14,.1)*s,-.49*s))
  link(v,vv,.13*s,c)
  k=(-1)**j;box(v.x+.22*k*s,v.y,v.z-.14*s,.57*s,.286*s,.226*s,pick(green),.042,Y(k*.6))
  v=vv
def terrace(x,y,z,w,d,ht,trees=1,step=7,side=0,front=True,treetype=None):
 blocks(x-w/2,x+w/2,y-d/2,y+d/2,z-ht,z-.49,rock,max(1,int(w/step)),max(1,int(ht/3.3)),.03,.18,.15)
 box(x,y,z-.79,w+.42,d+.34,.68,pick(['625845','715639','7a7245','758056']),.15)
 box(x,y,z-.17,w+.58,d+.63,.68,pick(['63ad44','70b246','62a148','459442']),.15)
 for j in range(round(w/2)):
  a=(j+r())/round(w/2)
  xx=x-w/2+a*w
  box(xx,U(y-d*.4,y+d*.44),z+.24,U(.81,2.1),U(.61,1.49),.23,pick(['72b548','8ac84d','93c64b','579b40']),.042,Z(U(-.2,.2)))
  if front and r()<.58:vine(xx,y-d/2-.4,z+.22,U(.62,1.4))
  if r()<.53:bush(xx,y-d*.43,z+.22,U(.71,1.44))
 for j in range(trees):
  xx=x-w*.38+w*(j+.42)/trees*.75
  yy=y+U(-.25,.28)*d
  if treetype=='palm' or (r()<.38 and treetype!='forest'):palm(xx,yy,z,U(4.7,8.4),U(1.9,4) if side<0 else U(-1.54,.96))
  else:tree(xx,yy,z,U(3.1,7),True)
def cascade(x,y,z,w,to,dir=0,drift=1):
 if atlas and to<-21:to=-21.2
 # Stepped ropes of water, and spray wherever the stream lands.
 n=round(w*1.18)
 for j in range(n):
  t=(j+.5)/n-.5
  a=V((x+cos(dir)*t*w,y+sin(dir)*t*w,z+U(-.21,.19)))
  off=V((sin(dir),-cos(dir),0))
  ds=U(.991,1.014)
  for k in range(8):
   u=(k+1)/8
   b=V((x+cos(dir)*t*w,y+sin(dir)*t*w,z+(to-z)*(u**1.76)))+off*(.77+drift*u*ds)
   cc=pick(['2dc2cf~+','1189b5~+','41d6d5~+','289ec3~+','40cbd7~+'])
   link(a,b,w/n*1.11,cc,.98,.044)
   if r()<.55:link(a+off*.51,b+off*.51,U(.08,.27),'c5ffff+',.12)
   a=b
  end=a
  for j in range(12):
   a=end+V((U(-1.8,1.8),U(-1.3,1.3),r()**3*2.2))
   size=U(.15,.79)
   box(*a,size,size,size,pick(['a3fbff+','f0fff4+','56d8d9~']),.078,Z(r()*2)@Y(r()*2))
def spring(x,y,z,w,to,dir=0):
 box(x,y+.34,z-.27,w+.4,2,.79,'3cc9cd~')
 cascade(x,y,z,w,to,dir,2.07)
def beacon(x,y,z):
 # Old copper beacon, a landmark visible from any bearing.
 for w,h,c in [(9,.9,'415460'),(7.4,.7,cream),(6.6,2.1,'b17e48'),(6.83,.4,brass),(6.41,.52,cream)]:
  disk(x,y,z+h/2,w,h,c,None,8);z+=h
 for j in range(6):
  disk(x,y,z+.86,5.98-j*.31,1.78,('e6dabc' if j%4 in [0,1] else 'cb4c2d'),None,12)
  if j%2==0:
   for i in range(4):
    a=i*pi/2+pi/12;rr=2.91-j*.153
    box(x+rr*sin(a),y-rr*cos(a),z+.77,.59,.39,1.02,'17405c',.07,Z(a))
  z+=1.76
 for w,h,c in [(6.4,.59,deep),(7.7,.58,'d4b17e'),(7.8,.48,brass),(4.8,.4,dark),(3.6,3.85,'ffe395!'),(5.7,.65,brass),(6.46,.6,dark),(5.74,.61,'c44026'),(4.4,.74,'db5126'),(2.59,.79,'fb9734'),(.42,2.7,brass)]:
  if h>3:
   zl=z
   for j in range(8):
    a=j*pi/4;disk(x+cos(a)*2.28,y+sin(a)*2.28,z+h/2,.38,h,dark,None,8)
   for j in range(18):
    a=j*pi/9;disk(x+cos(a)*3.52,y+sin(a)*3.52,z+.75,.15,2.28,dark,None,8)
   band(x,y,z+1.84,3.52,.2,.21,'13434d',18)
  disk(x,y,z+h*.5,w,h,c,None,12);z+=h
 disk(x,y,z+.15,.9,.78,gold)
 lamp(x-1.5,y-3,zl+2,124,'ffce68',.86)
def ruin(x,y,z,wide=12):
 for s in [-1,1]:
  a=x+s*wide*.5
  box(a,y,z+5.6,2.48,2.6,11.5,'51746b',.14)
  for j in range(6):
   box(a,y-.22,z+.83+j*1.7,2.66,2.96,1.59,pick(['b3b894','cdc6a4','868d76','94a595']),.12)
  box(a,y-1.83,z+5.31,1.12,.54,7.9,'18454e',.06)
  box(a,y-2.1,z+5.34,.3,.12,6.6,'37edc3+',.06)
  for j in range(3):
   box(a,y-2.23,z+2.32+j*2.95,.56,.17,.57,gold,.026,Y(pi*.25))
  box(a,y,z+10.7,3.64,3.47,1.09,'2d494c')
  box(a,y,z+11.69,4.22,3.85,1.07,cream)
 box(x,y,z+12.62,wide+5,3.76,1.39,'274455',.14)
 box(x,y,z+13.41,wide+6.55,4.34,.7,'a4b893',.12)
 box(x,y,z+13.93,wide+6.98,4.51,.52,'438b4b',.15)
 for j in range(7):vine(x+U(-wide*.7,wide*.7),y-2.38,z+14.12,1.1)
 disk(x,y-2.29,z+12.68,3.96,1,brass,X(pi/2))
 disk(x,y-2.82,z+12.68,3.14,.24,deep,X(pi/2))
 box(x,y-3.13,z+12.68,1.18,.32,1.18,cyan,.08,Y(pi*.25))
 for i in (-1,1):
  box(x+i*wide*.35,y-1.15,z+10.78,1.85,1.36,1.04,'857f65')
  box(x+i*wide*.255,y-1.04,z+11.47,2.1,1.34,1.04,'aba386')
def mastship(x,y,z):
 # A small flying cutter and docking gantry outside the single foot entrance.
 G('Airship at the shore')
 for j,c in enumerate(['1c414f','5e3b2c','84532e','c98247','175562','f5b24c']):
  box(x+.23*j,y,z-1.66+j*.67,12.96+j*1.31,4.68+j*.48,.66,c,.136)
  if j>0:
   for s in (-1,1):
    xx=x+.23*j+(6.44+j*.655)*s
    box(xx,y,z-1.16+j*.67,.45,.5+4+.4*j,.65,brass)
 box(x,y,z+2.1,19.7,5.38,.36,'b37849')
 for j in range(3):
  box(x-7+j*6,y-3.24,z+1.87,1.49,.71,1.02,'e7c25c')
  box(x-7+j*6,y-3.62,z+1.87,1.06,.116,.66,'194754')
 for side in (-1,1):
  for j in (-1,1):
   xx=x+j*5.81; yy=y+side*3.71
   for i,w,c in [(0,4.44,'244354'),(1,4.7,gold),(2,3.66,'187792'),(3,2.9,'56ffef!!')]:
    disk(xx,yy,z-.54-i*.52,w,.53,c,None,12)
   for j in range(5):
    box(xx+U(-1,1),yy,z-2.8-r()*2,.16,.18,U(.32,1.1),'75fcff!')
  for i in range(4):
   box(x-7.34+i*4.91,y+side*3.18,z+2.9,.32,.29,1.85,brass)
  box(x,y+side*3.14,z+3.81,19.7,.29,.3,dark)
 for a,h,f in [(1.1,18.5,1),(-6.8,12.7,.65)]:
  disk(x+a,y,z+2+h/2,.47,h,'562e22')
  link((x+a,y,z+3+h*.73),(x+11.35,y,z+2.6),.113,dark)
  link((x+a,y,z+3+h*.73),(x-9,y,z+2.7),.095,brass)
  for k in range(10):
   v=(k+.5)/10
   w=7.9*f*(1-.31*v)
   xx=x+a+sin(v*pi)*1.4*f
   box(xx,y-.86,z+5+v*h*.699,w,.46,h*.075,'e77e36' if k in [2,3] else 'fff1bd',.11,Y(cos(v*pi)*.25))
  for j in (0,1):
   box(x+a,y-.88,z+5+j*h*.7,8.23*f*(1-.29*j),.67,.46,'975332')
  for i,c in enumerate(['f45334','f37837','f79444']):
   box(x+a-.8-i*1.4,y,z+2+h-i*.22,1.56,.33,1.65-.21*i,c,.09,Y((1 if i==1 else -1)*.19))
 for sign in (-1,1):box(x+1.14+sign*.7,y-1.11,z+14.35,1.54,.54,1.54,'16796d',.067,Y(pi/4))
 box(x+1.16,y-1.13,z+13.68,1.22,.54,1.32,'16796d',.051,Y(pi/4))
 link((x+8.2,y,z+2.3),(x+13.75,y,z+4.62),.39,brass)
def ocean(z,wide=104,depth=72,calm=False):
 G('Ocean')
 # thin courses of water, an irregular silhouette on a transparent field
 for i in range(-round(depth/1.6),round(depth/1.6)+1):
  yy=i*1.6;extent=wide*sqrt(max(.04,1-(yy/depth)**2))
  row=U(.89,1.08)*extent
  c=pick(['159ea6','248e9e','1b98a5','18a6ad','1b929f','279aa4'])
  box(0,yy,z-.62,row*2,1.71,1.2,c+'~',.068)
  for j in range(round(row/7)):
   x=U(-row,row)
   box(x,yy+r()*.5,z+.03,U(.2,6.65),U(.19,.91),U(.04,.22),pick(['89dcd4','42bac4','6dcfcc','1dabb9','87dbd5','42b7bc','bae8dd','2392a6'])+'~',.053)
 for j in range(195):
  a=U(0,tau);d=U(1,1.14)
  xx=wide*d*cos(a);yy=depth*d*sin(a)
  box(xx,yy,z-.11,U(.55,5.24),U(.24,1.26),U(.14,.62),pick(['97e2d9','5ed5d4','62ced6','9befe4','69c1ce','328d9d'])+'~',.088)
 if calm:return
 for x,y in ((-55,-41),(-35,40),(29,-42),(56,42)):
  for j in range(230):
   a=U(0,tau);v=U(9,20.8)
   xx=x+v*cos(a);yy=y+v*.73*sin(a)
   ht=U(0,2.)*max(.14,(21-v)/8.)
   w=U(.23,2.14)
   box(xx,yy,z+ht*.55,w,w*.61,.46+ht,pick(['f0fbfb','8aebe8','d6fffe','a5eff1','13c3cd','48d3d5'])+'~',.15,Z(r())@Y(U(-.41,.4)))
   if j%6==0:
    q=U(.15,.6)
    box(xx,yy,z+ht+U(1,4),q,q,q,pick(['f0fbfb','7adce4']),.064,Z(r())@Y(r()))
def canopy():
 G('Emerald crown')
 # real stone ceiling over the two flights. The sun comes through barred shafts.
 terrace(-10,5.52,55.25,77,30.16,4.1,0)
 terrace(27.56,4,49.61,13.1,25,5.6,1,side=1)
 terrace(21.6,14,52.8,11.7,24,5.48,1,side=1)
 for i,(x,y,z,w,d,h,t) in enumerate([
   (-50.1,3.21,49.8,7.43,22,7,1),(-39,4.2,57.5,17.39,20,3,2),(-22,8.25,59.6,14.83,20,4.9,1),
   (-4.8,10,62.7,20.1,20,7.9,3),(-12.65,5.1,65.8,14.6,15,7.14,1),(-9.2,4.51,69.85,8.13,8,5.78,0),
   (-18,-4,57,8,9,2.55,1),(15.3,7.62,57,21,13,2.6,1),(28.75,5.31,50.1,8,10,3.6,1),
   (34.8,5.12,44.1,8.6,23.8,9,2),(39.67,1.33,35.6,8.56,19.66,15,1),
   (44.64,2,26.8,10.25,22,13.8,2),(49,3.43,18,8.7,25,13.6,1),(54,2,10.3,8.95,23,10.1,1),
   (-53.73,2,38.11,6.12,22,9.56,1),(-56,2,28.19,5.59,22.2,12,1),
   (-56.8,-1,15.9,5.18,17,6,1)]):
  terrace(x,y,z,w,d,h,t,side=1 if x>0 else -1)
 # Shore lookout.
 beacon(10.4,2.46,57.1)
 ruin(-31.3,-3.25,55.4,10.8)
 tree(-9.08,4.65,70,9.42,True)
 for x,y,z in [(-46,2,57.8),(1.21,-2,55.64),(22.5,-1,55.62),(38.6,-5.1,36.5),(-51.3,-5.3,50.03)]:
  palm(x,y,z,6.41,pi if x<0 else 0)
 for x,y,z,w,d,h,t in [(0,22,57,53,13.6,14.3,4),(6.3,27,42.8,72,14.4,9.13,7),(5,29,34.1,86,11.7,14,9),(-1,33,20.3,102,8.6,14.1,11),(-.23,35.5,6.3,111,6.44,7,6)]:
  terrace(x,y,z,w,d,h,t)
 if section:
  for x in (-40,-23,-4,18):vine(x,-9.91,55.13,1.4)
  for x in (-51,-44,33,38,42,46,50,54):
   zz=48-(x-33)*1.7 if x>0 else 49
   vine(x,-9.13,zz,1.62)
  # two overgrown rock edges lead into the side cut.
  for i in range(41):
   a=U(0,1);z=44-38*a
   for side in [-1,1]:
    x=-51-6*a if side<0 else 34+21*a
    y=U(-9.1,-7.4)
    if r()<.64:bush(x,y,z,U(.64,1.87))
    else:rubble(x,y,z,1.2)
  cascade(48.6,-11.56,18.6,3.2,-4,.017)
  cascade(53.93,-12,10.39,2.48,-51,.06,4)
  cascade(49.22,-13.4,0,3.22,-51,.04,4)
  cascade(-54.77,-11.71,1.67,3.81,-51,.1,4)
  for x,z in [(-40,37.4),(-6,27),(31,31)]:
   for k in range(6):bush(x+U(-2.6,2.66),-7.14,z+U(-.1,.4),U(.66,1.14))
  # The canyon is a verdant light well with a back stream.
  G('Sunlit cavern')
  blocks(-28,18,13.36,17.8,23,50,['367b79','2a6a67','3b7471','6da699','416969'],9,9,.08,.19,.76)
  for x in [-26,-16,-9,3,11,16]:
   he=U(26.5,37.9)
   terrace(x,12.44,he,5.75,5.22,he-21,1,treetype='forest')
   if x in [-16,3]:spring(x,11.01,he+.18,2.16,23.1)
   for j in range(4):vine(x+r()*4-2,8,51.9,U(1.1,2.26))
  for j in range(21):
   x=U(-39,28)
   box(x,11.4,49.2,U(1.24,5),6,U(1.44,5.09),pick(rock),.17)
   vine(x,7.65,47.75,1.34)
  for j in range(36):
   x=U(-6.1,16);y=U(-6.7,6.2)
   if x*x+y*y>16:bush(x,y,27.35,U(.45,1.02))
  for x in (-38,23):
   bush(x,-5,34.89 if x<0 else 30.7,1.45)
  for x in [-44,-28,14,33]:vine(x,-8,17 if x<20 else 24,1.01)
def dock():
 G('Tail landing')
 for j in range(14):
  x=-71.7+j*1.21
  box(x,-4,F-.43,1.194,8.67,.73,pick(['995d31','b6783c','d09a61','9c623a']),.061)
  if j%4==0:
   for y in (-8.1,.14):
    box(x,y,F-1.42,.79,.79,6.4,'5f402c')
    box(x,y,F+1.63,.96,.96,.32,'d99145')
    box(x,y,F+1.91,.69,.69,.34,'ffe097!')
 for side in (-7.6,-.6):
  link((-70.4,side,F-1.55),(-56.3,side,-6.51),.75,'65422d')
  box(-63.9,side,F-1.16,16.4,.57,.96,'784528')
 mastship(-84.7,-4,1.64 if exterior else 5.99)
def cap_front():
 G('Closed sea cliffs')
 # exterior banks cover the full section face. Only the small dock passage opens.
 for i in range(15):
  x=-51+i*7.2
  h=53.98-((max(0,abs(x+7.3)-20)*.13)**1.94)*2.12
  h=max(8.3,h)
  if x>36:h=min(h,33-(x-36)*1.55)
  if x<-47:h=35
  for j in range(4):
   y=-12.2-6.61*j
   high=h*(1-.145*j-.017*j*j)+U(-3.24,2.2)
   terrace(x,y,high,7.37,6.98,high+1.65,1 if r()<.68 else 0,side=1 if x>0 else -1)
  if abs(x)>51:continue
  terrace(x,-36.06,U(1,4),7.34,5.39,6.6,1,treetype='palm')
 for x in (-22,1,32):
  h=47 if x<10 else 29
  cascade(x,-15,h,3.91,1.9,0,22)
 ruin(-31,-34,2.9,9)
 for a,b,z0,z1 in [(-55,-49,9,46),(-55,-44,11,48),(34,48,1,27),(44,53,1,16),(46,58,-1,9)]:
  blocks(a,b,-9.1,16,z0,z1,rock,3,6,.04,.24,.47)
 for y in (12,22,31):
  terrace(-53,y,8.3,10,10,9.5,1)
 for i in range(6):
  box(-57.5,1.8+i*3.19,F+2,1.9,3.21,8.2,pick(rock))
 for y in (-9.32,1.5):
  box(-58,y,F+3.96,2.83,3.2,8,pick(rock))
  box(-59.6,y,F+4,.37,1.32,7.54,'7e9a82')
  for i in range(4):box(-59.83,y,F+1.35+i*1.77,.35,.58,.79,'ffb850!')
 box(-58,-4,F+8.59,4,16,2.6,pick(rock))
 box(-58.3,-4,F+10.12,4.5,16.9,.67,leaf)
 disk(-60.26,-4,F+8.61,3.86,.31,brass,Y(pi/2))
 disk(-60.56,-4,F+8.61,3.19,.41,'246569',Y(pi/2))
 box(-60.88,-4,F+8.59,.43,1.41,1.41,cyan,.05,X(pi*.25))
 for i in range(4):
  box(-58.91+i*1.12,-4,F-.5,1.26,9,1,cream)
 box(-53.4,-4,F+3.8,1.5,9,7.6,'0c2630')
 for i in range(12):box(-54.39,-7.74+.66*i,F+3.25,.34,.19,6.86,'ca8848*')
 lamp(-57,-3,F+3.4,311,'ffb359')
 for x in [-44,-30,-14,5,19,38]:
  rubble(x,-38,0,2.26)
 # close far face
 blocks(-54,52,12,25,-2,37.6,rock,15,7,.04,.31)
if not plans:
 random.seed(29384)
 canopy()
 random.seed(3171)
 dock()
 if exterior or full:cap_front()
 random.seed(61773)
 if exterior:ocean(-4.4,101,73,True)
 elif atlas:ocean(-21.2,68,43,True)
 else:ocean(-51,88,64)
