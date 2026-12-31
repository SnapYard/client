"""The casting floor and Rivet's desk. Each brazier and light has a position in the room."""
from works_foundry import *

def hearth():
    m=Shop()
    m.tube_at(INK,0,.19,0,1.08,.38,n=12)
    m.tube_at(BRASS,0,.35,0,.983,.26,n=12)
    m.tube_at(BLUE,0,.79,0,.83,.76,n=12,top=.62)
    m.tube_at(BRONZE,0,1.08,0,.61,.3,n=12)
    m.tube_at(COPPER,0,1.37,0,.63,.46,n=12,top=1.063)
    m.tube_at(INK,0,1.59,0,1.11,.17,n=12)
    m.tube_at(BRASS,0,1.71,0,1.063,.09,n=12)
    m.tube_at(SCARLET,0,1.77,0,.9,.075,BULB,16)
    for j in range(12):
        a=tau*j/12
        m.bar(BRASS,(.74*cos(a),.53,.74*sin(a)),(.61*cos(a),1.116,.61*sin(a)),.054)
        m.bead([COPPER,LEMON,RED][j%3],.715*cos(a),1.84,.715*sin(a),.156,PAINT,7)
        if j%2==0:
            m.bar(INK,(.96*cos(a),1.74,.96*sin(a)),(1.064*cos(a),2.14,1.064*sin(a)),.062)
            m.bead(BRASS,1.064*cos(a),2.14,1.064*sin(a),.103,METAL)
    m.put(HONEY,0,2.77,0,1.53,1.98,1.53,0,'flame')
    m.lights.append((Vector((0,2.32,0)),4,True))
    m.done('worksHearth',18,1.24,True)

def post():
    m=Shop()
    for y,h,r,c in [(.24,.48,.6,NAVY),(.56,.17,.54,BRASS),(1.24,1.26,.45,RED),(1.94,.18,.52,BRONZE),(2.09,.14,.56,BRASS),(3.67,3.1,.368,PETROL),(5.16,.28,.48,BRONZE),(5.39,.16,.53,HONEY),(5.86,.82,.56,NAVY),(6.38,.35,.72,BRASS),(6.68,.34,.8,RED)]:
        m.tube_at(c,0,y,0,r,h,METAL if c in [BRONZE,BRASS,HONEY] else PAINT,12)
    for i in range(12):
        a=tau*i/12
        m.tube_at(CREAM if i%2 else COPPER,.358*cos(a),3.61,.358*sin(a),.057,2.96,n=7)
        m.bead(BRASS,.44*cos(a),1.41,.44*sin(a),.065)
        m.bead(HONEY,.556*cos(a),5.82,.556*sin(a),.074)
    for i in [-1,1]:
        m.bar(BRASS,(0,5.3,0),(0,6.42,1.87*i),.078)
        m.bar(RED,(.16,5.31,.22*i),(.16,6.51,2.03*i),.138)
        m.put(BRASS,0,6.612,1.895*i,.69,.43,.43,.072,METAL)
        m.put(NAVY,0,6.72,1.294*i,.61,.389,2.318,.047)
    m.bar(BRONZE,(0,4.97,0),(1.29,4.97,0),.096)
    m.lamp(1.137,4.54,0,.34)
    m.done('worksColumn',16,2.1)

def carpet():
    m=Shop()
    m.put(INK,0,.105,0,3.05,.044,12.8,.007)
    m.put(WINE,0,.132,0,2.95,.024,12.77,.007)
    for s in [-1,1]:
        for x,w,c in [(1.405,.042,BRASS),(1.131,.17,RED),(.928,.042,HONEY)]:
            m.put(c,x*s,.148,0,w,.021,12.72,.001)
        for j in range(25):
            z=.5*(j-12)
            m.put(BRASS if j%2==0 else CREAM,1.131*s,.17,z,.154,.035,.154,0,PAINT,yaw(pi/4))
    for j in range(8):
        z=1.56*(j-3.5)
        m.put(RED,0,.15,z,1.04,.026,1.04,.006,PAINT,yaw(pi/4))
        for x in [-1,1]:m.put(CREAM,.205*x,.173,z,.63,.022,.146,.009,PAINT,yaw(-.59*x))
    m.done('worksRunner',6,.6)

def desk():
    m=Shop()
    for c,x,y,z,w,h,d in [(INK,0,.14,0,4.13,.28,2.49),(PETROL,0,.66,0,3.78,1.06,2.21),(BLUE,0,.64,0,3.84,.45,2.26),(BRASS,0,.92,0,3.88,.08,2.31),(WALNUT,0,1.13,0,4.32,.26,2.67),(OAK,0,1.27,0,4.34,.085,2.71),(BRASS,0,1.32,0,3.48,.084,2.36),(0x3189BF,0,1.364,0,3.31,.07,2.2)]:
        m.put(c,x,y,z,w,h,d,.054)
    m.type('R I V E T',0,.647,1.16,2.26,.32,CREAM)
    for s in [-1,1]:
        for l in [-1,1]:
            m.tube_at(BRASS,1.79*s,.61,1.07*l,.112,.92,n=10)
            m.tube_at(BRASS,1.97*s,1.45,1.14*l,.086,.36,n=8)
            m.bead(CREAM,1.97*s,1.68,1.14*l,.146,BULB)
    for i in range(11):m.put(0x8DD0E1,(i-5)*.3,1.4,0,.011,.005,2.19,0)
    for i in range(7):m.put(0x8DD0E1,0,1.4,(i-3)*.3,3.29,.005,.011,0)
    # Scale model of the island, from the peaks and the garage to the striped light.
    for x,z,r in [(0,0,.9),(-.74,.36,.47),(.75,-.12,.51),(-.74,-.34,.63)]:
        m.tube_at(0x66A047,x,1.452,z,r,.105,PAINT,12)
    for x,z,h in [(-.89,-.5,.42),(-.59,-.53,.51),(-.33,-.64,.29)]:
        m.tube_at(STEEL,x,1.5+h*.5,z,.19,h,PAINT,7,top=.075)
        m.tube_at(ICE,x,1.562+h,z,.083,.14,PAINT,7,top=.018)
    m.put(RED,0,1.63,0,.42,.25,.36,.025)
    for s in [-1,1]:m.tube_at(NAVY,s*.147,1.821,0,.052,.25,n=8)
    for j in range(5):m.tube_at(RED if j%2 else CREAM,1.09,1.452+j*.113,.74,.092,.117,PAINT,10)
    m.tube_at(TEAL,.593,1.51,-.31,.31,.075,PAINT,16)
    m.tube_at(LEMON,.593,1.556,-.31,.221,.037,PAINT,16)
    m.done('worksDesk',21,1.8,True)

def forge():
    hearth()
    post()
    carpet()
    desk()
