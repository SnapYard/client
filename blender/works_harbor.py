"""Harbor watch and the red and green lights that mark the ship channel."""
from works_foundry import *
from works_canyon import slab

def marks():
    for name,c,glow in [('Port',0x00835C,0x19B94E),('Starboard',RED,0xF32C13)]:
        m=Shop()
        m.tube_at(INK,0,-1.953,0,1.24,5.38,PAINT,10,top=1.121)
        m.tube_at(BLUE,0,.836,0,1.182,.452,n=10)
        m.tube_at(PORCELAIN,0,1.093,0,1.14,.152,PAINT,10)
        m.tube_at(c,0,1.263,0,1.14,.251,PAINT,10)
        for j in range(6):
            m.tube_at(PORCELAIN if j%2 else c,0,1.636+.506*j,0,.49-j*.03,.512,PAINT,10,top=.461-j*.03)
        m.tube_at(NAVY,0,4.445,0,.724,.205,n=10)
        m.tube_at(glow,0,4.819,0,.416,.595,BULB,12)
        for i in range(4):
            a=i*pi/2
            m.tube_at(INK,.423*cos(a),4.824,.423*sin(a),.049,.689,n=6)
        m.tube_at(c,0,5.176,0,.597,.154,PAINT,12)
        # Different profiles keep the markers distinct even against the sky.
        m.tube_at(c,0,5.54,0,.594,.694,PAINT,12,top=.033 if name=='Starboard' else .594)
        m.done('works'+name,8,1.09)
    m=Shop()
    for j,(x,z,h,w,d,col,s) in enumerate([
        (-.72,-.088,1.472,3.671,3.441,0x556879,.23),
        (1.478,.457,.89,2.324,2.223,0x7A878C,-.198),
        (-1.74,1.632,.543,1.942,1.472,0x92A1A4,.227),
        (.273,1.531,.348,2.08,1.758,0x596981,-.165),
        (1.513,-.954,.677,1.945,1.416,0x435769,.178),
        (-1.877,-1.073,.897,2.197,2.811,0x526474,-.175)]):
        slab(m,192+j,x,z,-3.176,h+3.176,w,d,col,.748,s,.178 if j%2 else -.166)
    m.done('worksRiprap',7,1.16)


def watch():
    """The lower walls are corrugated steel. A projecting band of windows looks over both jibs."""
    m=Shop()
    m.put(NAVY,0,.201,0,7.719,.429,5.244,.055)
    m.put(TEAL,0,1.654,0,7.352,2.719,4.92,.058)
    for n in range(2):
        m.parent=yaw(n*pi)
        for j in range(17):
            m.put(PETROL,(j-8)*.43,1.641,2.467,.095,2.53,.093,.01)
        m.put(PORCELAIN,0,1.611,2.555,1.856,2.883,.176,.045)
        m.put(WINE,0,1.526,2.676,1.499,2.648,.153,.029)
        m.head(BRASS,.499,1.552,2.779,.099)
        for s in [-1,1]:
            m.put(PORCELAIN,s*3.583,1.565,2.432,.275,2.843,.328,.027)
            x=s*2.339
            m.head(NAVY,x,1.862,2.501,.581,.194,n=14)
            m.head(BRASS,x,1.862,2.641,.494,.119,n=14)
            m.head(0x5295AC,x,1.862,2.719,.402,.102,GLASS,14)
    m.parent=Matrix.Identity(4)
    m.put(INK,0,3.089,0,8.13,.36,5.798,.049)
    m.put(HONEY,0,3.32,0,8.26,.121,5.915,.028)
    m.put(PORCELAIN,0,4.489,0,7.63,2.33,5.219,.056)
    for side in range(4):
        m.parent=yaw(side*pi/2)
        odd=side%2
        for i in range(4 if odd else 6):
            x=(i-(1.5 if odd else 2.5))*1.188
            z=3.837 if odd else 2.63
            m.put(INK,x,4.559,z,1.119,1.672,.18,.051)
            m.put(0x468297,x,4.57,z+.098,.962,1.479,.129,.034,GLASS)
            m.put(ICE,x,5.013,z+.173,1.014,.076,.069,.005)
    m.parent=Matrix.Identity(4)
    m.put(NAVY,0,5.675,0,8.755,.313,6.55,.05)
    m.put(RED,0,5.918,0,8.639,.286,6.429,.052)
    m.put(SCARLET,0,6.079,0,7.974,.206,5.832,.034)
    for i in (-1,1):
        m.put(BLUE,2.85*i,6.421,-1,.955,.514,1.449,.039)
        for j in range(3):m.put(ICE,2.85*i,6.562,-1+j*.384-.32,1.122,.213,.162,.017)
    for s in [-1,1]:
        m.put(BRASS,s*1.904,6.27,2.637,.18,.626,.205,.016,METAL)
    sign(m,'HARBOR',0,6.988,2.751,5.748,1.398,NAVY)
    m.tube_at(RUBBER,1.631,7.821,-.892,.112,3.422,n=8)
    for j in range(3):m.tube_at(ICE,1.631,8.393+j*.363,-.892,.048,1.475-.286*j,n=6,R=turn(pi/2))
    m.bead(RED,1.631,9.602,-.892,.173,BULB)
    m.done('worksHarbor',11,1.403)
    marks()
