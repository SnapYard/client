"""Skiers and shipyard operators seen through the windows of the moving machines."""
from works_foundry import *
from bystanders import NEAR, Bystander, aim
from figure_body import SHOULDER

PANE, UNIFORM = 'worksPane', 'worksUniform'
# How much larger than the figure they are, and how high their hips are from the middle of what shows of them.
SIZE, SEAT = 1.17, -.31
OVAL = [(sin(i*pi/5),-cos(i*pi/5)) for i in range(10)]


def pane(m,x,y,z,w,h):
    # Only the front surface should tint an occupant.
    corners=[(-1,-1),(1,-1),(1,1),(-1,1)]
    v=[m.bm.verts.new(m.parent @ Vector((x+w*s*.5,y+h*t*.5,z))) for s,t in corners]
    face=m.bm.faces.new(v)
    face.material_index=m.slot(PANE)
    for loop,(_,t) in zip(face.loops,corners):
        loop[m.col]=(*srgb(0xC6FAFF if t==1 else 0x146087),1.)
    m.put(0x99D2E1,x,y+h*.437,z+.006,w,.065,.014,.004,GLASS)


def rider(m,base,kind,hardhat=False):
    """The figure from the hips up, facing +z. Nobody sees the rest."""
    if m.distant:
        # Six triangles for the body, wide at the shoulders, and six for the head, wide at the brow.
        m.tint=srgb(NAVY)
        for low,high,w,d,top,deep in [(-.37,.25,.2,.17,.42,.23),(.25,.79,.2,.17,.32,.28)]:
            b=bmesh.new()
            rows=[[b.verts.new((x*u,y,z*v)) for x,z in ((-1,.7),(0,-1),(1,.7))] for y,u,v in ((low,w,d),(high,top,deep))]
            for i in range(3):
                j=(i+1)%3
                b.faces.new((rows[0][i],rows[1][i],rows[1][j],rows[0][j]))
            m.add(b,UNIFORM,base)
        return
    face,coat,cap = [(0xF0AE76,0x096BAE,RED),(0xCB7445,SCARLET,LEMON),(0xFFBE83,TEAL,0x1D469E),
                     (0x834126,0xF07C16,TURQUOISE),(0xDB935C,0x3A969E,0x853656)][kind%5]

    def paint(color):
        m.tint=srgb(color)
        return UNIFORM

    wear=dict(face=face,skin=face,shirt=coat,collar=PORCELAIN,belt=NAVY,trousers=NAVY,dark=INK,sleeve=coat,cuff=cap,
              snap=ZINC,glove=INK,wrist=cap)
    size=Matrix.Diagonal((SIZE,SIZE,SIZE,1))
    b=Bystander(m,paint,wear,NEAR,base @ at(0,SEAT,0) @ size @ at(0,-.6,0) @ yaw(pi),16,True)
    b.head()
    b.torso()
    b.strip(PORCELAIN,(.765,.985,1.03),0,.13)
    # Eyes and a smile, laid on the face.
    for s in (-1,1):
        b.loft(INK,[(-.006,.026,.036),(.006,.026,.036)],OVAL,b.face(s*.082,1.33) @ roll(-pi/2))
        b.loft(ICE,[(.006,.009,.012),(.009,.009,.012)],OVAL,b.face(s*.082-.008,1.345) @ roll(-pi/2))
    for i in range(-2,3):
        b.loft(INK,[(-.008,.019,.006),(.008,.019,.006)],M=b.face(.028*i,1.222+.0055*i*i) @ turn(.35*i))
    if hardhat:
        b.skull(LEMON,[(1.425,1.09),(1.5,1.1),(1.56,1.0),(1.6,.78),(1.62,.4)])
        b.skull(ORANGE,[(1.415,1.12),(1.425,1.25),(1.448,1.25),(1.455,1.1)],top=False)
        b.loft(HONEY,[(1.475,.05,.02),(1.55,.036,.02)],M=at(0,0,-.222))
    else:
        b.skull(cap,[(1.4,1.1),(1.5,1.12),(1.57,1.02),(1.61,.8),(1.63,.4)])
        b.skull(cap,[(1.39,1.11),(1.4,1.17),(1.46,1.18),(1.47,1.12)],top=False)
        b.skull(ICE,[(1.5,1.13),(1.53,1.1)],top=False)
    # The operator has both hands on the levers, the riders theirs on the rail below the window.
    for s in (-1,1):
        joint=Vector((s*SHOULDER[0],SHOULDER[1],0))
        elbow=joint+Vector((s*.075,-.18,-.03))
        grip=elbow+Vector((-s*.09,.06,-.25))
        fore=aim(elbow,grip-elbow,(0,-1,0),.2)
        b.arm(-s if fore[0][0]>0 else s,aim(joint,elbow-joint,(0,0,-1)),fore,closed=hardhat)
