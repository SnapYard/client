import bpy, sys, random, math
from math import pi, cos, sin, sqrt, atan2
from mathutils import Vector as V
from collections import defaultdict
from pathlib import Path
BASE=Path(__file__).resolve().parent
rng=random.Random(416)
U=rng.uniform
pick=rng.choice
tau=pi*2
bpy.ops.wm.read_factory_settings(use_empty=True)
s=bpy.context.scene
s.unit_settings.system='NONE'
palette=dict(
water='137fac',icewater='0ca6ba',lightwater='19cbd0',shallows='54e0d1',wash='adf5df',spray='defcff',lake='24abcb',
grass='83c955',grass2='71b84a',green='98d54c',meadow='b4d960',cliff='ba7042',dirt='956345',rock='8b7660',
sand='f3c87b',beach='ffdf9b',seaweed='487e51',trunk='6e3924',pine='166f43',fir='128749',mint='23aa54',apple='61bb31',
pebble='a1a9a1',stone='7a8790',slate='546572',coal='354459',warmrock='ad9880',concrete='bec7c5',
mist='e5f7fd',white='fff7e6',snow='f3ffff',snow2='bbe1ed',red='e32929',wine='aa1d28',navy='16355c',black='151e2b',
dark='223441',blue='2567ce',cyan='12b9df',glass='297597',road='414959',edge='f0e8d4',paint='f8d154',
safety='faac18',gold='ffd333',orange='ff7525',rust='963423',soft='efac64',rust1='b84627',rust2='dd602d',rust3='ee8841',rust4='ffb051',
roof='ff3736',lime='aeca2a',teal='08a69b',light='ffdc7b',yellow='ffdb00',chalk='dbe0da',rail='a2acb1')
def rgb(c):
    def f(b): return ((b+0.055)/1.055)**2.4 if b>.04045 else b/12.92
    return tuple(f(int(c[i:i+2],16)/255) for i in (0,2,4))+(1,)
mats=[]
idx={}
for key,c in palette.items():
    m=bpy.data.materials.new(key)
    m.diffuse_color=rgb(c)
    m.use_nodes=True
    p=m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value=rgb(c)
    p.inputs['Roughness'].default_value=.37 if key in ['blue','red','yellow','glass','teal','orange','roof'] else .68
    p.inputs['Specular IOR Level'].default_value=.15
    if key in ['icewater','lightwater','shallows','wash','water']:
        p.inputs['Emission Color'].default_value=rgb(c)
        p.inputs['Emission Strength'].default_value=.77
        p.inputs['Base Color'].default_value=tuple(q*.52 for q in rgb(c))
    if key=='light':
        p.inputs['Emission Color'].default_value=rgb(c)
        p.inputs['Emission Strength'].default_value=2.2
    mats.append(m);idx[key]=len(mats)-1
meshes=defaultdict(lambda:[[],[],[]])
def poly(v,f,c,b=0):
    vs,fs,ms=meshes[b]
    i=len(vs)
    vs.extend(v)
    fs.extend([tuple(i+j for j in a) for a in f])
    if type(c)==str: ms.extend([idx[c]]*len(f))
    else: ms.extend(idx[j] for j in c)
def box(x,y,z,a,b,h,c,yaw=0,r=.052):
    C,S=cos(yaw),sin(yaw)
    corners=[(x+C*dx-S*dy,y+S*dx+C*dy,z+k*h/2) for k in (-1,1) for dx,dy in [(-a/2,-b/2),(a/2,-b/2),(a/2,b/2),(-a/2,b/2)]]
    poly(corners,[(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],c,r if min(a,b,h)>.13 else 0)
def beam(a,b,r,c,r2=None,n=8,bevel=0):
    a,b=V(a),V(b)
    d=(b-a).normalized()
    e=d.cross(V((0,1,0) if abs(d.z)>.9 else (0,0,1))).normalized()
    l=d.cross(e)
    top=r if r2 is None else r2
    v=[pt+rr*(e*cos(tau*i/n+pi/n)+l*sin(tau*i/n+pi/n)) for pt,rr in [(a,r),(b,top)] for i in range(n)]
    fs=[tuple(reversed(range(n))),tuple(range(n,2*n))]+[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
    poly(v,fs,c,bevel)
def pole(x,y,z,h,r,c,top=None,n=12):beam((x,y,z),(x,y,z+h),r,c,top,n)
def face(points,col):
    poly(points,[tuple(range(len(points)))],col)
def loops(rings,caps,sides):
    ns=len(rings[0])
    vv=sum(rings,[])
    fs=[tuple(reversed(range(ns))),tuple(range(len(vv)-ns,len(vv)))]
    colors=[caps,caps]
    for k in range(len(rings)-1):
        col=sides[k]
        for i in range(ns):
            j=(i+1)%ns
            a,b=k*ns+i,k*ns+j
            fs.append((a,b,b+ns,a+ns))
            colors.append(pick(col) if type(col)==list else col)
    poly(vv,fs,colors)
def blob(x,y,z,r,c,ratio=1,h=.8,n=7):
    turn=U(-1,1)
    outline=[(r*U(.82,1.14)*cos(turn+i*tau/n),r*ratio*U(.86,1.14)*sin(turn+i*tau/n)) for i in range(n)]
    rings=[[(x+dx*sc,y+dy*sc,z+r*h*u) for dx,dy in outline] for sc,u in [(.65,0),(1,.32),(.8,.72),(.37,1)]]
    loops(rings,c,[c,c,c])
def smooth(P,step=8,closed=False):
    p=[V(v) for v in P]
    if closed:p=p[-1:]+p+p[:2]
    else:p=[p[0]]+p+[p[-1]]
    out=[]
    for a,b,c,d in zip(p,p[1:],p[2:],p[3:]):
        for n in range(step):
            t=n/step
            out.append((b*2+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t*t*t)/2)
    out.append(p[-2])
    return out
def perp(p,i):
    d=(p[min(len(p)-1,i+1)]-p[max(i-1,0)]).normalized()
    return V((-d.y,d.x,0)).normalized()
def path(p,w,c,dz=0,offset=0):
    vs=[]
    for i,pt in enumerate(p):
        side=perp(p,i)
        vs.extend([pt+side*(offset+dx)+V((0,0,dz)) for dx in [-w/2,w/2]])
    poly(vs,[(i,i+2,i+3,i+1) for i in range(0,len(vs)-2,2)],c)
def ease(P,n=7):
    return smooth(P,n)
def road(P,w=3.35,base=2.18,bridge=False,edge='edge',dotted=True):
    p=ease([(a[0],a[1],a[2] if len(a)>2 else base) for a in P])
    path(p,w+.44,'rail',-.038)
    path(p,w,'road')
    if bridge:
        for sgn in [-1,1]:
            v=[]
            for i,t in enumerate(p):
                q=t+sgn*(w/2+.2)*perp(p,i)
                v.extend([q-V((0,0,.04)),q-V((0,0,.68))])
            poly(v,[(i,i+2,i+3,i+1) for i in range(0,len(v)-2,2)],'stone')
        for j in range(1,len(p),5):
            pt=p[j]
            if pt.z>2.9:
                pole(pt.x,pt.y,1.,pt.z-1.25,.44,'concrete')
    for sign in (-1,1):path(p,.095,edge,.021,(w*.5-.13)*sign)
    length=0
    if dotted:
        for a,b in zip(p,p[1:]):
            length+=(b-a).length
            if length>2.1:
                t=(a+b)/2
                box(t.x,t.y,t.z+.035,1.0,.12,.024,'paint',atan2(b.y-a.y,b.x-a.x),0)
                length=0
    return p
def car(x,y,z,angle=0,c='red',scale=1,truck=False):
    def xy(dx,dy,h):
        return V((x+scale*(cos(angle)*dx-sin(angle)*dy),y+scale*(sin(angle)*dx+cos(angle)*dy),z+scale*h))
    def block(dx,dy,h,a,b,f,col):
        q=xy(dx,dy,h);box(*q,scale*a,scale*b,scale*f,col,angle)
    block(0,0,.55,2.54,1.32,.52,c)
    block(.35 if truck else -.12,0,.98,.97 if truck else 1.42,1.19,.46,'glass')
    block(.4 if truck else -.17,0,1.25,1.07 if truck else 1.38,1.25,.14,c)
    block(1.3,0,.38,.12,1.26,.19,'black')
    if truck:
        block(-.82,0,.97,1.27,1.35,.75,'gold')
    for side in [-1,1]:
        block(1.29,.42*side,.64,.09,.31,.14,'light')
        for dx in [-.8,.8]:
            beam(xy(dx,.49*side,.36),xy(dx,.82*side,.36),.366*scale,'black',n=12)
            beam(xy(dx,.82*side,.36),xy(dx,.84*side,.36),.2*scale,'white',n=10)
def pine(x,y,z,k=1):
    pole(x,y,z,1.24*k,.22*k,'trunk',n=6)
    c=pick(['pine','fir','mint'])
    for n in range(3):
        pole(x,y,z+(.57+n*.84)*k,1.98*k,k*(1.15-n*.19),c if n<2 else 'mint',.035*k,8)
def tree(x,y,z,k=1):
    pole(x,y,z,1.5*k,.24*k,'trunk',n=7)
    blob(x,y,z+.92*k,1.4*k,pick(['fir','mint','apple']),h=1.53,n=9)
def flag(x,y,z,h=2.8,c='red'):
    pole(x,y,z,h,.064*h/3,'edge',n=7)
    face([(x,y,z+h),(x+1.45*h/3,y+.21,z+h-.38*h/3),(x,y,z+h-.8*h/3)],c)
def striped(x,y,z,w,d,c='red',angle=0):
    n=max(2,round(w/.44))
    for j in range(n):
        t=((j+.5)/n-.5)*w
        box(x+t*cos(angle),y+t*sin(angle),z+.25,w/n,d,.5,'white' if j%2==0 else c,angle,.025)
def make():
    for bevel,(vs,fs,ms) in meshes.items():
        datablock=bpy.data.meshes.new('Toy parts')
        datablock.from_pydata(vs,[],fs)
        for mat in mats: datablock.materials.append(mat)
        for f,m in zip(datablock.polygons,ms):f.material_index=m
        datablock.update()
        obj=bpy.data.objects.new('Island',datablock)
        s.collection.objects.link(obj)
        if bevel:
            b=obj.modifiers.new('Soft molded edges','BEVEL')
            b.segments=2
            b.width=bevel
            b.limit_method='ANGLE'
            b.angle_limit=.65
            b.use_clamp_overlap=False
    print('Model faces',sum(len(g[1]) for g in meshes.values()))
    sky=bpy.data.worlds.new('At sea');s.world=sky;sky.use_nodes=True
    sky.node_tree.nodes['Background'].inputs[0].default_value=(.58,.76,1.,1)
    sky.node_tree.nodes['Background'].inputs[1].default_value=.79
    def sun(direction,col,strength,angle):
        data=bpy.data.lights.new('Afternoon','SUN')
        data.energy=strength
        data.color=col
        data.angle=angle
        obj=bpy.data.objects.new('Afternoon',data)
        s.collection.objects.link(obj)
        obj.rotation_euler=V(direction).to_track_quat('-Z','Y').to_euler()
    sun((.54,.44,-.96),(1.,.885,.69),3.8,.105)
    sun((-.35,-.5,-.72),(.72,.88,1.),.78,.33)
    camera=bpy.data.cameras.new('Map')
    camera.type='ORTHO'
    camera.ortho_scale=118
    obj=bpy.data.objects.new('Map',camera)
    s.collection.objects.link(obj);s.camera=obj
    obj.location=(0,-97.5,131.5)
    obj.rotation_euler=V((0,.6,-.8)).to_track_quat('-Z','Y').to_euler()
    s.render.engine='CYCLES'
    s.cycles.max_bounces=3
    s.cycles.diffuse_bounces=2
    s.cycles.use_denoising=True
    s.cycles.samples=int(sys.argv[-2])
    s.cycles.seed=22
    s.view_settings.view_transform='AgX'
    s.view_settings.look='AgX - Medium High Contrast'
    s.render.resolution_x=int(sys.argv[-3])
    s.render.resolution_y=s.render.resolution_x
    s.render.resolution_percentage=100
    s.render.image_settings.file_format='WEBP'
    s.render.image_settings.quality=92
    s.render.filepath=str(BASE/(sys.argv[-1]+'.webp'))
    bpy.ops.render.render(write_still=True)
