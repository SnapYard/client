"""The Rivet Works island kit. Build with node blender/build.mjs works."""
from works_foundry import Shop
from works_hall import movable
from works_track import tracks
from works_field import field
from works_delivery import loading, trestle
from works_port import port
from works_harbor import watch
from works_rigs import rigs
from works_fair import fair
from works_walk import walk
from works_signs import signs
from works_ridge import ridge
from works_canyon import canyon
from works_sluice import sluice
from works_ramp import ramp, canyon_board


def yard():
    tracks()
    trestle()
    field()
    port()
    watch()
    walk()
    signs()
    ridge()
    canyon()
    sluice()
    ramp()
    canyon_board()


def build():
    movable()
    loading()
    rigs()
    fair()
    yard()
    Shop.distant = True
    try:
        yard()
    finally:
        Shop.distant = False
