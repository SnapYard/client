"""Track furniture and the working garage. A shutter has one rigid frame and eight separate leaves."""
from parts_shared import *


def block(m, x, y, z, w, h, d, mat='plastic', bevel=.011, seg=1):
    m.box(x-w/2, x+w/2, y, y+h, z-d/2, z+d/2, mat, bevel, seg=seg)


def checks(m, x, y, z, n, size, rows=2):
    for j in range(n):
        for i in range(rows):
            block(m, x + (j-(n-1)/2)*size, y+i*size, z, size, size, .019,
                  'panel' if (i+j) % 2 == 1 else 'dark', 0)


def shutter(m, d, D):
    w = .5 * d['w'] * STUD
    h = (d['h']-1) * PLATE
    for s in (-1, 1):
        x = s * (w - STUD/2)
        block(m, x, 0, 0, STUD-2*G, h, .69, 'metal', .014)
        block(m, x, .041, -.321, .316, h-.075, .056, 'dark')
        block(m, x, .137, -.351, .241, h-.221, .04, 'plastic')
        block(m, x, 2.582, -.392, .239, .492, .059, 'dark')
        for i in range(3):
            block(m, x, 2.614+i*.146, -.427, .176, .125, .018, 'glow', .007)
        if D:
            for j in range(4):
                z = .16 + j*.671
                block(m, x, z, -.375, .2, .091, .03, 'spring')
            for k in (-1, 1):
                block(m, x-s*.159, 0, .108*k, .052, h, .047, 'dark', .005)
    block(m, 0, h, 0, 2*w-2*G, PLATE, .694, 'dark')
    block(m, 0, h-.038, -.327, 2*w-.18, .125, .078, 'metal')
    studs(m, d, stud_seg(d, D))


def shutter_leaf(d, D, i):
    # Authored closed so they also line up in thumbnails, ghosts and saved builds.
    m = Mesh()
    rise = (d['h'] - 1) * PLATE / d['shutter']
    y, width = rise*i, (d['w']-2)*STUD - 2*G
    sg = 2 if D else 1
    block(m, 0, y+.001, 0, width, rise-.002, .146, 'plastic', .017, sg)
    if i == 5:
        for j in range(4):
            x = width * (j - 1.5) * .25
            block(m, x, y+.035, -.076, width*.239, rise-.07, .025, 'dark', .02, sg)
            block(m, x, y+.054, -.099, width*.231, rise-.108, .025, 'enamel', .013, sg)
            if D:
                block(m, x, y+.28, -.114, width*.22, .013, .007, 'metal', .002)
    if i == 0:
        block(m, 0, 0, -.04, width, .089, .142, 'dark')
        if D:
            for x in (-1.31, 1.31):
                block(m, x, y+.135, -.104, .491, .101, .085, 'metal')
                block(m, x, y+.158, -.146, .343, .055, .023, 'dark', .008)
    if i in (2, 3):
        # Broken chevrons on the separate leaves, pointing up.
        for side in (-1, 1):
            a = at(0, y+.035, -.077) @ rot('Y', 90*side)
            m.prism([(0,.194),(.663,.006),(.663,.137),(0,.332)], -.009, .009, 'panel', 0, matrix=a)
            for j in range(3):
                block(m, side*(1.06+j*.184), y+.09, -.077, .094, .222, .016, 'spring', 0)
    if D:
        for x in (-2.64, 2.64):
            m.cyl(.021, 0, .018, 8, 'metal', .002, at(x, y+rise*.5, .069) @ rot('X', 90))
    return m


def cladding(m, d, D):
    shell(m, d, False)
    for s in (-1, 1):
        for y, h, mat in [(.03, .336, 'dark'), (.428, .124, 'metal'), (2.912, .29, 'metal')]:
            block(m, 0, y, .35*s, 2.065, h, .045, mat)
    if D:
        for x in (-.83, -.415, 0, .415, .83):
            block(m, x, .571, -.348, .056, 2.316, .047)
        block(m, 0, 1.187, -.387, .917, .672, .046, 'dark')
        for i in range(6):
            block(m, 0, 1.247+i*.095, -.418, .848, .046, .067, 'metal', .01)
    studs(m, d, stud_seg(d, D))


def column(m, d, D):
    block(m, 0, 0, 0, .695, 3.36, .695, 'panel')
    block(m, 0, .003, 0, .702, .437, .712, 'dark')
    for y in (.445, .864, 2.526, 2.945):
        block(m, 0, y, -.027, .699, .41, .77, 'plastic')
    if D:
        for i in (1.33, 1.73, 2.13):
            block(m, 0, i, -.314, .689, .392, .13, 'panel')
    block(m, 0, 2.617, -.417, .673, .288, .093, 'dark')
    block(m, 0, 2.687, -.465, .522, .144, .054, 'spring')
    studs(m, d, stud_seg(d, D))


def sign(m, D):
    # A narrow, swept typeface in raised white enamel. Screen-right is -x at the entrance.
    block(m, 0, .088, -.363, 2.494, .417, .09, 'dark', .018)
    a = at(0, .144, -.408) @ rot('Y', 180)
    a[0][1] = -.164
    bars = dict(G='tulbrg', A='tulmrh', R='tulmhs', E='tulbm')
    for i, letter in enumerate('GARAGE'):
        T = a @ at((i-2.5)*.295+.026,0,0)
        for k in bars[letter]:
            x, y, w, h = {
                't':(0,.258,.238,.055), 'm':(0,.129,.233,.054), 'b':(0,0,.238,.054),
                'g':(.061,.129,.115,.054),'r':(.087,.041,.064,.096), 'h':(.087,.178,.064,.088),
                'l':(-.087,.041,.064,.096), 'u':(-.087,.178,.064,.088),
                's':(.093,.005,.066,.143),
            }[k]
            if k=='s':
                T = T @ at(.024,.14,0) @ rot('Z', 31) @ at(-.094,-.14,0)
            m.box(x-w/2, x+w/2, y, y+h, -.004, .014, 'panel', 0, matrix=T)
    for s in (-1,1):
        for j in (0,1):
            x = s * (.990 + j*.114)
            m.box(x-.035,x+.035,0,.302,-.005,.013,'spring',0,matrix=a)
    if D:
        for x in (-1.19,1.19):
            m.cyl(.019,0,.018,6,'metal',.001,at(x,.305,-.411)@rot('X',-90))


def truss(m, d, D):
    # The beam spans either bay. Its underside is a continuous shop light.
    width = d['w']*STUD
    block(m, 0, .006, 0, width-.006, .547, .691, 'plastic', .02)
    for z in (-.32, .32):
        block(m, 0, .002, z, width-.007, .118, .155, 'dark')
        block(m, 0, .491, z, width-.008, .068, .126, 'dark')
        block(m, 0, .018, z*1.255, width-1.433, .078, .027, 'glow')
        for s in (-1,1):
            checks(m, s*(2.173+(width-7)/4), .124, z*1.101, 10 if width<8 else 22, .18)
    if d.get('p', {}).get('service'):
        sign(m, D)
    studs(m, d, 10 if D else 6)


def gallery(m, d, D):
    block(m, 0, 0, .093, 2.796, 1.4, .5, 'plastic')
    block(m, 0, .057, -.249, 2.738, 1.304, .154, 'dark')
    for x in (-.666, .666):
        block(m, x, .111, -.312, 1.263, 1.178, .064, 'enamel', .016)
    for y in (.078, .788, 1.294):
        block(m, 0, y, -.346, 2.742, .05, .037, 'metal')
    block(m, 0, 0, -.21, 2.793, .094, .331, 'plastic')
    if D:
        for x in (-1.355, 0, 1.355):
            block(m, x, .082, -.332, .036, 1.226, .062, 'metal', .006)
    studs(m, d, stud_seg(d, D))


def roof(m, d, D):
    block(m, 0, 0, 0, 3.496, .23, 2.796, 'panel', .009)
    block(m, 0, .195, 0, 3.497, .085, 2.797, 'plastic', .009)
    if D:
        for x in (-.91, -.455, 0, .455, .91):
            block(m, x, .279, 0, .103, .037, 1.322, 'plastic', .009)
        studs(m, d, 10)
    else:
        for z in (-1.225, 1.225):
            block(m, 0, .28, z, 3.352, .055, .171, 'plastic')


def signal(m, d, D):
    shell(m, d, False)
    for i, mat in enumerate(('go', 'spring', 'brake')):
        t = at(0, .211 + .351*i, -.329) @ rot('X', -90)
        m.cyl(.163, 0, .053, 20 if D else 8, 'metal', .011, t)
        m.cyl(.144, .047, .076, 20 if D else 8, 'dark', .009, t)
        m.cyl(.124, .068, .099, 20 if D else 8, mat, .013, t)
        block(m, 0, .363+i*.351, -.429, .352, .042, .252, 'dark')
    studs(m, d, stud_seg(d, D))


def chequers(m, d, D):
    block(m, -.7, 0, 0, .692, .132, .692, 'dark')
    m.cyl(.059, .11, 2.29, 14 if D else 6, 'metal', .008, at(-.7, 0, 0))
    m.ball(.097, 'plastic', at(-.7, 2.277, 0), 12 if D else 6, 6)
    # Each strip meets the next at a fold in the fabric.
    for i in range(6):
        dz = (.139, .091, -.082, -.153, -.045, .119, .154)
        slope = dz[i+1]-dz[i]
        length = math.hypot(.288, slope)
        for j in range(4):
            t = at(-.722 + i*.288, 1.211 + .249*j, dz[i]-.128) @ rot('Y', -math.degrees(math.atan2(slope, .288)))
            m.box(-.003, length+.003, 0, .25, -.024, .024,
                  'panel' if (i+j)%2 else 'dark', .002, seg=1, matrix=t)


def toolbox(m, d, D):
    block(m, 0, 0, 0, 1.393, .976, .689, bevel=.027, seg=2 if D else 1)
    block(m, 0, .007, -.01, 1.395, .135, .7, 'dark')
    block(m, 0, .917, -.007, 1.398, .063, .715, 'dark')
    for i in range(3):
        y = .162 + i*.249
        block(m, 0, y, -.352, 1.291, .234, .049, 'plastic')
        block(m, 0, y+.141, -.382, 1.201, .052, .063, 'chrome')
    if D:
        for x in (-.617, .617):
            block(m, x, .179, -.381, .038, .7, .024, 'metal')
    studs(m, d, stud_seg(d, D))


def station(m, d, D):
    # Recessed instrument panel and a pair of crossed wrenches.
    block(m, 0, 0, 0, 2.095, 1.68, .691, 'plastic', .021, 2 if D else 1)
    block(m, 0, .081, -.33, 1.947, 1.526, .096, 'dark', .034, 2 if D else 1)
    block(m, 0, .152, -.38, 1.812, 1.352, .039, 'enamel')
    block(m, 0, 1.596, 0, 2.094, .084, .712, 'metal')
    for s in (-1,1):
        t = at(0, .861, -.418 if s > 0 else -.449) @ rot('Z', s * 45)
        m.box(-.064, .064, -.499, .488, -.018, .018, 'panel', .011, seg=1, matrix=t)
        m.cyl(.121, 0, .043, 14, 'panel', .009, t @ at(0, -.529, .018) @ rot('X', -90))
        m.cyl(.059, 0, .012, 6, 'dark', .003, t @ at(0, -.529, -.024) @ rot('X', -90))
        for a in (-1, 1):
            m.box(a*.13 - .041, a*.13 + .041, .443, .599, -.023, .02, 'panel', .009, seg=1, matrix=t)
        m.box(-.167, .167, .371, .478, -.022, .022, 'panel', .009, seg=1, matrix=t)
    for x in (-.781, .781):
        for i in range(3):
            block(m, x, .423+i*.299, -.411, .151, .21, .034, 'go' if i < 2 else 'spring')
    studs(m, d, stud_seg(d, D))


def pylon(m, d, D):
    n = 20 if D else 8
    block(m, 0, 0, 0, .665, .083, .665, 'dark', .015)
    m.cyl(.238, .074, .303, n, 'plastic', .009, r1=.169)
    m.cyl(.169, .30, .465, n, 'panel', .003, r1=.121)
    m.cyl(.121, .462, .7, n, 'plastic', .008, r1=.049)
    if D:
        m.cyl(.031, .698, .701, 12, 'dark', .001)


def tyrestack(m, d, D):
    r = .521
    n = 24 if D else 12
    for y in (0, .42):
        t = at(0, y, 0)
        m.lathe([(.238, .001), (.45, .001), (.487, .024), (r, .082), (r, .331),
                 (.492, .39), (.45, .419), (.24, .419), (.219, .39), (.219, .023), (.238, .001)],
                n, 'rubber', t)
        m.lathe([(r-.003, .166), (r+.001, .171), (r+.001, .259), (r-.003, .264)], n, 'plastic', t)
        if D:
            for k in (0, 1):
                m.torus(.52, .006, n, 4, 'dark', t @ at(0, .127 + k * .175, 0))
    studs(m, d, stud_seg(d, D))


def rail(m, d, D):
    outline = [(-.348, 0), (.348, 0), (.348, .84), (0, .84), (0, .437), (-.348, .184)]
    m.prism(outline, -.698, .698, 'plastic', .019, seg=2 if D else 1)
    if D:
        for x in (-.549, .549):
            block(m, x, .629, -.011, .156, .077, .036, 'spring')
    studs(m, d, 10 if D else 6)


def flood(m, d, D):
    n = 12 if D else 6
    block(m, 0, 0, 0, .692, .14, .692, 'dark')
    m.cyl(.19, .111, 1.24, n, 'plastic', .018)
    m.cyl(.089, 1.192, 5.294, n, 'metal', .007)
    block(m, 0, 4.994, 0, 2.06, .604, .35, 'dark', .031, 2 if D else 1)
    for i in range(4):
        x = (i-1.5)*.48
        block(m, x, 5.051, -.153, .461, .475, .127, 'metal', .014)
        block(m, x, 5.091, -.205, .378, .395, .084, 'glow', .019)
    if D:
        for i in range(14):
            block(m, (i-6.5)*.14, 5.061, .194, .067, .483, .102, 'metal')
