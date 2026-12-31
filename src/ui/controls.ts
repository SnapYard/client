import type { Island } from '../core/island.ts'
import { FRAMED } from '../discord/frame.ts'
import { el } from './dom.ts'

const WORKSHOP: [string, [string, string[]][]][] = [
  [
    'Rivet Works',
    [
      ['Open the jobs map', ['M']],
      ['Talk to a crew member', ['E']],
      ['Walk', ['W', 'A', 'S', 'D']],
      ['Run', ['Shift']],
      ['Jump', ['Space']],
      ['Leave the bench or pause', ['Esc']],
    ],
  ],
  [
    'At a workbench',
    [
      ['Choose a mount and a part', ['Click']],
      ['Turn the build', ['Drag']],
      ['Zoom', ['Wheel']],
      ['Undo a fitting', ['Z']],
      ['Start a test', ['Enter']],
    ],
  ],
]
const FOOTBALL: [string, [string, string[]][]][] = [
  [
    'Teams and plays',
    [
      ['Choose a spot or swap', ['1–4']],
      ['Switch pass or run', ['X']],
      ['Choose a page and play', ['Q', 'E', '1–4']],
      ['Kick off, ready or skip replay', ['Enter']],
      ['Positions', ['R']],
      ['Adjust your assignment', ['B']],
      ['Flip the formation', ['F']],
      ['Stadium tour or replay', ['V']],
      ['Switch views', ['←', '→']],
      ...(FRAMED ? [] : [['Copy an invite', ['C']] as [string, string[]]]),
    ],
  ],
  [
    'On the field',
    [
      ['Move off your route', ['W', 'A', 'S', 'D']],
      ['Hit a numbered receiver', ['1–5']],
      ['Throw or call for a pass', ['Space']],
      ['Lob, dive, swim or swat', ['F']],
      ['Catch or intercept', ['Space']],
      ['Juke, block or dive', ['Space']],
      ['Switch defender', ['Tab']],
      ['Burst of speed', ['Shift']],
      ['Menu', ['Esc']],
    ],
  ],
]
const FIGHTING: [string, [string, string[]][]][] = [
  [
    'Fighting',
    [
      ['Attack', ['Click']],
      ['Target the next enemy', ['Tab']],
      ['Block, shield or sword', ['Right click']],
      ['Skills', ['Q', 'E']],
      ['Great skill, once charged', ['R']],
      ['Dodge', ['Shift']],
      ['Jump', ['Space']],
      ['Move', ['W', 'A', 'S', 'D']],
    ],
  ],
  [
    'Holding the line',
    [
      ['Help a friend up', ['Hold F']],
      ['Buy or mend here, between waves', ['F']],
      ['Buy from a map of the castle', ['B']],
      ['Start the next wave early', ['Enter']],
      ['Map', ['M']],
      ['Emotes', ['.']],
      ['Pause, resume', ['Esc']],
    ],
  ],
]
/** The keys for buying defenses, which do nothing where there are none to buy. */
const BUYING = ['Buy or mend here, between waves', 'Buy from a map of the castle']
const fighting = (world: Island) =>
  world.battle?.sites?.length
    ? FIGHTING
    : FIGHTING.map(([title, rows]): (typeof FIGHTING)[number] => [
        title,
        rows.filter(([name]) => !BUYING.includes(name)),
      ])
const RAIDING: typeof FIGHTING = [
  [
    'Fighting',
    [
      ['Sword', ['Click']],
      ['Target the next enemy', ['Tab']],
      ['Overhead strike, extra damage', ['Space', 'Click']],
      ['Shield', ['Right click']],
      ['Grapple, snare', ['Q', 'E']],
      ['Shockwave, once charged', ['R']],
      ['Dodge', ['Shift']],
      ['Jump', ['Space']],
      ['Move', ['W', 'A', 'S', 'D']],
    ],
  ],
  [
    'The flag',
    [
      ['Take it, bring it home', ['Walk']],
      ['Start, play again', ['Enter']],
      ['Map', ['M']],
      ['Emotes', ['.']],
      ['Pause, resume', ['Esc']],
    ],
  ],
]
const CONTROLS: [string, [string, string[]][]][] = [
  [
    'Getting around',
    [
      ['Move, drive', ['W', 'A', 'S', 'D']],
      ['Jump, glide, brake', ['Space']],
      ['Run, all boosters', ['Shift']],
      ['Work a channel', ['1–9']],
      ['Drive, flip upright', ['F', 'R']],
      ['Garage lift, repaint', ['G', 'C']],
      ['Map, fly the camera', ['M', 'V']],
      ['Back to the start', ['Home', 'Home']],
      ['Building, all lift', ['B']],
      ['Emotes', ['.']],
      ['Put piece away, pause', ['Esc']],
    ],
  ],
  [
    'Building',
    [
      ['Fly, rise, drop', ['Space', 'Space']],
      ['Find a piece', ['Tab']],
      ['Place, remove', ['Click', 'X']],
      ['Turn 45°', ['Q', 'E', 'Wheel']],
      ['Stand up, tip', ['T', 'Shift Arrows']],
      ['Center, continue stairs', ['Right click']],
      ['Nudge, raise', ['Arrows', /Mac/.test(navigator.platform) ? 'Option ↑↓' : 'Alt ↑↓']],
      ['Set a channel', ['Shift 1–9']],
      ['Copy, undo, redo', ['C', 'Z', 'Y']],
      ['Jack up, save the build', ['G', 'P']],
    ],
  ],
]

const SIEGE: typeof FIGHTING = [
  [
    'Build your fort',
    [
      ['Move', ['W', 'A', 'S', 'D']],
      ['Find a piece', ['Tab']],
      ['Place, remove', ['Click', 'X']],
      ['Turn', ['Q', 'E']],
      ['Undo, redo', ['Z', 'Y']],
      ['Take down the fort', ['U']],
      ['Kept forts', ['P']],
      ['Emotes', ['.']],
      ['Ready', ['Enter']],
    ],
  ],
  [
    'Fire the catapult',
    [
      ['Aim', ['Mouse']],
      ['Draw back', ['Hold click']],
      ['Fire', ['Release']],
      ['Hold, then release', ['Space']],
      ['Lower the arm', ['Right click']],
      ['Map', ['M']],
      ['Pause, resume', ['Esc']],
    ],
  ],
]

/** The same with fingers. The buttons say what they do, so only what they cannot say is here. */
type TouchGuide = [string, [string, string][]][]
const FORT: TouchGuide = [
  [
    'Build your fort',
    [
      ['Choose', 'Tap a piece on the bar or open Pieces'],
      ['Place', 'Drag it into position and let go'],
      ['View', 'Switch sides to build around the frog'],
      ['Forts', 'Keep up to three, or bring one back'],
      ['Ready', 'Tap twice to finish building'],
    ],
  ],
  [
    'Fire the catapult',
    [
      ['Aim', 'Pull back anywhere, away from your target'],
      ['Power', 'Pull farther to send the rock farther'],
      ['Fire', 'Lift your finger to launch'],
      ['Spectate', 'Tap another island after your frog is out'],
    ],
  ],
]
const SAILING: typeof CONTROLS = [
  [
    'At the pier',
    [
      ['Go to local pier', ['M', 'then V']],
      ['Build a boat', ['H']],
      ['Talk to an islander', ['F']],
    ],
  ],
  [
    'On the water',
    [
      ['Sail, board or step ashore', ['F']],
      ['Pivot with throttle released', ['A', 'D']],
      ['Swim faster', ['Space', 'or Shift']],
    ],
  ],
]
const AT_SEA: TouchGuide = [
  [
    'At the pier',
    [
      ['Boats', 'Map → Go to pier. Sail now or Build a boat'],
      ['Quest', 'Talk to an islander'],
    ],
  ],
  [
    'On the water',
    [
      ['Pivot', 'Release both pedals. Hold a steering arrow'],
      ['Reverse', 'Brake, lift and press again'],
      ['Swim', 'Move the stick. Hold Faster to speed up'],
    ],
  ],
]
const FINGERS = (world: Island): TouchGuide => {
  if (world.football)
    return [
      [
        'Pick a team',
        [
          ['Join', 'Tap a bot to take its place or a player to swap'],
          ['Playbook', 'Choose a pass, run or defense and tap Ready'],
          ['Positions', 'Solo offense starts at QB. Choose any defender'],
        ],
      ],
      [
        'On the field',
        [
          ['Steer', 'Use the left stick, or release to follow your play'],
          ['Throw', 'Tap a number before crossing the blue line'],
          ['Catch', 'Jump for a high ball or dive to extend your reach'],
          ['Switch', 'Change defenders during the play'],
          ['Tackle', 'Get close or tap to dive'],
          ['First down', 'Reach the yellow line in four tries'],
          ['Replay', 'Tap Replay at the whistle or in the next huddle'],
        ],
      ],
    ]
  if (world.engineering)
    return [
      [
        'Rivet Works',
        [
          ['Jobs', 'Tap a map pin to meet the crew.'],
          ['Explore', 'Close the map to walk. Drag right to look.'],
          ['Talk', 'Walk to a crew member and tap Talk.'],
        ],
      ],
      [
        'Workbenches',
        [
          ['Fit', 'Tap a mount, then a part. Swipe for more mounts.'],
          ['Look', 'Drag to turn and pinch to zoom.'],
          ['Test', 'Watch the crew try your design. Change parts and retry for free.'],
          ['Parts', 'Each bench keeps its own kit and design. Friends build together.'],
        ],
      ],
    ]
  if (world.match) return FORT
  if (!world.battle)
    return [
      [
        'Building',
        [
          ['Place', 'Tap where it goes, or slide it there and let go'],
          ['Look', 'Use Top, Front and the other sides'],
          ['Remove', 'Tap Remove, then a piece'],
        ],
      ],
      [
        'Getting around',
        [
          ['Emotes', 'Tap the smiley. Walk to stop'],
          ['On foot', 'Left moves, right looks. Build opens the bench'],
          ['Cars', 'Arrows steer. Hold Brake to reverse'],
          ['Flying', 'Stick to steer, Up and Down'],
          ['Riding', 'Drag anywhere to steer'],
          ['Back to the start', 'Tap Home, then again'],
        ],
      ],
      ...(world.pier ? AT_SEA : []),
    ]
  const fighting: TouchGuide[number] = [
    'Fighting',
    [
      ['Move', 'Left thumb, anywhere on that side'],
      ['Emotes', 'Tap the smiley, then a move. Walk to stop'],
      ['Attack', 'Tap an enemy. They stay your target until they fall'],
      ['Aim yourself', 'Slide off Attack or a skill, then let go'],
      ['Snare', 'Tap it, then tap where you want it'],
    ],
  ]
  if (world.battle.contest)
    return [
      fighting,
      [
        'The flag',
        [
          ['Score', 'Walk into it, then carry it to your fort'],
          ['Overhead strike', 'Jump, then Attack, for extra damage'],
        ],
      ],
    ]
  const help: [string, string][] = [['A friend is down', 'Hold the yellow button beside them']]
  if (world.battle.sites?.length) help.push(['Between waves', 'Tap a place on the map to buy its defense'])
  return [fighting, ['Holding the line', help]]
}
/** The menu's page of keys, for the kind of game this island is for. */
export function controlsPage(world: Island) {
  const keys = world.engineering
    ? WORKSHOP
    : world.football
      ? FOOTBALL
      : world.battle?.contest
        ? RAIDING
        : world.battle
          ? fighting(world)
          : world.match
            ? SIEGE
            : CONTROLS
  const guide = world.pier && keys === CONTROLS ? [...keys, ...SAILING] : keys
  return el(
    'div',
    {},
    el(
      'div',
      { className: 'how for-keys' },
      ...guide.map(([title, rows]) =>
        el(
          'section',
          {},
          el('h2', { textContent: title }),
          ...rows.map(([name, keys]) =>
            el('div', { className: 'line' }, name, el('span', {}, ...keys.map(x => el('kbd', { textContent: x })))),
          ),
        ),
      ),
    ),
    el(
      'div',
      { className: 'how for-touch' },
      ...FINGERS(world).map(([title, rows]) =>
        el(
          'section',
          {},
          el('h2', { textContent: title }),
          ...rows.map(([name, how]) => el('p', { className: 'tell' }, el('b', { textContent: name }), how)),
        ),
      ),
    ),
  )
}
