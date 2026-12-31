"""The freight line. Matching pivots and rope endpoints are in render/engineering/dock.ts."""
from works_foundry import *
from works_field import zigzag
from works_crew import pane, rider


def stripes(m, x, y, z, w, h, count):
    m.put(INK,x,y,z,w,h,.052,.009)
    stride=w/(count+.4)
    for i in range(count):
        m.put(LEMON,x+(i-.5*(count-1))*stride,y,z+.032,stride*.46,h,.029,.003,PAINT,turn(-.4))


def tower():
    m=Shop()
    m.put(INK,0,.332,0,4.77,.67,4.77,.107)
    m.put(STEEL,0,.798,0,4.56,.348,4.56,.063)
    m.tube_at(NAVY,0,1.14,0,2.19,.363,PAINT,16)
    m.tube_at(LEMON,0,1.5,0,2.05,.421,n=16)
    for i in range(4):
        m.parent=yaw(i*pi/2)
        stripes(m,0,.429,2.39,3.61,.381,7)
        for s in (-1,1):
            m.tube_at(BRASS,1.93*s,1,1.944,.156,.203,n=6)
            m.bar(ORANGE,(s*1.84,1.21,1.54),(s*1.2,3.63,1.2),.169,PAINT)
        m.put(LEMON,1.18,11.11,1.18,.345,19.441,.345,.03)
        for j in range(6):
            h=1.86+j*3.066
            m.bar(BRASS,(-1.156,h,1.157),(1.156,h+3.066,1.157),.142,PAINT)
            m.bar(ORANGE,(1.156,h,1.137),(-1.156,h+3.066,1.137),.111,PAINT)
            m.put(HONEY,0,h,1.207,2.74,.224,.278,.026)
            m.head(BRONZE,1.146,h,1.37,.108,.06,n=6)
        if i in (1,3):
            sign(m,'RW',0,11.15,1.436,2.226,1.833,NAVY)
    m.parent=Matrix.Identity(4)
    ladder(m,0,1.62,1.468,19.15)
    if not m.distant:
        for j in range(11):
            for i in range(8):
                a,b=pi*i/8,pi*(i+1)/8
                h=2.59+j*1.64
                m.bar(BRASS,(.571*cos(a),h,1.431+.68*sin(a)),(.571*cos(b),h,1.431+.68*sin(b)),.034)
    for i in (-1,1):
        m.bar(ORANGE,(i*1.15,18.285,0),(i*2.03,20.324,0),.191)
    m.put(INK,0,20.567,0,4.164,.544,4.369,.089)
    m.tube_at(HONEY,0,20.98,0,2.107,.29,n=24)
    m.tube_at(NAVY,0,21.169,0,1.949,.178,n=24)
    m.done('worksCrane',10,2.2,True)


def cab(m):
    # Face along the boom, leave both side windows open.
    m.put(NAVY,1.041,1.449,0,2.361,2.724,2.778,.098)
    m.put(LEMON,2.702,.528,0,2.263,.826,3.191,.091)
    m.put(NAVY,2.702,.963,0,2.287,.125,3.203,.029)
    m.put(LEMON,2.702,2.649,0,2.474,.278,3.304,.057)
    for s in (-1,1):
        for x in [2.217,3.732]:
            m.put(INK,x,1.735,s*1.519,.159,1.584,.158,.012)
        m.parent=yaw(0 if s==1 else pi)
        pane(m,s*2.94,1.761,1.558,1.45,1.489)
        m.head(INK,3.451*s,.55,1.565,.209,.134)
        m.head(HONEY,3.451*s,.55,1.66,.145,.088,BULB)
        m.parent=Matrix.Identity(4)
    m.parent=at(3.76,0,0) @ yaw(pi/2)
    for x in [-.98,0,.98]:
        pane(m,x,1.76,.023,.987,1.486)
        m.put(INK,x,.78,.127,.692,.084,.047,.014)
    for x in [-.509,.509]:
        m.put(INK,x,1.782,.032,.091,1.583,.108,.022)
    m.parent=Matrix.Identity(4)
    rider(m,at(3.144,1.365,.702) @ yaw(1.207),3,True)
    m.put(INK,3.596,1.134,.398,.282,.364,1.97,.038)
    m.put(TURQUOISE,3.511,1.33,.356,.28,.031,.446,.021,BULB)
    m.put(INK,2.677,1.362,.705,.469,1.57,.793,.071)


def jib():
    m=Shop()
    m.tube_at(BRASS,0,.157,0,2.139,.299,n=20)
    m.put(NAVY,-1.05,1.466,0,2.778,2.632,2.623,.071)
    m.put(LEMON,0,2.66,0,4.53,.461,3.511,.059)
    cab(m)
    for i in range(3):
        m.put(NAVY if i==0 else STEEL,-5.94,.693+i*.676,0,3.626,.642,2.321,.063)
    for s in (-1,1):
        for x in [-7.342,-4.548]:
            m.put(ORANGE,x,1.723,s*1.15,.238,2.793,.197,.029)
        m.parent=yaw(0 if s==1 else pi)
        stripes(m,-5.94*s,1.249,1.178,2.603,.73,5)
        sign(m,'RIVET',-4.42*s,3.898,1.014,5.266,1.512,RED)
        m.parent=Matrix.Identity(4)
        z=s*.87
        for i in [0,1]:
            m.put(LEMON,4.462,3.102+i*1.58,z,24.968,.338,.339,.023)
        zigzag(m,-7.939,16.81,3.12,z,1.51,22,ORANGE)
        m.bar(INK,(16.78,3.91+s*.79,-.876),(16.78,3.91+s*.79,.876),.077)
        m.bar(INK,(0,9.57,0),(16.509,4.741,z),.07)
        m.bar(INK,(0,9.57,0),(9.334,4.741,z),.057)
        m.bar(INK,(0,9.57,0),(-7.58,4.741,z),.071)
        for x in (-2.49,2.49):m.bar(BRASS,(0,9.57,0),(x,4.637,z),.163,PAINT)
        m.put(INK,10.27,2.898,z,13.526,.117,.192,.017,METAL)
        m.put(RED,16.628,3.868,z,.42,1.837,.383,.055)
        m.head(PORCELAIN,16.663,3.941,z*1.237,.125,.088,BULB)
    for i in range(12):m.put(BRASS,-7.617+2.201*i,4.641,0,.161,.228,1.952,.017,METAL)
    m.tube_at(INK,0,9.544,0,.368,.398,n=10)
    m.tube_at(RED,0,9.938,0,.211,.465,BULB,12)
    m.done('worksJib',10,2.25)


def tackle():
    # Trolley. The four wires are drawn between actual sockets on the two frames.
    m=Shop()
    m.put(INK,0,2.436,0,2.526,.583,2.578,.069)
    for z in [-1.242,1.242]:
        for x in [-.767,.767]:
            m.head(NAVY,x,2.922,z,.339,.231,n=12)
            m.head(HONEY,x,2.922,z*1.096,.188,.148,n=12)
            m.put(BRASS,x,2.265,z*.527,.349,.572,.217,.037)
        m.parent=yaw(0 if z>0 else pi)
        stripes(m,0,2.439,1.308,1.918,.405,4)
        m.parent=Matrix.Identity(4)
    m.done('worksTrolley',8,1.18)

    m=Shop()
    m.tube_at(INK,0,0,0,.048,1,METAL,8)
    m.done('worksHoistLine',6,.12)

    # Upper swivel follows the trolley. The spreader below can turn the container.
    m=Shop()
    m.put(NAVY,0,.826,0,1.997,.276,1.688,.065)
    m.tube_at(BRASS,0,.628,0,.746,.267,n=14)
    for x in [-.767,.767]:
        for z in [-.655,.655]:
            m.head(INK,x,1.027,z,.208,.179,n=10)
            m.head(LEMON,x,1.027,z*1.144,.123,.092,n=10)
    m.done('worksSwivel',9,.919)

    m=Shop()
    m.put(INK,0,.277,0,5.875,.396,.716,.046)
    m.tube_at(STEEL,0,.467,0,.861,.256,n=18)
    for s in [-1,1]:
        m.put(LEMON,0,.216,.965*s,6.219,.364,.292,.031)
        m.put(LEMON,2.855*s,.283,0,.434,.434,2.304,.039)
        m.put(ORANGE,1.604*s,.301,0,.241,.41,1.794,.023)
        m.parent=yaw(0 if s==1 else pi)
        for x in [-2.29,2.29]:
            stripes(m,x,.217,1.117,1.34,.257,4)
        m.put(INK,0,.301,1.127,.804,.463,.118,.048)
        m.parent=Matrix.Identity(4)
    m.done('worksSpreader',8,.831)

    m=Shop()
    for z in [-1.022,1.022]:
        m.put(BRASS,-.164,.305,z,.637,.285,.377,.029)
        m.put(INK,0,.012,z,.191,.736,.381,.036)
        m.head(HONEY,0,.249,z*1.193,.109,.108)
        m.put(LEMON,0,-.299,z,.221,.168,.381,.012)
    m.done('worksLatch',8,.541)

    for name,color in [('Open',ORANGE),('Locked',0x41F669)]:
        m=Shop()
        for s in [-1,1]:m.put(color,0,.301,s*1.192,.644,.244,.059,.019,BULB)
        m.done('works'+name,5,.243)


def freight():
    for i,(c,shade) in enumerate(((SCARLET,WINE),(TURQUOISE,PETROL),(0x19649A,NAVY),(BRASS,COPPER))):
        m=Shop()
        m.put(c,0,1.299,0,6.224,2.541,2.291,.048)
        if not m.distant:
            for j in range(14):m.put(c,(j-6.5)*.404,2.568,0,.133,.047,2.188,.014)
        for j in (0,1):
            m.parent=yaw(j*pi)
            if not m.distant:
                for k in range(17):
                    m.put(c,(k-8)*.35,1.299,1.153,.15,2.338,.116,.029)
            for h in [.092,2.506]:
                m.put(shade,0,h,1.154,6.19,.171,.162,.017)
            for x in [-3.024,3.024]:
                m.put(shade,x,1.299,1.147,.193,2.536,.175,.017)
                for h in [.123,2.475]:
                    m.put(INK,x,h,1.117,.336,.237,.297,.018)
                    m.head(ZINC,x,h,1.262,.058,.025,n=6)
            # Mark the traveling containers with the carrier's winged roundel.
            if i<2:
                m.put(shade,0,1.32,1.193,2.188,1.019,.077,.037)
                m.head(INK,0,1.32,1.221,.829,.123,n=24)
                m.head(PORCELAIN,0,1.32,1.286,.763,.059,n=24)
                m.head(shade,0,1.32,1.329,.671,.047,n=24)
                for s in (-1,1):
                    for k in range(3):
                        m.put(PORCELAIN,s*(1.181-k*.054),1.614-k*.271,1.25,1.207-.127*k,.142,.04,.008)
                m.type('RW',0,1.32,1.381,1.04,.446,PORCELAIN)
            else:
                m.put(shade,0,1.318,1.21,2.029,1.141,.085,.046)
                m.type('RW',0,1.318,1.274,1.51,.676,PORCELAIN)
            if not m.distant:
                m.put(PORCELAIN,-2.571,2.016,1.212,.456,.533,.045,.008)
                for k in range(3):m.put(INK,-2.571,2.135-.12*k,1.241,.312,.047,.019,.003)
                m.put(LEMON,2.456,.697,1.212,.456,.456,.044,.008,PAINT,turn(.785))
                m.head(INK,2.456,.697,1.231,.084,.031,n=6)
            m.parent=yaw(pi/2+j*pi)
            for x in [-.575,.575]:
                m.put(shade,x,1.299,3.118,1.105,2.386,.063,.013)
                m.put(c,x,1.299,3.155,1.041,2.287,.049,.011)
            if not m.distant:
                for x in [-.817,-.24,.24,.817]:
                    m.tube_at(ZINC,x,1.3,3.187,.044,2.429,n=6)
                    for h in [.43,1.299,2.168]:m.put(INK,x,h,3.189,.148,.111,.104,.012)
                for s in [-1,1]:m.put(INK,s*.439,1.077,3.233,.431,.091,.067,.01)
        m.done('worksFreight'+str(i),8,1.03,i>1)
    for i in range(3):
        m=Shop()
        m.put(INK,0,.017,0,7.489,.037,3.481,.012)
        for s in (-1,1):
            m.put(LEMON,0,.039,s*1.593,7.385,.025,.117,.005)
            m.put(LEMON,s*3.611,.039,0,.113,.025,3.306,.005)
            m.parent=yaw(0 if s==1 else pi)
            sign(m,'0'+str(i+1),2.304,1.251,1.281,1.001,.814,INK)
            m.parent=Matrix.Identity(4)
        m.done('worksBerth'+str(i),8,.621)


def dispatch():
    m=Shop()
    m.put(INK,0,.092,.17,3.71,.221,2.343,.052)
    m.put(STEEL,0,.228,.15,3.565,.138,2.241,.045)
    m.put(NAVY,0,.923,.094,2.728,1.314,1.294,.108)
    m.put(BRASS,0,1.541,.119,3.061,.277,1.536,.048)
    m.put(INK,0,1.691,.143,2.877,.142,1.241,.041)
    m.put(LEMON,0,.983,.751,2.426,.977,.116,.069)
    stripes(m,0,.597,.817,2.183,.151,9)
    m.put(PETROL,0,1.922,-.344,1.116,.614,.324,.043)
    for s in [-1,1]:
        x=1.38*s
        m.put(ORANGE,x,2.144,-.536,.191,3.688,.193,.024)
        m.put(BRASS,x,3.305,-.536,.299,.159,.293,.021)
        m.tube_at(INK,x,.428,1,.113,.494)
        m.tube_at(HONEY,x,.627,1,.124,.136,n=10)
        m.bar(LEMON,(x,.63,1),(x,.63,.146),.067)
        x=.932*s
        m.tube_at(STEEL,x,1.82,.248,.279,.108,n=12)
        m.tube_at(INK,x,1.884,.248,.214,.127,n=12)
        m.bar(ZINC,(x,1.872,.248),(x+s*.124,2.292,.311),.064)
        m.bead(SCARLET if s<0 else TURQUOISE,x+s*.124,2.292,.311,.17)
        m.head(INK,.94*s,1.13,.834,.262,.083,n=14)
        m.head(ICE,.94*s,1.13,.901,.211,.081,n=14)
        m.put(RED,.94*s,1.144,.949,.037,.336,.024,.009,PAINT,turn(.638*s))
        m.lamp(1.398*s,3.824,-.411,.219)
    for i,c in enumerate((0x53E689,LEMON,RED)):
        m.head(c,(i-1)*.311,1.941,-.164,.096,.031,BULB)
        m.tube_at([RED,HONEY,TURQUOISE][i],(i-1)*.327,1.791,.418,.133,.137,PAINT,12)
    m.head(INK,0,1.083,.845,.301,.072,n=12)
    for k in range(3):m.put(HONEY,0,1.208-k*.127,.889,.36-.085*k,.066,.055)
    sign(m,'CRANES',0,3.281,-.537,3.871,.984,PETROL)
    m.put(RED,0,3.99,-.307,4.302,.239,1.452,.057)
    m.put(PORCELAIN,0,3.871,.369,4.138,.139,.162,.022)
    for x in [-1.294,1.294]:m.put(HONEY,x,3.782,.26,.443,.079,.226,.019,BULB)
    m.done('worksDispatch',13,1.24,True)


def crane():
    tower()
    jib()
    tackle()
    freight()
    dispatch()
