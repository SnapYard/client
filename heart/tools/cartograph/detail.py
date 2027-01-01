def keyed():
 # Inkstone collar around the hidden return lift, revealed when the Heart answers.
 G('Return to the lookout')
 if section:
  shaft(44.02,D,26.94,True)
  for j in range(14):
   box(44.02,-8.84,D+2.92*j+1.36,5.36,.7,2.98,'23424c',.24)
   for sign in (-1,1):
    box(44.02+sign*2.57,-9.4,D+2.92*j+1.46,.32,1,2.92,'986342*')
    box(44.02+sign*2.57,-10.06,D+2.92*j+1.46,.36,.23,.58,'ff8948!')
  for dx in (-1.78,1.78):box(44.02+dx,-9.51,5.58,.22,.37,40,'557681')
  for zz in [-10.3,-1.86,8.21,17.4]:
   for k in [-1,1]:box(44.02+k*.85,-9.91,zz,2.31,.29,.43,'ffd578!',.044,Y(k*.66))
  # Use the front plane of the section to show the lift rails even on the hidden return shaft.
  for x,z0,z1 in [(-46.91,D,H+9.62),(31.05,F+4.82,H+4.84)]:
   for j in range(math.ceil((z1-z0)/3)):
    h=min(z1-z0-j*3,3)
    if h<=.001:continue
    box(x,-9.37,z0+3*j+h/2,5.2,.78,h,'13263a' if x<0 else '1d3d4b',.07)
    for sign in (-1,1):
     box(x+sign*2.41,-9.93,z0+3*j+h/2,.3,.51,h+.007,'bd814a*')
     box(x+sign*2.38,-10.23,z0+3*j+h/2,.55,.35,.32,'ffd578!' if x<0 else '60ffe3!')
     box(x+sign*1.56,-9.78,z0+3*j+h/2,.11,.21,h,'d4c184')
   zz=z0+(z1-z0)*(.54 if x<0 else .45)
   box(x,-10.42,zz,5.62,.62,.72,gold)
   box(x,-10.47,zz+3.66,4.25,.58,.47,gold)
   box(x,-10,zz+1.96,4.62,.68,3.4,'543744' if x<0 else '176c73')
   for k in [-1,1]:
    box(x+k*.71,-10.42,zz+1.92,1.99,.29,.43,'ffe999!',.051,Y(k*.66*(-1 if x<0 else 1)))
   topedge(x-2.51,x+2.51,-10.6,z0,'ffde6c!')
   topedge(x-2.51,x+2.51,-10.6,z1,'ffde6c!')
 # The final stop is outside the puzzle rooms and has a stone lid before the call.
 x=44.02;y=-9.28;z=26.9
 box(x,y,z-.31,9.1,8.17,.71,'40934f')
 disk(x,y,z+.18,7.41,.53,'bf9550',None,12)
 disk(x,y,z+.46,6.46,.21,'716c53',None,12)
 for s in [-1,1]:
  box(x+s*3.96,y+.18,z+2.35,.72,.82,4.64,'334d57')
  box(x+s*3.96,y+.18,z+4.81,1.06,1.06,.55,cream)
  if not exterior:
   box(x+s*3.96,y+.18,z+5.97,.41,.62,2.12,'ebad3e')
   box(x+s*3.96,y+.18,z+7,1.14,1.14,1.35,'ffbc51!',.06)
 if not exterior:
  disk(x,y,z+.66,5.85,.33,'0cbfa9+',None,12)
  for px in [-1.14,1.14]:
   box(x+px,y,z+.91,1.54,3.6,.068,'31857a')
   box(x+px-.54,y,z+2.11,.94,.7,2.53,'296671')
   box(x+px+.19,y,z+2.11,.54,.79,2.16,'0e3e59')
   box(x+px,y,z+2.98,1.73,.8,1.7,pick(['009698','bf5036']))
   box(x+px,y,z+4.18,1.27,1.11,1.26,'d58d4c')
   box(x+px,y,z+4.76,1.67,1.45,.6,'f5aa26')
   box(x+px,y-.71,z+4.36,1.83,.38,.22,'ffd348')
def spice():
 G('Gilded edges')
 if section:
  # Portal inside the side cut. The small landing is kept independent of the shaft behind it.
  x=-54.53
  box(x,-10.04,F+4.03,9.18,1.02,7.9,'101d28')
  for side in (-1,1):
   box(x+side*3.94,-10.8,F+4.61,.97,1.72,9.1,'2d4e58')
   box(x+side*3.94,-11.73,F+4.29,.28,.28,6.1,'ffbd52+')
   box(x+side*3.94,-10.86,F+8.59,1.72,1.93,.74,cream)
   for j in range(4):
    box(x+side*3.94,-11.73,F+1.13+j*1.85,.51,.32,.51,gold,.05,Y(pi/4))
   box(x+side*2.88,-10.76,F+7.14,1.48,1,1.43,'6e856d')
   box(x+side*2.52,-10.76,F+7.78,1.96,1,1.03,'9a925e')
  box(x,-10.82,F+9.42,10.7,2.29,1.1,'59786b')
  box(x,-11.1,F+10.07,11.4,2.66,.55,leaf)
  disk(x,-12,F+9.42,2.94,.72,brass,X(pi/2))
  disk(x,-12.5,F+9.42,2.27,.38,'0c5260',X(pi/2))
  box(x,-12.9,F+9.42,1.04,.3,1.04,cyan,.046,Y(pi/4))
  box(x,-10.66,F-1.17,9.96,4.67,2.36,'274859')
  for j in range(8):box(x-3.95+1.1*j,-10.46,F+.1,1.005,4.76,.33,'a36941')
  for j in range(11):
   box(-50.32+1.29*j,-10.61,F+.006,1.28,3.17,.66,pick(['ae783c','b88547','ac8042']))
   box(-50.32+1.29*j,-12.31,F+.035,1.07,.27,.13,'f5c369!')
  box(-44,-12.11,F-.41,14,.41,.43,'344b59')
  for i in range(2):
   xx=-49.11+i*1.86
   box(xx,-10.81,F+1.91,1.26,.79,1.48,'1896a4' if i==0 else 'b13b37')
   for s in [-1,1]:box(xx+s*.34,-10.82,F+.87,.52,.81,1.1,'1d374e')
   box(xx,-10.92,F+3.08,1.04,1.09,1.08,'ebaf70')
   box(xx,-10.96,F+3.66,1.23,1.25,.56,'ffb528')
   box(xx,-11.51,F+3.41,1.44,.41,.23,'ffc424')
  lamp(x,-12.47,F+2.86,260,'ffaa43',1.78)
  for j in range(31):
   x=-19.7+U(-.27,1.5);z=D+3.8+U(-3,3);q=U(.01,.14)
   box(x,-3.4,z,q,q,q,'ffea8b!')
  for x in [-18,-12,6,19]:
   for j in range(3):bush(x+j*1.11,-6.7,F+.16 if x<0 else F+.44,1.13)
  # Mount a second narrow arch around the coil.
  x=-22.61;y=-3.96;z=D+7.65
  band(x,y,z,1.44,.28,.42,gold,24,True)
  band(x,y-.31,z,1.12,.19,.32,cyan,24,True)
  disk(x,y-.08,z,.64,.12,yellow,X(pi/2))
  lamp(-25.66,-4.41,D+3.82,98,'ffd949',.63)
  lamp(-23.55,-4.7,D+7.78,171,'58f5ee',1)
  for x in [-38,-23,-10,3,14,24,32,40]:
   box(x,-7.58,D+.17,1.05,.72,.51,brass)
  # More readable at field-guide scale
  for z in (10,13):
   box(-12.72,12.26,z,19.3,1.24,.16,'a47134*')
  for x in (-40,26,31):
   vine(x,-7.75,F+15 if x<0 else F+22,1.56)
def tint_eye():
 if full or section:
  # light near the face lends a little reflected turquoise
  lamp(95,-27,7,5329,'46f7e3',5.62)
  lamp(94,-21,18,1186,'ffebb0',3.8)
  for j in range(0):
   x=U(81,93);y=U(-16.4,-9.8)
   z=U(-14,-2)
   if r()>.62:continue
   t=U(.087,.243);box(x,y,z,t,t,t*U(1.6,5),pick(['b8f8ff+','85d5f4+','a4e5f7+','72c6da+']))
  for j in range(0):
   x=U(81,91);y=U(-15.7,-10.7)
   l=U(1.5,7.86)
   box(x,y,-2.1-.52*l,.23,.24,l,'8be8ff+',.055)
def lights():
 if section:
  for x in (-19,7):
   lamp(x,-1,33,190,'ffc663',2)
  lamp(-31,-2.3,D+7.2,460,'5ceee5',2)
  lamp(-32,5,2,425,'ffbb62',2)
  lamp(-34,-2,32,450,'9bf7db',2.55)
if not plans:
 keyed();spice();tint_eye();lights()
 if exterior or full:
  # keep the cliff face and lower shell continuous underneath the foliage
  blocks(-54.9,34.2,-8.5,16,-.4,44,rock,18,13,.04,.18)
  blocks(-49.5,38.5,12,21,28,44,rock,12,5,.043,.16)
  blocks(-45.2,30,-9.1,18,38,52,rock,15,5,.05,.27)
  blocks(-56.9,-50,1.66,14,2,31,rock,2,8,.018,.29)
  blocks(-55.2,-43.9,13,23,6,33,rock,3,8,.05,.16)
  blocks(-55.83,-46.1,-7.4,18,30,37.8,rock,2,3,.036,.12)
  blocks(-49.1,-39,-7.4,15,40,49,rock,2,3,.027,.12)
  for i in range(4):
   terrace(-56.65,6.36+i*1.8,13.51+i*6.56,3.24,7,6,1)
  for i in range(16):
   bush(-57.39,U(3.9,20),U(1.88,20),U(.89,2.17))
  for i in range(72):
   x=U(-47,48);y=U(-39.83,-37.47);z=U(-2.55,1)
   rubble(x,y,z,U(1.28,3.04))
   if r()<.74:bush(x,y,z+.53,1.25)
  if full:
   for xx,zz in ():
    cascade(xx,-39,zz,3.31,-51,0,7.21)
