// Just enough of a page and a graphics card for three.js to draw on. Nothing is drawn, and the card can be taken away as a browser does it.
const pen = new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true }),
  element = () => ({
    width: 1,
    height: 1,
    style: {},
    getContext: () => pen,
    addEventListener() {},
    removeEventListener() {},
  })
Object.assign(globalThis, {
  document: { createElement: element, createElementNS: element },
  Path2D: class {},
  Image: class {
    addEventListener() {}
  },
  ImageData: class {
    data = new Uint8ClampedArray(4)
  },
  innerWidth: 800,
  innerHeight: 600,
  devicePixelRatio: 1,
  addEventListener() {},
})

/** A canvas whose graphics card agrees to everything and draws nothing. While it is `lost` the card answers nothing at all. `asked` hears
 * each question before it is answered. */
export function canvas() {
  const state = { lost: false, asked: (_what: string) => {} },
    heard: Record<string, ((e: unknown) => void)[]> = {},
    codes: Record<string, number> = {},
    code = (k: string) => (codes[k] ??= Object.keys(codes).length + 1),
    named = /^[A-Z0-9_]+$/
  const answers: Record<string, (...a: never[]) => unknown> = {
    getContextAttributes: () => ({}),
    getExtension: (n: string) =>
      /ovr/i.test(n) ? null : new Proxy({}, { get: (_, k) => (named.test(String(k)) ? code(String(k)) : () => {}) }),
    getSupportedExtensions: () => [],
    getShaderPrecisionFormat: () => ({ precision: 23, rangeMin: 127, rangeMax: 127 }),
    getParameter: (k: number) =>
      k === code('VERSION')
        ? 'WebGL 2.0'
        : k === code('SHADING_LANGUAGE_VERSION')
          ? 'WebGL GLSL ES 3.00'
          : k === code('SCISSOR_BOX') || k === code('VIEWPORT')
            ? [0, 0, 800, 600]
            : 4096,
    getProgramParameter: (_: never, k: number) => (k === code('LINK_STATUS') || k === 0x91b1 ? true : 0),
    getShaderParameter: () => true,
    getProgramInfoLog: () => '',
    getShaderInfoLog: () => '',
    getError: () => 0,
    checkFramebufferStatus: () => code('FRAMEBUFFER_COMPLETE'),
    getUniformLocation: () => ({}),
    getAttribLocation: () => 0,
  }
  const gl = new Proxy(
    {},
    {
      get: (_, k) => {
        if (typeof k !== 'string') return undefined
        if (k === 'isContextLost') return () => state.lost
        if (named.test(k)) return code(k)
        const answer = answers[k] ?? (k.startsWith('create') ? () => ({}) : () => {})
        return (...a: never[]) => {
          state.asked(k)
          return state.lost ? null : answer(...a)
        }
      },
    },
  ) as WebGL2RenderingContext
  return {
    gl,
    state,
    element: {
      ...element(),
      isConnected: true,
      getContext: () => gl,
      addEventListener: (n: string, f: (e: unknown) => void) => (heard[n] ??= []).push(f),
      removeEventListener: (n: string, f: (e: unknown) => void) => (heard[n] = (heard[n] ?? []).filter(h => h !== f)),
    } as unknown as HTMLCanvasElement,
    fire(name: string, preventDefault = () => {}) {
      for (const f of heard[name] ?? []) f({ preventDefault })
    },
  }
}
