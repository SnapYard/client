"""The figure with few triangles, for people of whom there are thousands, or who are only seen small or through a window: the
crowds (supporters.py), the staff of the stadium and the crews of the machines. Everything is cut down from figure.py and
figure_hands.py and measured by figure_body.py, standing on the ground and facing -z as they do.

There are three levels, and each is a plainer copy of the one before, so that the outline holds while the detail goes:
NEAR has fingers, snaps and soles, MIDDLE a hand with a thumb, and FAR is for somebody 20 pixels tall.
A part takes its colors by name from `wear`; `paint` sets one of them on the mesh and gives the material for it."""
from kit import Matrix, Vector, bmesh, math
from figure_body import CHIN, CROWN, DEPTH, FLAT, HEAD, HIP, JAW, REACH, SHOULDER, SIDE, SPLAY, WIDTH, WRIST, around, between, rounding
from figure_shapes import HEXAGON, OCTAGON
from parts_shared import at, rot

NEAR, MIDDLE, FAR = range(3)
BOX = [(1, -1), (1, 1), (-1, 1), (-1, -1)]
CHEST = [(FLAT, -1), (1, -SIDE), (1, SIDE), (FLAT, 1), (-FLAT, 1), (-1, SIDE), (-1, -SIDE), (-FLAT, -1)]
SOLE = [(.78, -1), (1, -.8), (1, .84), (.76, 1), (-.76, 1), (-1, .84), (-1, -.8), (-.78, -1)]
# Seen from above, the corners of a head with eight sides. Evenly spaced ones would make it round.
CORNERS = [math.radians(a) for a in (33, 63, 117, 147, 213, 243, 297, 327)]
ELBOW = .2  # how far down the arm


def aim(joint, along, palm, down=0):
    """The frame of an arm that points `along` from a joint, which is that far down it. The palm of its hand faces `palm`."""
    y = -Vector(along).normalized()
    z = -Vector(palm)
    z = (z - y * z.dot(y)).normalized()
    x = y.cross(z)
    o = Vector(joint) + y * down
    return Matrix(((x.x, y.x, z.x, o.x), (x.y, y.y, z.y, o.y), (x.z, y.z, z.z, o.z), (0, 0, 0, 1)))


class Bystander:
    def __init__(self, mesh, paint, wear, level, at=None, seg=24, plain=False, crisp=False):
        """`seg` is how many sides a head has that is NEAR, `plain` saves the cut edges of the limbs, and
        `crisp` spends a little more on somebody who is MIDDLE and stands alone: more sides, each shaded by itself."""
        self.seg, self.plain, self.crisp = seg, plain, crisp
        self.mesh, self.paint, self.wear, self.level = mesh, paint, wear, level
        self.at = at or Matrix.Identity(4)

    # ---------------------------------------------------------------- shapes

    def rings(self, zone, rings, M=None, cut=0, base=False, top=True, flat=False):
        """Joins rings of points from the lowest up. `cut` bevels the edges, and `flat` shades each side by itself."""
        if self.plain and zone != 'shirt': cut, flat = 0, False
        b = bmesh.new()
        rows = [[b.verts.new(p) for p in r] for r in rings]
        for p, q in zip(rows, rows[1:]):
            for i in range(len(p)):
                j = (i + 1) % len(p)
                if len(q) == 1: b.faces.new((p[i], q[0], p[j]))
                else: b.faces.new((p[i], q[i], q[j], p[j]))
        if base: b.faces.new(rows[0])
        if top and len(rows[-1]) > 2: b.faces.new(rows[-1][::-1])
        if cut:
            edges = [e for e in b.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > .2]
            bmesh.ops.bevel(b, geom=edges, offset=cut, segments=1, profile=.5, affect='EDGES', clamp_overlap=True)
        self.mesh.add(b, self.paint(self.wear.get(zone, zone)), self.at @ (M or Matrix.Identity(4)), smooth=not flat)

    def loft(self, zone, rows, sides=BOX, M=None, **how):
        """An outline seen from above through each (y, half width, half depth, z). A width of 0 is a point."""
        self.rings(zone, [
            [Vector((x * w, y, z * d + (o[0] if o else 0))) for x, z in (sides if w else sides[:1])] for y, w, d, *o in rows
        ], M, **how)

    def skull(self, zone, rows, seg=0, M=None, **how):
        """Around the head: (y, how much wider than the head it is there)."""
        turns = [i * math.tau / seg for i in range(seg)] if seg else self.turns()
        self.rings(zone, [
            [Vector((math.sin(a) * around(a, y) * k, y, -math.cos(a) * around(a, y) * k)) for a in turns] for y, k in rows
        ], M, **how)

    def turns(self):
        return [i * math.tau / self.seg for i in range(self.seg)] if self.level == NEAR else CORNERS

    def tapered(self, zone, back, front):
        """From an edge to a side with four corners: a thigh seen from afar. Open below."""
        b = bmesh.new()
        (l, r), (right, left, under_l, under_r) = map(b.verts.new, back), map(b.verts.new, front)
        for f in ((l, r, right, left), (left, right, under_r, under_l), (r, under_r, right), (l, left, under_l)): b.faces.new(f)
        self.mesh.add(b, self.paint(self.wear.get(zone, zone)), self.at)

    def edge(self, zone, ring, half, y, M):
        """From a ring of three points down to an edge, like a hand seen from afar."""
        b = bmesh.new()
        front, right, left = (b.verts.new(p) for p in ring)
        p, q = b.verts.new((half, y, -.02)), b.verts.new((-half, y, -.02))
        for f in ((p, front, right), (p, right, left, q), (q, left, front, p)): b.faces.new(f)
        self.mesh.add(b, self.paint(self.wear.get(zone, zone)), self.at @ M)

    def patch(self, zone, points):
        """One flat side alone, its corners counted against the clock."""
        b = bmesh.new()
        b.faces.new([b.verts.new(p) for p in points])
        self.mesh.add(b, self.paint(self.wear.get(zone, zone)), self.at)

    def strip(self, zone, heights, a, b, off=.004):
        """A band up the chest between two places of its outline: 0 is the middle, 1 the corner and 2 the side."""
        def place(u, y, s):
            w, d = between(WIDTH, y) + off, between(DEPTH, y) + off
            x, z = (u * FLAT, 1) if u <= 1 else (FLAT + (u - 1) * (1 - FLAT), 1 - (u - 1) * (1 - SIDE))
            return s * x * w, y, -z * d
        for s in (-1, 1):
            for y0, y1 in zip(heights, heights[1:]):
                points = [place(a, y0, s), place(a, y1, s), place(b, y1, s), place(b, y0, s)]
                self.patch(zone, points if s > 0 else points[::-1])

    # ---------------------------------------------------------------- the parts

    def head(self, top=1.47, seg=0):
        """As far up as `top`, for hair or a hat goes over it. Zones: face, skin."""
        k = rounding(JAW)
        if self.level == FAR:
            self.loft('face', [(CHIN - .03, .16, .15), (1.45, HEAD[0] * 1.14, HEAD[1] * 1.06)], top=False)
            return
        ys = (1.2, 1.27, 1.35, top) if self.level == NEAR or seg else (1.24, top)
        self.skull('face', [(CHIN if self.level == NEAR else 1.125, k * .72), (JAW, k)][self.level == MIDDLE and not seg:] + [(y, max(.93, rounding(y))) for y in ys], seg, top=False)
        if self.level == NEAR:
            for s in (-1, 1):
                M = at(s * (HEAD[0] - .012), 1.305, .008) @ rot('Z', s * -88)
                self.loft('skin', [(0, .052, .056), (.026, .05, .054), (.04, .036, .039)], [(x * .87, z) for x, z in HEXAGON], M)

    def face(self, x, y):
        """A frame on the front of the head whose -z axis points out of the face."""
        a = math.asin(max(-1, min(1, x / HEAD[0])))
        for _ in range(6): a += (x - math.sin(a) * self.wide(a, y)) / HEAD[0]
        r = self.wide(a, y)
        return at(math.sin(a) * r, y, -math.cos(a) * r) @ rot('Y', -math.degrees(a) * .25) @ rot('X', -5)

    def wide(self, a, y): return around(a, y) * max(.93, rounding(y))

    def torso(self, belt=True):
        """Zones: shirt, collar, belt, trousers, dark. A plain one ends at the waist."""
        def row(y): return y, between(WIDTH, y), between(DEPTH, y)
        if self.level == FAR:
            self.loft('shirt', [(.6, .165, .13), (1.09, .25, .155)])
            return
        if self.crisp:
            self.loft('shirt', [row(.75), row(.985), row(1.035), row(1.09)], CHEST, top=False, flat=True)
            self.loft('collar', [(1.066, .142, .118), (1.136, .184, .16)], OCTAGON, flat=True)
            self.loft('trousers', [(.575, .12, .098), (.66, .194, .15), (.74, .165, .127)], HEXAGON, top=False, flat=True)
            self.loft('belt', [(.7, .181, .139), (.76, .181, .139)], CHEST, top=False, flat=True)
            return
        if self.level == MIDDLE:
            self.loft('shirt', [row(.76) if belt else (.6, .165, .13), (1, .234, .155), (1.09, .15, .115)], top=False)
            if belt: self.loft('belt', [(.6, .15, .12), (.77, .176, .134)], top=False)
            self.loft('collar', [(1.07, .13, .11), (1.138, .178, .154)])
            return
        self.loft('shirt', [row(.75), row(.985), row(1.035), row(1.09)], CHEST, cut=.012)
        self.loft('collar', [(1.066, .142, .118), (1.13, .184, .16)], OCTAGON, top=False)
        self.loft('dark', [(1.13, .184, .16), (1.134, .17, .147)], OCTAGON)
        if self.plain: return
        self.loft('trousers', [(.575, .12, .098), (.622, .19, .149), (.698, .194, .152), (.732, .165, .127)], HEXAGON, flat=True)
        self.loft('belt', [(.708, .179, .137), (.759, .179, .137)], CHEST, flat=True)

    def thigh(self, s, M=None, low=.27, pad=.4):
        """Standing, unless `M` turns it at the hip. Zones: trousers, knee."""
        M = (M or Matrix.Identity(4)) @ at(s * .118, 0, 0)
        if self.level == NEAR:
            self.loft('trousers', [(low, .084, .094), (.47, .074, .086), (.62, .076, .088), (.665, .05, .06)], OCTAGON, M, cut=.01, base=True)
            self.loft('knee', [(-.05, .056, .03), (-.03, .066, .046), (.03, .062, .046), (.05, .046, .03)], OCTAGON, M @ at(0, pad, -.074))
        else:
            self.loft('trousers', [(low, .084, .094), (.63, .076, .088)], OCTAGON if self.crisp else BOX, M, top=False, base=low > .28, flat=self.crisp)

    def boot(self, s, M=None):
        """Boxed: a thick sole, a square toe and a tall shaft that opens at the top. Zones: boots, rim, toe, sole."""
        M = (M or Matrix.Identity(4)) @ at(s * .136, 0, 0) @ Matrix.Diagonal((1.06, 1.12, .95, 1))
        if self.crisp:
            self.loft('boots', [(0, .118, .186, -.045), (.1, .115, .18, -.047), (.135, .107, .128, -.002), (.267, .125, .134, .004)], SOLE, M, flat=True)
            return
        if self.level == MIDDLE:
            self.loft('boots', [(0, .116, .184, -.045), (.115, .112, .15, -.02), (.267, .124, .132, .004)], M=M)
            return
        self.loft('sole', [(0, .119, .186, -.045), (.036, .119, .186, -.045)], SOLE, M, base=True)
        self.loft('boots', [(.034, .114, .18, -.047), (.098, .115, .18, -.047), (.132, .106, .128, -.002), (.225, .115, .126, .004)], SOLE, M, cut=.01, top=False)
        self.loft('rim', [(.222, .127, .136, .004), (.267, .127, .136, .004)], SOLE, M, base=True, flat=True)
        self.loft('toe', [(.05, .121, .06, -.174), (.09, .121, .06, -.174), (.107, .106, .048, -.169)], [(.78, -1), (1, -.55), (1, 1), (-1, 1), (-1, -.55), (-.78, -1)], M, flat=True)

    def arm(self, s, upper=None, fore=None, wrist=None, closed=False, bare=False):
        """Hanging, unless it is given the frames (see `aim`) of its upper half, its lower half and its hand. The thumb is on the
        side of `s`. With `bare` something else is in place of the hand. Zones: sleeve, cuff, snap, glove, wrist."""
        upper = upper or at(s * SHOULDER[0], SHOULDER[1], 0) @ rot('Z', s * SPLAY)
        fore = fore or upper
        wrist = wrist or fore
        if self.level == FAR:
            # One straight piece with three sides, along `upper`, and a flat hand unless the hand is hidden.
            three = [(0, -1), (1, .8), (-1, .8)]
            self.loft('sleeve', [(-.33, .1, .09), (.05, .072, .072)], three, upper, base=bare, top=False)
            if not bare: self.edge('glove', [Vector((x * .09, -.33, z * .08)) for x, z in three], .055, -.63, upper)
            return
        if self.level == MIDDLE:
            sides = HEXAGON if self.crisp else BOX
            self.loft('sleeve', [(-.21, .056, .06), (.05, .088, .094)], sides, upper, flat=self.crisp)
            self.loft('sleeve', [(-.31, .098, .102), (-.17, .058, .062)], sides, fore, base=True, top=self.crisp is False, flat=self.crisp)
        else:
            self.loft('sleeve', [(-.21, .058, .062), (-.08, .062, .068), (-.045, .088, .096), (.04, .088, .096), (.082, .056, .062)], OCTAGON, upper, cut=.01)
            self.loft('snap', [(.08, .05, .05), (.102, .05, .05), (.112, .036, .036)], [(x * .87, z) for x, z in HEXAGON], upper @ rot('Z', -90 * self.out(upper)))
            self.loft('sleeve', [(-.29, .096, .1), (-.225, .09, .094), (-.165, .056, .06)], OCTAGON, fore, flat=True)
            self.loft('cuff', [(-.318, .1, .104), (-.282, .1, .104)], OCTAGON, fore, base=True, flat=True)
        if not bare: self.hand(s, wrist, closed)

    def out(self, M):
        """Which side of an arm's frame is away from the body."""
        return 1 if M[0][0] * M[0][3] > 0 else -1

    def hand(self, s, M, closed):
        """A work glove with a wide cuff: open with four fingers and the thumb apart, or closed around a handle along x."""
        if self.level == MIDDLE:
            rows = [(-.55, .066, .056, -.01), (-.31, .08, .08)] if closed else [(-.64, .058, .024, -.02), (-.31, .08, .07)]
            self.loft('glove', rows, M=M, base=True, top=False)
            if not closed: self.rings('glove', [[Vector((s * x, y, z)) for x, y, z in ((.05, -.38, -.045), (.05, -.5, 0), (.05, -.38, .03))][::s], [Vector((s * .115, -.515, -.045))]], M)
            return
        G = M @ at(0, -REACH, -.01)
        self.loft('wrist', [(.07, .078, .082), (.125, .09, .094), (.156, .099, .104)], OCTAGON, G, flat=True)
        if closed:
            self.loft('glove', [(-.05, .066, .05, .012), (-.03, .072, .056, .008), (.04, .073, .056, .006), (.085, .062, .062, .004)], OCTAGON, G, base=True, cut=.008)
            for x in (-.0525, -.0175, .0175, .0525):
                self.loft('glove', [(-.052, .0165, .03, -.05), (-.02, .0165, .04, -.052), (.036, .0165, .026, -.05)], M=G @ at(x, 0, 0), base=True)
            self.loft('glove', [(-.05, .02, .02), (.05, .024, .022)], M=G @ at(s * .02, .03, -.09) @ rot('Z', -s * 62), base=True)
            return
        self.loft('glove', [(-.05, .066, .027, .026), (-.036, .074, .032, .024), (.02, .075, .038, .018), (.085, .058, .056, 0)], OCTAGON, G, base=True, flat=True)
        for i, x in enumerate((-.0525, -.0175, .0175, .0525)):
            long = (.09, .104, .1, .078)[3 - i if s > 0 else i]
            rows = [(-.05 - long, .0135, .015, -.012), (-.05 - long * .5, .0165, .02, .01), (-.045, .0165, .0215, .022)]
            self.loft('glove', rows, M=G @ at(x, 0, 0) @ rot('Z', x * 60), base=True, top=False)
        self.loft('glove', [(-.125, .015, .017, -.02), (-.075, .022, .023, -.012), (0, .027, .027)], M=G @ at(s * .036, .045, -.012) @ rot('Z', s * 38), base=True)
