/** A browser's sound that is only pretended: it makes none, and writes down what was asked of it. */

/** A number that may change with time. `asked` has each change: how, and with which numbers. */
const param = () => {
  const asked: [how: string, ...numbers: number[]][] = [],
    ask =
      (how: string) =>
      (...numbers: number[]) =>
        void asked.push([how, ...numbers])
  return {
    value: 0,
    asked,
    setValueAtTime: ask('set'),
    exponentialRampToValueAtTime: ask('exponential'),
    linearRampToValueAtTime: ask('linear'),
    setTargetAtTime: ask('target'),
  }
}
export interface Node {
  kind: string
  type?: string
  buffer?: unknown
  gain: ReturnType<typeof param>
  frequency: ReturnType<typeof param>
  Q: ReturnType<typeof param>
  playbackRate: ReturnType<typeof param>
  /** What it is connected to. */
  to: unknown[]
  /** The numbers it was started and stopped with. */
  from?: number[]
  until?: number[]
  connect<T>(to: T): T
  start(...at: number[]): void
  stop(...at: number[]): void
}
/** Every sound that has been begun, in order. Empty it (`started.length = 0`) before what you want to count. */
export const started: Node[] = []
const make = (kind: string): Node => {
  const n: Node = {
    kind,
    gain: param(),
    frequency: param(),
    Q: param(),
    playbackRate: param(),
    to: [],
    connect: to => {
      n.to.push(to)
      return to
    },
    start: (...at) => {
      n.from = at
      started.push(n)
    },
    stop: (...at) => {
      n.until = at
    },
  }
  return n
}
/** Any part of it, where it does not matter which. */
export const node = () => make('node')
/** Stands in for `AudioContext`. */
export class Speakers {
  currentTime = 0
  sampleRate = 8
  state = 'running'
  resume = async () => {}
  createBuffer = () => ({ getChannelData: () => new Float32Array(16) })
  createDynamicsCompressor = () => make('compressor')
  createGain = () => make('gain')
  createBiquadFilter = () => make('filter')
  createBufferSource = () => make('buffer')
  createOscillator = () => make('oscillator')
}
