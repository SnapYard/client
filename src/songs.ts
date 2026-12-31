import { openFile, openFor } from './audio/open.ts'

type Song = { id: string; name: string; vignette?: boolean }

/** The maintainers' songs, recorded by audio/desert.py, audio/battle.py and audio/green.py. */
export const SONGS: Song[] = [
  { id: 'amber-dawn', name: 'Amber Dawn' },
  { id: 'long-shadows', name: 'Long Shadows' },
  { id: 'riding-the-hoop', name: 'Riding the Hoop' },
  { id: 'blue-hour', name: 'Blue Hour' },
  { id: 'chant-of-the-sands', name: 'Chant of the Sands' },
  { id: 'the-last-beacon', name: 'The Last Beacon' },
  { id: 'hold-the-wall', name: 'Hold the Wall' },
  { id: 'first-light', name: 'Sunlit Yard', vignette: true },
  { id: 'still-water', name: 'Still Water', vignette: true },
  { id: 'sea-glass', name: 'Sea Glass', vignette: true },
  { id: 'morning-mist', name: 'Morning Mist', vignette: true },
  { id: 'low-tide', name: 'Low Tide', vignette: true },
]

/** Every song an island can play, with its recording: those above, and those that contributors brought. */
export const EVERY_SONG: (Song & { file: string })[] = [
  ...SONGS.map(s => ({ ...s, file: `${s.id}.m4a` })),
  ...openFor('song').map(s => ({ id: s.name, name: s.title, file: openFile(s.name, 'm4a') })),
]
