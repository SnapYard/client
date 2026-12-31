"""The gears and open-end wrench in Settings. Same plastic and lights as the logo."""
import math
import bpy
from mathutils import Vector
import title as T


def parts(kit, shoot, out):
    gold = T.plastic('cog', 0xFFB916)
    blue = T.plastic('tooth', 0x2288FF)
    red = T.plastic('pin', 0xF33A27)
    ink = T.plastic('ring', 0x143670)
    steel = T.plastic('steel', 0xC0DCFC)
    white = T.plastic('rim', 0xF3FBFF)

    def profile(path, center, thick, mat, bevel, hole=0, angle=0):
        n = len(path)
        x, y, z = center
        base = [(a, b, k) for k in (-thick / 2, thick / 2) for a, b in path]
        faces = []
        for i in range(n):
            j = (i + 1) % n
            faces.append((i, j, j + n, i + n))
        if hole:
            base.extend([(hole * v.x, hole * v.y, h)
                         for h in (-thick / 2, thick / 2)
                         for a, b in path for v in [Vector((a, b)).normalized()]])
            for i in range(n):
                j = (i + 1) % n
                faces.extend([(n+i,n+j,3*n+j,3*n+i), (j,i,2*n+i,2*n+j), (2*n+j,2*n+i,3*n+i,3*n+j)])
        else:
            faces.extend([tuple(reversed(range(n))), tuple(range(n, 2*n))])
        mesh = bpy.data.meshes.new('part')
        mesh.from_pydata(base, [], faces)
        mesh.materials.append(mat)
        part = kit.put(mesh, (x,y,z), bevel)
        part.rotation_euler[2] = math.radians(angle)

    def circle(x, y, z, r, thick, mat, hole=0):
        profile([(r * math.cos(t * math.tau/64), r * math.sin(t * math.tau/64)) for t in range(64)],
                (x,y,z), thick, mat, .029, hole)

    def gear(x, y, z, r, teeth, phase, mat):
        path = []
        for i in range(teeth):
            for u, size in ((0,1), (.22,1), (.33,1.19), (.68,1.19), (.79,1)):
                a = (i + u + phase) * math.tau / teeth
                path.append((math.cos(a) * size * r, math.sin(a) * size * r))
        profile(path,(x,y,z), .43, mat, .042, .25*r)
        top=z + .24
        circle(x,y,top,.83*r,.09,mat,.76*r)
        circle(x,y,top,.51*r,.16,ink,.28*r)
        circle(x,y,top+.09,.36*r,.19,mat)
        circle(x,y,top+.2,.26*r,.17,steel)
        for i in range(6):
            a = math.tau * i/6
            circle(x + math.cos(a) * .63*r, y + math.sin(a) * .63*r, top, .084*r, .1, mat)

    gear(-.18,.06,.22,1.23,12,.16,gold)
    gear(1.81,.84,-.13,.78,8,.55,blue)
    # A diagonally crossing wrench with a red rubber grip and a split jaw.
    path = [(-.20,-1.54),(.20,-1.54),(.20,.52),(.50,.7),(.66,1.02),(.60,1.42),
            (.34,1.63),(.34,1.05),(0,.86),(-.34,1.05),(-.34,1.63),
            (-.60,1.42),(-.66,1.02),(-.50,.70),(-.20,.52)]
    profile(path,(.77,-.63,1.16),.30,steel,.045,angle=-54)
    profile([(-.19,-1.69),(.19,-1.69),(.27,-1.58),(.27,-.24),(.20,-.18),
             (-.20,-.18),(-.27,-.24),(-.27,-1.58)],(.77,-.63,1.16),.41,red,.06,angle=-54)
    a=math.radians(54)
    circle(.77-1.37*math.sin(a),-.63-1.37*math.cos(a),1.37,.13,.045,white,.067)
    shoot(out,'gears',5.9,4.2,(.36,0,.23),math.radians(59),144)
    kit.clear()
