"""The voyage to a hot-spot island. The same units and brick proportions as the home island."""
from kit import *
from parts import rot, at
from harbor import paint, pier, buoy, signal, wreck, RED, GOLD, BLUE, OCEAN, CREAM

BASALT = [0x352e42,0x372c3f,0x534057,0x614f66,0x42344b,0x24263c]
JADE = [0x147652,0x73b522,0x52af38,0x07865c,0x39882d]
MAGIC = [0x29f9fe,0x63cbff,0x4129dc,0x9651ff,0xeaa3ff]


def palm(m,D):
    rng=random.Random(714)
    # Hinged trunk segments, crowns of studded leaf blades and coconuts.
    top=6.27
    for k in range(12):
        y=k*.568
        paint(m,0x995124 if k%2 else 0xb75f27)
        q=at((y*.126)**2,y-.343,0) @ rot('Z',-1.8*y)
        m.cyl(.397-k*.012,0,.636,10 if D else 7,r1=.332-k*.012,bevel=.021,matrix=q)
        if D:
            paint(m,0x764021)
            m.cyl(.408-k*.012,.062,.14,10,bevel=.012,matrix=q)
    for i in range(12):
        base=at(.71,top,0) @ rot('Y',i*137)
        T=base @ rot('Z',rng.uniform(-6,4)+i*4)
        paint(m,rng.choice(JADE[:4]) if i>5 else JADE[-1-i%2])
        for j in range(4 if D else 3):
            size=.912 if D else 1.178
            wide=.552-j*.079 if D else .549-j*.115
            m.box(-.058,size+.046,-.079,.069,-wide,wide,bevel=.051 if D else .012,seg=1,matrix=T)
            if D:
                m.stud(.3,.061,0,8,matrix=T)
                m.stud(.65,.061,0,8,matrix=T)
                for side in (-1,1):
                    m.box(.095,.374,-.043,.048,0,wide+.264,bevel=.017,seg=1,
                          matrix=T @ rot('X',-12) @ rot('Y',35 if side==1 else 145))
            T=T @ at(size,0,0) @ rot('Z',-17 if D else -26)
    for i in range(5):
        paint(m,0x8c4621 if i%2 else 0xcc711c)
        m.ball(.319,matrix=at(.71,6.125,0) @ rot('Y',72*i) @ at(.464,.086*(i%2),0),seg=9,rings=5)


def ginger(m,D):
    for i in range(9):
        paint(m,JADE[i%len(JADE)])
        T=rot('Y',i*138) @ rot('Z',-21-i*6)
        m.box(-.169,.17,-.109,1.122,-.128,.12,bevel=.079,seg=1,matrix=T)
        if D:m.cyl(.121,1.115,1.184,8,matrix=T)
    for i in range(3):
        T=rot('Y',i*120) @ at(.128,.758+i*.157,0)
        paint(m,RED if i%2 else GOLD)
        m.cyl(.238,0,.154,8,bevel=.037,matrix=T)
        m.stud(0,.154,0,8,matrix=T)


def columns(m,D):
    for i,(x,z,r,h) in enumerate([(0,0,.92,3.403),(.8,.793,.682,2.516),(-.732,.873,.744,1.613),(-.566,-.784,.75,2.1)]):
        T=at(x,0,z)
        paint(m,BASALT[i+1])
        m.cyl(r,-1.09,h,6,bevel=.053,matrix=T)
        paint(m,BASALT[i])
        m.cyl(r+.022,h-.506,h-.464,6,bevel=.011,matrix=T)
        if D:
            for k in range(6):m.stud(.452,h,0,8,matrix=T @ rot('Y',60*k))


def gem(m,D):
    for k in range(6):
        paint(m,MAGIC[k%5])
        h=1.47-k*.135
        r=.27-k*.016
        q=rot('Y',k*137) @ rot('Z',k*8)
        m.cyl(r,0,h,6,bevel=.012,matrix=q)
        paint(m,MAGIC[(k+1)%5])
        m.cyl(r,h,h+.378,6,r1=.017,bevel=.004,matrix=q)


def grotto(m,D):
    rng=random.Random(747)
    # Nine meters from the threshold to the gallery with room to walk below the teeth.
    for side in (-1,1):
        for j in range(12):
            x=-8.38+j*1.51
            z=(4.179+rng.uniform(-.15,.14))*side
            r=rng.uniform(1.225,1.469)
            T=at(x,0,z)
            h=rng.uniform(5.25,7.393)
            paint(m,rng.choice(BASALT))
            m.cyl(r,-.52,h,7,bevel=.061,matrix=T)
            if D:
                paint(m,rng.choice(BASALT[2:]))
                for y in (1.1,3.162):m.cyl(r+.018,y,y+.119,7,matrix=T)
                for k in range(7):m.stud(.828,h,0,8,matrix=T @ rot('Y',360/7*k))
            paint(m,rng.choice(BASALT))
            m.cyl(1.183,3.253,h+.442,6,r1=1.36,bevel=.059,matrix=at(x,0,z*.728))
    for k in range(7):
        paint(m,rng.choice(BASALT))
        m.cyl(1.192,-.521,6.405,6,matrix=at(8.2,0,(k-3)*1.08))
    for i in range(12):
        paint(m,rng.choice(BASALT))
        h=rng.uniform(6.18,7.935)
        x=i*1.548-8.57
        m.box(x-.853,x+.853,4.265,h,-3.996,3.996,bevel=.173,seg=1)
        for j in range(4):
            T=at(x,0,j*1.466-2.145)
            paint(m,rng.choice(BASALT))
            m.cyl(.922,h-.447,h+rng.uniform(.5,2.621),6,bevel=.054,matrix=T)
        if i<11:
            z=rng.uniform(-2.38,2.38)
            paint(m,BASALT[1])
            m.cyl(.092,rng.uniform(2.888,3.754),4.582,6,r1=.48,matrix=at(x,0,z))
    paint(m,0x222840)
    m.cyl(1.231,-.073,.169,14,bevel=.044,matrix=at(4,0,0))
    paint(m,0x09e4fa)
    m.torus(.93,.047,22,6,matrix=at(4,.18,0))
    paint(m,GOLD)
    m.cyl(.606,.131,.374,12,bevel=.049,matrix=at(4,0,0))


def windsock(m,D):
    paint(m,BLUE)
    m.cyl(.597,-.321,.244,8)
    m.cyl(.117,.081,6.22,10)
    for k in range(13):
        paint(m,CREAM if k%2 else RED)
        m.cyl(.124,.358+.42*k,.77+.42*k,10)
    T=at(0,5.655,0) @ rot('Z',-99)
    for i in range(6):
        paint(m,CREAM if i%2 else RED)
        m.cyl(.582-i*.058,.318+i*.506,.826+i*.506,12,bevel=.014,r1=.536-i*.058,matrix=T)


def light(m,D):
    paint(m,BLUE)
    m.cyl(.131,-.171,.177,8)
    paint(m,CREAM)
    m.cyl(.136,.177,.336,8,'glow',bevel=.033)


def plans(m):
    # A blueprint with rolled ends, brass caps and the two red engines on the back.
    def ink(x,z,w,d,c,y=.031):
        paint(m,c)
        m.box(x-w/2,x+w/2,y,y+.022,z-d/2,z+d/2,bevel=.004,seg=1)
    paint(m,0x084cb8)
    m.box(-.71,.71,-.027,.032,-.604,.604,bevel=.018)
    for i in range(-4,5):
        ink(i*.127,0,.009,1.13,0x258adc)
        ink(0,i*.127,1.144,.009,0x258adc)
    for i in (-1,1):
        q=at(i*.693,.025,0) @ rot('X',90)
        paint(m,0x0f70db)
        m.cyl(.105,-.637,.637,18,bevel=.014,matrix=q)
        for side in (-1,1):
            paint(m,GOLD)
            m.cyl(.12,.563*side-.052,.563*side+.052,18,bevel=.014,matrix=q)
        ink(i*.287,0,.113,.883,CREAM,.061)
        ink(0,i*.226,.589,.099,CREAM,.061)
        ink(i*.159,.38,.149,.229,RED,.102)
        ink(i*.159,.482,.146,.04,GOLD,.131)
    ink(0,-.395,.457,.089,CREAM,.066)
    ink(0,-.219,.304,.126,0x34eeff,.102)
    ink(0,.008,.152,.142,GOLD,.091)


def build():
    from cinder import crown
    m=Mesh()
    crown(m,True)
    m.finish('cinderPrize',tinted=True,samples=20,reach=.263,ground=False)
    m=Mesh()
    plans(m)
    m.finish('boatPlans',tinted=True,samples=20,reach=.31,ground=False)
    m=Mesh()
    signal(m)
    m.finish('channelLight',tinted=True,samples=22,reach=.58,ground=False)
    import marine_life
    marine_life.build()
    for k,f in [('jetty',pier),('buoyRed',lambda m,D:buoy(m,D,False)),('buoyGreen',lambda m,D:buoy(m,D,True)),
                ('castaway',wreck),('coconut',palm),('ginger',ginger),('columns',columns),
                ('geode',gem),('grotto',grotto),('windsock',windsock),('taxi',light)]:
        for lod in (0,1):
            m=Mesh()
            f(m,lod==0)
            m.finish(f'{k}@{lod}',tinted=True,samples=22 if lod==0 else 9,reach=.96,ground=k not in ('jetty','buoyGreen','buoyRed'))
