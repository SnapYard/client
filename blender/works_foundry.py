"""Rivet Works. Porcelain enamel, oiled metal, cast brass and hand laid quarry tiles."""
from math import pi, cos, sin, tau, atan2, sqrt, degrees
import bpy, bmesh, os
from kit import Mesh, srgb, Matrix, Vector
from parts_shared import rot, at

NAVY, BLUE, INK, RUBBER = 0x122B40, 0x264D66, 0x101E28, 0x17232F
TEAL, PETROL, TURQUOISE = 0x128C87, 0x165558, 0x4FBDB3
STEEL, ZINC, ICE, PORCELAIN = 0x657E8C, 0xB0C4C7, 0xD5E8E5, 0xFFF3CE
BRASS, HONEY, COPPER, BRONZE = 0xF7AE38, 0xFFD870, 0xD46529, 0x874122
SCARLET, RED, WINE, ORANGE = 0xF04A27, 0xCE2A1B, 0x831C1C, 0xFF8417
LIME, JADE, LEMON, CREAM = 0xBCDF46, 0x367545, 0xFFBE1A, 0xF1C778
WALNUT, OAK, PINE, TILE = 0x663623, 0xB86931, 0xE0A75A, 0xA8643B
PAINT, METAL, GLASS, BULB, DECAL = 'bakedEnamel', 'brushed', 'smokeGlass', 'bulbs', 'type'

def yaw(a):
    return Matrix.Rotation(a,4,'Y')
def turn(a):
    return Matrix.Rotation(a,4,'Z')
def roll(a):
    return Matrix.Rotation(a,4,'X')

class Shop(Mesh):
    # A lightmapped building shares its raw castings with free-standing objects in the yard.
    capture = None
    # Beyond the legible range of a sign keep its panel, colors and supports.
    # These are separate meshes, drawn instead of the close castings in the yard.
    distant = False
    def __init__(self):
        super().__init__()
        self.parent=Matrix.Identity(4)
        self.inside=True
        self.lights=[]

    def put(self,c,x,y,z,w,h,d,r=.016,material=PAINT,R=None):
        self.tint=srgb(c)
        m=self.parent @ at(x,y,z)
        if R is not None:m=m@R
        if self.distant:
            if sorted((w, h, d))[-2] < .113 and max(w, h, d) < 2.8:
                return
            r = 0
        self.box(-w*.5,w*.5,-h*.5,h*.5,-d*.5,d*.5,material,min(.46*min(w,h,d),r),seg=1,matrix=m)

    def tube_at(self,c,x,y,z,r,h,material=METAL,n=16,R=None,top=None):
        self.tint=srgb(c)
        m=self.parent @ at(x,y,z)
        if R is not None:m=m@R
        if self.distant:
            if r < .172 and h < .55:
                return
            n = min(n, 5 if r < .42 else 8 if r < 1.4 else 14)
        self.cyl(r,-h*.5,h*.5,n,material,0 if self.distant else min(.014,r*.12,h*.19),m,top)

    def head(self,c,x,y,z,r,h=.055,material=METAL,n=10):
        self.tube_at(c,x,y,z,r,h,material,n,roll(pi/2))

    def bead(self,c,x,y,z,r,material=PAINT,n=10,stretch=(1,1,1)):
        self.tint=srgb(c)
        if self.distant:
            if r * max(stretch) < .25:
                return
            n = min(n,6)
        self.ball(r,material,self.parent@at(x,y,z)@Matrix.Diagonal((*stretch,1)),n,max(5,n//2))

    def bar(self,c,a,b,r=.056,material=METAL,n=8):
        self.tint=srgb(c)
        if self.distant:
            if r < .044:
                return
            n = min(n,4)
        self.rod(self.parent@Vector(a),self.parent@Vector(b),r,material,n)

    def halo(self,c,x,y,z,r,t,material=METAL,R=None,n=36):
        self.tint=srgb(c)
        if self.distant:
            if r < .38:
                return
            n = min(n, 12)
        self.torus(r,t,n,4 if self.distant else 6,material,self.parent@at(x,y,z)@(R if R is not None else roll(pi/2)))

    def studline(self,c,a,b,count,r=.094,front=False):
        for i in range(count):
            t=Vector(a).lerp(Vector(b),i/max(1,count-1))
            if front:self.head(c,*t,r,r*.61,METAL,8)
            else:self.tube_at(c,*t,r,r*.7,PAINT,10)

    def scroll(self,c,x,y,z,r,t,d,a=0,b=pi,n=28,mat=METAL):
        for i in range(n):
            theta=a+(b-a)*(i+.5)/n
            self.put(c,x+r*cos(theta),y+r*sin(theta),z,t,(r+t*.5)*(b-a)/n+.012,d,.008,mat,turn(theta))

    def type(self,line,x,y,z,width,height,c=PORCELAIN,thickness=.045,mat=DECAL):
        """Extruded lettering in the built-in typeface. The origin is the center of the cap height."""
        if self.distant:
            return
        curve=bpy.data.curves.new('Foundry','FONT')
        curve.body=line
        curve.align_x='CENTER'
        curve.align_y='CENTER'
        curve.space_character=1.09
        curve.extrude=.022
        curve.offset=.016
        curve.bevel_depth=.005
        curve.bevel_resolution=0
        curve.resolution_u=5
        ob=bpy.data.objects.new('Type',curve)
        bpy.context.scene.collection.objects.link(ob)
        b=bmesh.new()
        eval_obj=ob.evaluated_get(bpy.context.evaluated_depsgraph_get())
        b.from_mesh(eval_obj.to_mesh())
        eval_obj.to_mesh_clear()
        lo=[min(v.co[k] for v in b.verts) for k in range(3)]
        hi=[max(v.co[k] for v in b.verts) for k in range(3)]
        for v in b.verts:
            for k,w in enumerate((width,height,thickness)):
                v.co[k]=((v.co[k]-lo[k])/(hi[k]-lo[k])-.5)*w
        self.tint=srgb(c)
        self.add(b,mat,self.parent@at(x,y,z),False)
        bpy.data.objects.remove(ob,do_unlink=True)
        bpy.data.curves.remove(curve)

    def lamp(self,x,y,z,r=.24,warm=True):
        self.tube_at(INK,x,y+r*.83,z,r*1.2,r*.71,METAL)
        self.tube_at(BRASS,x,y+r*.53,z,r*1.25,r*.34)
        self.tube_at(PORCELAIN if warm else 0x95FCFD,x,y-r*.23,z,r*.85,r*1.3,BULB)
        self.tube_at(COPPER,x,y-r,z,r*.98,r*.22)
        for j in range(4):
            a=j*pi/2
            self.tube_at(INK,x+.86*r*cos(a),y-r*.2,z+.86*r*sin(a),r*.071,1.34*r,n=6)
        self.lights.append((self.parent@Vector((x,y-.5*r,z)),r*11,warm))

    def done(self,key,samples=14,reach=2.25,ground=False):
        if Shop.capture is not None:
            Shop.capture[key] = self
            return
        # Ambient occlusion into the moldings. Keep lights and glass independent of the painted shell.
        if self.distant:
            if not self.bm.faces or key in {'worksBuoy','worksRing','worksSling','worksCable','worksSpeed','worksStripe','worksRib','worksRoad'}:
                self.bm.free()
                return
            key += '@1'
        n=int(os.getenv('WORKS_RAYS',samples))
        ob=self.finish(key,ao=n>0,samples=n,tinted=True,reach=reach,ground=ground)
        if self.lights and n>0:self.bounce(ob)

    def bounce(self,ob):
        """Store pools of warm or cool light at the vertices of the tiled walls and floor."""
        import numpy as np
        m=ob.data
        def arr(data,attr,dim,typ=np.float32):
            a=np.empty(len(data)*dim,dtype=typ)
            data.foreach_get(attr,a)
            return a.reshape(-1,dim)
        vertices=arr(m.vertices,'co',3)
        points=vertices[arr(m.loops,'vertex_index',1,np.int32).flatten()]
        normals=arr(m.corner_normals,'vector',3)
        col=m.color_attributes['Col'].data
        shade=arr(col,'color',4)
        f=np.zeros((len(points),3),dtype=np.float32)
        for v,r,warm in self.lights:
            delta=np.array([v.x,-v.z,v.y],dtype=np.float32)-points
            d=np.maximum(np.linalg.norm(delta,axis=1),.05)
            weight=np.clip(1-d/r,0,1)**2
            w=weight*(.14+np.clip((delta*normals).sum(axis=1)/d,0,1))
            f+=w[:,None]*([1.5,.69,.21] if warm else [.12,.66,1.28])
        shade[:,:3]=np.minimum(1,shade[:,:3]*(1+f*2.15)+f*.044)
        col.foreach_set('color',shade.ravel())

def gear(m,r,count=18,c=BRASS):
    """Open flywheel with a machined rim, six spokes, twelve bolts and square cut teeth."""
    m.halo(c,0,0,0,r*.83,r*.107,n=48)
    m.halo(HONEY,0,0,.084*r,.808*r,.021*r)
    m.halo(BRONZE,0,0,.014*r,.736*r,.027*r)
    for i in range(count):
        a=tau*i/count
        m.put(c,r*.946*cos(a),r*.946*sin(a),0,r*.193,2.76*r/count,.161*r,.027*r,METAL,turn(a))
    for i in range(6):
        a=tau*i/6
        m.put(c,.48*r*cos(a),.48*r*sin(a),0,r*.64,r*.114,r*.118,.022*r,METAL,turn(a))
        m.head(PORCELAIN,r*.61*cos(a),r*.61*sin(a),r*.069,r*.036,r*.025,METAL,6)
    for k,h,q,col in [(.26,.2,0,BRONZE),(.225,.09,.1,c),(.125,.08,.16,INK),(.09,.12,.168,ZINC)]:
        m.head(col,0,0,q*r,r*k,h*r,METAL,16)

def crate(m,x,y,z,width=1.4,h=1.36,d=1.24,c=OAK):
    m.put(c,x,y+h/2,z,width,h,d,.05)
    for j in range(5):
        m.put(PINE if j%2 else c,x+width*(j-2)*.19,y+h*.5,z+d*.507,width*.185,h*.93,.041,.007)
    for i in [-1,1]:
        m.put(NAVY,x+i*width*.365,y+h*.5,z,width*.072,h*1.03,d+.16,.012,METAL)
        m.put(BRASS,x+i*width*.365,y+h*.6,z+d*.5+.081,width*.126,h*.14,.04,.009,METAL)
    m.put(CREAM,x,y+h*.53,z+d*.5+.04,width*.35,h*.29,.021,0)
    for i in range(3):m.put(BRONZE,x,y+h*(.48+.05*i),z+d*.5+.061,width*(.24 if i else .14),.024,.01,0)

def ladder(m,x,y,z,h):
    for k in [-.42,.42]:m.tube_at(HONEY,x+k,y+h*.5,z,.064,h,n=8)
    for j in range(int(h/.39)):m.put(BRASS,x,y+.18+.39*j,z,.91,.07,.066,.01,METAL)

def sign(m,word,x,y,z,w,h,bg=PETROL,ink=PORCELAIN):
    m.put(INK,x,y,z,w+.24,h+.17,.28,.064)
    m.put(BRASS,x,y,z+.12,w+.09,h+.08,.18,.039,METAL)
    m.put(bg,x,y,z+.19,w,h,.13,.038)
    m.type(word,x,y,z+.31,w*.86,h*.59,ink,.105)
    for i in [-1,1]:m.head(HONEY,x+i*w*.472,y,z+.295,min(.075,h*.06),.066,n=6)
