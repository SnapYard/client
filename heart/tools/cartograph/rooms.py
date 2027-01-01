# Projections in place for overhead plans. In the long cut, turn readable facades
# toward the cut plane like an unfolded architectural elevation.
def token(p,source_center,target,rotation=0,scale=1,col=None,b=.045):
 m=Z(rotation)@remap
 part(p,m,V(target)-m@V(source_center)*scale,scale,col,b)
def gate(n,gx,z,sz):
 orig=args['doors'][n];w,h,sz0=orig['w'],orig['h'],orig['z']
 scale=1 if not section else sz
 c=0
 for p in args['course']:
  k,x,y,ss,d,h1,dd=p[:7]
  portal=k=='portal'+str(n)
  if not portal:
   if k not in ['stone39','stone40','stone42','stone71'] or abs(ss-sz0)>2.27 or y<orig['y']+.09 or abs(x)>w*.5+5.8:continue
  if not section:
   rot=0 if n!=2 else pi
   pos=(gx,0,z)
  else:
   rot=1.63
   pos=(gx-(2.8 if n==1 else 0),8,z)
  col=p[11]+('!' if p[13] else '')
  token(p,(0,orig['y'],sz0),pos,rot,scale,col,.062)
 if section:
  for a in (-1,1):
   lamp(gx+a*(w*.5+1.)*scale,3,z+2.5,280,'ffba71',1.56)
  for a in (-1,1):
   ctr=gx+a*(w*.5+3.4)*sz
   box(ctr,11,z+4,3,8,9,'335161')
def floors(level):
 G(['','The Drain Gate and Broken Climb','The two flights','Silent Vault'][level])
 if level==1:
  for i,h in enumerate(args['stairs']):
   top=sum(args['stairs'][:i+1])
   x=25+(i+.5)*1.22-25
   for side in ((1,) if section else (-1,1)):
    for j in (0,1):
     a=top-h/2*(1-j)
     box(x-.305+.61*j,side*10,F+a*.5,.611,3.5,a,pick(['68baad','67ab9f']),.015)
     box(x-.305+.61*j,side*11.37,F+a+.016,.48,.108,.064,cyan,.01)
    box(x,side*13.87,F+top*.5,1.228,4.25,top,'495f71')
   box(x,(3.5 if section else 0),F+top*.5,1.22,(12 if section else 16.5),top,'d5bb86',.038)
   box(x-.56,(3.5 if section else 0),F+top,.119,(12 if section else 16.49),.087,cream,.026)
   if section:
    box(x,-2.56,F+top-.23,1.15,.42,.43,'d0a669',.04)
    box(x,-2.811,F+top-.22,.62,.054,.15,yellow)
  if section:
   # slice through the flight, leaving the other shallow flight in the plan.
   box(22,4.5,F+2.03,14.7,14.6,4.36,'3a5460')
   blocks(14.64,28.76,-3.1,16,F,F+4.1,['40565e','5a6a6f','3f554f'],4,3)
 if level==2:
  G('Falling bridge')
  for p in args['course']:
   k,x,y,z=p[:4]
   if k=='crossing':
    if x < -5.55 and section:continue
    if y<-.85 or z<=-108.5:continue
    part(p,Z(pi)@remap,(83,0,H),col=p[11]+('!' if p[13] else ''),b=.038)
  box(-15.93,(3.675 if section else 0),H-2.72,18.3,24.65 if section else 32,.63,'1ac6d2~+')
  for i in range(105):
   box(U(-24.6,-6.92),U(-7.37 if section else -15.5,15.4),H-2.37,U(.14,1.47),U(.06,.39),.082,pick(['89f8e4++','54d8db+','0597a3~','d3ffe5']))
  if section:
   blocks(-6.94,17,-7,16,H-2.32,H+.69,['32715c','4c715a','346a58','508062'],7,2,.06,.12)
   topedge(-25.4,-7,-8.13,H-2.79,'a3f2ff+')
   topedge(-6.95,16.65,-7.65,H+.51,'c0df65')
   for i in (-1,1):
    box(17.5,i*5,H+1.8,1.18,2.19,5.16,'325c56')
   for i in range(4):
    x=U(-23.5,-20.9)
    h=U(.4,2.2)
    box(x,0,H-2+h*.5,1.86,7.2,h,'1e4753')
 if level==3:
  G('The Silent Vault')
  for p in args['course']:
   k,x,y,z,w,h,d=p[:7]
   if k in ('column','stone44'):
    if section and k=='stone44' and x>-3.48:continue
    part(p,remap,(-177,0,L))
   if k=='locks' and not section and y<10.71 and abs(x)<10.1:
    part(p,remap,(-177,0,L))
   if k in ('arch00','arch01','arch10','arch11'):
    a=int(k[-2]);j=int(k[-1])
    if section:
     aa=172+a*20
     token(p,((-1 if not j else 1)*5.35,13.1,-aa),(aa-177+(-4.49 if not j else 4.49),5,D+6.55),1.64,.91,p[11]+('!' if p[13] else ''))
    elif y<17.1:
     # Top view exposes each shutter medallion on the corresponding route.
     aa=172+a*20;mid=(-1 if not j else 1)*5.35
     m=X(-1.31)@Z(pi/2)@remap
     part(p,m,V((aa-177,-mid,D+1.5))-m@V((mid,13.1,-aa))*.75,.75,None,.03)
  # Heart and its concentric brass gear, exactly as in the game
  for p in args['course']:
   k,x,y,z=p[:4]
   if atlas:continue
   if not(k=='heart' or (k in ['stone39','stone40','stone42','stone71','stone72'] and -214.36<z<-210.95 and abs(x)<7.5 and y>9.72)):continue
   # Show the frontal relief in projection at the same station.
   rgb=p[11]+('+' if k=='heart' and not p[13] else '!' if p[13] else '')
   normal=X(-1.31)@Z(pi/2)@remap
   if not section:part(p,normal,V((35.08,0,D+2.95))-normal@V((0,15,-212.08)),1,rgb,.048)
   else:token(p,(0,15,-212.08),(33.22,4.6,D+6.9),1.57,1.04,rgb,.056)
  if section:
   for x in [-17.85,5,27]:
    for dx in (-.56,.56):
     box(x+dx,5.68,D+7.5,.84,5.6,15,'25334c')
     box(x+dx,2.721,D+7.5,.238,.24,10,brass)
    box(x,2.7,D+7.8,1.2,.51,1.2,'ffce5c!',.07,Y(pi/4))
   for x in [-5,15]:
    box(x,4.44,D+10.11,18.37,2.1,.47,brass)
    box(x,4.44,D+10.66,19.16,2.7,.78,'614677')
    box(x,4.44,D+2.92,18.37,2.1,.41,brass)
    for sgn in (-1,1):box(x+sgn*8.9,4.28,D+6.35,.55,2.03,7.55,brass)
    for j in range(4):box(x,-.83+j*1.36,D+.305+j*.721,16.88-1.61*j,11-j*2.37,.72,pick(['454a71','464165','38506c']))
    disk(x,2.4,D+10.36,2.1,.55,brass,X(pi/2))
    disk(x,2,D+10.36,1.22,.3,'feeb8a!',X(pi/2))
   for x,col in [(-9.3,'ffba3a'),(-.6,'7596ff'),(10.5,'db87fc'),(19.5,'49fff1')]:
    lamp(x,1.2,D+6,180,col,1.7)
   for i in range(3):box(33.23,3,D+i*.5,16-i,10-i,.66,'4a344e')
   lamp(33.23,1.6,D+6.8,580,'ff3043',2.9)
   for j in range(50):
    t=U(0,2*pi);s=U(5,9);q=U(.026,.118)
    box(33.23+s*cos(t),U(1.4,4),D+7+6.2*sin(t),q,q,q,pick(['ff805c!','ffc258!','e1525c!']),.012)
 # Exact dimensions for floors and fixed pads
 for o in args['obstacles']:
  x,y,s,w,h,d,kind=[o[k] for k in ('x','y','z','w','h','d','type')];s=-s
  if kind not in ['paving','meadow','outpost','lockFloor']:continue
  start,end=[None,(-18,54),(54,130),(130,224)][level]
  a,b=max(s-d/2,start),min(s+d/2,end)
  if b-a<.1:continue
  col='83b656' if kind=='meadow' else 'd1a569' if kind=='outpost' else '233052' if kind=='lockFloor' else ['','969984','58877f','435171'][level]
  xc,yy,zz=along(level,(a+b)/2,x,y)
  cut=[0,-5.4 if a<24 else -2.5,-7.26,-7.26][level]
  y0=max(cut,-w/2) if section else -w/2; y1=w/2
  box(xc,(y1+y0)/2,zz,b-a,y1-y0,h,col,.095)
  if section:
   box(xc,y0-.06,zz+.245,b-a,.23,.07,'ceb37d')
   if a>26 or level==3:box(xc,y0-.09,zz-.17,b-a,.09,.18,brass)
  else:
   for j in range(round(a)+1,round(b),2):
    xx=along(level,j).x
    box(xx,0,zz+.5,.018,w,.015,dark,.0)
   for j in range(int(-w/2+1),int(w/2),3):box(xc,j,zz+.5,b-a,.022,.018,dark,0)
   for side in (-1,1):
    box(xc,side*(w/2-.186),zz+.82,b-a,.37,.78,dark,.028)
    box(xc,side*(w/2-.186),zz+1.22,b-a,.31,.124,brass,.028)
 for p in args['course']:
  k,x,y,z,w,h,d=p[:7]
  s=-z
  if abs(x)>15.5:continue
  if level==1:
   if k.startswith('gear') or k in ('stone61','key','core') or k=='tiles' and ((abs(x)<3 and abs(s)<6.11) and (y>0 and y<.95)):
    if k=='key':
     c='ee950d*' if not p[13] else 'ffee98!'
     if section:token(p,(0,.1,-4.72),(-20.27,-2.12,F+3.6),1.57,17,c)
     else:
      m=X(-1.31)@Z(pi/2)@remap
      part(p,m,V((-19.56,.22,F+1.25))-m@V((0,.1,-4.72))*14.2,14.2,c)
    elif k=='core':token(p,(1.65,.36,-21),(-3.98,-1.95,F+1.42),1.28,4.2)
    else:part(p,remap,(-25,0,F))
  if level==2 and k in ['stone42','stone45','stone40','stone39'] and s>56 and s<118 and y>=1.48 and abs(x)<12.69:
   if section and x< -5.6:continue
   part(p,Z(pi)@remap,(83,0,H))
  if level==2 and not section and k=='high' and 'bridge' in mode:part(p,Z(pi)@remap,(83,0,H))
  if level==3 and k=='spark':
   token(p,(-5,9.72,-151),(-28 if section else -26,-.83 if section else 5,D+4.76),1.51,9,'ffe372!!',.064)
 if level==1:
  gate(0,-29.16,F,.91)
  gate(1,24,F+4.8,.8)
  if section:
   # a row of mill cogs on the back wall above the three actual gears
   for j in range(3):
    x=-15+j*3.75
    z=F+U(5,8.2)
    cog(x,7,z,2.04-j*.28)
   lamp(-21,-.6,F+4.7,418,'ffce4d',2)
  for x,y,z,radius in [(19.2,1.8,F+4.8,2.07),(-30.8,1.9,F,.58)]:
   disk(x,y,z+.095,2*radius,.19,dark)
   band(x,y,z+.185,radius*.85,.225,.18,'ffd34a!')
  pet('scout',(-33.76,-1.14,F+2.05),8.3,-.36)
  pet('hauler',(6.31,-.47,F+4.95),2.84,-.32,-.16)
 if level==2:
  gate(2,-40,H+9.6,.81)
  if section or 'bridge' not in mode:pet('glider',(8.29,-3.38,H+6.35),2.5 if section else 1.66,pi+.55,.12,-.44)
  if section or 'bridge' in mode:pet('flyer',(-4.21 if section else -7.56,-1 if section else -7.45,H+16.),3.21 if section else 1.92,pi+1.33 if section else pi+.46,.02,.05)
  for i,t in enumerate(args['windLine']):
   if not section and 'bridge' not in mode:continue
   x,y,z=along(2,-t['z'],t['x'],t['y'])
   for k in range(26):
    u=k/26; r0=1.35+u*.98; a=u*2*pi
    box(x+r0*cos(a),y+r0*sin(a),z-1.88+u*3.96,.195,.47,.112,'ffd45a!',.035,Z(a))
  if section:
   for i in [0,1]:
    x=-15.1-i*5
    lamp(x,-2,H+.5,170,'91effb',1.35)
  if not section:
   for j in range(9):box(23.7-j*.66,0,H+4.93,.29,.32,.05,yellow)
 if level==3:
  for t in args['rings']:
   a,b,c=along(3,-t['z'],t['x'],t['y'])
   band(a,b,c,1.28,.122,.08,cyan,24)
  disk(-38,4.9,D+.096,2.9,.192,gold)
  disk(-38,4.9,D+.21,2.3,.074,'29404c')
  if section:pet('coil',(-31,-1.38,D+9.44),1.64,-.57,-.19,-.36)
  if not section:
   for x in (-17.85,28.15):
    for sy in (-14,14):
     box(x,sy,D+1.35,.92,4,2.7,brass)
    box(x,0,D+.046,.27,27,.08,'f39e35')
def cog(x,y,z,radius):
 band(x,y,z,radius,.53,.52,'bd7234*',20,True)
 disk(x,y-.41,z,radius*.75,.78,'ce9243*',X(pi/2))
 disk(x,y-.85,z,radius*.37,.17,yellow,X(pi/2))
 for j in range(12):
  a=j*tau/12
  box(x+cos(a)*(radius+.25),y,z+sin(a)*(radius+.25),.56,.6,.52,gold,.043,Y(-a))
  if j%3==0:box(x+.5*cos(a)*radius,y,z+.5*sin(a)*radius,radius,.36,.32,brass,.05,Y(-a))
if section:
 for lvl in (1,2,3):floors(lvl)
if plans:floors(state)
