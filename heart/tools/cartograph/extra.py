if not plans:
 G('Coastal detail')
 random.seed(82897)
 # Heavy seaside buttresses. The outside can't see into the vault from the ocean or the sky.
 if not section:
  for x,y,z,w,d,h in [(-49.75,2,36.46,5.24,25.5,12.83),(-47,1.5,44,8.65,24.33,8.95),(-42,4,49.24,7.3,26.1,7.18)]:
   terrace(x,y,z,w,d,h,1,side=-1)
  for k in range(6):
   xx=-54+r()*.22
   vine(xx,11.66-k*4.3,39.53,1.32)
  for q in range(25):
   x=U(-55.1,-38)
   y=U(1.22,14.71)
   z=U(17.61,40.12)
   rubble(x,y,z,1.16)
  # Colonnade works as a ventilation grill behind the south-facing falls.
  blocks(-48,-37,-14,16,35,52,rock,4,4,.05,.15)
  box(-50.52,-.74,39.66,1.13,24.57,9.68,'374e52')
  for j in range(7):
   box(-51.34,-11.72+3.66*j,39.89,.82,1.61,10.53,pick(rock))
   box(-51.81,-11.72+3.66*j,39.33,.4,.39,4.25,brass)
   vine(-52.1,-11.83+3.66*j,43.91,1.4)
  if full:
   # A continuous stream runs off the ledge, outside the lower scutes.
   for xx,zz in ((-39.6,1.87),(4,2.75),(32,2.89)):
    cascade(xx,-46,zz,2.82,-51,.08,6.7)
  for j in range(48):
   xx=U(-59.42,-57.33);yy=U(-32.03,32)
   if yy>-10.1 and yy<.7:continue
   rubble(xx,yy,-2.88,U(1.62,3.4))
   if r()<.51:bush(xx,yy,-1.38,1.95)
  for j in range(9):
   x=U(-39.42,19.4)
   z=U(52.4,55.38)
   bush(x,-11.71,z,1.3)
   vine(x,-12,z,1.05)
 # Beacon pennant
 for j in range(5):
  box(10-1.01*j,2.4,77.91-.51*sin(.82*j),1.28,.21,2.24-.32*j,'ed6435',.082,Y(-.32*cos(j)))
 for i in range(19):
  x=U(-42,25.7);y=U(-9.55,-7.11)
  z=55.6
  c=pick(['fd953a','ffb838','ff6153','ffe09a','ec5437'])
  for j in range(4):
   box(x+U(-.43,.45),y+U(-.42,.53),z+.5+r()*.42,.41,.44,.49,c,.112,Z(r())@Y(r()))
   box(x,y,z+.4,.71,.71,.93,pick(green),.14)
 # small caps of moss on the puppet's tail, marking where the shoreline had been
 if not exterior:
  for x,y,z in [(-65.,-3,-7.4),(-68,1,-9),(-77,2,-14.1)]:
   for j in range(3):bush(x+r(),y+U(-1,1),z,1.53)
if not section and not plans:
 blocks(-56.37,-52.94,-7.32,14,38.54,45.73,['214251','1d4050','445b54'],1,3,.045,.13)
 for j in range(9):
  yy=-6.76+j*2.43
  box(-56.8,yy,42.07,.84,.61,7.3,'55726a',.07)
  box(-57.13,yy,42.23,.29,.25,5.9,'5e9b78',.05)
  vine(-57.76,yy,45.16,1.05)
  if j in (1,4,7):
   disk(-57.46,yy,41.87,1.57,.35,brass,Y(pi/2))
   disk(-57.67,yy,41.87,1.17,.26,'0e615a',Y(pi/2))
   box(-57.81,yy,41.87,.3,.46,.46,'f9d270+',.05,X(.78))
 box(-57.17,3.19,38.48,2.84,21.8,.84,'328049',.19)
