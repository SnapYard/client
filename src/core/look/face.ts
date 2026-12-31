import { BROWN, it, NONE, slot, type DyedRow, type Row } from './slot.ts'
import type { Slot } from './types.ts'

/** Skin, eyes, mouths, marks and glasses. All but the glasses are drawn in render/prints/faces.ts. */
export const FACE: Slot[] = [
  slot('skin', 'Skin', 'Face', [it('plain', 'Skin', 'peach')], { palette: 'skin', labels: ['Skin', ''] }),
  slot(
    'gaze',
    'Eyes',
    'Face',
    (
      [
        ['bright', 'Bright'],
        ['wide', 'Wide'],
        ['iris', 'Colored'],
        ['lashes', 'Lashes'],
        ['sleepy', 'Sleepy'],
        ['fierce', 'Fierce'],
        ['happy', 'Laughing', { still: true }],
        ['wink', 'Wink'],
        ['shifty', 'Shifty'],
        ['tired', 'Worn Out'],
        ['anime', 'Starry'],
        ['cat', 'Cat', { keeps: true }],
        ['robot', 'Screen', { keeps: true }],
        ['skull', 'Skull', { still: true, keeps: true }],
        ['cross', 'Knocked Out', { still: true }],
        ['swirl', 'Dizzy'],
      ] satisfies Row[] as Row[]
    ).map(([id, name, more]) =>
      it(
        id,
        name,
        (
          { iris: 'blue', lashes: 'green', anime: 'purple', cat: 'lime', robot: 'ice-glow', skull: 'black' } as Record<
            string,
            string
          >
        )[id] ?? 'black',
        null,
        more,
      ),
    ),
    { labels: ['Eye color', ''] },
  ),
  slot(
    'brows',
    'Eyebrows',
    'Face',
    [
      NONE,
      ...(
        [
          ['soft', 'Soft'],
          ['bushy', 'Bushy'],
          ['angry', 'Angry'],
          ['worried', 'Worried'],
          ['raised', 'One Up'],
          ['thin', 'Thin'],
          ['joined', 'Unibrow'],
          ['cut', 'Notched'],
        ] as const
      ).map(([id, name]) => it(id, name, BROWN)),
    ],
    { palette: 'hair', labels: ['Eyebrow color', ''] },
  ),
  slot(
    'mouth',
    'Mouth',
    'Face',
    [
      NONE,
      ...(
        [
          ['smile', 'Smile'],
          ['grin', 'Big Grin'],
          ['smirk', 'Smirk'],
          ['open', 'Cheering'],
          ['calm', 'Calm'],
          ['frown', 'Grumpy'],
          ['gritted', 'Gritted'],
          ['oh', 'Surprised'],
          ['tongue', 'Silly'],
          ['fangs', 'Fangs', { keeps: true }],
          ['lips', 'Lipstick'],
          ['gap', 'Gap Tooth'],
          ['stitched', 'Stitched', { keeps: true }],
          ['grille', 'Speaker', { keeps: true }],
          ['skull', 'Skull', { keeps: true }],
        ] satisfies Row[] as Row[]
      ).map(([id, name, more]) =>
        it(id, name, id === 'lips' ? 'red' : id === 'grille' ? 'ice-glow' : 'brown', null, more),
      ),
    ],
    { labels: ['Mouth color', ''] },
  ),
  slot(
    'marks',
    'Marks',
    'Face',
    [
      NONE,
      ...(
        [
          ['cheeks', 'Rosy Cheeks', 'red', { under: true }],
          ['freckles', 'Freckles', 'brown', { under: true }],
          ['stubble', 'Stubble', 'black', { under: true }],
          ['scar', 'Scar', 'maroon'],
          ['warpaint', 'War Paint', 'blue', { under: true }],
          ['stripes', 'Stripes', 'red', { under: true }],
          ['tiger', 'Tiger', 'orange', { under: true }],
          ['whiskers', 'Whiskers', 'black'],
          ['star', 'Star Eye', 'purple', { under: true }],
          ['mask', 'Hero Mask', 'black', { under: true }],
          ['bolt', 'Lightning', 'yellow', { under: true }],
          ['circuit', 'Circuits', 'ice-glow'],
          ['clown', 'Clown', 'red', { under: true }],
          ['plaster', 'Bandage', 'tan'],
          ['wrinkles', 'Wise', 'brown'],
          ['runes', 'Runes', 'magic-glow'],
        ] satisfies DyedRow[] as DyedRow[]
      ).map(([id, name, a, more]) => it(id, name, a, null, more)),
    ],
    { labels: ['Color', ''] },
  ),
  slot('eyes', 'Eyewear', 'Face', [
    NONE,
    it('round', 'Round Glasses', 'gold'),
    it('square', 'Square Glasses', 'black'),
    it('shades', 'Shades', 'black'),
    it('goggles', 'Goggles', 'copper', 'gold'),
    it('patch', 'Eyepatch', 'black'),
    it('monocle', 'Monocle', 'gold'),
    it('visor', 'Light Visor', 'gunmetal', 'dark-gray'),
    it('bandana', 'Bandana', 'red', 'white'),
  ]),
]
