import type { Machine } from '../core/vehicle.ts'

/** What the row of keys and the buttons for fingers are called, where something else on the page speaks of them too. */
export const DROP = 'Drop it off the jack',
  PILOT = 'Pilot',
  DRIVE = 'Drive',
  GAS = 'Gas',
  UP = 'Up',
  DOWN = 'Down',
  OUT = 'Get out'

/** Whether it is a boat: what floats and has neither wheels nor rockets, where there is a sea. */
const sails = (m: Machine, dry: boolean) => !dry && !!m.marine.length && !m.wheels.length && !m.thrusters.length
/** What getting into it is called. */
export const boards = (m: Machine | null | undefined, dry: boolean) =>
  m?.balloons.length || m?.pads.length ? PILOT : m && sails(m, dry) ? 'Board boat' : DRIVE
