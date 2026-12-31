"""Blitz Bay. Standard 12 m terrace pieces, five wedges per turn. Baked shadows under every overhang."""
from kit import Mesh, Matrix, math, srgb
from parts import at, rot
import gridiron
from bystanders import MIDDLE, Bystander
from supporters import supporters

INK = 0x101F39
STEEL = 0x577192
SILVER = 0xC7DAE6
GLASS = 0x365486
DEEP = 0x243958
DECK = 0x344B69
ROOF = 0xEDF2F5
WHITE = 0xE2F8FF
GOLD = 0xFFD74B


class Face(Mesh):
    def brick(self, color, x, y, z, w, h, d, bevel=0, mat='house', matrix=None):
        self.tint = srgb(color)
        self.box(x-w/2, x+w/2, y-h/2, y+h/2, z-d/2, z+d/2,
                 mat, bevel, seg=1, matrix=matrix)

    def strut(self, a, b, r=.085, color=STEEL, mat='house'):
        self.tint = srgb(color)
        self.rod(a, b, r, mat, 6)

    def finish_bay(self, corner, name):
        if corner:
            # Half a wedge above and below the radial line. Its ends meet the straight blocks exactly.
            for v in self.bm.verts:
                r = v.co.z + 14
                v.co.x *= r * math.sin(math.pi/20) / 6
                v.co.z = r * math.cos(math.pi/20) - 14
        self.finish(name + ('Bend' if corner else 'Bay'), tinted=True, reach=3.4, samples=16)


def terrace(corner):
    m = Face()
    # The underside, the outer concourse and the ledge around the field.
    m.brick(INK, 0, .74, 1.2, 12, 1.58, 2.4)
    m.brick(DECK, 0, 1.63, .1, 12, .34, .42, .06)
    m.brick(WHITE, 0, .12, -.025, 11.98, .12, .07, 0, 'stripe')
    for x in (-5.85, 5.85):
        m.brick(DEEP, x, .86, -.06, .24, 1.38, .18, .04)
    # Treads and lower steps. Alternate panels catch the light differently.
    for level in range(2):
        y0, z0, lift = (1.85, .32, .71) if not level else (14.15, 13.05, .89)
        for row in range(11):
            z, y = z0 + 1.08*row, y0 + lift*row
            m.brick(DECK if row % 2 else DEEP, 0, y-.58, z+.54, 12, 1.16, 1.09)
            # Two molded benches and an aisle with a warm tread light every other row.
            for side in (-1, 1):
                m.brick(0x40587E, 3.24*side, y+.08, z+.53, 5.21, .19, .72)
            m.brick(STEEL, 0, y-.075, z+.55, 1.08, .21, 1.06)
            m.brick(0x7989A0, 0, y-.28, z-.22, 1.08, .24, .59)
            if not row % 2:
                m.brick(0xFFD1A3, 0, y-.07, z-.005, .52, .068, .08, mat='bulbs')
        for side in (-1, 1):
            for row in (0, 5, 10):
                y, z = y0+lift*row, z0+1.08*row
                m.strut((side*.63, y, z+.4), (side*.63, y+.92, z+.4), .045, SILVER)
            m.strut((side*.63, y0+.92, z0+.4), (side*.63, y0+.92+10*lift, z0+11.2), .055, SILVER)
    # Ring of glass suites, illuminated balcony fascias and stairs to the outer plaza.
    m.brick(INK, 0, 10.15, 12.51, 12, 1.65, 2.24)
    m.brick(STEEL, 0, 9.36, 12.37, 12, .25, 2.34)
    m.brick(WHITE, 0, 11.02, 12.23, 12, .19, 2.38, mat='stripe')
    m.brick(INK, 0, 12.51, 13.72, 12, 3.09, 1.63)
    for n in range(7):
        x = (n-3)*1.7
        m.brick(GLASS if n%3 else 0x66829D, x, 12.44, 12.84, 1.59, 2.44, .19)
        m.brick(0xFFCA83 if n%3 else 0xADE5FF, x, 13.29, 12.69, 1.51, .15, .06, mat='bulbs')
    m.brick(SILVER, 0, 13.99, 13.27, 12, .33, 2.45)
    m.brick(INK, 0, 23.86, 24.66, 12, 1.9, 1.25)
    m.brick(WHITE, 0, 24.79, 24.54, 12, .14, 1.35, mat='stripe')
    m.brick(DECK, 0, 10.94, 25.65, 12, 22, 1.05)
    for h in (5, 9, 14, 19, 22):
        m.brick(INK, 0, h, 26.24, 12, 1.25, .4)
        m.brick(0xA2E0FF, 0, h+.38, 26.48, 11.9, .15, .15, mat='stripe')
        for x in (-4, -2, 0, 2, 4):
            m.brick(STEEL, x, h, 26.58, .124, 1.26, .12)
    for s in (-1,1):
        m.brick(SILVER, s*5.73, 12.4, 26.39, .48, 25, 1.5)
        m.strut((s*5.64, 3, 27), (s*3.5, 26, 27), .21, STEEL)
    m.finish_bay(corner, 'stand')


def wing(corner):
    m = Face()
    # Curved cantilever, with a light strip under the leading edge and a tension cable to the mast.
    def height(z):
        return 29.6 - .185*(z-9) + .011*(z-13)**2
    for z in (9, 14, 19, 24):
        m.brick(ROOF, 0, 0, 0, 12, .44, 5.16, .066, matrix=at(0, height(z+2.5), z+2.5) @ rot('X', math.degrees(math.atan((height(z)-height(z+5))/5))))
        m.brick(SILVER, 0, height(z)-.31, z, 12, .24, .33)
    m.brick(INK, 0, 29.16, 9.15, 12, 1.18, .67)
    m.brick(WHITE, 0, 29.03, 8.8, 12, .34, .14, mat='stripe')
    for x in range(-5,6,2):
        m.brick(INK, x, 28.31, 9.82, 1.78, .88, .67)
        m.brick(WHITE, x, 28.29, 9.45, 1.53, .59, .09, .03, 'bulbs')
    for side in (-1,1):
        x = 5.69*side
        m.strut((x, 23.8, 26.3),(x, 35, 26.3),.22, SILVER)
        m.strut((x, 35, 26.3),(x, 29.78, 9.25),.075, STEEL)
        m.strut((x, 35, 26.3),(x, 28.64, 18.6),.085, STEEL)
        m.strut((x, 29.4, 9.25),(x, 25, 26.3),.135, SILVER)
        for i in range(4):
            z = 9.25+i*4.2
            m.strut((x,29.4-i*1.1,z),(x,height(z+4.2)-.36,z+4.2),.091,SILVER)
            m.strut((x,29.4-(i+1)*1.1,z+4.2),(x,height(z+4.2)-.36,z+4.2),.091,STEEL)
    m.finish_bay(corner, 'roof')


def mast():
    m = Face()
    for i in range(4):
        x, z = (1 if i%2 else -1)*1.16, (1 if i//2 else -1)*.96
        m.strut((x,0,z),(x,38,z),.22,SILVER)
        for n in range(8):
            m.strut((x,n*4.5,z),(-x,(n+1)*4.5,z),.098,STEEL)
            m.strut((x,n*4.5,z),(x,(n+1)*4.5,-z),.094,STEEL)
    # Bank is tipped down at the grass. The steel back is visible from the island tour.
    a = at(0,39,0) @ rot('X',-24)
    m.brick(DEEP,0,0,.55,14.7,7.2,1.32,.12,matrix=a)
    for y in (-3.3, 3.3):
        m.brick(SILVER, 0, 0, 0, 14.7, .29, .43, matrix=a @ at(0, y, 1.25))
    for x in (-7, -5, -3, 0, 3, 5, 7):
        m.brick(STEEL, 0, 0, 0, .18, 6.5, .47, matrix=a @ at(x, 0, 1.24))
    for i in range(9):
        for j in range(4):
            b = a @ at((i-4)*1.55,(j-1.5)*1.64,-.35) @ rot('X', -90)
            m.cyl(.748,-.05,.14,10,'house',0,b)
            m.tint=srgb(WHITE)
            m.cyl(.624,.13,.19,12,'bulbs',0,b)
            m.tint=srgb(STEEL)
    m.finish('bayMast', tinted=True, samples=12)


def big_screen():
    m=Face()
    m.brick(INK,0,29,0,36,15.6,1.62,.35)
    for s in (-1,1):
        m.brick(STEEL,s*17.83,29,-.81,.61,15.49,.42,.07)
        m.brick(WHITE,s*17.49,29,-1.0,.23,15.28,.27,mat='stripe')
        m.brick(SILVER,s*9,21,1.75,1.07,38,1.15,.08)
        m.strut((s*12,36,0),(s*4,41,0),.18,SILVER)
        m.strut((s*17.5,36,0),(s*8,41,0),.16,STEEL)
        for n in range(10):
            m.brick(INK, s*16.75, 23+n*1.32,-1.15,1.1,1.2,.41,.14)
            m.brick(GOLD,s*16.75,23+n*1.32,-1.4,.46,.48,.18,.04,'bulbs')
    m.brick(INK,0,38.8,0,19.7,4.15,1.25,.38)
    m.brick(WHITE,0,40.83,0,19.3,.17,1.42,mat='stripe')
    for x in (-17.4,-10.7,10.7,17.4):
        m.brick(SILVER,x,29,.94,.26,15.4,.3)
    for h in (21.5,36.49):
        m.brick(WHITE,0,h,.8,35,.24,.4,mat='stripe')
        m.brick(WHITE,0,h,-.8,34.97,.23,.42,mat='stripe')
    m.finish('bayScreen', tinted=True, samples=24, reach=2)


def arch():
    m = Face()
    # Tripod trusses sweep over the scoreboards and set down on the outer corners.
    def point(i, rail=0):
        a = (i-16)/16
        return (a*46, 48-30*a*a + (2.7 if rail == 1 else 0),
                85-14*a*a + (2 if rail == 1 else 4 if rail == 2 else 0))
    for i in range(32):
        for j in (0,1,2):
            p, q = point(i,j), point(i+1,j)
            m.strut(p, q, .37, SILVER)
            m.strut(p, point(i, (j+1)%3), .14, STEEL)
            if j != 1:
                m.strut(p if i%2 else q,point(i+1-i%2,1),.16,ROOF)
            if j == 1:
                m.strut((p[0],p[1]+.37,p[2]),(q[0],q[1]+.37,q[2]),.24,WHITE,'lane')
        if i%2 == 0:
            x,y,z=point(i,0)
            m.brick(GOLD,x,y,z-.46,.48,.41,.41,.06,'bulbs')
            if abs(x)>19:
                m.strut((x,y,z),(x*.9,27.87,z-10),.103,SILVER)
    for sign in (-1,1):
        m.brick(DEEP,sign*46,9.5,72,5.5,19.4,8,.47)
        m.brick(SILVER,sign*46,19,72,6.4,1.1,8.7,.29)
        for x in (-2,2):
            m.brick(WHITE,sign*46+x,10,76.3,.42,15,.18,mat='stripe')
    m.finish('bayArch',tinted=True,samples=10,reach=2.1)


def walk(corner):
    m=Face()
    m.brick(0x8090A5,0,-.082,31.45,12,.15,12.8)
    for z in (27.4,31.8,36.6):
        m.brick(0x3D506B,0,.002,z,12,.063,.28)
    for x in (-5.9,0):
        m.brick(STEEL,x,.004,31.45,.121,.051,12.8)
    m.brick(INK,0,.12,37.8,12,.3,.38)
    m.brick(WHITE,0,.29,37.8,12,.047,.11,mat='stripe')
    # Luminescent outer edge of the canopy. A solid band of team color reads from the air.
    for z,h,d in ((26.2,28.54,1.4),(27.5,28.68,.9),(28.7,28.79,.7)):
        m.brick(WHITE,0,h,z,12,.16,d,mat='lane')
    # Glass concourse, inset doors and lit support columns below the arch.
    m.brick(GLASS,0,2.06,26.77,11.59,4.2,.26)
    for i in range(6):
        x = (i-2.5)*1.8
        m.brick(0xC9EEFD if i % 3 else 0xFFD194,x,2.5,27,1.56,1.82,.17,mat='bulbs')
        m.brick(STEEL,x-.86,2.35,27.1,.17,4.5,.33)
    m.brick(INK,0,4.46,28.13,12,.66,3.8)
    m.brick(WHITE,0,4.47,30.08,12,.35,.13,mat='lane')
    for x in (-4.6,4.6):
        m.brick(SILVER,x,2.2,29.5,.37,4.5,.49)
    m.brick(WHITE,0,12.4,26.86,4.2,13,.21,mat='lane')
    m.finish_bay(corner,'hall')


def entrance():
    # Grandstand gate. The arch and scoreboard sit behind a stepped curtain wall.
    m = Face()
    m.brick(DEEP, 0, 14.7, 90.3, 36.3, 28.65, 1.86, .28)
    m.brick(GLASS, 0, 14.5, 91.28, 35.8, 27.8, .22)
    for floor in range(5):
        y = 9.7 + floor * 4.05
        m.brick(STEEL, 0, y - 1.61, 91.42, 35.8, .59, .27)
        m.brick(INK, 0, y - 1.26, 91.57, 35.8, .35, .27)
        for x in range(-16, 17, 2):
            pane = (0x5279A3, 0x6C9BC2, 0x36527A)[(x // 4 + floor) % 3]
            m.brick(pane, x, y + .31, 91.5, 1.9, 2.8, .18)
            m.brick(0xB9D1DB, x, y + 1.58, 91.62, 1.78, .086, .12)
    for x in range(-17, 18, 2):
        m.brick(INK, x, 17.68, 91.6, .16, 21.22, .36)
    # Double-depth crown on the roof. Recessed panels for two banners below.
    for y, col, w, thick in ((27.8, STEEL, 37.6, 1), (28.48, WHITE, 38.1, .39), (28.9, INK, 38.3, .41)):
        m.brick(col, 0, y, 90.04, w, thick, 4.92, .08, 'lane' if col == WHITE else 'house')
    m.brick(INK, 0, 28.61, 92.8, 18.2, 15.8, 1.27, .43)
    m.brick(SILVER, 0, 28.62, 93.24, 17.12, 14.89, .66, .19)
    for s in (-1, 1):
        x = s * 13.58
        m.brick(SILVER, x, 18.4, 92.12, 5.13, 15.86, 1.37, .21)
        m.brick(INK, x, 18.4, 92.82, 4.89, 15.62, .4, .13)
        m.strut((s * 8, 35.4, 92.51), (s * 16.4, 26, 91.6), .18, SILVER)
        for X in (s*9.8, s*17.6):
            m.brick(SILVER, X, 14, 92.12, .82, 28, 1.7, .16)
            m.brick(WHITE, X, 14.4, 93.04, .26, 26.8, .25, mat='lane')
        m.brick(INK, s*8.68, 28.7, 93.4, .85, 15.42, .66, .12)
        for i in range(10):
            m.brick(GOLD, s*8.68, 22.2+i*1.438, 93.81, .34, .53, .22, .06, 'bulbs')
        # Raked supports, lamps and a leafy planter frame each side of the front walk.
        for x in (5.4*s, 11.8*s, 16.9*s):
            m.strut((x, .2, 96.1), (x, 5.8, 94.3), .26, SILVER)
            m.strut((x, .2, 96.1), (x, 5.8, 97.8), .19, SILVER)
        m.brick(INK, s*15.45, .6, 98.5, 5, 1.15, 2.28, .11)
        for k in range(5):
            m.brick(0x0E805B if k%2 else 0x43B662,s*(13.6+.9*k),1.38,98.5,1.23,.65+.33*(k%2),1.73,.21)
        m.brick(WHITE,s*15.45,.67,99.65,4.7,.16,.11, mat='lane')
    m.brick(INK, 0, 12.4, 92.7, 19.35, 5.8, .84, .21)
    m.brick(WHITE, 0, 9.48, 92.93, 19.33, .14, .35, mat='stripe')
    # Glass gates with tall gold handles, lighted marquee and eight scanner lanes.
    for k in range(-5, 6):
        x = k * 3.06
        m.brick(INK, x, 2.58, 91.99, 3.04, 5.2, .45)
        for side in (-1, 1):
            m.brick(0x6189A6, x+side*.724, 2.32, 92.24, 1.33, 4.19, .16)
            m.brick(GOLD, x+side*.23, 2, 92.43, .13, 1.28, .2)
        m.brick(0xFFBF3E, x, 4.81,92.3, 2.68, .42, .12,mat='bulbs')
    m.brick(INK, 0, 6.19, 94.22, 37.16, 1.43, 8.63, .22)
    m.brick(SILVER,0,7.06,94.23,37.45,.46,8.86,.1)
    m.brick(WHITE, 0, 6.24, 98.58, 36.99, .65, .28, mat='lane')
    for k in range(-4,5):
        x = k * 2.66
        m.brick(DEEP,x, .79,96.7,.53,1.7,2.61,.09)
        m.brick(WHITE,x, 1.66,96.7,.62,.25,2.69,.06,'lane')
        m.brick(0x46FF8E,x, 1.29,98.08,.32,.32,.19,mat='bulbs')
    m.brick(0x627486,0,.11,99.2,24.73,.19,7.1,.08)
    for i in range(3):
        m.brick(0x8594AC,0,.045-i*.063,103.05+i*.39,25.41+i*.6,.24,.58,.067)
    m.brick(DEEP,0,.23,98.51,9.34,.11,8.51)
    for s in (-1,1):
        m.brick(WHITE,s*4.69,.31,98.48,.18,.1,8.49,mat='lane')
    m.finish('bayEntry',tinted=True,ground=True,samples=14,reach=2.82)


def garden():
    m=Face()
    # Brick pines, planters and the little lamps along the boardwalk.
    m.brick(DEEP,0,.31,0,8,.81,3.7,.24)
    m.brick(0x38874A,0,.79,0,7.7,.47,3.41,.23)
    for n,(x,h) in enumerate(((-2.4,6),(0,8.4),(2.4,6.6))):
        m.brick(0x6F382C,x,1.86,0,.65,2.5,.59)
        for i,c in enumerate((0x066E60,0x198654,0x39A15C,0x54B652)):
            d=(1-i*.17)*3
            y=1.92+i*h*.179
            m.brick(c,0,0,0,d,h*.24,d,.08,matrix=at(x,y,0)@rot('Y',i*21+n*33))
    for sign in (-1,1):
        m.strut((4.6*sign,0,0),(4.6*sign,5.9,0),.115,STEEL)
        m.brick(INK,sign*4.6,5.9,0,.79,.31,.79)
        m.brick(0xFFD795,sign*4.6,5.39,0,.48,.92,.48,.071,'bulbs')
    m.finish('bayGrove',tinted=True,ground=True,samples=10)


def touchline():
    m=Face()
    # Benches, water coolers and the track-side medical boxes.
    for s in (-1,1):
        for x in (1.71,5.35):
            m.brick(INK,x*s,.39,0,.18,.74,1.04)
        m.brick(SILVER,3.53*s,.79,0,5.24,.24,.98,.07)
        m.brick(WHITE,3.53*s,1.1,.46,5.25,.93,.13,.03,'jersey')
        for x in (1.5,2.62,3.74,4.86,5.71):
            m.brick(WHITE,x*s,1.18,.373,.67,.14,.06)
        m.brick(INK,s*6.96,.37,0,1.27,.79,1.23,.09)
        m.tint=srgb(0xFF6520)
        m.cyl(.52,.77,1.9,12,'house',.049,at(6.96*s,0,0))
        m.tint=srgb(WHITE)
        m.cyl(.58,1.85,2.04,12,'house',.063,at(6.96*s,0,0))
        m.brick(WHITE,s*6.96,1.46,-.48,.46,.29,.04)
    m.brick(WHITE,0,.47,0,1.31,1,.84,.072)
    for x,y in ((.16,.55),(.55,.16)):
        m.brick(0xDF3827,0,.49,-.44,x,y,.041)
    m.finish('bayBench',tinted=True,ground=True,samples=12)
    # Off-field crew: the figure with few triangles. Their cap and uniform take the team's color.
    m=Face()

    def paint(zone):
        color,mat=zone
        m.tint=srgb(color)
        return mat

    skin,team=(0xEFB276,'house'),(WHITE,'jersey')
    wear=dict(face=skin,skin=skin,glove=(SILVER,'house'),shirt=team,sleeve=team,collar=(SILVER,'house'),belt=(INK,'house'),
              trousers=(DEEP,'house'),boots=(SILVER,'house'))
    b=Bystander(m,paint,wear,MIDDLE,Matrix.Diagonal((1.2,1.2,1.2,1)),crisp=True)
    b.head(seg=12)
    b.torso()
    for s in (-1,1):
        b.thigh(s,low=.25)
        b.boot(s)
        b.arm(s)
        x,z=s*.082,-.2145
        b.patch((INK,'house'),[(x-.02,1.29,z),(x-.02,1.36,z-.007),(x+.02,1.36,z-.007),(x+.02,1.29,z)])
    b.skull(team,[(1.42,1.09),(1.53,1.05),(1.59,.66)],12)
    b.loft(team,[(1.415,.2,.13,-.21),(1.445,.19,.12,-.205)],base=True)
    m.finish('bayStaff',tinted=True,ground=True,samples=12)
    # Chain crew markers, 1st down target and down box.
    m=Face()
    m.brick(0xFF710F,0,1.54,0,.13,3.15,.13,.03)
    m.brick(INK,0,.156,0,.62,.39,.57,.039)
    m.brick(0xFF710F,0,3.19,0,1.32,1.51,.24,.117)
    m.brick(INK,0,3.19,0,1.17,1.36,.25,.11)
    m.finish('bayStick',tinted=True,ground=True,samples=12)


def build():
    for curved in (False, True):
        terrace(curved)
        wing(curved)
        walk(curved)
    arch()
    garden()
    entrance()
    touchline()
    big_screen()
    mast()
    supporters(False)
    gridiron.build()
