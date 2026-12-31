"""The lookout on Amber Reach. The path around its masonry core turns twice before the drummer's gallery."""
import json, math
from lookout_art import *
from temple import prune, settle, finish
from lightmap import by_rooms, unwrap
from lookout_light import ROOMS

def core(m):
    # A stepped drum of ochre stone, four sunward screens and a band of turquoise tiles under each ledge.
    m.solid(0,9.66,0,6.8,20.6,6.8)
    m.put(CINNAMON,0,9.8,0,6.648,20.5,6.648)
    for band in range(4):
        y=5.04*band
        for h,w,c in [(0,7.0,BRICK),(.24,6.92,SAND),(4.11,6.82,SEA_DARK),(4.51,6.938,RIM),(4.725,7,BUFF)]:
            m.put(c,0,y+h,0,w,.42 if h!=4.51 else .152,w,.042)
        for i in range(6):
            m.put([STONE,BUFF,STONE,BUFF,STONE,BUFF][i],0,y+.736+.573*i,0,6.695,.565,6.694,.033)
        for k in range(4):
            m.parent=yaw(k*pi/2) @ at(0,y,3.31)
            for s in [-1,1]:
                m.put(BRICK,s*2.9,2.1,0,.582,4.33,.34,.049)
                for j in range(3):
                    m.put((SAND,BUFF,STONE)[j],s*2.895,1.03+1.03*j,.165,.714,1,.203,.045)
            m.put(CINNAMON,0,2.298,.013,3.455,3.262,.207,.078)
            m.put(LAPIS,0,2.27,.152,3.276,3.007,.126,.064)
            if band%2: wing_badge(m,0,2.245,.261,1.063)
            else: m.star(0,2.272,.245,1.33)
            if not m.distant:
                for x in range(-4,5): m.tile(x*.653,4.16,.109,.29,SEA if x%2 else HONEY)
        m.parent=Matrix.Identity(4)


def handrail(m,x1,z1,x2,z2,low,high,solid=True):
    """Solid rails stay low so a player can see the next turn."""
    length=math.hypot(x2-x1,z2-z1)
    if solid:
        m.solid((x2+x1)/2,low+.545,(z2+z1)/2,abs(x2-x1)+.1,1.09,abs(z2-z1)+.1)
    for i in range(1+max(1,round(length/1.83))):
        u=i/max(1,round(length/1.83))
        x,y,z=x1+(x2-x1)*u,low+(high-low)*u,z1+(z2-z1)*u
        m.put(WALNUT,x,y+.47,z,.183,1.322,.183)
        m.put(BRASS,x,y+1.071,z,.226,.105,.226)
        if not m.distant:
            m.put(SEA_DARK,x,y+.248,z,.204,.251,.204)
    for h,r,c in [(.58,.061,BRASS),(1.013,.098,UMBER)]:
        m.bar(c,(x1,low+h,z1),(x2,high+h,z2),r,n=8)


def stairs(m):
    # From the tusks to the first turn, then nine pairs of plates on each flight.
    m.ashlar(BRICK,LANE,-.383,-7.567,3.51,.767,8.145)
    for j in range(9):
        m.put(BUFF if j%2 else STONE,LANE,-.063,-11.207+j*.902,3.46,.146,.873,.026)
    m.put(SEA_DARK,LANE,.016,-8.07,1.67,.031,6.905)
    for j in range(3): m.point(LANE,.046,-10.6+2.35*j,1.06,ground=True)
    for k in range(8):
        m.parent=yaw(-(k%4)*pi/2)
        y=k*2.52
        if k:
            m.ashlar(WALNUT,LANE,y-.259,-LANE,3.5,.453,3.5)
            for j in range(5): m.put(OAK if j%2 else TILE,LANE,y-.073,-6.65+j*.7,3.482,.146,.686)
            m.put(SEA_DARK,LANE,y+.008,-LANE,1.613,.021,1.67)
            m.point(LANE,y+.035,-LANE,1.148,ground=True)
        handrail(m,6.927,-6.945,6.927,-3.5,y,y)
        if k:
            handrail(m,3.52,-6.925,6.936,-6.925,y,y)
        for side in (-1,1):
            x=LANE+side*1.431
            m.bar(WALNUT,(x,y-.295,-3.62),(x,y+2.141,3.689),.21)
        tread=7/9
        for i in range(9):
            up=y+.28*(i+1)
            z=-3.5+tread*(i+.5)
            m.ashlar((OAK,0xCD8546,0xC98243)[i%3],LANE,up-.188,z,3.494,.376,tread-.006,.025)
            m.put(SEA if i%2 else 0x008784,LANE,up-.123,z,1.533,.254,tread+.005,.011)
            if not m.distant:
                m.put(RIM,LANE,up-.022,z-.36,1.568,.056,.053,.008)
                for s in [-1,1]:
                    m.put(SEA_DARK,LANE+s*.861,up-.118,z,.11,.251,tread+.003)
                    m.put(HONEY,LANE+s*.791,up-.018,z,.045,.05,tread-.044)
            m.solid(6.931,up+.487,z,.184,1.21,tread)
        handrail(m,6.933,-3.51,6.933,3.51,y+.17,y+2.439,False)
        if k<4:
            for x in [3.68,6.81]:
                for z in [-6.82,-3.676]:
                    m.put(WALNUT,x,9.8,z,.33,20.73,.33,.029)
            for h in (0,10.08):
                # This bay is crossed on the outside. Keep a turning camera inside the X.
                m.solid(6.928,h+2.466,-5.284,.32,4.793,3.168)
                m.bar(TILE,(6.928,h+.09,-6.868),(6.928,h+4.883,-3.7),.163)
                m.bar(TILE,(6.928,h+.09,-3.7),(6.928,h+4.883,-6.868),.163)
            m.ashlar(BRICK,6.975,9.84,-6.975,.683,20.67,.683,.05)
            for y,w,h,c in [(.32,1.558,1.704,CINNAMON),(1.193,1.612,.269,BUFF),(1.597,1.127,.654,STONE),(2.058,1.268,.272,HONEY)]:
                m.put(c,6.975,y,-6.975,w,h,w,.061)
            for h in (0,5.04,10.08,15.12,19.431):
                m.put(SEA_DARK,6.975,h,-6.975,.893,.923,.893,.032)
                for dh in [-.42,.42]: m.put(BRASS,6.975,h+dh,-6.975,.952,.11,.952)
            # Vertical gold caps and lanterns on every landing.
        m.lamp(4.1,y+2.245,-4.037,.207)
        if not m.distant:
            m.put(WALNUT,4.1,y+2.67,-4.037,.123,.413,.126)
            m.bar(WALNUT,(4.1,y+2.85,-4.037),(3.26,y+2.85,-3.256),.086)
    m.parent=Matrix.Identity(4)


def drum(m):
    """The double-skinned drum and its bronze crank. The animated hammer is in the game."""
    base=m.parent
    m.ashlar(WALNUT,0,.14,0,2.372,.28,2.372,.04)
    m.tube_at(SEA_DARK,0,.41,0,1.159,.285,n=24)
    m.tube_at(RIM,0,.595,0,1.082,.146,n=24)
    m.tube_at(0xA32E20,0,1.128,0,.966,1.065,n=32,top=1.104)
    for i in range(18):
        a=tau*i/18
        m.parent=base@yaw(a)
        m.bar(HONEY,(-.146,.685,.966),(.168,1.633,1.119),.031)
        m.bar(HONEY,(.146,.685,.966),(-.168,1.633,1.119),.031)
        m.head(BRASS,0,1.58,1.13,.077,.087,n=8)
    m.parent=base
    for y,c,r in [(.739,SEA_DARK,1.046),(1.61,SEA_DARK,1.166),(1.722,RIM,1.174),(1.781,TOOTH,1.112)]:
        m.tube_at(c,0,y,0,r,.115,n=32)
    for r in [.291,.762]: m.halo(COPPER,0,1.847,0,r,.019,R=Matrix.Identity(4))
    m.solid(0,1,0,2.047,1.663,2.036)
    for s in [-1,1]:
        m.put(WALNUT,-1.35,1.126,s*.324,.278,2.228,.17)
        m.head(BRASS,-1.35,2.11,s*.413,.22,.156)
    m.head(INK,-1.35,2.11,0,.11,.96)
    m.put(SEA_DARK,0,.64,-1.313,2.62,.592,.124)
    m.parent=base@yaw(pi)
    m.type('DRUM',0,.652,1.405,1.7,.374,TOOTH)
    m.parent=base


def crown(m):
    m.parent=at(0,FLOOR,0)
    # Open stairwell on the north side. A wide yolk of dark timbers below the two broad wings.
    for x,z,w,d in [(0,1.75,14,10.5),(5.25,-5.25,3.5,3.5),(0,10.465,5.6,6.93)]:
        m.solid(x,-.27,z,w,.54,d)
        m.put(WALNUT,x,-.4,z,w,.278,d)
        n=round(d/.7)
        for k in range(n):
            m.put((TILE,OAK,0xCB8043,0xBA713C)[k%4],x,-.135,z+(k+.5-n/2)*d/n,w,.27,d/n-.01,.026)
    for s in (-1,1):
        m.put(BRASS,s*6.966,-.444,1.731,.203,.235,10.666)
        m.put(SEA_DARK,s*6.966,-.731,1.731,.284,.39,10.855)
        handrail(m,s*6.91,-3.51,s*6.91,6.909,0,0)
        handrail(m,s*2.7,7,s*2.7,13.237,0,0)
        handrail(m,s*2.714,6.9,s*(6.932 if s==1 else 3.492),6.9,0,0)
        m.bar(WALNUT,(s*2.515,-.352,13.478),(s*4.033,-3.525,6.935),.234)
        m.bar(UMBER,(s*2.515,-.357,13.621),(s*2.515,-.323,7.055),.212)
        m.put(HONEY,s*1.597,.009,9.817,.11,.025,7.4)
        m.put(SEA_DARK,s*2.73,-.255,10.46,.214,.426,7.003)
    handrail(m,-6.921,-3.471,3.467,-3.471,0,0)
    handrail(m,3.512,-6.919,6.914,-6.919,0,0)
    handrail(m,6.919,-6.919,6.919,-3.51,0,0)
    m.put(SEA_DARK,0,.006,6.711,2.969,.026,14.144)
    m.put(SEA,0,.018,6.711,2.62,.025,14.144)
    for z in (1.55,4.394,7.238,10.082,12.099): m.point(0,.057,z,1.53,ground=True)
    m.put(UMBER,0,.027,13.632,5.53,.075,.511)
    m.put(BRASS,0,.063,13.632,5.537,.052,.423)
    for x in [-6.854,-3.166]:
        m.ashlar(WALNUT,x,1.525,6.832,.207,3.916,.234)
    # The final turn from the stairs and the two glass lights at the end of the launching board.
    m.put(SEA_DARK,LANE,.01,-LANE,1.61,.024,1.67)
    m.point(LANE,.031,-LANE,1.148,ground=True)
    for side in (-1,1):
        x=side*2.685
        m.tube_at(SEA_DARK,x,.563,13.247,.226,1.18,n=8)
        m.tube_at(BRASS,x,1.115,13.247,.283,.147,n=8)
        m.tube_at(UMBER,x,1.285,13.247,.218,.26,n=8)
        m.tube_at(RIM,x,1.476,13.247,.268,.127,n=8)
    # Masts at the lift are clear of the two cables.
    m.parent=at(-3.75,FLOOR,1.283)
    drum(m)
    for x in (-6.293,6.293):
        for z in (-2.96,4.32):
            m.parent=at(x,FLOOR,z)
            m.ashlar(UMBER,0,2.939,0,.391,5.88,.396)
            m.tube_at(SEA_DARK,0,.43,0,.462,.86,n=8)
            m.tube_at(RIM,0,.92,0,.49,.16,n=8)
            m.put(BRASS,0,5.25,0,.632,.388,.629)
    # The sky shrine faces the outpost. The crown repeats the half sun on the racing arch.
    m.parent=at(0,FLOOR,-2.966)@yaw(pi)
    m.put(CINNAMON,0,5.794,0,13.5,.79,1.282,.059)
    m.put(SEA_DARK,0,5.752,.641,13,.606,.141)
    for i in range(-8,9): m.tile(i*.667,5.732,.746,.356,HONEY if i%2 else SEA)
    for side in [-1,1]:
        for k in range(5):
            x=side*(1.46+k*1.096)
            m.put(LAPIS,x,6.35+k*.288,0,1.479,.51,1.886,.029)
            m.put(SEA,x,6.606+k*.288,0,1.486,.235,1.733,.022)
            m.put(RIM,x,6.766+k*.288,0,1.492,.149,1.811,.02)
        m.bar(WALNUT,(side*6.24,3.617,0),(side*3.071,5.71,0),.23)
    m.star(0,6.929,.79,1.92,12)
    m.parent=at(0,FLOOR,0)
    # Raised, curved canopy with gold battens.
    loom=Carver(m,int(m.distant))
    def tent(u,v):
        return (12.2*(v-.5),FLOOR+5.8+1.21*(abs(v-.5)*2)**2-.65*sin(u*pi),-2.98+7.413*u)
    for i in range(9):
        loom.cloth(tent,9,5,'cloth' if i%2==0 else 'dye',span=(0,1,i/9,(i+1)/9))
        for z in [-2.85,4.35]:
            m.put(BRASS,(i-4)*1.35,5.716+.91*((i-4)/4)**2,z,.106,.217,.226)
    m.put(WALNUT,0,5.71,4.311,13.362,.474,.748)
    m.solid(0,5.7,.721,11.063,.323,7.39)
    m.parent=Matrix.Identity(4)

def derrick(m):
    # The lift is at the rear, below the easy landing. Its twin bronze runners frame the takeoff deck.
    for x in (-6.85,-3.15):
        m.ashlar(UMBER,x,11.04,7.387,.274,23.22,.33)
        m.put(RIM,x,11.165,7.575,.091,22.669,.078)
        for k in range(5):
            m.put(SEA_DARK,x,1+4.862*k,7.387,.391,.476,.443)
        m.tube_at(BRASS,x,22.93,8.83,.53,.283,R=turn(pi/2))
        m.tube_at(SEA_DARK,x,22.93,8.83,.39,.325,R=turn(pi/2))
        m.bar(WALNUT,(x,20.28,7.387),(x,22.683,8.93),.152)
        m.put(OAK,x,22.86,8.22,.344,.418,2.73)
        m.put(SEA_DARK,x,1.37,7.556,.39,2.55,.462)
        m.lamp(x,2.671,7.97,.24)
    m.ashlar(BRICK,-5,-.394,8.837,3.85,.788,3.782)
    m.ashlar(WALNUT,-5,FLOOR-.159,7.244,3.4,.318,.502)
    m.put(RIM,-5,FLOOR-.016,7.414,3.38,.059,.129)
    m.put(SEA_DARK,-5,1.447,7.291,3.563,3.121,.26)
    m.put(BRASS,-5,1.419,7.464,3.34,1.902,.073)
    m.put(LAPIS,-5,1.412,7.53,3.24,1.798,.076)
    m.type('LIFT',-5,1.033,7.608,2.34,.633,RIM)
    m.point(-5,1.852,7.611,1.214)
    m.put(SEA_DARK,-5,22.977,9.222,4.512,.693,.425)
    m.type('LIFT',-5,22.962,9.489,2.177,.458,TOOTH)


def tower(m):
    core(m)
    stairs(m)
    m.parent=at(LANE,0,-10.34) @ yaw(pi)
    fossil(m)
    m.parent=Matrix.Identity(4)
    crown(m)
    derrick(m)


def build():
    sites={}
    both=[]
    for name, fn, size, draw in [('hoopLookout', tower, 20, [106, 585]),
                                 ('hoopPennant', pennant, 6, [90,370]), ('hoopSign', sign, 3, [70,212])]:
        for far in (False,True):
            m=Watch(far, name=='hoopLookout')
            fn(m)
            if not far: sites[name]=dict(size=size, draw=draw, blocks=m.blocks)
            key=name+'@'+str(int(far))
            if m.lit:
                prune(m)
                settle(m)
                both.append(finish(m,key,ao=False))
            else:
                m.finish(key,tinted=True,samples=9 if far else 32,reach=1.34,ground=True)
    unwrap(both,2048,by_rooms(ROOMS))
    for name, fn in [('hoopMallet', mallet), ('hoopCarriage', carriage), ('hoopSpool',spool)]:
        m=Watch(False)
        fn(m)
        m.finish(name+'@0',tinted=True,samples=32,reach=.72)
    with open(os.path.join(os.path.dirname(__file__),'..','islands','models','lookout.json'),'w') as f:
        f.write('{\n  "pack": "lookout",\n  "sites": {\n')
        for i,(key,s) in enumerate(sites.items()):
            if i: f.write(',\n')
            f.write('    "'+key+'": {\n      "draw": '+json.dumps(s["draw"])+',\n      "size": '+str(s["size"])+',\n      "blocks": [\n')
            f.write(',\n'.join('        '+json.dumps(row) for row in s["blocks"]))
            f.write('\n      ]\n    }')
        f.write('''
  },
  "light": {
    "at": "desert",
    "of": [
      { "site": "hoopLookout", "map": ["lookout-map", "lookout-map-half"], "points": "lookout-points" }
    ],
    "air": "lookout-air"
  }
}
''')
