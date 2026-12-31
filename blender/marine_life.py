"""A spinner dolphin and a humpback. The whale bends continuously from shoulder to flukes."""
from kit import *
from parts import at, rot
from harbor import paint
from wardrobe_shapes import sweep

PEARL, NIGHT, BLACK = 0xeafff8,0x193351,0x07172c
DORSAL, SILVER, SKY = 0x1966a2,0x409fd0,0x78cbd9


def oval(m, c, x, y, z, w, h, l, seg=16):
    paint(m,c)
    m.ball(1,matrix=at(x,y,z) @ Matrix.Diagonal((w,h,l,1)),seg=seg,rings=seg//2+1)


def skin(m, rows, colors):
    """Each cross-section runs cheek to cheek around the long axis. Countershading follows the flank."""
    seg=28
    for (start,stop),c in zip([(0,6),(6,9),(9,19),(19,22),(22,28)],colors):
        b=bmesh.new()
        profiles=[]
        for z,y,w,h in rows:
            profiles.append([b.verts.new((math.sin(math.tau*i/seg)*w, y+math.cos(math.tau*i/seg)*h, z)) for i in range(start,stop+1)])
        for r,s in zip(profiles,profiles[1:]):
            for a in range(stop-start):b.faces.new((r[a],s[a],s[a+1],r[a+1]))
        paint(m,c)
        m.add(b,smooth=True)


def eye(m,x,y,z,r):
    for i in [-1,1]:
        oval(m,PEARL,i*x,y,z,r*.57,r*1.13,r*1.07)
        oval(m,BLACK,i*(x+r*.28),y+.01*r,z-r*.18,r*.52,r*.93,r*.84)
        oval(m,0xffffff,i*(x+r*.747),y+r*.42,z-r*.43,r*.138,r*.21,r*.21,10)


def dolphin(m):
    skin(m,[(-1.09,.045,.004,.004),(-1.039,.076,.166,.15),(-.943,.096,.212,.226),
            (-.823,.091,.249,.297),(-.623,.058,.309,.342),(-.305,.016,.361,.381),
            (.025,0,.351,.361),(.317,0,.306,.324),(.482,.015,.235,.273),(.604,.025,.166,.22),(.69,.023,.071,.1)],
         [DORSAL,SILVER,PEARL,SILVER,DORSAL])
    # Smile and bottlenose.
    oval(m,SILVER,0,-.024,-1.064,.147,.087,.37,24)
    oval(m,PEARL,0,-.104,-1.048,.141,.062,.355,24)
    oval(m,NIGHT,0,-.08,-1.074,.152,.016,.32,18)
    eye(m,.261,.046,-.696,.085)
    paint(m,DORSAL)
    sweep(m,[(0,.256,.026),(0,.41,.113),(0,.61,.229),(0,.707,.386)], [.242,.148,.078,.013],12,n=4,wide=(0,0,1),flat=.279)
    for i in [-1,1]:
        paint(m,NIGHT)
        sweep(m,[(i*.127,-.077,-1.055),(i*.216,-.101,-.905),(i*.262,-.105,-.751)], [.014,.015,.008],8,n=3)
    oval(m,NIGHT,0,.398,-.617,.064,.014,.041)
    paint(m,SILVER)
    for z in [-.396,-.157]:m.cyl(.075,.358,.423,12,bevel=.009,matrix=at(0,0,z))


def dolphin_fin(m):
    paint(m,DORSAL)
    sweep(m,[(0,0,0),(.17,-.061,.065),(.347,-.145,.226),(.517,-.197,.46)], [.127,.15,.103,.011],12,n=4,flat=.239,wide=(0,0,1))


def dolphin_tail(m):
    paint(m,DORSAL)
    sweep(m,[(0,0,-.162),(0,.0,.04),(0,.013,.307),(0,.039,.69),(0,.003,.858)], [.191,.221,.146,.074,.061],18,n=4,flat=1.19,wide=(1,0,0))
    for side in [-1,1]:
        sweep(m,[(0,0,.779),(.235*side,.022,.833),(.414*side,.057,.918),(.503*side,.093,1.071)],
              [.092,.127,.084,.009],12,n=4,flat=.27,wide=(0,0,1))


def fair(rows, steps=3):
    """Round the outlines between measured sections, retaining the control rings."""
    for i, b in enumerate(rows[:-1]):
        a, c, d = rows[max(0, i-1)], rows[i+1], rows[min(len(rows)-1, i+2)]
        for n in range(steps):
            t = n / steps
            yield tuple(q + .5*t*(r-p + t*(2*p-5*q+4*r-s + t*(3*(q-r)+s-p)))
                        for p,q,r,s in zip(a,b,c,d))
    yield rows[-1]


def tint(a, b, f):
    k = max(0, min(f, 1))
    return tuple(x + (y-x)*k for x,y in zip(srgb(a), srgb(b)))


def loft(m, profiles, reverse=False):
    """Paint without breaking normals across the edge of a marking."""
    mat = m.slot('plastic')
    last = None
    for profile in profiles:
        row = []
        for xyz, rgb in profile:
            row.append((m.bm.verts.new(xyz), (*rgb, 1)))
        if last:
            for j in range(len(row)):
                ring = [last[j-1], row[j-1], row[j], last[j]]
                if reverse: ring.reverse()
                face = m.bm.faces.new([v for v,_ in ring])
                face.material_index = mat
                face.smooth = True
                for loop, (_, color) in zip(face.loops, ring):
                    loop[m.col] = color
        last = row


def hide(row):
    z, y, w, h = row
    # Throat pleats, silver flanks and a deep indigo back. The entire spine,
    # through the narrow stock, is one surface for the bones in humpback.ts.
    grooves = max(0, min(1, (z+6.45)*1.6, (1.9-z)*.65))
    for k in range(64):
        a = math.tau*k/64
        u, v = math.sin(a), math.cos(a)
        fold = max(0, min(1, (-v-.49)*5))*grooves*(k % 2)
        x = w*u*(1-.022*fold)
        level = y + v*h + .047*fold
        edge = v + .058*math.sin(z*1.67) + .024*math.sin(z*4+u) - .022*z
        if edge > -.4:
            rgb = tint(0x447393, NIGHT, (edge+.4)*.86)
        else:
            rgb = tint(0xcde4e5 if not fold else 0x88b0bb, 0x406985, (edge+.61)*5.0)
        # The black stock continues into the dark trailing rim of the flukes.
        if z > 4.55:
            steel = tint(0x152f4b, 0x3c6886, (1-v)*.42)
            t = min(1, (z-4.55)*.59)
            rgb = tuple(a+(b-a)*t for a,b in zip(rgb,steel))
        yield (x,level,z),rgb


def blade(row, sign, fluke):
    """Foils have a rounded leading edge and a narrow, scalloped trailing edge."""
    span,y,front,back,thick = row
    for k in range(32):
        a = math.tau*k/32
        top, q = math.sin(a), (1-math.cos(a))*.5
        n = math.sin(18*span + sign*.51)
        z = front + (back-front)*q
        if fluke:
            z += q**6 * .04*n
            # Distinct black and ivory patterns underneath the two halves.
            if top < 0:
                # Pale islands in an indigo border. The two sides have their own
                # thumbprints, even when seen from the opposite side of the boat.
                root = .66*(1-q)**2+.15+.095*math.sin(q*13+sign)
                rim = min(q-.092, .83-q, (span-root)*.63, (3.42-span)*.34)
                rim -= .036*math.cos(5.7*span+sign*1.8+q*3) + .043*n
                spots = (.9*math.sin(span*8.25+q*7)*math.sin(span*4-q*10+sign)
                         + .37*math.sin(q*22+span*17))
                white = min(rim*13+.38, 1.8-1.4*spots)
                rgb = tint(0x142b41, 0xd7ebe6 if span<2.3 else 0xc4dce1, white)
            else:
                rgb = tint(0x284e6c, 0x132c46, q*.8+.14*math.cos(span*3))
            level = y + top*thick - .125*(1-q)*min(1,span)
        else:
            z -= (1-q)**5 * .072*(1+math.cos(span*13))
            rgb = tint(0xe1f2ee, 0x244e71, (q-.23+.075*n)*6 if top>0 else 6*(q-.88))
            level = y + top*thick + .11*(.5-q)
        yield (sign*span, level, z),rgb


def humpback(m):
    rows = [(-6.56,-.39,.03,.04),(-6.39,-.335,.767,.423),(-5.91,-.271,1.208,.805),
            (-5.33,-.149,1.421,1.119),(-4.63,.002,1.673,1.407),(-3.49,.03,1.945,1.665),
            (-1.92,.02,2.044,1.896),(-.35,0,2.085,1.938),(1.27,.093,1.834,1.837),
            (2.65,.151,1.445,1.418),(3.59,.17,1.012,1.194),(4.63,.145,.736,.963),
            (5.9,-.06,.47,.682),(6.95,-.25,.36,.49),(7.58,-.35,.462,.309),
            (8.03,-.34,.2,.143),(8.2,-.34,.032,.031)]
    loft(m, (hide(row) for row in fair(rows)))
    # Paired flukes with swept tips and a notch, centered on the last bone.
    outline = [(0,-.34,7.23,8.01,.23),(.37,-.32,7.14,8.64,.241),
               (1.06,-.245,7.05,8.9,.281),(1.84,-.083,7.28,8.98,.251),
               (2.59,.118,7.85,9.09,.2),(3.15,.352,8.49,9.25,.116),
               (3.49,.612,9.13,9.41,.046),(3.61,.735,9.489,9.512,.009)]
    for sign in (1,-1):
        loft(m, (blade(r, sign, True) for r in fair(outline, 6)), sign>0)
        # Jaw, sensory bumps and marks at the corners of the smile.
        paint(m,BLACK)
        sweep(m,[(0,-.4,-6.57),(.8*sign,-.416,-6.4),(1.217*sign,-.462,-5.89),
                 (1.503*sign,-.475,-5.1),(1.76*sign,-.48,-4.2),(1.969*sign,-.335,-3.19)],
              [.041,.066,.069,.069,.074,.019],10,n=4)
        for i,(z,y,w,h) in enumerate(rows[1:6]):
            oval(m,0x456884,.61*w*sign,y+.79*h,z,.081,.101,.119,10)
        oval(m,BLACK,sign*.217,1.817,-2.834,.119,.056,.246)
        for j in range(11):
            z = -1.85+.36*j
            oval(m,0x7494a9,sign*(1.974+.06*math.cos(z*1.34)-.034*z*z),
                 -.33+.102*math.sin(j*2.34),z,.035,.046,.067,8)
    for z,y,w,h in rows[1:5]:
        oval(m,0x38597a,0,y+h,z,.096,.077,.129,10)
    eye(m,1.96,.014,-3.122,.236)
    paint(m,NIGHT)
    sweep(m,[(0,1.523,.97),(0,1.841,1.44),(0,2.127,1.99),(0,2.319,2.28),(0,2.431,2.61)],
          [.83,.624,.344,.163,.025],16,n=4,flat=.465,wide=(0,0,1))
    paint(m,0x244664)
    for i in (-1,1):
        for j in range(5):
            m.stud(i*.184,1.925,-1.622+j*.382,14)


def humpback_fin(m):
    outline = [(-.33,.08,-.29,.55,.127),(0,0,-.435,.845,.276),(.67,-.245,-.306,1.268,.322),
               (1.37,-.67,-.026,1.942,.273),(2.22,-1.051,.689,2.518,.208),
               (3.06,-1.39,1.822,3.265,.167),(3.62,-1.511,3.023,3.78,.085),
               (3.776,-1.478,3.798,3.862,.014)]
    loft(m, (blade(row, 1, False) for row in fair(outline, 5)), True)


def build():
    for name,f in [('dolphin',dolphin),('dolphin-tail',dolphin_tail),('dolphin-fin',dolphin_fin),('whale',humpback),('whale-fin',humpback_fin)]:
        m=Mesh()
        f(m)
        m.finish(name,tinted=True,samples=28,reach=.49,ground=False)
