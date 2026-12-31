/**
 * The world is human scale: a five-stud-tall figure is 1.75 m, so one stud is 0.35 m.
 * A plate is 0.4 of a stud high and a brick is three plates, so five plates stacked up are as tall as two studs are wide.
 */
export const STUD = 0.35
export const PLATE = 0.14
export const BRICK = PLATE * 3
export const STUD_RADIUS = STUD * 0.3
export const STUD_HEIGHT = 0.07

export const GRAVITY = 9.81
export const STEP = 1 / 120
export const WATER_DENSITY = 1000
