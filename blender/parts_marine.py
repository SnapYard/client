"""The boathouse: inflatable collars with a hard chine, a ventilated motor, helm and fittings."""
from parts_shared import *


def pontoon(m, d, D):
    l = STUD * d['d'] * .5 - G
    r = STUD - G
    # A sealed buoyancy cell with a rising bow, rub strake, skeg and a valve at the stern.
    path = [(-l, .56), (-l + .22, .245), (-l + .395, .112), (-l + .718, 0), (l - .35, 0), (l - .082, .093), (l, .245), (l, .563)]
    m.prism(path, -r + .012, r - .012, 'plastic', .088, seg=4 if D else 1)
    m.box(-r, r, .517, .617, -l, l, 'dark', .037, seg=2 if D else 1)
    m.box(-r + .017, r - .017, .60, .70, -l + .013, l - .013, 'plastic', .022, seg=2 if D else 1)
    m.box(-.184,.184,.003,.06,-l+.72,l-.361,'dark',.012)
    if D:
        for side in (-1, 1):
            m.box(-.008,.008,.354,.401,-l+.23,l-.092,'panel',.006, matrix=at(side*(r-.01),0,0))
            for z in [-l+.63, 0, l-.55]:
                T=at(side*(r-.012),0,z)
                m.box(-.011,.011,.125,.5,-.05,.05,'enamel',.009,matrix=T)
                m.cyl(.032,0,.016,10,'chrome',.004,T @ at(0,.306,0) @ rot('Z',-side*90))
        for x in [-.18,.18]:
            T=at(x,.3,l-.02) @ rot('X',90)
            m.cyl(.067,0,.025,14,'dark',.01,T)
            m.cyl(.048,.025,.029,14,'metal',.003,T)
    studs(m,d,stud_seg(d,D))


def marine_deck(m,d,D):
    shell(m,d,D)
    studs(m,d,stud_seg(d,D))
    for i in [-1,1]:
        m.box(-.004,.004,.034,.085,-2.416,2.416,'enamel',.002,matrix=at(i*1.397,0,0))


def marine_bow(m,d,D):
    # Plan view extruded vertically. Chamfered bow, racing stripes and recessed towing eye.
    plan=[(-1.397,-.37),(-1.355,-.505),(-.524,-1.398),(.523,-1.398),(.523,1.398),(-.524,1.398),(-1.355,.505),(-1.397,.37)]
    T=rot('Z',90)
    m.prism(plan,.004,.285,'plastic',.056,seg=3 if D else 1,matrix=T)
    m.prism(plan,.213,.305,'dark',.029,seg=2 if D else 1,matrix=T)
    m.prism([(z*.981,x*.99) for z,x in plan],.296,.419,'plastic',.044,seg=3 if D else 1,matrix=T)
    m.box(-.25,.25,.412,.428,-1.313,.52,'panel',.006,seg=1)
    m.box(-.195,.195,.427,.433,-1.3,.52,'enamel',.002,seg=1)
    for i in [-1,1]:
        m.rod((i*1.26,.47,.395),(i*1.26,.47,-.442),.026,'chrome',10)
        m.rod((i*1.26,.47,-.442),(i*.5,.47,-1.156),.026,'chrome',10)
        for z,x in [(.39,1.26),(-.44,1.26),(-1.156,.5)]:
            m.cyl(.035,.405,.482,10,'metal',.004,at(i*x,0,z))
        if D:
            for j in range(4):
                m.box(-.132,.132,.412,.45,-.021,.021,'enamel',.012,matrix=at(i*.69,0,.23-j*.111) @ rot('Y',i*20))
    m.torus(.087,.024,18,7,'chrome',at(0,.114,-1.406) @ rot('Z',90))


def outboard(m,d,D):
    s=3 if D else 1
    shell(m,d,D,.14)
    m.box(-.123,.123,-.774,.256,.38,.641,'enamel',.044,seg=s)
    m.box(-.185,.185,-.646,-.612,.304,.76,'dark',.014,seg=s)
    m.box(-.298,.298,.115,.479,-.12,.63,'dark',.078,seg=s)
    m.prism([(-.108,.317),(.661,.317),(.618,.598),(.534,.692),(-.052,.671),(-.137,.567)],-.319,.319,'plastic',.063,seg=s)
    m.box(-.296,.296,.37,.578,.61,.662,'panel',.018,seg=s)
    m.box(-.215,.215,.427,.661,-.152,.087,'enamel',.032,seg=s)
    m.box(-.288,.288,.485,.556,.645,.672,'enamel',.01)
    if D:
        for i in [-1,1]:
            T=at(i*.317,0,0)
            m.box(-.002,.002,.39,.413,-.074,.58,'panel',.002,seg=1,matrix=T)
            for j in range(5):
                m.box(-.008,.008,.467,.565,-.016,.016,'dark',.006,seg=1,matrix=T @ at(0,0,.13+j*.062) @ rot('X',-17))
            m.box(-.04,.04,-.051,.296,.35,.44,'chrome',.016,matrix=at(i*.22,0,0))
    t=at(0,d['p']['y'],0) @ rot('X',90)
    m.lathe([(0,.309),(.055,.365),(.097,.47),(.094,.588),(.056,.686),(.049,.833),(0,.84)],24 if D else 10,'metal',t)


def screw(d,D):
    m=Mesh()
    T=at(0,d['p']['y'],d['p']['z']) @ rot('X',90)
    m.cyl(.072,-.043,.058,20 if D else 10,'chrome',.012,T)
    for k in range(3):
        R=T @ rot('Y',k*120) @ rot('X',23)
        m.box(.032,.22,-.017,.017,-.036,.067,'spring',.015,seg=3 if D else 1,matrix=R)
    return m


def rudder(m,d,D):
    shell(m,d,D,.14)
    m.box(-.127,.127,.112,.225,-.24,.418,'metal',.031,seg=2 if D else 1)
    m.cyl(.103,.045,.276,16 if D else 8,'dark',.014,at(0,0,d['p']['z']))
    m.cyl(.044,-.647,.15,12 if D else 6,'metal',.009,at(0,0,d['p']['z']))


def blade(d,D):
    m=Mesh()
    m.prism([(.425,-.965),(.69,-.965),(.847,-.77),(.734,-.316),(.421,-.234)],-.038,.038,'plastic',.023,seg=2 if D else 1)
    m.box(-.041,.041,-.883,-.833,.43,.702,'spring',.003)
    return m


def marine_rail(m,d,D):
    shell(m,d,D,.14)
    m.prism([(-1.039,.112),(1.039,.112),(1.022,.281),(.866,.344),(-.632,.344),(-1.038,.451)],-.162,.162,'plastic',.029,seg=2 if D else 1)
    m.rod((0,.521,-.91),(0,.521,.92),.035,'chrome',12 if D else 6)
    for z in (-.91,0,.92):
        m.cyl(.036,.316,.534,12 if D else 6,'metal',.009,at(0,0,z))
    if D:
        m.box(-.163,.163,.198,.237,-.963,.942,'panel',.005)
        m.box(-.163,.163,.26,.284,-.963,.718,'enamel',.005)


def marine_screen(m,d,D):
    shell(m,d,D,.14)
    m.prism([(-.338,.104),(.014,.104),(.304,.659),(.158,.659)],-1.032,1.032,'glass',.019,seg=3 if D else 1)
    m.rod((-1.018,.668,.228),(1.018,.668,.228),.033,'dark',12)
    for i in (-1,0,1):
        m.rod((i*1.015,.112,-.242),(i*1.015,.666,.225),.033,'enamel',12)
    m.prism([(.011,.112),(.345,.112),(.341,.327),(.137,.369)],-.581,.581,'enamel',.027,seg=2)
    if D:
        for x in [-.38,-.21,.21,.38]:
            m.cyl(.065,0,.019,14,'panel',.01,at(x,.239,.341) @ rot('X',90))
            m.rod((x,.239,.363),(x+.035,.271,.363),.007,'brake',6)
        m.box(-.113,.113,.172,.302,.338,.358,'go',.006)


def marine_arch(m,d,D):
    for i in [-1,1]:
        T=at(i*1.225,0,0)
        m.box(-.171,.171,0,.139,-.346,.346,'plastic',.015,matrix=T)
        m.prism([(-.336,.097),(.151,.097),(.338,2.128),(.05,2.128)],-.111,.111,'plastic',.033,seg=2,matrix=T)
        m.rod((i*1.226,.11,.278),(i*1.226,2.063,-.106),.054,'chrome',10 if D else 6)
        m.cyl(.106,2.138,2.222,16 if D else 8,'go' if i==1 else 'brake',.028,T)
    m.box(-1.38,1.38,2.07,2.212,-.32,.331,'plastic',.05,seg=3 if D else 1)
    m.box(-.764,.764,2.209,2.24,-.344,.344,'dark',.009,seg=1)
    m.box(-.901,.901,2.1,2.172,.324,.346,'enamel',.009)
    studs(m,d,stud_seg(d,D))
