"""Sign of the sand pilots. Bronze-edged timber, ivory, and the teal and lapis of Sunstone."""
from works_foundry import *
from temple_ornament import Carver
from temple import GILT

BUFF = 0xECBD79
STONE = 0xDA9853
SAND = 0xFFDB93
BRICK = 0xB86736
BONE = 0xF8E6BB
TOOTH = 0xFFFADE
CINNAMON = 0x904224
OCHRE = 0xD68439
SEA = 0x009B98
SEA_DARK = 0x006064
LAPIS = 0x173469
LAGOON = 0x15C9BF
RIM = 0xFFC24B
UMBER = 0x382029
LIT = 0xFFE592
FLOOR = 20.16
LANE = 5.25
GILDED = [srgb(c) for c in (BRASS, HONEY, RIM, COPPER, BRONZE)]


class Watch(Shop):
    """All straight masonry and the boxes one can touch come from the same measurements."""
    def __init__(self, far, lit=False):
        super().__init__()
        self.lit = lit
        self.distant = far
        self.blocks = []

    def slot(self, mat):
        if self.lit:
            if mat in ('flag', 'cloth', 'ornament', 'plastic'):
                return super().slot(mat)
            if self.tint in GILDED:
                self.tint = (*self.tint, GILT)
            return super().slot('glow' if mat == BULB else 'ornament')
        return super().slot('glow' if mat == BULB else mat if mat in ('flag', 'cloth') else 'plastic')

    def solid(self, x, y, z, w, h, d):
        p = self.parent @ Vector((x, y, z))
        size = [abs(v) / 2 for v in self.parent.to_3x3() @ Vector((w, h, d))]
        self.blocks.append([round(v, 4) for v in [*p, *size]])

    def ashlar(self, c, x, y, z, w, h, d, bevel=.04):
        self.solid(x, y, z, w, h, d)
        self.put(c, x, y, z, w, h, d, bevel)

    def face(self, color, x, y, z, outline, depth=.048, mat=PAINT):
        self.tint = srgb(color)
        self.prism(outline, -depth/2, depth/2, mat, 0 if self.distant else min(.008, depth*.2),
                   seg=1, matrix=self.parent @ at(x, y, z) @ yaw(pi/2))

    def tile(self, x, y, z, r, c=SEA):
        self.put(BRASS, x, y, z, r, r, .09, .014, R=turn(pi/4))
        self.put(c, x, y, z+.046, r*.71, r*.71, .073, .014, R=turn(pi/4))

    def star(self, x, y, z, r, rays=8):
        base = self.parent
        self.parent = base @ at(x, y, z)
        self.head(UMBER, 0, 0, 0, r, .13, n=24)
        self.head(SEA_DARK, 0, 0, .08, r*.91, .12, n=24)
        self.halo(BRASS, 0, 0, .135, r*.9, r*.06, n=24)
        if not self.distant:
            for i in range(rays):
                self.parent = base @ at(x, y, z) @ turn(i*tau/rays)
                self.face(RIM if i%2 else PORCELAIN, 0, 0, .167,
                          [(-.13*r,.37*r), (0,.83*r), (.13*r,.37*r), (0,.15*r)])
        self.parent = base @ at(x, y, z)
        self.head(RIM, 0, 0, .191, .345*r, .094, n=12)
        self.head(LIT, 0, 0, .248, .205*r, .06, BULB, 12)
        self.parent = base

    def point(self, x, y, z, size=1, angle=0, ground=False):
        """Two swept chevrons, pointing up when seen on a wall and down the path underfoot."""
        base = self.parent
        self.parent = base @ at(x, y, z) @ (roll(pi/2) if ground else Matrix.Identity(4)) @ turn(angle)
        for i, c in enumerate((HONEY, TOOTH)):
            for s in [-1,1]:
                self.put(c, s*.26*size, (.18 - i*.33)*size, 0, .65*size, .178*size, .018, .005, R=turn(-s*.55))
        self.parent = base


def pennant(m):
    """A real cloth streamer. The inlaid border shares the sail's vertices all the way down the fly."""
    m.tube_at(UMBER, 0, 3.6, 0, .122, 7.2, n=12)
    for y, r, h, color in [(.25,.43,.55,SEA_DARK),(.56,.42,.13,BRASS),(.98,.28,.76,NAVY),
                             (1.4,.29,.15,BRASS),(4,.2,.11,BRASS),(7,.21,.16,BRASS),(7.24,.1,.46,HONEY)]:
        m.tube_at(color, 0, y, 0, r, h)
    m.solid(0, .7, 0, .52, 1.4, .52)
    m.bead(BRASS,0,7.52,0,.245,stretch=(1,1.6,1))

    # The cut in the trailing edge stays visible against both the sand and the sky.
    def sail(a, b):
        u = a * (1 - .205 * max(0,1-abs(b*2-1))**1.3)
        return (.08 + u*5.68, 4.04 + b*2.87 + .24*sin(7*u) - .45*u, .36*sin(u*9-.55*b)*min(1,u*4))
    loom = Carver(m, int(m.distant))
    for a, b, c in [(0,.058,'hem'),(.058,.123,'pennant2'),(.123,.89,'pennant'),(.89,.942,'pennant2'),(.942,1,'hem')]:
        loom.cloth(sail, 24, 2 if c != 'pennant' else 8, c, span=(0,1,a,b))
    # An ochre sun diamond over the green cloth.
    for scale,col,depth in [(1,'hem',.036),(.64,'pennant2',.071)]:
        def sun(a,b):
            return sail(.373+(a-.5)*.33*scale, .5+(b-.5)*.61*scale*(1-abs(a*2-1)*.95))
        loom.cloth(sun,10,6,col,lift=depth)


def wing_badge(m,x,y,z,r=1):
    """A glider passing over a surfacing hoopworm, in enamel relief."""
    base = m.parent
    m.parent = base @ at(x,y,z) @ Matrix.Scale(r,4)
    m.head(UMBER,0,0,0,1.19,.15,n=32)
    m.head(SEA_DARK,0,0,.08,1.095,.12,n=32)
    m.halo(BRASS,0,0,.15,1.12,.054,n=36)
    m.face(PORCELAIN,0,0,.19,[(-.91,.29),(0,.89),(.91,.29),(.14,.42),(0,.22),(-.14,.42)])
    m.face(HONEY,0,0,.223,[(-.48,.47),(0,.89),(.48,.47),(0,.62)])
    if not m.distant:
        for s in [-1,1]: m.bar(TOOTH,(s*.59,.374,.19),(s*.058,.036,.19),.025,n=5)
        m.head(HONEY,0,.01,.19,.095,.045,n=10)
        for i in range(7):
            a=i*.305-.8
            m.put(SEA if i%2 else TURQUOISE, .743*sin(a), .63*cos(a)-.99,.18,.198,.275,.096,.024,R=turn(-a))
        m.head(RIM,.596,-.575,.207,.284,.105,n=16)
        m.head(UMBER,.596,-.575,.268,.186,.061,n=14)
        m.head(ORANGE,.596,-.575,.306,.068,.036,n=10)
    m.parent = base


def sign(m):
    for s in [-1,1]:
        m.ashlar(WALNUT, s*1.69,1.47,0,.27,3.77,.26)
        for y in (.2,1.67,3.27):
            m.put(BRASS,s*1.69,y,0,.29,.138,.3)
        m.put(SEA_DARK,s*1.69,.33,0,.47,.68,.45)
    m.ashlar(UMBER,0,2.46,0,4.1,1.55,.21,.077)
    for a in (0,pi):
        m.parent=yaw(a)
        m.put(BRASS,0,2.46,.134,4.015,1.44,.096,.048)
        m.put(SEA_DARK,0,2.46,.196,3.914,1.334,.085,.046)
        wing_badge(m,-1.252,2.46,.255,.57)
        m.type('HOOPWORM',.464,2.72,.268,2.03,.343,TOOTH,.05)
        m.type('LOOKOUT',.464,2.221,.268,2.03,.442,HONEY,.05)
        if not m.distant:
            m.put(NAVY,1.716,2.46,.256,.393,1.128,.067)
            m.point(1.719,2.464,.315,.545,pi/2 if a==0 else -pi/2)
    m.parent=Matrix.Identity(4)


def mallet(m):
    """The pivot is the pin at the drum. The padded end just kisses the skin at the bottom of the stroke."""
    m.bar(WALNUT,(-.366,0,0),(1.525,0,0),.081,n=12)
    m.head(SEA_DARK,0,0,0,.242,.48,n=16)
    for side in (-1,1):
        m.head(BRASS,0,0,side*.288,.168,.124,n=10)
    for x in (-.33,.23,.322,1.075,1.583):
        m.tube_at(BRASS,x,0,0,.109,.059,n=10,R=turn(pi/2))
    m.bead(0xD55523,1.333,0,0,.27,n=16,stretch=(.896,1,1))
    for x in (1.243,1.34,1.431):
        m.tube_at(HONEY if x!=1.34 else SEA,x,0,0,.27 if x==1.34 else .257,.059,n=22,R=turn(pi/2))


def carriage(m):
    """A loading pallet pulled by the two drums over the edge of the gallery."""
    m.put(UMBER,0,-.204,0,3.27,.146,2.651,.032)
    for k in range(7):
        m.put((TILE,PINE,OAK)[k%3],0,-.073,(k-3)*.38,3.137,.15,.369,.025)
    for side in (-1,1):
        x=side*1.565
        m.put(SEA_DARK,x,-.08,0,.165,.36,2.696)
        m.put(HONEY,x,.748,0,.098,.11,2.48)
        m.put(WALNUT,x,.87,0,.122,.146,2.55)
        for z in (-1.19,0,1.19):
            m.put(WALNUT,x,.455,z,.145,.946,.151)
            m.put(BRASS,x,.942,z,.184,.12,.21)
        m.put(SEA,x,.443,0,.189,.636,.433)
        m.tube_at(BRASS,x,.612,0,.163,.313,n=12,R=turn(pi/2))
        m.put(WALNUT,x,.612,0,.517,.144,.143)
        m.put(HONEY,x,.019,1.303,.739,.05,.076)
        m.put(HONEY,x,.019,-1.303,.739,.05,.076)
        for n in range(6):
            m.put(RIM,side*(.124+n*.248),-.167,1.336,.119,.248,.057,R=turn(.563))
    # The lattice travels with the pallet into its pit. It keeps people out from under
    # the hoist and leaves the call sign on the wall visible through the diamonds.
    for s in (-1,1):
        for end in (-1,1):
            m.put(UMBER,s*1.487,-10.38,end*1.21,.18,20.36,.169)
        for j in range(6):
            y=-.28-3.382*j
            m.put(SEA_DARK,s*1.492,y-.09,0,.175,.227,2.57)
            m.put(BRASS,s*1.489,y-.252,0,.194,.076,2.546)
            for side in (-1,1):
                m.bar(OAK,(s*1.48,y-.197,side*1.159),(s*1.48,y-3.302,-side*1.159),.115)
            m.tube_at(HONEY,s*1.517,y-1.748,0,.168,.168,n=8,R=turn(pi/2))
            m.put(SEA_DARK,0,y-.09,s*1.21,3.06,.215,.177)
            m.put(BRASS,0,y-.222,s*1.21,3.06,.074,.187)
            for side in (-1,1):
                m.bar(WALNUT,(side*1.444,y-3.364,s*1.202),(0,y-1.031,s*1.202),.113)
                m.bar(HONEY,(side*.837,y-2.263,s*1.233),(0,y-.969,s*1.233),.061)
    m.tube_at(BRASS,0,.021,0,1.056,.052,n=20)
    m.tube_at(SEA_DARK,0,.051,0,.966,.06,n=20)
    m.point(0,.097,0,1.26,pi,ground=True)


def spool(m):
    for side in [-1,1]:
        for i in range(6):
            a=i*pi/3
            m.put(HONEY,side*.178,.281*cos(a),.281*sin(a),.05,.321,.083,R=roll(a))
        m.tube_at(UMBER,side*.193,0,0,.142,.112,n=12,R=turn(pi/2))
        m.tube_at(RIM,side*.251,0,0,.098,.076,n=8,R=turn(pi/2))


def fossil(m):
    """The arch is the exposed mouth, followed by three hoops dwindling down the throat."""
    root = m.parent
    for side in (-1,1):
        m.ashlar(BRICK,side*3.92,.515,0,1.62,1.85,1.85,.136)
        m.put(BUFF,side*3.92,1.5,0,1.8,.26,2.03,.061)
        m.solid(side*3.944,3.04,0,.89,3.54,1.16)
    for k,(r,y,z,t) in enumerate([(4.08,2.02,0,.585),(3.87,1.71,-1.255,.415),(3.59,1.5,-2.48,.28)]):
        # Chunky, angled vertebrae with a darker joint and a ridge along the crown.
        m.halo(0xA96A3A,0,y,z,r,t*.7,n=44)
        for i in range(-9,10):
            ang = pi*i/16
            m.parent = root @ at(0,y,z) @ turn(ang) @ at(0,r,0)
            m.put((TOOTH, BONE, 0xF4D495)[(i+2*k)%3],0,0,0,r*.191,1.75*t,2*t,.105)
            if k==0:
                m.put(TOOTH,0,.58*t,0,r*.158,.79*t,1.63*t,.095)
                if not m.distant:
                    m.tube_at(TOOTH,0,-.91,.302,.035,1.035 if i%2 else .833,n=8,top=.241)
                    m.tube_at(HONEY,0,-.506,.302,.258,.147,n=8)
        m.parent=root
    m.solid(0,6.02,0,3.6,1,1.55)
    # A sign hung on two chains below the upper teeth.
    for x in [-2.38,2.38]:
        m.bar(WALNUT,(x,5.28,.34),(x,4.17,.34),.061)
        m.head(BRASS,x,4.49,.51,.105,.1)
    m.ashlar(WALNUT,0,4.12,.409,5.85,1.12,.258,.084)
    for y in [3.631,4.62]: m.put(RIM,0,y,.562,5.733,.068,.088)
    m.put(SEA_DARK,0,4.12,.567,5.75,.855,.112)
    m.type('HOOPWORM LOOKOUT',0,4.112,.666,5.203,.466,TOOTH,.09)
    for s in [-1,1]:
        m.lamp(3.887*s,2.721,.76,.34)
        m.put(BRASS,s*3.94,1.71,0,1.25,.21,1.393)
