/** Browsers stop drawing a tab nobody is looking at and slow its timers to a crawl, but not a worker's. This keeps a shared world going there. */
export class Ticker {
  private worker: Worker | null = null
  private last = 0
  /** Where the worker reads what it does. Taken back too soon, some browsers have not read it yet. */
  private url = ''
  constructor(tick: (dt: number) => void) {
    this.url = URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 16)'], { type: 'text/javascript' }))
    this.worker = new Worker(this.url)
    this.worker.onmessage = () => {
      this.read()
      const now = performance.now(),
        dt = (now - this.last) / 1000
      this.last = now
      if (document.hidden) tick(Math.min(dt, 0.25))
    }
  }
  private read() {
    if (this.url) URL.revokeObjectURL(this.url)
    this.url = ''
  }
  stop() {
    this.read()
    this.worker?.terminate()
    this.worker = null
  }
}
