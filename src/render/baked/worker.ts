/** Decodes `.light` files off the main thread and transfers the finished texture buffers back without copying. */
import { decodeAir, decodeSurface, type AirDecoded, type SurfaceDecoded } from './decode.ts'

export type DecodeAsk =
  | { id: number; kind: 'surface'; map: ArrayBuffer; points: ArrayBuffer }
  | { id: number; kind: 'air'; file: ArrayBuffer }

export type DecodeReply =
  { id: number; surface: SurfaceDecoded } | { id: number; air: AirDecoded } | { id: number; error: string }

interface WorkerScope {
  onmessage: ((e: MessageEvent<DecodeAsk>) => void) | null
  postMessage(msg: DecodeReply, transfer?: Transferable[]): void
}

const scope = self as unknown as WorkerScope

scope.onmessage = async ({ data: ask }) => {
  try {
    if (ask.kind === 'surface') {
      const surface = await decodeSurface(ask.map, ask.points)
      scope.postMessage({ id: ask.id, surface }, [
        ...surface.light.map(l => l.data.buffer as ArrayBuffer),
        surface.extra.buffer as ArrayBuffer,
        surface.pointsLight.buffer as ArrayBuffer,
        surface.pointsExtra.buffer as ArrayBuffer,
      ])
    } else {
      const res = await decodeAir(ask.file)
      scope.postMessage({ id: ask.id, air: res }, [
        res.half.buffer as ArrayBuffer,
        res.sky.buffer as ArrayBuffer,
        res.fire.buffer as ArrayBuffer,
      ])
    }
  } catch (e) {
    scope.postMessage({ id: ask.id, error: e instanceof Error ? e.message : String(e) })
  }
}
