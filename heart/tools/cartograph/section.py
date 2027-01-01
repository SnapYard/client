# Island study, measured in the sleeping shell's local meters.
# x runs from the shore to the neck. z=0 is the top of the original deck.
import json,sys,random,math,bpy,os
from functools import lru_cache
from math import pi,cos,sin,sqrt,radians,atan2,floor
from mathutils import Vector as V, Matrix as M, Quaternion as Q
from collections import defaultdict
from pathlib import Path
root=Path(__file__).resolve().parent
mode,width,samps=sys.argv[sys.argv.index('--')+1:][:3]
width,samps=int(width),int(samps)
atlas=mode.startswith('atlas')
out=Path(os.environ.get('MAP_OUTPUT',str(root)))
exterior=mode.startswith('shore')
full=mode.startswith('whole')
section=not(exterior or full or mode[0].isdigit())
plans=mode[0].isdigit()
state=0 if not plans else int(mode[0])
random.seed(212)
r=random.random
pick=random.choice
U=random.uniform
args=json.loads((root/'parts.json').read_text())
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.render.engine='CYCLES'
scene.cycles.samples=samps
scene.cycles.max_bounces=4
scene.cycles.diffuse_bounces=2
scene.cycles.glossy_bounces=2
scene.cycles.use_denoising=True
scene.cycles.sample_clamp_indirect=4
scene.render.film_transparent=True
scene.render.image_settings.file_format='WEBP'
scene.render.image_settings.quality=92
scene.render.image_settings.color_mode='RGBA'
scene.render.resolution_percentage=100
scene.view_settings.view_transform='AgX'
scene.view_settings.look='AgX - Medium High Contrast'
scene.view_settings.exposure=.18
scene.world=bpy.data.worlds.new('Skydome')
scene.world.use_nodes=True
scene.world.node_tree.nodes['Background'].inputs[0].default_value=(.59,.78,1.,1)
scene.world.node_tree.nodes['Background'].inputs[1].default_value=.62
tau=pi*2
idx=M.Identity(3)
Z=lambda t:M.Rotation(t,3,'Z')
Y=lambda t:M.Rotation(t,3,'Y')
X=lambda t:M.Rotation(t,3,'X')
remap=M(((0,0,-1),(-1,0,0),(0,1,0)))
ones=V((1,1,1))
# Crisp-cut miniature bevels with flat-shaded chamfers. No thousands of Blender objects.
class Bundle:
 def __init__(self,title):
  self.title=title
  self.v=[]; self.f=[]; self.m=[]; self.lut={}
 def add(self,v,f,c):
  n=len(self.v)
  if c not in self.lut: self.lut[c]=len(self.lut)
  self.v.extend(v)
  self.f.extend(tuple(n+k for k in face) for face in f)
  self.m.extend([self.lut[c]]*len(f))
 def finish(self):
  if not self.v:return
  me=bpy.data.meshes.new(self.title)
  me.from_pydata(self.v,[],self.f)
  for k in self.lut:me.materials.append(material(k))
  me.polygons.foreach_set('material_index',self.m)
  if self.title=='Original shell and limbs':
   import bmesh
   bm=bmesh.new();bm.from_mesh(me)
   plane=-4.49 if exterior else -51.18
   bmesh.ops.bisect_plane(bm,geom=list(bm.verts)+list(bm.edges)+list(bm.faces),dist=.00001,plane_co=(0,0,plane),plane_no=(0,0,1),clear_inner=True)
   bm.to_mesh(me);bm.free()
  ob=bpy.data.objects.new(self.title,me)
  scene.collection.objects.link(ob)
  return ob
groups={}
group='main'
def G(n):
 global group
 group=n
 if n not in groups:groups[n]=Bundle(n)
G(group)
@lru_cache(maxsize=None)
def rgb(c):
 n=int(c,16)
 return tuple(((i/255+.055)/1.055)**2.4 if i>10 else i/3294.6 for i in (n>>16,n>>8&255,n&255))+(1.,)
@lru_cache(maxsize=None)
def material(c):
 emph=c.count('+'); glow=c.count('!'); metal='*' in c; wet='~' in c
 name=c
 c=c[:6]
 mat=bpy.data.materials.new(name);mat.use_nodes=True
 sh=mat.node_tree.nodes.get('Principled BSDF'); col=rgb(c)
 sh.inputs['Base Color'].default_value=col
 sh.inputs['Roughness'].default_value=.31 if metal else .2 if wet else .485
 sh.inputs['Metallic'].default_value=.48 if metal else .14 if wet else .018
 sh.inputs['Specular IOR Level'].default_value=.38
 if emph or glow:
  sh.inputs['Emission Color'].default_value=col
  sh.inputs['Emission Strength'].default_value=.24*emph if not glow else 1.55*glow**1.4
 mat.diffuse_color=col
 return mat
@lru_cache(maxsize=None)
def forms(n):
 if n>0:
  coords=[(.5*cos(i*tau/n),.5*sin(i*tau/n),j) for j in (-.5,.5) for i in range(n)]
  return coords,[tuple(range(n-1,-1,-1)),tuple(range(n,2*n))]+[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)]
 if n==-1:return [(i,j,k) for i in (-.5,.5) for j in (-.5,.5) for k in (-.5,.5)],[(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)]
 # 3 points per corner. Connect faces, corner triangles and bevel quads.
 verts=[(i,j,k,ax) for i in (-1,1) for j in (-1,1) for k in (-1,1) for ax in range(3)]
 fs=[]
 for a in range(3):
  b=(a+1)%3; c=(a+2)%3
  for sign in (-1,1):
   caps=[j for j,v in enumerate(verts) if v[a]==sign and v[3]==a]
   caps.sort(key=lambda j:sign*atan2(verts[j][c],verts[j][b]))
   fs.append(tuple(caps))
  for u in (-1,1):
   for v in (-1,1):
    k=[j for j,co in enumerate(verts) if co[b]==u and co[c]==v and co[3]==b][0]
    h=k-b+c
    fs.append((k,h,h+3*(4>>a),k+3*(4>>a)) if u*v==1 else (k,k+3*(4>>a),h+3*(4>>a),h))
 for u in range(0,24,3):
  i,j,k,_=verts[u];fs.append((u,u+1,u+2) if i*j*k>0 else (u,u+2,u+1))
 return verts,fs
def box(x,y,z,w,d,h,col,bevel=.05,rot=None,cyl=0):
 if min(w,d,h)<=.0001:return
 fdim=(w,d,h)
 b=min(min(fdim)*.23,bevel)
 kind=cyl if cyl else (0 if b>.009 else -1)
 mat=rot if rot is not None else idx
 t=V((x,y,z))
 frame,faces=forms(kind)
 if kind:
  vv=[mat@V((w*i,d*j,h*k))+t for i,j,k in frame]
 else:
  vv=[mat@V(((w*.5-b*(a!=0))*i,(d*.5-b*(a!=1))*j,(h*.5-b*(a!=2))*k))+t for i,j,k,a in frame]
 groups[group].add(vv,faces,col)
def disk(x,y,z,diam,h,c,rot=None,n=16):
 box(x,y,z,diam,diam,h,c,0,rot,n)
def link(a,b,w,c,d=None,bevel=.023):
 vec=V(b)-V(a)
 m=vec.to_track_quat('Z','Y').to_matrix()
 box(*((V(a)+V(b))*.5),w,d if d else w,vec.length,c,bevel,m)
def trace(pts,w,c):
 for a,b in zip(pts,pts[1:]):link(a,b,w,c)
def band(x,y,z,rad,th,deep,c,n=36,vert=False):
 for i in range(n):
  a=tau*i/n
  if vert:box(x+rad*cos(a),y,z+rad*sin(a),th,deep,rad*tau/n*1.022,c,.035,Y(-a))
  else:box(x+rad*cos(a),y+rad*sin(a),z,th,rad*tau/n*1.022,deep,c,.025,Z(a))
def light(name,pos,aim,watts,size,color='fff5e9',kind='AREA'):
 data=bpy.data.lights.new(name,kind)
 data.energy=watts;data.color=rgb(color)[:3]
 if kind=='AREA':data.shape='DISK';data.size=size
 if kind=='POINT':data.shadow_soft_size=size
 if kind=='SUN':data.angle=size
 ob=bpy.data.objects.new(name,data)
 scene.collection.objects.link(ob); ob.location=pos
 if aim is not None:ob.rotation_euler=(V(aim)-V(pos)).to_track_quat('-Z','Y').to_euler()
 return ob
def lamp(x,y,z,watts,col,sz=1.2):
 return light('Bounce',(x,y,z),None,watts,sz,col,'POINT')
def shot(target,slope,scale,h):
 ca=bpy.data.cameras.new('Orthographic')
 o=bpy.data.objects.new('Cutaway',ca);scene.collection.objects.link(o)
 ca.type='ORTHO';ca.ortho_scale=scale;ca.clip_end=1250
 o.location=V(target)+V(slope).normalized()*290
 o.rotation_euler=(-V(slope)).to_track_quat('-Z','Y').to_euler()
 scene.camera=o
 scene.render.resolution_x=width;scene.render.resolution_y=round(width*h/scale)
 if h>scale:ca.ortho_scale=h
 # save the projection for annotation registration
 d=V(slope).normalized()
 mat=o.rotation_euler.to_matrix().transposed()
 (out/(mode+'.json')).write_text(json.dumps({'t':target,'u':list(mat[0]),'v':list(mat[1]),'w':scale,'h':h}))
def part(p,mat=remap,delta=(0,0,0),scale=1,col=None,b=.055):
 label,x,y,z,w,h,d,qx,qy,qz,qw,c,cyl,glow=p
 t=mat@V((x,y,z))*scale+V(delta)
 a=mat@Q((qw,qx,qy,qz)).to_matrix()
 if cyl:a=a@X(pi*.5);h,d=d,h
 box(*t,w*scale,h*scale,d*scale,col or (c+'!'*glow),b,a,16 if cyl else 0)
def pet(name,pos,scale,angle=0,tilt=0,bank=0):
 m=Z(angle)@Y(tilt)@X(bank)@remap
 offset=V(pos)-m@V((0,1,0))*scale
 for p in args[name]:
  col=p[11]+('!' if p[11] in ('f25657','ffac53','f6f4a8') else '+' if name=='flyer' else '')
  part(p,m,offset,scale,col,.052)
rock=['345567','2c4559','476877','477384','3f6572','335361','3f6072']
green=['1f8155','237b49','4ca648','6cb842','197652','4e9842','368643']
dark='132f3c'; deep='0d2330'; stone='a7c2be'; cream='eee6cc'; teal='159693'; brass='cb7931*'; gold='ffbb45*'; cyan='65ffeb!'; yellow='ffe296!'; leaf='90c852'
def titan():
 G('Original shell and limbs')
 key='sleep' if exterior else 'turtle'
 for p in args[key]:
  n,x,y,z,w,h,d=p[:7]
  c=p[11]
  # Break out the section face. The stone in front of the three halls is removed.
  if section:
   if n=='Deck':
    if y>-18.8 and x>-18 and abs(z)<53:continue
    if x>0 and y>-13 and abs(z)<57:continue
    if x>=-16 and y>-2:continue
   if n.startswith('Hip') and x>0 and y>-14:continue
  if n=='Deck' and y>0:continue
  if n=='Head':
   if c in ('ffffff',):c='ddffff+'
   elif c in ('8fffff',) or (int(c[2:4],16)>210 and int(c[:2],16)<185):c='25edda+'
   elif c=='05101b':c='010a15'
  if n=='Deck' and abs(x)>44 and abs(y+9.5)<1.3 and w<.5 and not exterior:c='ffc668!'
  if (n.startswith('Foot') or n.startswith('Shin')) and c.startswith('e'):c+='*'
  part(p,col=c,b=.2)
def load(filename): exec(compile((root/filename).read_text(),filename,'exec'),globals())
def finish():
 for k,g in groups.items():g.finish()
 print('GROUPS',[(k,len(g.v)) for k,g in groups.items()],flush=True)
 scene.render.filepath=str(out/(mode+'.webp'))
 if '--save' in sys.argv:
  bpy.ops.wm.save_as_mainfile(filepath=str(root/(mode+'.blend')),compress=True)
 bpy.ops.render.render(write_still=True)
if not plans and not atlas:titan()
for f in ('stone.py','garden.py','rooms.py','detail.py','pilots.py','extra.py','plans.py','set.py'):
 if (root/f).exists():load(f)
if not (root/'set.py').exists():
 light('Sun',(-40,-50,80),(0,0,-4),2.52,.15,'ffebcf','SUN')
 shot((1,0,5),(.26,-1,.16),222,146)
finish()
