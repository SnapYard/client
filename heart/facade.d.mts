import type { Group, Mesh, Scene, Material, WebGLRenderer, PerspectiveCamera } from 'three'
import type R from '@dimforge/rapier3d-compat'
type At = { x: number; y: number; z: number }
type Visitor = At & { id: number }
type Steer = { x: number; z: number; up: boolean; down: boolean }
type Spin = At & { w: number }
type Spare = { body: R.RigidBody; radius: number; half: number; mass: number; valid(): boolean; axle: Spin }
type Pose = { rescue?: boolean; p: At; up: At; yaw: number; bank: number; pitch: number; velocity: At }
type Chirper = (seed: number, mass: number, kind: string) => void
export type Shape = { cells: unknown[]; unit: number }
export type BodyPlan = { id: string; name: string; design: Shape; issue: string }
export type Moment = { site: string; mask: number; when: number }
export type Learned = { scene: number; k: number; goal: number }
export type Passport = {
  preview?: boolean
  log: { visit(): void; away: boolean }
  shelf: BodyPlan[]
  forms: BodyPlan[]
  who: { name: string; seed: number; story?: { lessons: { mask: number }[] } }
  key: string
  pick: number
  remove(id: string): string
  rename(id: string, name: string): string
  select(id: string): string
  store(d: Shape, name: string): string
}
type Gallery = { renderer: WebGLRenderer; interrupted: boolean }
export function sketch(d: Shape, stage: Gallery, who: Passport['who']): HTMLCanvasElement
export function signature(d: Shape): string
export function bodyLabel(d: Shape): string
export const supply: {
  id: string
  label: string
  desc: string
  stock: number
  picture: string
  n?: number
  min: number
  max: number
}[]
export const scaleNames: string[]
export const traitDisplay: string[][]
export const yardScenes: Record<
  string,
  { place: string; trait: number; ask: string; choices: string[]; effect: string[] }
>
export function explainMoment(
  who: Passport['who'],
  mask: number,
  change?: Learned,
): {
  map: string
  high: string[]
  count: number
  received?: string
  detail: string
  history: { place: string; habit: string; progress: string; mask: number }[]
}
export function animateChange(view: HTMLElement, change: Learned): (t: number) => boolean
export class YardJack {
  constructor(
    stage: { scene: Scene; camera: PerspectiveCamera; renderer: WebGLRenderer },
    frame: HTMLElement,
    book: Passport,
    body?: BodyPlan,
  )
  draw(t: number): void
  dispose(): void
  zoom(factor: number): void
  turn(dx: number, dy: number): void
  flip(): void
  get bearing(): string
  change(action: 'undo' | 'clear' | number): string
  get original(): BodyPlan | undefined
  get dirty(): boolean
  get design(): Shape
  get info(): {
    picks: Record<string, number>
    total: number
    budget: number
    scale: number
    undo: boolean
    stats: string
    note: string
    trouble: string
  }
  place(x: number, y: number, tool: string, n: number, commit?: boolean, reverse?: boolean): string
  clear(): void
}
export function returning(
  storage: Storage | undefined,
  preview?: boolean,
  realm?: string,
  present?: () => boolean,
): Passport | null
export function chirp(
  ctx: AudioContext,
  out: AudioNode,
  seed: number,
  mass: number,
  t: number,
  kind: string,
  volume?: number,
): void
export const finishes: Material[]
export class Watching {
  get reach(): { at: At; t: number } | undefined
  constructor(scene: Scene, chirp: Chirper)
  paint(
    time: number,
    player: At,
    camera: At,
    photo: number[] | undefined,
    frame: [number[], number[], number] | null,
  ): boolean
  dispose(): void
}
export function stamp(book: Passport, num: number, stage: Gallery): HTMLCanvasElement
export function call(
  ctx: AudioContext,
  output: AudioNode,
  seed: number,
  mass: number,
  start: number,
  deep: boolean,
  volume: number,
): void
export class Reunion {
  constructor(
    world: {
      r: typeof R
      physics: R.World
      collider: R.Collider
      scene: Scene
      water: number
      shore: number
      figures: ReadonlySet<number>
      chirp: Chirper
      shelterPart: (c: R.Collider) => boolean
      studs: (c: R.Collider, x: number, y: number, z: number) => number
      mainland: (at: At) => boolean
    },
    inventory: Passport,
    choice: number,
  )
  get reach(): { at: At; t: number } | undefined
  get flies(): boolean
  get riding(): boolean
  get home(): At | undefined
  readonly needsSpace: boolean
  readonly extent: number
  get height(): number
  get status(): {
    age: number
    mood: string
    activity: string
    message: string
    nap: boolean
    /** What Pip does at home while staying there, and what is wrong with the home. */
    at: '' | 'napping' | 'bed' | 'yard' | 'lost'
    lack: string
    bed: boolean
    yielding: boolean
    wet: boolean
    route: string
    knowsBed: boolean
    tire: boolean
    returns: number
    riding: boolean
    airborne: boolean
    landing: boolean
    canRide: boolean
    flies: boolean
    advice?: string
  }
  pat(at: At): string
  readonly settled: boolean
  readonly canSettle: boolean
  settle(): string
  readonly room: { height: number; radius: number }
  moveIn(at: At): string
  bed(at: At, yaw: number, mark: boolean): string
  throw(at: At, yaw: number, pitch: number, spare?: Spare): string
  mount(at: At): string
  leave(force?: boolean): { at?: At; issue?: string }
  post(full: boolean): number[]
  get door(): number | undefined
  get target(): At | undefined
  get mass(): number
  get moments(): { mask: number; recent: Moment[] }
  get roaming(): boolean
  putAway(away: boolean): string
  roam(): void
  teach(moment: Moment, goal: number): Learned | string
  get waiting(): boolean
  get stowed(): boolean
  get position(): At
  noticeBlock(at: At, existing: () => boolean): void
  watch(
    move: { move: string; start: number; yaw: number } | undefined,
    t: number,
    beat: number,
    building: boolean,
  ): void
  stay(): void
  call(at: At, yaw: number): void
  step(at: At, yaw: number, moving: boolean, aboard: boolean, visitors: Visitor[], input?: Steer): Pose | undefined
  owns(c: R.Collider): boolean
  paint(time: number, player: At, camera: At, watching: boolean): void
  dispose(): void
}
export class Watcher {
  constructor(root: Group, set: Scenery)
  look(t: number, welcome: number, target: At): void
}
export function loadScene(name: string): Promise<ArrayBuffer>
export class Scenery {
  constructor(parent: Group, bytes: ArrayBuffer, later?: boolean)
  next(): boolean
  time: { value: number }
  groups: Map<string, Mesh>
  /** What burns, waves or falls, by its name and its place. */
  marks: Mark[]
}
export type Mark = [name: string, x: number, y: number, z: number, ...more: number[]]
export function hangGardens(set: Scenery): void
export function beams(parent: Group, marks: Mark[], clock: { value: number }): void
export function candles(parent: Group, marks: Mark[], clock: { value: number }): void
export function standards(parent: Group, marks: Mark[], clock: { value: number }): void
export const water: number
export const ridges: { s: number; z: number; h: number; inner: number; outer: number; i: number }[]
export const shoulders: { x: number; z: number; w: number; d: number; h: number }[]
export const crests: { x: number; z: number; h: number; r: number }[]
export const quay: { x: number; y: number; z: number; w: number; end: number }
export const stairs: {
  x: number
  w: number
  landing: { from: number; to: number }
  foot: number
  tread: number
  post: { x: number; z: number }
}
export const summitGate: { x: number; y: number; z: number; scale: number }
export const treads: { z: number; top: number }[]
export const lantern: { x: number; z: number; floor: number }
