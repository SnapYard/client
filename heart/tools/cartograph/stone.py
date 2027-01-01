# The lengths are measured at the two bends at stations 54 and 130.
F=2.4
H=25.5
D=-15.4
L=D-9.6
first=F
at3=83-54; at4=83-130
path_bases=[None,(-25,F,1),(83,H,-1),(-177,L,1)]
def along(level,s,lat=0,y=0):
 off,z,dr=path_bases[level]
 return V((off+dr*s,-dr*lat,y+z))
def blocks(x0,x1,y0,y1,z0,z1,colors,nx=3,nz=1,gap=.036,bevel=.09,jag=0):
 for layer in range(nz):
  z=z0+(layer+.5)*(z1-z0)/nz
  dx=(x1-x0)/nx
  x=x0
  while x<x1-.11:
   span=dx*U(.67,1.31)
   if x1-x<span+dx*.48:span=x1-x
   m=U(-jag,jag)
   box(x+span/2,(y0+y1-m)*.5,z,span-gap,y1-y0+m,(z1-z0)/nz-gap,pick(colors),bevel)
   x+=span
def rubble(x,y,z,size=1,bright=False):
 f=size
 for i in range(4):
  w=U(.48,1.07)*f
  box(x+U(-.54,.54)*f,y+U(-.55,.55)*f,z+w*.25,w*.92,w*.78,w*U(.52,1.2),pick(rock if not bright else ['e4c589','dbaf71','bc8f5b']),.104*f,Z(U(0,pi))@Y(U(-.25,.25)))
def engraved(x,y,z,wide,ht,color):
 for k in (0,1):
  side=1 if k else -1
  box(x+side*(wide/2-.04),y,z,.16,.18,ht,brass)
  for h in (-ht*.35,0,ht*.35):box(x+side*(wide/2-.04),y-.14,z+h,.32,.08,.36,color,.02,Y(pi/4))
def chain(a,b,y,z0,z1,c):
 for x in (a,b):
  box(x,y,(z0+z1)/2,.24,.4,z1-z0,brass)
  for j in range(int((z1-z0)/1.3)):
   box(x,y-.13,z0+(j+.5)*1.3,.43,.29,.77,c)
def topedge(x0,x1,y,z,c='84ffe0!'):
 box((x0+x1)/2,y,z,x1-x0,.34,.42,'1b3842')
 box((x0+x1)/2,y-.16,z-.17,x1-x0,.16,.08,'d09b41*')
 for x in range(round(x0+1),round(x1-1),3):
  box(x,y-.21,z+.03,1.67,.12,.13,c)
def shaft(x,z0,z1,rise):
 # cable car inside a locked vertical tube. No opening at the skipped floor.
 y=-1.6 if rise else 7.65
 G('Counterweight lifts')
 box(x,y+3,(z0+z1)/2,6.9,1.25,z1-z0+7,deep)
 for side in (-1,1):
  xx=x+side*2.97
  box(xx,y+1,(z0+z1)/2+1.15,.87,4,z1-z0+5,'213f4b')
  box(xx,y-.97,(z0+z1)/2+1.22,.345,.34,z1-z0+5,brass)
  for zz in range(round(z0),round(z1+3),3):
   box(xx,y-1.15,zz,.42,.35,.27,cyan if rise else yellow)
  box(x+side*1.32,y,(z0+z1)/2,.117,.117,z1-z0+7,'e2be77')
 zz=z0+(z1-z0)*(.44 if rise else .56)
 box(x,y,zz,5.75,5.3,.61,gold)
 box(x,y,zz-.46,5.15,4.64,.59,dark)
 box(x,y,zz+.2,5.24,4.87,.31,cream)
 box(x,y+1,zz+1.69,4.22,1.45,3.13,'347381')
 for sign in (-1,1):
  box(x+sign*2.07,y-.18,zz+1.71,.35,.38,3.13,brass)
  box(x+sign*.645,y-.32,zz+1.64,1.87,.28,.43,yellow,.042,Y(sign*.63*(1 if rise else -1)))
 box(x,y+.96,zz+3.5,5.35,3.15,.34,gold)
 for at in (z0,z1):
  box(x,y+1,at-.18,6,6.8,.38,'406b76')
 lamp(x,y-2,zz+2,190,'ffbd64',1.2)
def build_backwall(level,x0,x1,lo,hi):
 G('Gallery '+str(level))
 tint=[None,['325357','1b404a','366065','145259','335261'],['286777','307586','447d84','276877','4f8688'],['2e335c','1d3350','252c50','20263c','2c3253']][level]
 blocks(x0,x1,16.15,20,lo,hi,tint,round((x1-x0)/6),max(3,round((hi-lo)/3.4)),.046,.104,.29)
 for j in range(int((x1-x0)/5.4)+1):
  x=x0+j*5.4
  h=U(2.3,6.2)
  box(x,15.97,lo+1.7,1.56,1.24,5.9,pick(tint))
  box(x,15.93,hi-h/2,2.8,1.18,h+.2,pick(tint))
  if j%2:box(x,15.76,hi-h,.56,1.38,.57,brass)
 for b in range(3):
  box(.5*(x0+x1),16.24,lo-.51+b*.48,x1-x0,1.69,.21,pick(tint))
def basement():
 G('Section stone')
 # The vault fits inside the lower scutes. At its two tips masonry replaces the end blocks.
 blocks(-51,51,-8,17,D-5.9,D-.22,['193140','264c5b','2c3c52','244759','214351'],16,2,.023,.093)
 blocks(-46,46,-9,11,D-7.3,D-5.77,rock,12,1,.06,.12)
 blocks(-34,34,-13,11,D-10.3,D-7.26,rock,9,1,.06,.12)
 for side in [-1,1]:
  blocks(side*52.8-3.1,side*52.8+3.1,-8.4,15,D-2.8,1.48,rock,2,6,.133,.097,.4)
 topedge(-48,48,-8.05,D-.65,'877dde+')
 build_backwall(3,-50,48,D-.2,.09)
 G('Vault roof and entry deck')
 blocks(-44.3,54,-7.96,16.4,-.04,F-.25,rock,16,1,.066,.16)
 for xx in (-30,-17,-4,9,22,35,48):
  box(xx,-7.81,.41,1.37,.86,1.55,brass)
  box(xx,-8.26,.4,.38,.09,.38,cyan,.04,Y(pi*.25))
 topedge(-44,48,-8.1,F-.64,'ddad5d+')
 build_backwall(1,-43,39,F,22.1)
 G('Cliff supports')
 # Silhouette above the entrance. A full-depth pit clears the entrance arch.
 blocks(-44,-27,-8.35,19,18.53,H+9.16,rock,3,4,.06,.2,.13)
 blocks(-27,18,-8.0,18.6,17.26,H-2.87,rock,8,2,.068,.11)
 blocks(18,36,-8.31,18,23.43,H+4.44,rock,4,2,.06,.139)
 for j in range(20):
  x=U(-43,18);h=U(.78,4.3)
  if abs(x+29)<9:h*=.52
  box(x,14,U(17.6,19.3)-h*.5,2.05,4.5,h,pick(rock),.29)
 for xx,zz in [(-38,18.6),(-28,17.5),(-18,17.35),(-8,17.4),(2,17.5),(12,17.45),(21,23.7),(28,23.3)]:
  box(xx,7.9,zz,.78,17,.68,'926e43*')
  for yy in (1.5,8.6):
   box(xx,yy,zz-.55,.9,.97,.57,'ffaf50!')
   box(xx,yy,zz-.91,1.02,1.02,.18,brass)
 build_backwall(2,-49,34,21,52.7)
 G('Ribs')
 for a,b,z0,z1 in [(-55,-50,1,45),(-44,-42.25,10,34), (34,41,6,34)]:
  blocks(a,b,-7.8,15,z0,z1,rock,max(1,round((b-a)/3)),6,.08,.13,.15)
 # A covered walk crosses the middle level in front of the descent.
 blocks(-59,-43,-9.33,-.04,-.3,F-.01,rock,4,1,.057,.11)
 box(-51,1,6.68,16,.97,8.6,'395b61')
 for x in [-56,-52,-48,-44]:
  box(x,-.17,F+3.65,.9,.97,7.3,'496567')
  box(x,-.34,F+4.9,.4,1.39,1.44,'ffb548!')
  box(x,-.3,F+2.06,1.4,1.16,.3,brass)
 box(-51,-.23,F+7.1,16,1.83,1.24,'1b3841')
 G('Shell rim')
 for a,b,z0,z1 in [(-59,-54,-4,13),(-56,-51,11,39),(-52,-48.75,39,48),(37,45,4,22),(34,41,22,35),(32,37,34,46)]:
  blocks(a,b,-9.4,8,z0,z1,rock,2,max(3,round((z1-z0)/3.2)),.055,.16,.23)
 # Upright bracing, below gate and next to both lift cages
 for x,h in [(39,22),(51,11),(46,15)]:
  blocks(x-4.2,x+4.2,-8.65,13,.6,h,rock,2,round(h/3),.067,.16,.25)
 for x in [-53,34.3]:
  chain(x,x+.82,-9.58,4.32,34.6,brass)
 shaft(30,F+4.8,H+4.8,True)
 shaft(-47,D,H+9.6,False)
if section:basement()
