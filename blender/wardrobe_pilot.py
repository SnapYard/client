"""The Cinder Pier pilot's peaked cap and life jacket."""
from wardrobe_shapes import *
from wardrobe_seat import base, seat, stiff


def anchor(m, frame):
    # On a dark enamel disc, with tiny flukes and the ring at the top.
    m.torus(.011, .0049, 14, 6, 'gold', frame @ at(0, .033, 0) @ FLIP)
    m.box(-.005, .005, -.041, .024, -.005, .005, 'gold', .002, matrix=frame)
    m.box(-.026, .026, .006, .016, -.005, .005, 'gold', .002, matrix=frame)
    sweep(m, [(-.039,-.014,0),(-.026,-.03,0),(0,-.038,0),(.026,-.03,0),(.039,-.014,0)],
          [.006,.005], 8, 'gold', frame, n=3)
    for s in (-1, 1):
        plate(m, [(s*.047,-.03),(s*.043,-.001),(s*.021,-.014)], .009, 'gold', frame, .0016)


@item('head/skipper', 'head')
def peaked(m, _b):
    loft(m, [(1.509,.215,.219),(1.539,.24,.248,-.01),(1.61,.255,.265,-.014),
             (1.646,.245,.258,-.014),(1.665,.206,.221,-.013),(1.676,.112,.117,-.01)], n=2.15, bevel=.008)
    m.zone = 'trim'
    m.cyl(.217, 1.455, 1.539, 42, bevel=.005)
    m.cyl(.222, 1.518, 1.533, 42, 'gold', .003)
    m.torus(.216, .006, 42, 6, 'dark', at(0,1.457,0))
    # The peak broadens past the temples, dipping at the corners.
    b = bmesh.new()
    grid = []
    for r in (0, .18, .46, .8, 1):
        row = []
        for i in range(-12,13):
            theta = i * math.pi / 26
            c = math.cos(theta)
            # At its ends it runs into the band.
            k = r * min(1, 1.6*c) ** .7
            row.append(b.verts.new((math.sin(theta)*(.204+.02*k),
                                    1.486 - (.044-.013*c)*k - .012*(1-c),
                                    -c*(.197+.158*k))))
        grid.append(row)
    for p,q in zip(grid,grid[1:]):
        for i in range(len(p)-1):
            b.faces.new((p[i],p[i+1],q[i+1],q[i]))
    bmesh.ops.solidify(b,geom=b.faces[:],thickness=.013)
    soften(b,.004)
    m.add(b,'dark')
    # Braided band and two side buttons.
    for h in (1.47,1.482):
        sweep(m,[tuple(polar(.222,h+.024*abs(a/80)**2,a)) for a in range(-80,81,16)],
              [.005,.005],8,'gold',n=2)
    for s in (-1,1):
        T = seat(m, facing(.222,1.496,s*82), 'y')
        with stiff(m): m.cyl(.023,-.008,.01,16,'gold',.003,T)
        for i in range(3):
            plate(m, [(-.012,0),(0,.007),(.012,0),(0,-.007)], .005, 'gold',
                  at(s*(.096+i*.031),1.462-.006*i,-.264+.032*i) @ rot('Y',s*29) @ rot('X',69),.001)
    face = seat(m, at(0,1.578,-.279))
    with stiff(m):
        m.cyl(.075,-.05,.006,28,'gold',.004,face@FLIP)
        m.cyl(.064,0,.011,28,'trim',.003,face@FLIP)
        anchor(m,face@at(0,0,-.015)@scale(1.08,1.08,1.08))


@item('chest/lifejacket','torso')
def lifejacket(m,_b):
    """Two separate flotation panels, adjustable webbing, clasp and reflector strips."""
    # The panel behind is pressed flat, so that a cape hangs over it.
    shaped = m.carry
    def flat(v):
        p = shaped(v)
        return Vector((p.x, p.y, min(p.z, .13 + (p.z - .13) * .4)))
    m.carry = flat
    m.zone = 'trim'
    with stiff(m): base(m)
    m.zone = 'main'
    m.box(-.187,.187,.79,1.127,.113,.204,bevel=.027,seg=3)
    for s in (-1,1):
        # Raised shoulder pads slope away from the neckline.
        x=s*.129
        m.box(x-.066,x+.066,1.092,1.183,-.15,.169,bevel=.026,seg=3)
        m.box(x-.069,x+.069,.986,1.149,-.209,-.113,bevel=.022,seg=3)
        m.box(x-.092,x+.092,.89,1.034,-.203,-.117,bevel=.023,seg=3)
        m.box(x-.102,x+.102,.759,.9,-.193,-.133,bevel=.019,seg=3)
        m.box(x-.051,x+.051,1.034,1.084,-.217,-.201,'white',.005)
        m.box(x-.046,x+.046,.999,1.018,-.216,-.201,'steel',.004)
        m.box(x-.043,x+.043,1.043,1.114,.197,.212,'white',.006)
        m.box(x-.043,x+.043,.999,1.026,.197,.212,'steel',.004)
        for y in (.846,.931):
            m.box(s*.208-.023,s*.208+.023,y-.015,y+.015,-.201,-.189,'trim',.004)
    for y,d in ((.837,.21),(.948,.217)):
        loft(m,[(y-.018, .258, d), (y+.018,.254,d)], n=6,seg=40,mat='trim',bevel=.004)
        m.box(-.046,.046,y-.034,y+.034,-d-.023,-d+.004,'dark',.008)
        m.box(-.026,.026,y-.018,y+.018,-d-.027,-d-.019,'gold',.003)
    # A badge that is still legible when swimming away from the camera.
    plate_at = seat(m, at(0,1.045,.212)@rot('Y',180))
    with stiff(m):
        m.cyl(.066,-.02,.007,28,'trim',.003,plate_at@FLIP)
        m.torus(.064,.005,28,6,'gold',plate_at@at(0,0,-.006)@FLIP)
        anchor(m,plate_at@at(0,0,-.01)@scale(1.1,1.1,1.1))
