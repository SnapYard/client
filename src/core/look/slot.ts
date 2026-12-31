import type { Item, Slot, SlotId, Tab } from './types.ts'

export const NONE: Item = { id: 'none', name: 'None', a: 'red', b: 'white', dyes: 0 }
export const it = (id: string, name: string, a: string, b: string | null = null, more: Partial<Item> = {}): Item => ({
  id,
  name,
  a,
  b: b ?? 'white',
  dyes: b === null ? 1 : 2,
  ...more,
})

/** An item in a list where the colors follow from the id, and one in a list where the first is given. */
export type Row = [id: string, name: string, more?: Partial<Item>]
export type DyedRow = [id: string, name: string, a: string, more?: Partial<Item>]

export const slot = (id: SlotId, name: string, tab: Tab, items: Item[], more: Partial<Slot> = {}): Slot => ({
  id,
  name,
  tab,
  items,
  palette: 'dye',
  labels: ['Main color', 'Second color'],
  ...more,
})
/** The usual color of hair. */
export const BROWN = 'chestnut'
