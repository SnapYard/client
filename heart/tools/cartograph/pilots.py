if section:
 G('Small lights')
 for xx in (-33,-10,5.5,23.5):
  for z in (3.12,4.67):
   for yy in (12.6,):
    box(xx,yy,z,1.14,.92,.92,'fae076!')
 lamp(6,1,8,760,'ffb642',3.3)
 lamp(-29,1,8,370,'ffac4d',2.6)
 for j in range(9):
  x=7.8+j; k=U(1.71,7.96)
  box(x,14,45-k/2,1.32,3.18,k,'225e51')
  for a in range(2):vine(x+r(),11.66,46-k,1.26)
 lamp(-7,8,39,150,'ccf1e9',3.7)
