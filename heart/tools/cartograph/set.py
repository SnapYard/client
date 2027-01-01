light('Key',(-81,-51,90),(0,0,-7),2.43,.135,'fff0d3','SUN')
light('Rim',(66,45,41),(0,0,5),1.8,.22,'a9e5ff','SUN')
light('Softbox',(32,-63,44),(2,-10,9),32140,64,'fafcff')
light('Sunlit moss',(-23,-13,94),(0,0,52),31005,54,'fff4d6')
if section:
 light('Bounce',(0,-4,-2),(-2,3,-16),1810,16,'af99f3')
 light('Bounce',(-31,-4,-2),(-31,3,-16),1900,18,'6bf0ff')
 light('Bounce',(15,-3,-2),(16,2,-16),1570,15,'8286ef')
 for x in (-35,-12,10,28):light('Entry',(x,-1,16),(x,2,1),1980,10,'ffce81')
 for x in (-28,-9,16):light('Cavern',(x,-5,45),(x,5,20),3148,12,'c5f6ff')
 lamp(-5,1,41,531,'fff09d',4)
 lamp(25,-2,24,874,'75fbf3',2.5)
shot((3,0,12),(.192,-1,.196),225,161)
if exterior:shot((-1,0,28),(-.92,-1,.51),225,134)
if plans:shot([(0,0,0),(0,0,6),(0,0,33),(0,0,-11)][state],(0,-.26,1),120,42)

if mode=='1yard':load('auxiliary.py')

if atlas:
 G('Cartography')
 # The bronze rose is all you know of the door before the island wakes.
 for n in range(8):
  a=n*pi/4
  box(33.4+2*cos(a),1,D+6.14+2*sin(a),3.75,1.36,.85,'d18a53*',.1,Y(-a))
 disk(33.4,.61,D+6.14,4.52,.75,'f5b85a*',X(pi/2))
 disk(33.4,.02,D+6.14,3.8,.41,'164458',X(pi/2))
 box(33.4,-.34,D+6.14,1.94,.6,1.94,'68ffea!',.15,Y(pi*.25))
 blocks(-55,52,-8,15,-21,-16.2,rock,18,2,.1,.2)
 for x in range(-51,50,4):
  drop=U(0.22,2.89)
  box(x,-2,-21-drop*.5,4,15.4,drop,pick(rock))
 for i in range(35):
  x=pick([-1,1])
  u=U(-52,44)
  tv=U(-8,3)
  if x<0:u=U(-65,-57)
  else:u=U(49,55)
  rubble(u,tv,-16.23,U(2.29,4.7))
 blocks(-52,51,-9,-5,-19.6,-15.7,['264756','1c3544','2b4353'],20,1,.12,.1)
 for x in [-55.64,50.39,54.8]:
  for i in range(86):
   a=U(0,tau);q=U(.25,1.62)
   box(x+U(1,6)*sin(a),-12+U(1,5)*cos(a),-21.01+U(0,1.1),q,q,U(.2,1.9),pick(['ecfffd','a9f6ff','4bc3ce','60e2db'])+'~',.05,Y(a))
 shot((-10,0,23),(.095,-1,.127),179,128)
 scene.view_settings.exposure=.45
