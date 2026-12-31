"""Cinder Captain's crown, for the pedestal and the wardrobe."""
from kit import *
from parts import at, rot
from mold import jewel


def crown(m, display=False):
    # Build in the hat's own frame, so the exact same pieces can hover above the plinth.
    T = Matrix.Scale(2.85, 4) if display else at(0, 1.465, 0)
    def coat(zone, color):
        if display:
            m.tint = srgb(color)
        else:
            m.zone = zone
        return 'glow' if display and zone in ('trim', 'glow') else 'plastic'

    coat('main',0x202037)
    # Up the outside and down the inside.
    m.lathe([(.191,.008),(.211,0),(.218,.073),(.189,.139),(.119,.166),(0,.166),
             (0,.146),(.094,.146),(.163,.13),(.193,.085),(.191,.008)],40,matrix=T)
    coat('gold',0xffbf35)
    for y in (.017,.09):
        m.torus(.212,.012,40,7,matrix=T @ at(0,y,0))
    for j in range(10):
        # Uncut basalt teeth with smaller inset glowing facets.
        h = (.215 if j==0 else .185) if j%2==0 else .105
        q = T @ rot('Y',j*36) @ at(0,.072,-.174) @ rot('X',-23)
        coat('main',0x302444)
        m.cyl(.072,0,h*.57,5,r1=.055,bevel=.004,matrix=q)
        m.cyl(.055,h*.57,h,5,r1=.004,bevel=.002,matrix=q)
        stone=coat('trim',0xff5515)
        m.cyl(.043,0,h*.72,5,stone,r1=.003,bevel=.001,matrix=q @ at(0,.015,-.046))
        if j%2:
            coat('gold',0xffbf35)
            m.ball(.014,matrix=T @ rot('Y',36*j) @ at(0,.054,-.215),seg=8,rings=4)
    for a in (0,72,-72,144,-144):
        q=T @ rot('Y',a) @ at(0,.062,-.225) @ rot('X',-90) @ rot('Y',45)
        coat('gold',0xffcf4a)
        r=.069 if a==0 else .041
        m.cyl(r,-.027,.007,4,bevel=.003,matrix=q)
        stone=coat('glow',0x73fdfe)
        jewel(m,r*.75,stone,matrix=q @ at(0,.016,0),seg=8)
