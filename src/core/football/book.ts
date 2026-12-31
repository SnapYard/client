/** The five assignments always read X, slot, tight end, Z, back. The keys stay with
 * the same shirt when a formation flips. Yards run left to right across the line. */
export const OFFENSE = [
  ['QB', 'Quarterback'],
  ['X', 'Split end'],
  ['S', 'Slot receiver'],
  ['TE', 'Tight end'],
  ['Z', 'Flanker'],
  ['HB', 'Halfback'],
  ['LT', 'Left tackle'],
  ['LG', 'Left guard'],
  ['C', 'Center'],
  ['RG', 'Right guard'],
  ['RT', 'Right tackle'],
] as const
export const DEFENSE = [
  ['LE', 'Left end'],
  ['DT', 'Defensive tackle'],
  ['NT', 'Nose tackle'],
  ['RE', 'Right end'],
  ['W', 'Weak linebacker'],
  ['M', 'Middle linebacker'],
  ['S', 'Strong linebacker'],
  ['LC', 'Left corner'],
  ['FS', 'Free safety'],
  ['SS', 'Strong safety'],
  ['RC', 'Right corner'],
] as const
export const numbers = [
  [7, 84, 17, 88, 11, 28, 72, 66, 55, 62, 79],
  [12, 21, 15, 82, 19, 24, 75, 68, 56, 64, 71],
]
// The front seven have their own jersey numbers on defense.
export const defensiveNumbers = [
  [94, 97, 99, 90, 51, 54, 59, 31, 26, 23, 33],
  [91, 95, 98, 96, 50, 53, 58, 32, 27, 22, 30],
]
export const attackPages = ['Quick', 'Cross', 'Deep', 'Outside', 'Inside run', 'Wide run']
export const defensePages = ['Man', 'Zone', 'Pressure', 'Run fits', 'Mix']
export const sets = {
  Spread: [-18, -10, 8, 18, 3, -4.6],
  Trips: [-18, 7, 12, 18, -3, -4.6],
  Bunch: [-17, 8.5, 6.6, 10.6, -3, -4.4],
  Tight: [-13, -7, 6.5, 14, -2.6, -3.5],
  Empty: [-19, -12, 8, 18, -6, -4.8],
  Pistol: [-17, -9, 6.7, 17, 0, -3.55],
  Under: [-15, -7, 6.5, 16, 0, -2.19],
} as const
export type Pattern =
  | 'slant'
  | 'out'
  | 'flat'
  | 'corner'
  | 'post'
  | 'hitch'
  | 'jet'
  | 'drag'
  | 'curl'
  | 'go'
  | 'seam'
  | 'over'
  | 'dig'
  | 'wheel'
  | 'hook'
  | 'angle'
  | 'arrow'
  | 'fade'
  | 'sail'
  | 'sit'
  | 'speed'
  | 'check'
  | 'swing'
  | 'streak'
  | 'run'
export type Run = 'zone' | 'power' | 'trap' | 'draw' | 'stretch' | 'sweep' | 'counter' | 'option'
export interface Offense {
  name: string
  tip: string
  set: keyof typeof sets
  primary: number
  routes: readonly Pattern[]
  /** Signed aim point at the line, before mirroring. */
  gap: number
  run?: Run
  roll: number
}
function pass(
  name: string,
  tip: string,
  set: Offense['set'],
  primary: number,
  routes: [Pattern, Pattern, Pattern, Pattern, Pattern],
  roll = 0,
): Offense {
  return { name, tip, set, primary, routes, gap: 0, roll }
}
function carry(name: string, tip: string, set: Offense['set'], gap: number, run: Run): Offense {
  return { name, tip, set, gap, run, primary: 5, routes: ['run', 'run', 'run', 'run', 'run'], roll: 0 }
}
export const attack: Offense[] = [
  pass('Quick slants', 'Hit a slant before the linebackers close.', 'Spread', 1, [
    'slant',
    'flat',
    'arrow',
    'slant',
    'check',
  ]),
  pass('Stick', 'Read the flat defender. Hit the tight end or the out.', 'Trips', 3, [
    'hitch',
    'out',
    'sit',
    'go',
    'swing',
  ]),
  pass('Spacing', 'Five short windows against soft coverage.', 'Empty', 2, ['hitch', 'sit', 'hook', 'hitch', 'drag']),
  pass('Snag', 'Read the short curl under the corner.', 'Bunch', 4, ['slant', 'corner', 'flat', 'sit', 'angle']),

  pass('Mesh', 'Two shallow routes cross under the safeties.', 'Spread', 2, ['corner', 'drag', 'jet', 'curl', 'swing']),
  pass('Drive', 'High dig over a shallow cross.', 'Tight', 4, ['drag', 'go', 'flat', 'dig', 'angle']),
  pass('Levels', 'Layer two cuts on the same side.', 'Trips', 2, ['fade', 'dig', 'drag', 'hook', 'flat']),
  pass('Dagger', 'Clear the middle, then hit the deep in.', 'Empty', 1, ['dig', 'go', 'over', 'out', 'speed']),

  pass('Four verts', 'Split two deep safeties up the seams.', 'Spread', 3, ['go', 'seam', 'seam', 'go', 'check']),
  pass('Switch', 'The outside receiver and slot trade lanes.', 'Spread', 2, ['post', 'wheel', 'hook', 'go', 'swing']),
  pass('Post dig', 'Look behind the safety who takes the dig.', 'Pistol', 4, ['fade', 'out', 'dig', 'post', 'check']),
  pass('Scissors', 'If the cornerback stays wide, read the post.', 'Bunch', 2, [
    'curl',
    'corner',
    'drag',
    'post',
    'flat',
  ]),

  pass('Flood', 'Three levels outside. Take the open one.', 'Trips', 2, ['slant', 'sail', 'flat', 'go', 'check']),
  pass('Smash', 'Choose the corner or the quick stop below it.', 'Spread', 2, [
    'hitch',
    'corner',
    'corner',
    'hitch',
    'angle',
  ]),
  pass(
    'Boot sail',
    'Roll to the edge and read the crossing routes.',
    'Tight',
    3,
    ['over', 'drag', 'sail', 'streak', 'check'],
    7.3,
  ),
  pass('Wheel', 'The back turns up the sideline behind a slant.', 'Pistol', 5, [
    'curl',
    'post',
    'dig',
    'slant',
    'wheel',
  ]),

  carry('Inside zone', 'Read the first crease beside the center.', 'Pistol', 1.15, 'zone'),
  carry('Power', 'Follow the pulling guard off tackle.', 'Under', 3.48, 'power'),
  carry('Trap', 'Slip behind a pulling guard inside.', 'Tight', -1.18, 'trap'),
  carry('Delay draw', 'Show pass. Cut inside the rush.', 'Spread', -1.18, 'draw'),

  carry('Stretch', 'Follow the line toward the outside shoulder.', 'Under', 5.9, 'stretch'),
  carry('Sweep', 'Race to the edge behind two lead blocks.', 'Pistol', 8.7, 'sweep'),
  carry('Counter', 'Sell the first step and cut back.', 'Pistol', -3.55, 'counter'),
  carry('Read option', 'Keep if the end crashes toward the back.', 'Spread', -5.9, 'option'),
]
export type Coverage =
  | 'flat'
  | 'curl'
  | 'hook'
  | 'middle'
  | 'deep'
  | 'half'
  | 'third'
  | 'quarter'
  | 'robber'
  | 'spy'
  | 'rush'
  | 'contain'
  | 'force'
  | 'shoot'
  | 'edge'
  | 'fit'
  | 'press'
  | 'man'
  | 'trail'
  | 'bracket'
  | 'wide'
export interface Defense {
  name: string
  tip: string
  jobs: Coverage[]
  /** Pinch or widen the front. */
  width: number
}
type Group = [Coverage, Coverage, Coverage, Coverage]
type Backers = [Coverage, Coverage, Coverage]
const even: Group = ['rush', 'rush', 'rush', 'rush']
const fence: Group = ['contain', 'rush', 'rush', 'contain']
function shell(name: string, tip: string, lb: Backers, db: Group, front = even, width = 1): Defense {
  return { name, tip, jobs: [...front, ...lb, ...db], width }
}
export const defense: Defense[] = [
  shell('Cover 1', 'Man coverage with one deep safety.', ['man', 'man', 'man'], ['man', 'deep', 'robber', 'man']),
  shell(
    'Two man',
    'Trail with help over both shoulders.',
    ['trail', 'man', 'trail'],
    ['trail', 'half', 'half', 'trail'],
  ),
  shell(
    'Press',
    'Jam the release and rush off the edge.',
    ['press', 'man', 'press'],
    ['press', 'deep', 'edge', 'press'],
  ),
  shell(
    'QB spy',
    'Mirror the quarterback and protect the edges.',
    ['man', 'spy', 'man'],
    ['man', 'deep', 'man', 'man'],
    fence,
  ),

  shell(
    'Cover 2',
    'Force throws into the gaps between zones.',
    ['curl', 'middle', 'curl'],
    ['flat', 'half', 'half', 'flat'],
  ),
  shell('Cover 3', 'Three deep with four underneath.', ['curl', 'hook', 'flat'], ['third', 'deep', 'hook', 'third']),
  shell(
    'Quarters',
    'Four deep to take away long throws.',
    ['flat', 'middle', 'flat'],
    ['quarter', 'quarter', 'quarter', 'quarter'],
  ),
  shell(
    'Deep middle',
    'Drop the middle linebacker down the seam.',
    ['hook', 'deep', 'hook'],
    ['flat', 'half', 'half', 'flat'],
  ),

  shell(
    'Double A',
    'Attack both gaps beside the center.',
    ['shoot', 'shoot', 'man'],
    ['man', 'man', 'man', 'man'],
    fence,
    1.12,
  ),
  shell(
    'Edge heat',
    'Send both outside linebackers.',
    ['edge', 'man', 'edge'],
    ['man', 'man', 'man', 'man'],
    even,
    0.84,
  ),
  shell(
    'Corner fire',
    'Send a corner, rotate a safety to cover.',
    ['flat', 'hook', 'flat'],
    ['edge', 'third', 'deep', 'third'],
  ),
  shell(
    'Zero blitz',
    'Six rushers with no deep help.',
    ['press', 'shoot', 'edge'],
    ['press', 'man', 'man', 'press'],
    even,
    0.92,
  ),

  shell(
    'Pinch',
    'Close the middle and fill the cutback.',
    ['fit', 'fit', 'fit'],
    ['man', 'half', 'half', 'man'],
    fence,
    0.78,
  ),
  shell(
    'Force wide',
    'Bring the safeties up to stop a sweep.',
    ['contain', 'spy', 'contain'],
    ['man', 'force', 'force', 'man'],
    even,
    1.18,
  ),
  shell(
    'Bear',
    'Crowd the line against power.',
    ['shoot', 'fit', 'shoot'],
    ['press', 'half', 'half', 'press'],
    fence,
    0.85,
  ),
  shell(
    'Goal line',
    'Nine near the line to stop a short gain.',
    ['edge', 'fit', 'edge'],
    ['man', 'fit', 'fit', 'man'],
    even,
    0.94,
  ),

  shell(
    'Robber',
    'Jump the first inside crossing route.',
    ['man', 'man', 'man'],
    ['trail', 'robber', 'deep', 'trail'],
    fence,
  ),
  shell(
    'Cloud',
    'Roll a safety down to cover the flat.',
    ['hook', 'middle', 'man'],
    ['flat', 'third', 'deep', 'third'],
  ),
  shell('Bracket', 'Double the split end downfield.', ['man', 'spy', 'man'], ['press', 'bracket', 'half', 'man']),
  shell(
    'Drop eight',
    'One end drops into a short passing lane.',
    ['hook', 'spy', 'curl'],
    ['third', 'deep', 'hook', 'third'],
    ['flat', 'rush', 'rush', 'contain'],
  ),
]
export const labels = (offense: boolean) => (offense ? OFFENSE : DEFENSE)
export const book = (offense: boolean) => (offense ? attack : defense)
export const pages = (offense: boolean) => (offense ? attackPages : defensePages)
