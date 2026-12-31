"""Hardware unique to the jobs, modeled in meters on the same centers as the test bodies."""
from works_foundry import *

def van():
    m=Shop()
    crate(m,0,.153,1.429,1.58,1.206,1.176)
    sign(m,'1 t',0,.757,2.041,.731,.479,NAVY)
    m.done('worksCargo',16,1.12)
    m=Shop()
    m.put(ICE,0,.699,1.37,1.236,.971,.682,.114)
    m.put(RED,0,.723,1.371,1.27,.084,.694,.026)
    m.put(PORCELAIN,0,.765,1.715,.682,.709,.1,.036)
    for a in [0,pi/2]:m.put(RED,0,.755,1.786,.164,.516,.05,.01,PAINT,turn(a))
    m.put(INK,0,1.207,1.37,.397,.158,.117,.041)
    m.done('worksMedicine',15,.75)
    # A low parcel carrier across the front mudguards. Leave the driver a sightline.
    m=Shop()
    m.put(INK,0,.044,0,1.817,.088,.734,.029)
    for s in [-1,1]:
        m.put(STEEL,s*.774,.065,0,.148,.147,.707,.021,METAL)
        for z in [-.24,.24]:m.tube_at(BRASS,s*.777,.148,z,.041,.023,n=6)
    m.put(PINE,0,.278,0,1.202,.402,.657,.037)
    m.put(CREAM,0,.443,0,1.213,.07,.68,.013)
    for s in [-1,1]:
        m.put(SCARLET,s*.412,.266,0,.074,.476,.691,.013)
        m.put(INK,s*.412,.255,s*.347,.138,.107,.033,.015)
        m.put(HONEY,s*.412,.255,s*.366,.088,.054,.018,.004)
        m.put(PORCELAIN,0,.29,s*.335,.39,.21,.022,.01)
        for x in [-.08,.08]:
            m.put(RED,x,.279,s*.351,.029,.103,.015)
            for side in [-1,1]:m.put(RED,x+.025*side,.32,s*.352,.023,.075,.016,.003,PAINT,turn(side*.78))
    m.put(PORCELAIN,0,.487,0,.437,.016,.286,.004,PAINT,yaw(.15))
    for i in range(5):m.put(INK,-.13+i*.053,.5,.027-i*.008,.021,.011,.138,.002,PAINT,yaw(.15))
    m.done('worksParcel',11,.57)

def span():
    for i in [1,2,3]:
        m=Shop()
        # Six of these, the truss loads are carried at both edges.
        for s in [-1,1]:
            m.put(OAK,s*1.048,-.172,0,2.083,.287,2.08,.024)
            for j in range(6):
                z=.35*(j-2.5)
                m.put(PINE if j%2==0 else 0xD58F46,s*1.048,-.033,z,2.077,.066,.34,.013)
                for x in [.258,1.622]:m.tube_at(BRONZE,s*x,-.005,z,.038,.021,n=8)
            m.put(PORCELAIN,s*1.83,.008,0,.115,.014,2.069,0)
            if i>1:
                m.put(TEAL,1.72*s,-.469,0,.138,.411,2.098,.012)
                for h in [-.317,-.68]:m.put(BLUE,1.72*s,h,0,.376,.105,2.099,.014)
                m.put(PETROL,2.089*s,-.272,0,.108,.479,2.092,.013)
                for z in [-.9,.9,0]:m.tube_at(BRASS,s*2.184,-.224,z,.1,.12,METAL,6,turn(pi/2))
            if i==3:
                x=s*2.056
                for h in [.055,1.233]:m.put(RED,x,h,0,.192,.215,2.1,.034)
                for z in [-.94,.94]:
                    m.bar(RED,(x,.021,z),(x,1.236,0),.094)
                    m.put(ORANGE,x,.663,z,.128,1.268,.124,.016)
                    m.tube_at(ZINC,x,1.27,z,.132,.136,n=8)
                m.tube_at(HONEY,x,1.362,0,.108,.132,BULB,10)
        m.done('worksBay'+str(i),12,.972)

def experiment():
    m=Shop()
    m.put(LEMON,0,.059,0,1.45,.178,1.45,.049)
    m.put(NAVY,0,.139,0,1.34,.165,1.34,.045)
    m.tube_at(BRASS,0,.256,0,.609,.241,PAINT,20,top=.681)
    m.tube_at(ORANGE,0,.33,0,.59,.172,PAINT,20)
    for x in [-.61,.61]:
        for z in [-.61,.61]:
            m.tube_at(RED,x,.142,z,.146,.371,PAINT,12)
            m.tube_at(PORCELAIN,x,.341,z,.106,.092,PAINT,12)
    m.done('worksCradle',18,.843)
    m=Shop()
    m.bead(0xFFF0CA,0,.965,0,.501,n=28,stretch=(1,1.353,1))
    for j in range(41):
        a=2.399963*j
        h=-.61+j*.036
        r=sqrt(1-h*h)*.489
        m.bead(0xBA5A29 if j%5 else 0x925635,cos(a)*r,.965+.675*h,sin(a)*r,.029+.022*(j%3==0),n=8)
    m.done('worksEgg',15,.42)
    for i in [1,2,3]:
        m=Shop()
        m.tube_at(NAVY,0,-.905,0,.211,.184,PAINT,12)
        m.tube_at(STEEL,0,-.439,0,.093,.819,n=12)
        if i==2:
            for j in range(48):
                def pt(t):return (.144*cos(t*pi/4),-.066-.0151*t,.144*sin(t*pi/4))
                m.bar(LEMON,pt(j),pt(j+1),.029,METAL,6)
        if i==3:
            for j in range(9):
                m.tube_at(ORANGE if j%2==0 else INK,0,-.048-.092*j,0,.15-.013*(j%2),.094,PAINT,10)
        if i==1:m.tube_at(TEAL,0,-.416,0,.133,.84,PAINT,10)
        for h in [-.103,-.8]:m.tube_at(BRASS,0,h,0,.167,.074,n=12)
        m.done('worksFoot'+str(i),10,.65)
    # Double-sided stitched gores with an open vent and scalloped skirt.
    # The lines run from the four fixed sockets to the moving skirt at runtime.
    for i,r in [(1,1.52),(2,2.318)]:
        m=Shop()
        for panel in range(12):
            c=PORCELAIN if panel%2 else SCARLET if i==2 else TEAL
            def cloth(j,k,inside):
                a=tau*(panel+k/4)/12
                u=j/6
                v=.113+1.42*u
                ripple=sin(pi*k/4)*sin(v)
                radius=r*(sin(v)*.964+.066*ripple)-inside*.018
                h=2.68+r*(.62*cos(v)+.058*ripple)-.055*ripple*u-inside*.012
                return radius*cos(a),h,radius*sin(a)
            for inside in [0,1]:
                mesh=bmesh.new()
                table=[[mesh.verts.new(cloth(j,k,inside)) for k in range(5)] for j in range(7)]
                for j in range(6):
                    for k in range(4):
                        q=[table[j][k],table[j][k+1],table[j+1][k+1],table[j+1][k]]
                        mesh.faces.new(q[::-1] if inside else q)
                m.tint=srgb(c if not inside else 0xFFDB9B if panel%2 else 0xC73127 if i==2 else PETROL)
                m.add(mesh,PAINT)
            for j in range(6):
                m.bar(CREAM,cloth(j,0,0),cloth(j+1,0,0),.015,PAINT,5)
            for k in range(4):
                m.bar(INK,cloth(6,k,0),cloth(6,k+1,0),.021,PAINT,6)
            m.bead(HONEY,*cloth(6,0,0),.052,n=6)
        m.halo(BRASS,0,2.68+r*.616,0,r*.109,.022,R=Matrix.Identity(4),n=16)
        m.done('worksSail'+str(i),11,.885)
    broken_egg()

def broken_egg():
    m=Shop()
    m.bead(0xFFF1BF,0,.456,.038,.57,n=18,stretch=(1,.135,.972))
    m.bead(0xFFAA0D,.081,.531,.157,.341,n=20,stretch=(1,.703,.948))
    m.bead(0xFFF795,.183,.733,.271,.072,n=8,stretch=(1,.43,.73))
    for side in [-1,1]:
        m.parent=at(.447*side,.488,-.07)@turn(-.73*side)
        size=18
        for inner in [0,1]:
            def half(t,j):
                a=t*tau/size
                v=.084+j*(1.07+.26*(t%2)+.109*sin(5*a))/4
                r=(.375-.021*inner)*sin(v)
                return r*cos(a),.419-(.468-.025*inner)*cos(v),r*sin(a)
            mesh=bmesh.new()
            rings=[[mesh.verts.new(half(t,j)) for t in range(size)] for j in range(5)]
            for t in range(size):
                for j in range(4):
                    q=[rings[j][t-1],rings[j+1][t-1],rings[j+1][t],rings[j][t]]
                    mesh.faces.new(q[::-1] if inner else q)
            m.tint=srgb(0xF6CC87 if inner else 0xFFF4DA)
            m.add(mesh,PAINT,m.parent)
            if not inner:
                for t in range(size):
                    m.bar(0xE6A960,half(t-1,4),half(t,4),.017,PAINT,5)
                    if t%3!=1:m.bead(0xB65E27,*half(t,2+t%2),.031,n=6)
    m.done('worksCracked',10,.35)

def pallet():
    m=Shop()
    m.put(BLUE,0,.126,0,3.06,.217,3.09,.035)
    for s in [-1,1]:
        x=s*1.37
        m.put(ORANGE,x,.187,0,.189,.343,3.581,.026)
        for z in [-1.41,1.41]:
            m.put(INK,s*1.57,.116,z,.961,.169,1.309,.019)
            m.put(STEEL,s*1.536,.24,z,.877,.139,1.31,.022)
            m.halo(TURQUOISE,s*1.63,.33,1.63*(1 if z>0 else -1),.418,.047,BULB,R=Matrix.Identity(4),n=20)
        for z in [-.92,-.28,.28,.92]:m.tube_at(BRASS,x,.374,z,.057,.068,n=6)
    m.done('worksPallet',10,.812)
    m=Shop()
    m.put(TEAL,0,1.012,0,1.719,1.534,1.797,.123)
    for s in [-1,1]:
        for k in [-1,1]:
            m.put(INK,s*.818,1.036,k*.849,.167,1.659,.201,.026)
            m.put(LEMON,s*.838,1.717,k*.78,.22,.176,.362,.016)
        for j in range(6):m.put(BLUE,s*.859,.688+.129*j,0,.088,.077,1.213,.019,METAL)
        m.head(NAVY,0,.998,s*.899,.604,.208,n=24)
        m.head(ORANGE,0,.998,s*.991,.453,.119,n=20)
        m.head(INK,0,.998,s*1.06,.366,.094,n=18)
        m.head(TURQUOISE,0,.998,s*1.182,.113,.177,BULB,10)
    for j in range(6):m.put(LEMON,(j-2.5)*.239,1.825,0,.12,.123,1.371,.022)
    m.done('worksGenerator',14,.746)
    m=Shop()
    for j in range(6):
        a=tau*j/6
        m.put(ZINC,.229*cos(a),.229*sin(a),0,.202,.095,.082,.015,METAL,turn(a+.21))
    m.done('worksFan',8,.42)
    m=Shop()
    for j in range(3):
        for i in range(7):
            a=tau*(j/3+i/30)
            m.put(TURQUOISE if i<6 else PORCELAIN,.53*cos(a),0,.53*sin(a),.061,.045,.114,.012,BULB,yaw(-a))
    m.done('worksField',6,.48)
    m=Shop()
    m.put(0x284558,0,.74,0,.964,1.154,1.127,.079)
    for s in [-1,1]:
        m.put(ORANGE,0,.673,s*.531,1.03,.991,.174,.047)
        m.put(NAVY,0,.719,s*.657,.698,.306,.081,.021)
        m.put(TURQUOISE,0,.718,s*.717,.534,.178,.07,.016,BULB)
        m.tube_at(INK,s*.344,1.559,s*.388,.052,.83,n=8)
        m.bead(RED,s*.344,1.996,s*.388,.104,BULB)
    m.done('worksRadio',13,.9)
    m=Shop()
    m.put(ORANGE,0,.29,0,1.22,.33,1.25,.098)
    m.put(CREAM,0,.334,0,1.241,.09,1.294,.022)
    for x in [-.44,.44]:
        for z in [-.44,.44]:m.tube_at(LEMON,x,.482,z,.158,.089,PAINT,12)
    m.done('worksRaft',10,.5)

def rigs():
    van()
    span()
    experiment()
    pallet()
