"""Seated figures for Blitz Bay and Rivet Works. +Z faces the action.
One material per figure. The alpha byte records a rigid joint and a paint slot.
Their bodies are the figure's own, made plainer by bystanders.py, and sit DROP lower than it stands. All three viewing distances
share the seat, shoulder and head pivots. The shader that moves them has the same places in src/render/supporters/seated.ts:
tests/supporters.test.ts compares the two."""
from kit import Mesh, Matrix, Vector, math, srgb
from bystanders import BOX, FAR, MIDDLE, NEAR, SOLE, Bystander, aim
from figure_body import HIP, SHOULDER
from parts_shared import at, rot

FIXED, SHIRT, TRIM, SKIN, FACE, HAIR, PRINT, BADGE, CLUB, SCARF, FOAM, FLAG = range(12)
LAP, BODY, HEAD, LEFT, RIGHT, BOTH, CLAP_L, CLAP_R, SHINS, REST, PROP = range(11)
NAVY = 0x203359
RUBBER = 0x112039
ICE = 0xFAFBF6
WHITE = 0xFFFFFF
PAINT = 'supporter'
VARIETY = [
    ('cap', 'punch'), ('knit', 'scarf'), ('curls', 'clap'), ('braid', 'wave'),
    ('phones', 'mitt'), ('bun', 'clap'), ('crew', 'wave'), ('puffs', 'flag'),
    ('backwards', 'clap'), ('swoop', 'punch'), ('helmet', 'flag'), ('band', 'scarf')
]
# How much lower than on the ground a figure sits, where its knees are and how high its soles, from the seat up and forward.
DROP = .525
KNEE, SOLES = (.075, .26), -.25
# The middle and the size of what is printed on: how high, how wide and how tall. A flag hangs inward from its pole.
FACES, SHIRTS, BADGES = (.78, .428, .335), (.398, .288, .288), (1.0, .117, .117)
SCARVES, FOAMS, FLAGS = (1.025, .75, .188), (1.05, .239, .239), (1.328, .413, .283)
MITT, POLE = (.4, .13), (.4, .25)


def move(x, y, z):
    return Matrix.Translation((x, y, z))


def tilt(a):
    return Matrix.Rotation(a, 4, 'Z')


class Fan(Mesh):
    def __init__(self, level, kind, works):
        super().__init__()
        self.inside = True
        self.near, self.far = level == 0, level == 2
        self.works = works
        self.hat, self.pose = VARIETY[kind]
        self.joint = LAP
        # Whoever claps or waves does it with bare hands.
        bare = self.pose in ('clap', 'wave')
        wear = dict(face=FACE, skin=SKIN, shirt=PRINT, collar=TRIM, belt=CLUB, trousers=NAVY, knee=CLUB, dark=RUBBER, sole=RUBBER,
                    boots=ICE, rim=CLUB, toe=ICE, sleeve=SHIRT, cuff=TRIM, snap=ICE, glove=SKIN if bare else TRIM, wrist=CLUB)
        self.body = Bystander(self, self.dye, wear, level, move(0, -DROP, 0) @ rot('Y', 180))
        self.limbs = Bystander(self, self.dye, wear, level)

    def dye(self, slot):
        self.ink(slot)
        return PAINT

    def ink(self, slot):
        color, paint = (slot, FIXED) if slot > 15 else (WHITE, slot)
        self.tint = (*srgb(color), (16*self.joint + paint)/255)

    def brick(self, c, x, y, z, w, h, d, bevel=0, angle=0):
        self.ink(c)
        self.box(-w/2, w/2, -h/2, h/2, -d/2, d/2, PAINT, bevel if self.near else 0,
                 seg=1, matrix=move(x, y, z) @ tilt(angle), no_bottom=self.far)

    def knob(self, c, x, y, z, w, h, d):
        self.ink(c)
        self.ball(.5, PAINT, move(x, y, z) @ Matrix.Diagonal((w, h, d, 1)), seg=9, rings=5)


    def uniform(self):
        b = self.body
        sit = at(0, HIP[1], 0) @ rot('X', 90) @ at(0, -HIP[1], 0)
        planted = at(0, SOLES + DROP, -KNEE[1])
        for s in (-1, 1):
            self.joint = LAP
            b.thigh(s, sit, .29, .345)
            self.joint = SHINS
            b.boot(s, planted)
        self.joint = BODY
        b.torso(belt=self.near)
        if not self.near: return
        b.strip(CLUB, (.765, .985, 1.03), 1.08, 1.92)
        if self.works and self.hat in ('cap', 'helmet', 'bun', 'crew', 'phones'):
            b.strip(NAVY, (.762, .985, 1.035), .56, .9, .009)
            b.strip(TRIM, (.95, .985, .992), .52, .94, .014)
            b.strip(0xDCA24C, (.86, .895), .64, .82, .014)
        else:
            b.strip(ICE, (1.0, 1.034, 1.07), .5, .95, .006)

    def shell(self, c, rows, top=True):
        self.body.skull(c, rows, top=top)

    def crown(self, c, low, high, k=1.07):
        """What covers the head, from a height on the standing figure up."""
        if self.near:
            rise = high - low
            self.shell(c, [(low, k), (low + rise * .35, k * .99), (low + rise * .65, k * .87), (low + rise * .87, k * .63), (high, k * .3)])
        else: self.shell(c, [(low, k + .01), (high - .02, k * .8)])

    def slab(self, c, y, tall, rows):
        """Flat, with corners cut: outlines (half width, from, to) seen from above, all of one height."""
        w, a, b = rows
        self.body.loft(c, [(y, w, (b - a) / 2, -(a + b) / 2), (y + tall, w * .97, (b - a) / 2, -(a + b) / 2)],
                       [(.62, -1), (1, -.45), (1, 1), (-1, 1), (-1, -.45), (-.62, -1)] if self.near else BOX, base=self.near, flat=self.near)

    def face(self):
        h = self.hat
        self.joint = HEAD
        self.body.head()
        if h in ('cap', 'backwards', 'helmet'):
            hard = h == 'helmet' and self.works
            front = -1 if h == 'backwards' else 1
            self.crown(0xFFB21B if hard else CLUB, 1.43, 1.66, 1.08)
            if hard and self.near:
                self.shell(0xFFBF12, [(1.422, 1.12), (1.428, 1.24), (1.45, 1.24), (1.456, 1.12)], False)
                self.brick(0xFFCC44, 0, 1.066, 0, .1, .07, .34, .02)
            a, b = (.12, .39) if front > 0 else (-.38, -.12)
            self.slab(TRIM, 1.425, .03, (.2, a, b))
            if self.near:
                self.brick(BADGE, 0, BADGES[0], .222, .129, .1, .03, .009)
                self.brick(HAIR, 0, .82, -.135, .4, .2, .17, .046)
        elif h == 'knit':
            self.crown(SHIRT, 1.41, 1.63, 1.1)
            if self.near:
                self.shell(TRIM, [(1.4, 1.12), (1.41, 1.17), (1.47, 1.18), (1.48, 1.12)], False)
                self.shell(CLUB, [(1.5, 1.115), (1.53, 1.1)], False)
                # It flops to one side: nothing stands on the middle of a head.
                self.knob(ICE, .1, 1.09, -.1, .17, .14, .17)
        else:
            self.crown(HAIR, 1.41, 1.59 if h == 'crew' else 1.635)
            self.brick(HAIR, 0, .8, -.135, .43, .3, .21, .062)
            if h == 'phones':
                for k in (-1, 1):
                    self.brick(CLUB, .25*k, .79, 0, .09, .2, .164, .036)
                    if self.near:
                        self.brick(RUBBER, .27*k, .96, 0, .036, .22, .076, .013)
                        self.brick(TRIM, .298*k, .79, 0, .02, .12, .1, .008)
                if self.near:
                    self.brick(RUBBER, 0, 1.075, 0, .5, .045, .078, .018)
            if h in ('band', 'crew', 'braid'):
                self.shell(TRIM, [(1.39, 1.1), (1.46, 1.115)] if self.near else [(1.4, 1.11), (1.46, 1.12)], False)
            if h == 'puffs':
                for s in (-1, 1): self.knob(HAIR, .225*s, 1.03, -.09, .24, .24, .24)
            elif h == 'bun':
                self.knob(HAIR, 0, 1.03, -.235, .23, .22, .2)
                if self.near: self.brick(TRIM, 0, 1.0, -.19, .17, .15, .06, .02)
            elif h == 'braid' and self.near:
                for s in (-1, 1):
                    for j in range(4):
                        self.knob(HAIR, (.235+.009*(j%2))*s, .77-.08*j, .05+.05*j, .11, .13, .12)
                    self.brick(TRIM, .24*s, .47, .22, .09, .05, .08, .014)
            if h in ('band', 'swoop', 'bun'):
                self.brick(HAIR, -.043, .965, .165, .4, .11, .13, .04, .2)
            if self.near and h == 'curls':
                for j in range(9):
                    a = j*math.tau/9
                    self.knob(HAIR, .235*math.cos(a), .97+.02*(j%2), .2*math.sin(a), .17, .19, .17)
                self.knob(HAIR, 0, 1.05, 0, .4, .16, .36)

    def reach(self, k):
        """Where the arm bends, the middle of the hand, where the hand points, what its palm faces and its thumb."""
        if self.pose == 'clap':
            # With the arms still apart: the shader brings the hands together.
            return (.37*k, .335, .13), (.3*k, .345, .385), (.3*k, .66, .6), (-.765*k, 0, .644), (-.64*k, .3, -.76)
        if self.pose == 'scarf':
            return (.375*k, .645, .085), (.37*k, .91, .2), (0, 1, .1), (0, 0, 1), (-k, 0, 0)
        if k == 1 and self.pose == 'flag':
            return (.385, .57, .165), (POLE[0], .765, POLE[1] + .02), (0, .25, 1), (-1, 0, 0), (0, 1, 0)
        if k == 1 or self.pose == 'wave':
            return (.385*k, .655, .05), (.405*k, .92, .12), (.03*k, 1, .1), (0, 0, 1), (-k, 0, 0)
        return (.385*k, .3, .045), (.235*k, .222, .245), (-.25*k, -.05, 1), (0, -1, 0), (-k, 0, 0)

    def arm(self, k):
        pose = self.pose
        clap, scarf = pose == 'clap', pose == 'scarf'
        up = pose in ('wave', 'scarf') or k == 1
        self.joint = (CLAP_R if k == 1 else CLAP_L) if clap else (RIGHT if k == 1 else LEFT)
        if scarf: self.joint = BOTH
        elif not clap and not up: self.joint = REST
        elif k == 1 and pose in ('mitt', 'flag'): self.joint = PROP
        a = Vector((SHOULDER[0]*k, SHOULDER[1]-DROP, 0))
        elbow, grip, along, palm, thumb = map(Vector, self.reach(k))
        held, foam = scarf or self.joint == PROP, k == 1 and pose == 'mitt'
        if self.far:
            self.limbs.arm(1, aim(a, grip-a, palm), bare=self.joint == REST or foam)
        else:
            fore = aim(elbow, grip-elbow, palm, .2)
            joint = fore @ Vector((0, -.35, 0))
            hand = aim(joint, along, palm, .35)
            s = 1 if (hand.to_3x3() @ Vector((1, 0, 0))).dot(thumb) > 0 else -1
            self.limbs.arm(s, aim(a, elbow-a, palm), fore, hand, held, foam)
        if k == 1: self.carry()

    def carry(self):
        far, near = self.far, self.near
        if self.pose == 'scarf':
            y = SCARVES[0]
            self.brick(SCARF, 0, y, .268, .862, .182, .06, .019)
            if far: return
            for s in (-1, 1):
                self.brick(TRIM, .385*s, y-.045, .264, .088, .267, .075, .019)
                if near:
                    self.brick(ICE, .385*s, y-.106, .262, .091, .042, .08, .007)
                    self.brick(CLUB, .385*s, y-.158, .264, .092, .062, .05, .012)
        elif self.pose == 'mitt':
            x, z = MITT
            self.brick(FOAM, x, FOAMS[0], z, .234, .393 if far else .294, .137, .045)
            if far: return
            self.brick(TRIM, x-.06, 1.27, z-.003, .086, .221, .119, .028, .02)
            self.brick(TRIM, x-.135, 1.05, z-.004, .085, .163, .123, .025, .36)
            self.brick(CLUB, x, .87, z-.02, .2, .14, .15, .013)
            if near:
                for i in range(3): self.brick(FOAM, x-.004+i*.052, 1.2, z+.03, .046, .05, .1, .012)
        elif self.pose == 'flag':
            x, z = POLE
            self.brick(ICE, x, 1.09, z, .05 if far else .028, .87, .05 if far else .03, .007)
            if near:
                self.knob(TRIM, x, 1.529, z, .064, .063, .065)
                self.flag()
            else:
                self.brick(FLAG, x-.206, FLAGS[0], z, .411, .28, .026)

    def flag(self):
        # Give the fabric edges to ripple around. The right edge stays on the pole.
        self.ink(FLAG)
        for k in (-1, 1):
            for i in range(7):
                x = POLE[0]-i*.068
                pair = [self.bm.verts.new((x, y, POLE[1] + .007*k)) for y in (1.188, 1.468)]
                if i:
                    points = [prev[0], prev[1], pair[1], pair[0]]
                    face = self.bm.faces.new(points if k > 0 else points[::-1])
                    face.material_index = self.slot(PAINT)
                    for loop in face.loops: loop[self.col] = self.tint
                prev = pair

    def distant(self):
        # The silhouette still has a broad brow, a narrow waist, moving arms and a hat at 20 pixels tall.
        b = self.body
        # Both thighs in one, open below, and both boots.
        self.joint = LAP
        w, y, z = .2, HIP[1], KNEE[1]
        b.tapered(NAVY, [(-w, y+.085, 0), (w, y+.085, 0)], [(w, y+.085, -z-.09), (-w, y+.085, -z-.09), (-w, y-.09, -z-.09), (w, y-.09, -z-.09)])
        self.joint = SHINS
        b.loft(ICE, [(0, .245, .2, -.045), (.26, .265, .145)], M=at(0, SOLES + DROP, -z), top=False)
        self.joint = BODY
        b.torso()
        self.joint = HEAD
        b.head()
        c = CLUB if self.pose != 'clap' else HAIR
        rows = [(1.41, .275, .235), (1.59, .2, .165)] if self.pose in ('punch', 'mitt', 'flag') else [(1.42, .27, .228), (1.565, 0, 0)]
        b.loft(c, rows)
        self.arm(-1)
        self.arm(1)


def supporters(works):
    for level in range(3):
        choices = range(len(VARIETY)) if level < 2 else [0, 1, 2, 3, 4, 7]
        for number, kind in enumerate(choices):
            f = Fan(level, kind, works)
            if f.far:
                f.distant()
            else:
                f.uniform()
                f.face()
                f.arm(-1)
                f.arm(1)
            name = ('works' if works else 'bay') + f'Fan{level}_{number}'
            f.finish(name, tinted=True, ao=level == 0, samples=18, reach=.28)
