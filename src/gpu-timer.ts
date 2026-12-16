// GPU pass timing for benchmarks only. Nothing here runs in normal play:
// Multisample creates a timer only when the session holds the bench key.
export const gpuSpans = ['shadow', 'main', 'contact', 'gather', 'present'] as const
export type GpuSpan = typeof gpuSpans[number]
export type GpuSpanTimes = { p50: number, p95: number, n: number }
export type GpuTimes = Partial<Record<GpuSpan, GpuSpanTimes>>

type TimerQueries = { TIME_ELAPSED_EXT: number, GPU_DISJOINT_EXT: number }
type Slot = { query: WebGLQuery, span: number, frame: FrameRecord }
type FrameRecord = { id: number, pending: number, open: boolean, drop: boolean, seen: number, sums: Float64Array }

// Keep a few minutes of frames at 120 Hz per span, then overwrite the oldest.
const history = 1 << 16
// A result is first polled two whole frames after the frame that issued it,
// so reading it never waits on the GPU.
const latency = 2

// One TIME_ELAPSED query is open at a time, never nested. Spans of one name
// in a frame add up to one sample. A disjoint event invalidates every result
// still in flight, so those frames are dropped rather than averaged in.
export class GpuTimer {
  readonly supported: boolean
  private readonly ext: TimerQueries | null
  private readonly free: Slot[] = []
  private readonly flight: Slot[] = []
  private readonly records: FrameRecord[] = []
  private readonly spare: FrameRecord[] = []
  private readonly samples = gpuSpans.map(() => new Float64Array(0))
  private readonly counts = gpuSpans.map(() => 0)
  private active?: Slot
  private current: FrameRecord
  private now = 0

  constructor(private readonly gl: WebGL2RenderingContext) {
    this.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2') as TimerQueries | null
    this.supported = !!this.ext
    this.current = this.record()
    if (!this.ext) return
    for (let i = 0; i < gpuSpans.length; i++) this.samples[i] = new Float64Array(history)
    for (let i = 0; i < 16; i++) this.slot()
    // Clear a disjoint flag left by earlier work.
    gl.getParameter(this.ext.GPU_DISJOINT_EXT)
  }

  begin(span: GpuSpan) {
    if (!this.ext) return
    this.end()
    const slot = this.free.pop() ?? this.make()
    if (!slot) return
    slot.span = gpuSpans.indexOf(span)
    slot.frame = this.current
    this.current.pending++
    this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, slot.query)
    this.active = slot
  }

  end() {
    if (!this.ext || !this.active) return
    this.gl.endQuery(this.ext.TIME_ELAPSED_EXT)
    this.flight.push(this.active)
    this.active = undefined
  }

  // Call once per frame, before the frame's first span.
  frame() {
    this.advance(latency)
  }

  // Milliseconds per frame for each span that ran. Collects every result
  // already available, however recent, so call it between frames.
  read(): GpuTimes {
    this.advance(-1)
    const out: GpuTimes = {}
    gpuSpans.forEach((span, i) => {
      const n = Math.min(this.counts[i], history)
      if (!n) return
      const sorted = this.samples[i].slice(0, n).sort()
      const at = (q: number) => Math.round(sorted[Math.min(n - 1, Math.floor(n * q))] * 1000) / 1000
      out[span] = { p50: at(.5), p95: at(.95), n }
    })
    return out
  }

  reset() {
    this.end()
    for (const record of this.records) record.drop = true
    this.counts.fill(0)
  }

  private advance(age: number) {
    if (!this.ext) return
    this.end()
    this.close(this.current)
    if (this.gl.getParameter(this.ext.GPU_DISJOINT_EXT)) for (const record of this.records) record.drop = true
    this.now++
    this.current = this.record()
    const { gl } = this
    let kept = 0
    for (const slot of this.flight) {
      const ready = slot.frame.id <= this.now - 1 - age &&
        gl.getQueryParameter(slot.query, gl.QUERY_RESULT_AVAILABLE) as boolean
      if (!ready) {
        this.flight[kept++] = slot
        continue
      }
      const record = slot.frame
      if (!record.drop) {
        record.sums[slot.span] += (gl.getQueryParameter(slot.query, gl.QUERY_RESULT) as number) / 1e6
        record.seen |= 1 << slot.span
      }
      record.pending--
      this.free.push(slot)
      if (!record.open && !record.pending) this.commit(record)
    }
    this.flight.length = kept
  }

  private close(record: FrameRecord) {
    record.open = false
    if (!record.pending) this.commit(record)
  }

  private commit(record: FrameRecord) {
    if (!record.drop) {
      for (let i = 0; i < gpuSpans.length; i++) {
        if (!(record.seen & 1 << i)) continue
        this.samples[i][this.counts[i] % history] = record.sums[i]
        this.counts[i]++
      }
    }
    // Swap-remove: the frame loop allocates nothing once warm.
    const { records } = this
    records[records.indexOf(record)] = records[records.length - 1]
    records.length--
    this.spare.push(record)
  }

  private record() {
    const record = this.spare.pop() ??
      { id: 0, pending: 0, open: true, drop: false, seen: 0, sums: new Float64Array(gpuSpans.length) }
    record.id = this.now
    record.pending = record.seen = 0
    record.open = true
    record.drop = false
    record.sums.fill(0)
    this.records.push(record)
    return record
  }

  private make() {
    const query = this.gl.createQuery()
    return query ? { query, span: 0, frame: this.current } : undefined
  }

  private slot() {
    const slot = this.make()
    if (slot) this.free.push(slot)
  }
}

// Bench mode is opt-in per session, like the driver-ready key. Timer queries
// flush a command buffer at every span boundary on ANGLE Metal, so they
// need their own key and stay off in runs that time frames.
export function benchSession(): { pixels?: number, gpu: boolean } | undefined {
  try {
    const session = globalThis.sessionStorage
    if (session?.getItem('sandur.bench') !== '1') return
    const pixels = Number(session.getItem('sandur.bench.pixels'))
    return {
      pixels: Number.isFinite(pixels) && pixels > 0 ? pixels : undefined,
      gpu: session.getItem('sandur.bench.gpu') === '1',
    }
  } catch {
    return
  }
}
