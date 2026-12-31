"""Clip-on car bodywork. All dimensions are local to the mounting sockets, including overhangs."""
from parts_shared import *


def span(a, b):
    return min(a, b), max(a, b)


def fender(m, d, D):
    # The mounting pad is only one stud wide. Leave the rest open for spring travel.
    sg = 3 if D else 1
    z = d['p']['offset'] * STUD
    m.box(-.525 + G, -.175 - G, 0, .56, z-.35 + G, z+.35 - G, hollow=.33 if D else 0, seg=sg)
    if D:
        m.cyl(.066, .006, .345, 12, matrix=at(-.35, 0, z))
    if z:
        # Side reflectors and a little rubber mud flap at the back of the arch.
        end = 1 if z > 0 else -1
        m.box(-.149,.288,.046,.23,*span(.666*end,.692*end),'rubber',.008,seg=sg)
        m.box(-.089,.235,.137,.2,*span(.689*end,.704*end),'brake',.005,seg=1)
    m.prism([(-.697, .132), (-.398, .455), (.398, .455), (.697, .132),
             (.697, .256), (.434, .56), (-.434, .56), (-.697, .256)],
            -.188, .299, 'plastic', .019, seg=sg)
    m.prism([(-.698, .105), (-.402, .44), (.402, .44), (.698, .105),
             (.698, .191), (.424, .5), (-.424, .5), (-.698, .191)],
            -.167, .321, 'dark', .012, seg=2 if D else 1)
    if D:
        for s in (-1, 1):
            m.cyl(.022, 0, .008, 10, 'metal', .002, at(.319, .458, s * .414) @ AXLE)
    studs(m, d, stud_seg(d, D))


def racepanel(m, d, D):
    s = d['p']['hand']
    sg = 2 if D else 1
    def side(a, b):
        return span(s * a, s * b)
    def normal(x):
        return at(s * x, .266, -.244) @ rot('Z', -90 * s)
    # Build around the sill instead of stretching the number when the player turns the panel.
    m.box(*side(-.35 + G, -G), 0, .42, -.175 + G, .875 - G, hollow=.19 if D else 0, seg=sg)
    if D:
        for z in (.175, .525):
            m.cyl(.066, .005, .199, 12, matrix=at(-.175 * s, 0, z))
    m.box(*side(-.014, .301), .001, .089, -.83, .483, 'dark', .018, seg=sg)
    m.box(*side(.282, .307), .027, .067, -.782, .432, 'spring', .009, seg=sg)
    for i in range(-4, 5) if D else ():
        z = -.175 + i * .119
        m.box(*side(.084, .263), .085, .099, z - .032, z + .032, 'metal', .005, seg=1)
    m.prism([(-.869, .061), (.52, .061), (.52, .419), (.071, .419),
             (-.062, .337), (-.303, .337), (-.453, .29), (-.869, .29)],
            *side(-.005, .068), 'plastic', .012, seg=sg)
    m.prism([(-.852, .119), (.38, .119), (.502, .241), (-.739, .241)], *side(.067, .072), 'panel', .001, seg=1)
    if D:
        for i in range(3):
            z = .12 + i * .102
            m.prism([(z, .109), (z + .05, .109), (z + .16, .27), (z + .11, .27)],
                    *side(.071, .08), 'dark', .002, seg=1)
    n = 36 if D else 12
    m.cyl(.196, 0, .032, n, 'dark', .007, normal(.059))
    m.cyl(.17, 0, .01, n, 'panel', .004, normal(.09))
    seven = [(-.105, .125), (.101, .125), (.101, .073), (.004, -.131),
             (-.082, -.131), (.018, .064), (-.105, .064)]
    m.prism([(-s * x - .244, y + .266) for x, y in seven], *side(.099, .104), 'dark', .001, seg=1)
    studs(m, d, stud_seg(d, D))


def bonnet(m, d, D):
    w, l = STUD - G, STUD * 1.5 - G
    m.prism([(-l, 0), (l, 0), (l, .42), (.175, .42), (-l, .077)], -w, w,
            bevel=.013, hollow=.066 if D else 0, seg=3 if D else 1)
    if D:
        undersides(m, d, .069)
    for s in (-1, 1):
        for a, b, label in [(.039, .156, 'panel'), (.176, .198, 'spring')]:
            m.prism([(-.515, .08), (.175, .419), (.175, .425), (-.515, .086)],
                    *span(s * a, s * b), label, .001, seg=1)
            m.box(*span(s * a, s * b), .419, .425, .174, .513, label, .001, seg=1)
    studs(m, d, stud_seg(d, D))


def cockpit(m, d, D):
    n, sg = (14, 3) if D else (6, 1)
    m.box(-.697, .697, 0, .104, -.348, .348, 'dark', .018, hollow=.076 if D else 0, seg=sg)
    m.prism([(-.336, .086), (-.296, .086), (.043, .82), (.003, .82)],
            -.673, .673, 'glass', .006, seg=sg)
    m.box(-.699, .699, .719, .84, -.049, .032, 'plastic', .014, seg=sg)
    if D:
        for x in (-.53, -.34, .34, .53):
            m.cyl(.02, 0, .009, 10, 'metal', .002, at(x, .781, -.048) @ rot('X', -90))
    for s in (-1, 1):
        def side(a, b):
            return span(s * a, s * b)
        m.rod((s * .661, .079, -.308), (s * .661, .808, .023), .038, 'dark', n)
        m.prism([(-.299, .092), (.338, .092), (.338, .82), (.019, .82)],
                *side(.628, .661), 'glass', .005, seg=sg)
        m.box(*side(.622, .698), .777, .839, -.006, .348, 'dark', .011, seg=sg)
        m.rod((s * .655, .487, -.143), (s * .888, .569, -.21), .031, 'dark', n)
        m.box(*side(.827, 1.048), .535, .679, -.302, -.196, 'plastic', .037, seg=sg)
        if D:
            m.box(*side(.84, 1.034), .548, .666, -.211, -.181, 'dark', .013)
        m.box(*side(.853, 1.02), .556, .658, -.197, -.176, 'chrome', .007, seg=sg)


def rollbar(m, d, D):
    n = 18 if D else 8
    for x in (-.525, .525):
        m.box(x - .168, x + .168, 0, .099, -.169, .169, 'plastic', .016, hollow=.078 if D else 0, seg=2 if D else 1)
        m.cyl(.086, .08, .159, n, 'metal', .007, at(x, 0, 0))
        m.cyl(.055, .139, .505, n, 'plastic', .008, at(x, 0, 0))
        m.ball(.055, 'plastic', at(x, .505, 0), n, n // 2)
    m.rod((-.524, .505, 0), (.524, .505, 0), .055, 'plastic', n)


def spoiler(m, d, D):
    w = 2 * STUD - G
    m.box(-w, w, 0, .14, -.348, .348, 'plastic', .015, hollow=.095 if D else 0, seg=2 if D else 1)
    if D:
        undersides(m, dict(w=4, d=2), .1)
    for s in (-1, 1):
        m.prism([(-.348, .061), (.348, .009), (.348, .357), (.01, .357), (-.348, .209)],
                *span(.702 * s, .781 * s), 'dark', .014, seg=2 if D else 1)
        m.box(*span(.659 * s, .74 * s), .022, .115, -.283, .316, 'dark', .008, seg=1)
        m.prism([(-.298, .174), (.296, .066), (.296, .276), (.077, .276)],
                *span(.78 * s, .787 * s), 'spring', .001, seg=1)
    studs(m, d, stud_seg(d, D))


def bumper(m, d, D):
    sg = 3 if D else 1
    m.box(-.696, .696, 0, .14, -.318, .348, 'dark', .011, hollow=.091 if D else 0, seg=sg)
    m.box(-.802, .802, .008, .133, -.333, -.04, 'dark', .024, seg=sg)
    m.box(-.366, .366, .003, .137, -.347, -.288, 'metal', .012, seg=sg)
    for i in range(3):
        m.box(-.339, .339, .023 + i * .038, .044 + i * .038, -.351, -.336, 'dark', .005, seg=1)
    m.box(-.348, .348, .131, .259, -.298, -.042, 'dark', .014, seg=sg)
    for i in range(2):
        m.box(-.32, .32, .162 + i * .047, .18 + i * .047, -.307, -.275, 'metal', .005, seg=1)
    for x in (-.552, .552):
        m.torus(.044, .013, 20 if D else 8, 7 if D else 4, 'plastic', at(x, .061, -.357) @ rot('X', 90))
        m.box(x - .023, x + .023, .097, .133, -.37, -.31, 'plastic', .009, seg=sg)
    studs(m, d, stud_seg(d, D))


def foglight(m, d, D):
    w = STUD * .5 - G
    sg = 3 if D else 1
    m.box(-w, w, 0, .14, -.149, w, 'dark', .018, hollow=.079 if D else 0, seg=sg)
    m.box(-.151, .151, .015, .125, -.159, -.107, 'metal', .013, seg=sg)
    m.box(-.135, .135, .028, .112, -.173, -.117, 'plastic', .011, seg=sg)
    if D:
        for x in (-.061, 0, .061):
            m.box(x - .015, x + .015, .039, .101, -.175, -.169, 'spring', .002, seg=1)


def duneside(m, d, D):
    """A reversible desert livery. Layers of colored plastic form sun, dunes and ridge line."""
    shell(m, d, D)
    w = STUD / 2 - G
    for side in (-1, 1):
        def decal(points, z, mat):
            m.prism(points, *span(side * (w + z), side * (w + z + .0018)), mat, 0)
        decal([(-.69, .04), (.69, .04), (.69, .344), (.15, .344), (-.12, .25), (-.69, .25)], -.0005, 'panel')
        sun = at(w * side, .218, .177) @ rot('Z', -90 * side)
        m.cyl(.146, .001, .0035, 26 if D else 12, 'spring', 0, sun)
        decal([(-.69,.033),(.69,.033),(.69,.237),(.55,.271),(.3,.15),(.04,.178),(-.134,.107),(-.44,.239),(-.69,.203)],
              .0031, 'enamel')
        decal([(-.69,.021),(.69,.021),(.69,.124),(.48,.202),(.19,.1),(.024,.137),(-.14,.072),(-.46,.137),(-.69,.083)],
              .005, 'dark')
        for z in (-.6,-.488,-.376):
            decal([(z,.261),(z+.054,.261),(z+.173,.386),(z+.12,.386)], .0015, 'spring')
        if D:
            for z in (-.651,.651):
                m.cyl(.015,0,.008,6,'metal',0,at(w*side,.36,z) @ rot('Z', -90*side))
            m.box(*span(side*(w-.005),side*(w+.012)), .278, .32, .391, .561, 'dark', .005, seg=1)
    studs(m, d, stud_seg(d, D))


def dunehood(m, d, D):
    """Raked nose with a recessed black extraction vent, retaining straps and hood pins."""
    w, z = STUD - G, 1.5 * STUD - G
    sg = 2 if D else 1
    m.prism([(-z,0),(z,0),(z,.42),(-.192,.336),(-z,.077)],-w,w,
            'plastic',.013,hollow=.055 if D else 0,seg=sg)
    if D:
        undersides(m,d,.061)
    for s in (-1,1):
        m.prism([(-z,.078),(-.192,.334),(z,.418),(z,.426),(-.192,.342),(-z,.085)],
                *span(.227*s,.302*s),'panel',.001,seg=1)
        if D:
            m.prism([(-z,.078),(-.192,.334),(z,.418),(z,.426),(-.192,.342),(-z,.085)],
                    *span(.19*s,.207*s),'dark',0)
            for k in (-.1,.414):
                T=at(s*.266, .364+.118*k,k) @ rot('X',-7)
                m.cyl(.036,-.006,.012,12,'dark',.003,T)
                m.cyl(.024,.01,.015,6,'metal',.002,T)
    # Louvered intake. Parallel ribs follow the top of the cowl.
    T=at(0,.376,.129) @ rot('X',-6.7)
    m.box(-.165,.165,-.021,.012,-.24,.24,'dark',.012,seg=sg,matrix=T)
    for i in range(5):
        m.box(-.141,.141,.012,.036,-.023,.021,'metal',.006,seg=1,
              matrix=T @ at(0,0,(i-2)*.082) @ rot('X',15))
    m.prism([(-.452,.128),(-.416,.156),(-.416,.166),(-.452,.138)],-.11,.11,'dark',0)


def duneroof(m, d, D):
    """An inset smoked sun panel and a pair of removable bars across the roll cage."""
    w, z, sg = 2*STUD-G, 3*STUD-G, 2 if D else 1
    for s in (-1,1):
        m.box(-w,w,0,PLATE,*span(s*.7,s*z),'plastic',.014,hollow=.09 if D else 0,seg=sg)
        if D:
            for x in (-STUD,0,STUD):
                m.cyl(.064,.004,.096,10,'plastic',.004,at(x,0,s*2.5*STUD))
        m.box(*span(.327*s,w*s),.01,.126,-.704,.704,'plastic',.018,seg=sg)
        m.box(*span(.448*s,.53*s),.123,.132,-.697,.697,'panel',.003,seg=1)
        m.box(*span(.334*s,.381*s),.112,.138,-.7,.7,'dark',.005,seg=sg)
        if D:
            for k in (-1,1):
                m.cyl(.044,.119,.137,8,'metal',.003,at(.605*s,0,.58*k))
                m.cyl(.02,.134,.142,6,'dark',0,at(.605*s,0,.58*k))
            for i in range(3):
                m.box(*span(.556*s,.635*s),.126,.138,-.068,.068,'dark',.003,seg=1,
                      matrix=at(0,0,-.18+i*.185))
    m.box(-.339,.339,.047,.103,-.704,.704,'glass',.009,seg=sg)
    for f in (-1,1):
        m.box(-.342,.342,.101,.125,*span(.659*f,.702*f),'dark',.005,seg=1)
    studs(m,d,stud_seg(d,D))


def lightbar(m, d, D):
    w, z, sg = 2*STUD-G, STUD/2-G, 2 if D else 1
    rear = d['p']['rear']
    m.box(-w,w,0,PLATE,-z+.016,z,'plastic',.017,hollow=.093 if D else 0,seg=sg)
    if D:
        undersides(m,d,.096)
    m.box(-.652,.652,.013,.127,-z+.005,-z+.036,'dark',.009,seg=sg)
    if rear:
        for s in (-1,1):
            m.box(*span(.171*s,.638*s),.028,.114,-z-.004,-z+.009,'brake',.006,seg=sg)
            for i in range(3):
                x=s*(.262+i*.145)
                m.box(x-.049,x+.049,.045,.097,-z-.011,-z-.003,'glow',.004,seg=sg)
        m.box(-.152,.152,.028,.113,-z-.003,-z+.012,'panel',.006,seg=1)
        m.box(-.108,.108,.048,.09,-z-.007,-z-.002,'enamel',.001,seg=1)
    else:
        for i in range(10):
            x=(i-4.5)*.124
            m.box(x-.055,x+.055,.022,.118,-z-.002,-z+.008,'metal',.005,seg=sg)
            m.box(x-.039,x+.039,.037,.102,-z-.007,-z+.002,'glow',.004,seg=sg)
    if D:
        for s in (-1,1):
            m.cyl(.022,0,.01,6,'spring',0,at(.669*s,.07,-z+.006) @ rot('X',-90))
        for i in range(11):
            x=(i-5)*.108
            m.box(x-.037,x+.037,.131,.144,-.08,.113,'metal',.003,seg=1)


def skiffnose(m, d, D):
    """The same mounting face as the plain wedge, with the desert surveyor's compass."""
    from parts_bricks import nose
    nose(m,d,D)
    tilt = math.atan2(2.45*PLATE,2.991*STUD)
    T = at(0, .078, -.698) @ rot('X',-math.degrees(tilt))
    for s in (-1,1):
        for outer,width,mat in [(.324,.086,'panel'),(.218,.038,'enamel')]:
            x = outer*s
            p = [(x,.018),(x+s*.339,1.081),(x+s*(.339-width),1.081),(x-s*width,.018)]
            m.prism([(z,-a) for a,z in p], -.001,.006,mat,0,matrix=T @ rot('Z',90))
        if D:
            for i in range(3):
                m.box(*span(.228*s,.388*s),.002,.015,-.017,.017,'dark',.003,seg=1,
                      matrix=T @ at(0,0,.801+i*.086) @ rot('Y',s*11))
    hub = T @ at(0,0,.513)
    for r,y,mat in [(.245,.006,'enamel'),(.206,.009,'spring'),(.18,.012,'panel')]:
        m.cyl(r,y-.005,y+.002,28 if D else 12,mat,.001,hub)
    # The four cardinal points are raised above the porcelain dial.
    for j in range(4):
        m.prism([(0,.045),(.159,0),(0,-.045)], .014,.019,'brake' if j==2 else 'enamel',0,
                matrix=hub @ rot('Y',j*90) @ rot('Z',90))
    m.cyl(.04,.017,.024,12,'spring',.002,hub)


def outrigger(m, d, D):
    """A hollow 1 x 4 rail with a cantilevered core socket and two triangular ribs."""
    sg=2 if D else 1
    m.box(-.525+G,-.175-G,0,.42,-.7+G,.7-G,'plastic',.014,hollow=.26 if D else 0,seg=sg)
    if D:
        for z in (-.35,0,.35):
            m.cyl(.066,.006,.268,12,matrix=at(-.35,0,z))
    m.box(-.18,.525-G,.28,.42,-.35+G,.35-G,'plastic',.014,seg=sg)
    m.box(-.174,.177,.14,.282,-.262,.262,'dark',.018,seg=sg)
    for s in (-1,1):
        m.rod((-.18,.109,s*.284),(.43,.306,s*.284),.03,'metal',9 if D else 5)
        m.box(-.155,.476,.331,.386,*span(.341*s,.356*s),'panel',.004,seg=1)
        if D:
            m.cyl(.025,0,.012,6,'spring',.002,at(.434,.358,.355*s) @ rot('X',90*s))
    m.box(.512,.525,.292,.397,-.278,.278,'dark',.004,seg=1)
    m.box(.519,.531,.328,.369,-.225,.225,'spring',.004,seg=1)
    studs(m,d,stud_seg(d,D))
