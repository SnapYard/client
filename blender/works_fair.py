"""The crews' colors, derby supporters, and Rivet's award for the eight jobs."""
from works_foundry import *

from supporters import supporters

def badge():
    # An eight-tooth medallion encircling an open-ended wrench.
    m=Shop()
    for h,r,c in [(-.09,1.03,BRONZE),(0,.93,BRASS),(.045,.81,NAVY),(.13,.695,TEAL)]:
        m.head(c,0,0,h,r,.152,METAL,32)
    m.halo(HONEY,0,0,.13,.852,.032)
    for i in range(8):
        theta=tau*i/8
        m.put(BRASS,1.046*cos(theta),1.046*sin(theta),-.032,.322,.318,.21,.039,METAL,turn(theta))
        m.head(CREAM,.792*cos(theta),.792*sin(theta),.158,.043,.042)
    m.parent=at(0,0,.245)@turn(-.65)
    m.halo(HONEY,0,-.363,0,.121,.056,n=18)
    m.put(HONEY,0,.015,0,.149,.559,.13,.024,METAL)
    m.scroll(HONEY,0,.37,0,.209,.098,.12,pi*.747,pi*2.254,n=17)
    m.put(BRASS,0,.012,.072,.055,.33,.02,.006,METAL)
    m.done('worksBadge',16,.932)

def prize():
    m=Shop()
    for y,r,h,c in [(.08,.71,.16,INK),(.186,.671,.08,HONEY),(.408,.587,.411,PETROL),(.629,.612,.096,BRASS),(.748,.564,.15,NAVY),(.865,.607,.11,HONEY)]:
        m.tube_at(c,0,y,0,r,h,METAL if c==HONEY else PAINT,24)
    m.put(INK,0,.395,.558,.892,.324,.171,.046)
    m.put(BRASS,0,.395,.651,.853,.289,.04,.012,METAL)
    m.type('MASTER',0,.392,.69,.727,.116,NAVY,.03)
    m.tube_at(PORCELAIN,0,.936,0,.477,.041,BULB,20)
    m.done('worksPrize',12,1.21)
    for earned in [False,True]:
        m=Shop()
        m.head(BRONZE,0,0,0,.418,.168,METAL,16)
        m.head(INK,0,0,.072,.349,.089,METAL,16)
        m.halo(BRASS,0,0,.14,.313,.035,n=20)
        m.head(0x6BFFDE if earned else BLUE,0,0,.146,.243,.058,BULB if earned else PAINT,12)
        m.done('worksSeal'+str(int(earned)),8,.55)

def fair():
    supporters(True)
    badge()
    prize()
