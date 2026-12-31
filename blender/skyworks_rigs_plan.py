"""The measurements of the riggers' three lifts, for skyworks_rigs.py, which makes them, and for the pack's file, which tells the game. Nothing
here needs Blender. islands/destinations/kestrel-rock.json has the rails and the loads in the same places."""
STUD, PLATE = .35, .14
# Studs of the rail, the stud over its weight, the rail's left end, its top and its back edge, the face that the arms are on, how deep the
# strut under an arm goes, and how far out its ring hangs.
RIGS = {
    'crate': (4, None, -.7, .98, 1.2, .5, .42, .17),
    'spar': (8, 3, -1.4, .98, .85, .15, 0, -.42),
    'shutter': (10, 4, -1.225, 1.12, 1.625, .275, .6, .17),
}
TOLERANCE = {'spar': .2, 'shutter': .15}
ARM = .18  # from the end of the rail to the middle of an arm that carries it
RULE = .66, -.2  # the rule of the balance: how high over the rail's top, and how far behind its back edge
PIVOT = (0, .36, 0)  # what the lever swings about, from its foot
DIAL = (.12, 1.66, -.2)  # the middle of the dial's face
DIAL_R = .27
FREE, SWEEP = 12, 115  # degrees either side of the middle that are enough lift, and how far the hand goes at the most
LINK = .13
SPRING_TALL = .34  # the spring of a stop, over its finger

LOADS = {'skyworksCrate': {'size': [2.1, 1.05, 1.05], 'sinks': 1.1}, 'skyworksSpar': {'size': [3.5, 1.05, .35], 'sinks': 1.1}}
STYLE = {'skyworksRig': {
    'lever': 'skyworksLever', 'arm': 'skyworksLeverArm', 'pivot': list(PIVOT), 'hand': 'skyworksDialHand', 'dial': [DIAL[0], DIAL[1], DIAL[2]], 'enough': FREE, 'sweep': SWEEP,
    'rider': 'skyworksRider', 'rule': [RULE[0], RULE[1]], 'home': -ARM, 'catch': 'skyworksCatch', 'finger': 'skyworksCatchFinger', 'buffer': 'skyworksBuffer', 'spring': 'skyworksSpring', 'tall': SPRING_TALL, 'link': 'skyworksLink', 'long': LINK,
}}
