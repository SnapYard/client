import { addTo, box, cyl, none, prism } from './part.ts'
import type { PartDef } from './types.ts'

/** Interchangeable sections of the garage, grandstand and launch gate. */
export const PIT: PartDef[] = []
const part = addTo(PIT)

// The first box follows the roller. Only the tracks and the head of the door carry studs.
part('pit-shutter', 'Automatic Shutter', 'Racing', 'shutter', 18, 2, 24, 'garage roller door window wall pit open', {
  tint: 'Blue',
  density: 28,
  shutter: 8,
  tubes: x => x === 0 || x === 17,
  shapes: [box(16, 0.45, 0, 23), box(1, 2, 0, 23, -8.5), box(1, 2, 0, 23, 8.5), box(18, 2, 23, 24)],
})
part(
  'pit-station',
  'Repair Bench',
  'Racing',
  'station',
  6,
  2,
  12,
  'garage workshop service lift car jack repair paint tools',
  {
    tint: 'Red',
    density: 72,
    workshop: true,
  },
)
part('pit-panel', 'Garage Wall', 'Racing', 'cladding', 6, 2, 24, 'shed hangar workshop wall stripe', {
  tint: 'White',
  density: 45,
})
part('pit-post', 'Garage Column', 'Racing', 'column', 2, 2, 24, 'pit post gantry pillar light', {
  tint: 'Red',
  density: 92,
})
part(
  'pit-beam',
  'Checkered Beam',
  'Racing',
  'truss',
  20,
  2,
  4,
  'checkered garage track sign race finish line bridge canopy lamp',
  {
    tint: 'Red',
    density: 62,
    light: 'lamp',
  },
)
part(
  'pit-sign',
  'Garage Sign',
  'Racing',
  'truss',
  20,
  2,
  4,
  'checkered repair workshop door sign service canopy lamp',
  {
    tint: 'Red',
    density: 62,
    light: 'lamp',
    p: { service: 1 },
  },
)
part(
  'pit-start',
  'Start Gantry',
  'Racing',
  'truss',
  32,
  2,
  4,
  'checkered track sign double width finish line bridge lamp',
  {
    tint: 'Yellow',
    density: 62,
    light: 'lamp',
  },
)
part('pit-gallery', 'Grandstand Window', 'Racing', 'gallery', 8, 2, 10, 'pit glass grandstand window pane glass roof', {
  tint: 'Blue',
  density: 42,
})
// Ribbed roof panels interlock along their edges, with a smooth center.
const edge = (x: number, z: number) => x < 2 || x >= 8 || z < 2 || z >= 6
part('pit-roof', 'Garage Roof', 'Racing', 'roof', 10, 8, 2, 'hangar deck ribbed slab panel', {
  tint: 'Navy',
  studs: edge,
  tubes: edge,
  density: 70,
})
part('pit-signal', 'Start Lights', 'Racing', 'signal', 2, 2, 8, 'traffic green yellow red signal gantry beacon', {
  tint: 'Black',
  density: 95,
})
part('pit-flag', 'Checkered Flag', 'Racing', 'chequers', 6, 2, 17, 'checkered finish line flag pole banner', {
  tint: 'Yellow',
  studs: none,
  tubes: x => x < 2,
  volume: 0.107,
  shapes: [box(2, 2, 0, 1, -2), box(0.41, 0.41, 1, 17, -2), box(5, 0.7, 8.6, 16, 0.46)],
})
part('pit-tools', 'Tool Chest', 'Racing', 'toolbox', 4, 2, 7, 'workshop cabinet drawers tools wrench garage', {
  tint: 'Red',
  density: 96,
})
part('pit-cone', 'Traffic Cone', 'Racing', 'pylon', 2, 2, 5, 'orange striped road marker caution safety bollard', {
  tint: 'Orange',
  studs: none,
  volume: 0.044,
  shapes: [box(2, 2, 0, 0.64), cyl(0.62, 0.64, 2.57), cyl(0.36, 2.57, 5)],
})
part(
  'pit-tires',
  'Tire Stack',
  'Racing',
  'tyrestack',
  3,
  3,
  6,
  'tire wheels pile spare tire safety barrier crash wall',
  {
    tint: 'Black',
    density: 68,
    shapes: [cyl(1.49, 0, 6)],
    tubes: (x, z) => (x === 1) !== (z === 1),
    studs: (x, z) => (x === 1) !== (z === 1),
  },
)
part('pit-rail', 'Crash Barrier', 'Racing', 'rail', 4, 2, 6, 'road track safety fence concrete wall guard', {
  tint: 'White',
  density: 85,
  studs: (_, z) => z === 1,
  shapes: [
    prism(4, [
      [-1, 0],
      [1, 0],
      [1, 6],
      [0, 6],
      [0, 3],
      [-1, 1.3],
    ]),
  ],
})
part('pit-lamp', 'Floodlight', 'Racing', 'flood', 6, 2, 40, 'stand pit stadium light pole lamp', {
  tint: 'Yellow',
  light: 'lamp',
  studs: none,
  tubes: x => x === 2 || x === 3,
  volume: 0.29,
  shapes: [box(2, 2, 0, 1), cyl(0.58, 1, 9), cyl(0.24, 9, 35.6), box(6, 1, 35.6, 40)],
})
