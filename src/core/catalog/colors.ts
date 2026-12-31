export interface Color {
  name: string
  hex: number
  clear?: boolean
  /** What else a search may call it, with commas between: "dark blue" is one name of two words. */
  tags?: string
}
export const COLORS: Color[] = [
  { name: 'Red', hex: 0xc4120a },
  { name: 'Orange', hex: 0xf07008 },
  { name: 'Yellow', hex: 0xf9bd04 },
  { name: 'Lime', hex: 0x94bc0c },
  { name: 'Green', hex: 0x12863a },
  { name: 'Teal', hex: 0x069a94 },
  { name: 'Sky', hex: 0x5aa8dc, tags: 'light blue, azure' },
  { name: 'Blue', hex: 0x0b57ae },
  { name: 'Navy', hex: 0x14264a, tags: 'dark blue' },
  { name: 'Purple', hex: 0x5f3a94, tags: 'violet' },
  { name: 'Pink', hex: 0xe67fae },
  { name: 'White', hex: 0xf2f1ec },
  { name: 'Light Gray', hex: 0x9ea3a6, tags: 'gray, grey, light grey, silver' },
  { name: 'Dark Gray', hex: 0x565b60, tags: 'dark grey' },
  { name: 'Black', hex: 0x17181a },
  { name: 'Tan', hex: 0xd9c08c, tags: 'beige, sand' },
  { name: 'Brown', hex: 0x5e3218 },
  { name: 'Clear', hex: 0xd8eef4, clear: true, tags: 'transparent, glass' },
  { name: 'Clear Blue', hex: 0x3f9fe8, clear: true, tags: 'transparent blue, glass' },
  { name: 'Clear Red', hex: 0xe2231a, clear: true, tags: 'transparent red, glass' },
  { name: 'Clear Yellow', hex: 0xf5dc2c, clear: true, tags: 'transparent yellow, glass' },
  // Saves know colors by their place in this list, so new ones go at the end.
  { name: 'Sand', hex: 0xd8b07a, tags: 'desert, beige' },
  { name: 'Dark Sand', hex: 0xc99e66, tags: 'desert, beige' },
  { name: 'Rust', hex: 0x8c4a2a, tags: 'dark orange, terracotta' },
  { name: 'Leaf Green', hex: 0x4c8f2b, tags: 'bush, foliage' },
  { name: 'Spring Green', hex: 0x66a534, tags: 'bush, foliage' },
  { name: 'Slate', hex: 0x4f6880, tags: 'blue grey, blue gray, kestrel' },
]
/** Whether this is a color's place in the list. Anything from a save or from another computer is asked this first: an array has names such as `length` too. */
export const isColor = (n: unknown): n is number =>
  Number.isInteger(n) && (n as number) >= 0 && (n as number) < COLORS.length
export const colorIndex = (name: string) =>
  Math.max(
    0,
    COLORS.findIndex(c => c.name === name),
  )
