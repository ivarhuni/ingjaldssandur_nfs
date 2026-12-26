// Metal builds the pipeline of a program on its first draw. After an update
// none of them is kept, and one draw of a whole race waits 20 seconds with the
// page standing still. Behind the loading screen the same draw is made again
// and again instead: each time the gate lets through what is new until the
// slice is full, and leaves out the rest. The page lives in between.
//
// What passes the gate is every drawing of the scene itself, into whatever
// target it begins with: the world, and the plate of the paint's reflections.
// Nobody ever sees those, and both are drawn anew afterwards. A picture of the
// scene that is taken once and kept must not be taken in here. Whatever else
// is drawn on the way (a map of its own, the shadows, the grass from above) is
// drawn as always.

type GL = WebGL2RenderingContext
type Any = Record<string, (...args: never[]) => unknown>
const plain = ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced'] as const
const many = ['multiDrawArraysWEBGL', 'multiDrawElementsWEBGL', 'multiDrawArraysInstancedWEBGL', 'multiDrawElementsInstancedWEBGL'] as const

export class DrawGate {
  /** Something new was left out of this slice. */
  left = false
  private readonly drawn = new Map<WebGLFramebuffer | null, Set<WebGLProgram | null>>()
  private readonly pictures: (WebGLFramebuffer | null)[] = []
  private program: WebGLProgram | null = null
  private target: WebGLFramebuffer | null = null
  private undo: (() => void)[] = []
  private since?: number
  private last = 0
  private waiting = 0
  private batch = 1
  private full = false

  constructor(private readonly gl: GL, private readonly slice = 250, private readonly now = () => performance.now()) {}

  open() {
    const { gl } = this
    this.left = this.full = false
    this.since = undefined
    this.waiting = 0
    this.pictures.length = 0
    this.program = gl.getParameter(gl.CURRENT_PROGRAM) as WebGLProgram | null
    this.target = gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING) as WebGLFramebuffer | null
    this.before(gl, 'useProgram', program => { this.program = program as WebGLProgram | null })
    this.before(gl, 'bindFramebuffer', (kind, target) => { if (kind !== gl.READ_FRAMEBUFFER) this.target = target as WebGLFramebuffer | null })
    for (const name of plain) this.guard(gl, name)
    const batches = gl.getExtension('WEBGL_multi_draw') as object | null
    if (batches) for (const name of many) if (name in batches) this.guard(batches, name)
  }
  close() {
    for (const back of this.undo.reverse()) back()
    this.undo = []
  }
  /** Yes, once: the first time that nothing new was left out of the world. What finishes a picture is the same for every slice. */
  whole() { return !this.left && !this.told && (this.told = true) }
  private told = false
  /** The scene begins to draw itself, into whatever is bound now. */
  enter() { this.pictures.push(this.target) }
  leave() { this.pictures.pop() }

  private wrap(on: object, name: string, make: (was: (...args: unknown[]) => unknown) => (...args: unknown[]) => unknown) {
    const owner = on as Any, own = Object.hasOwn(on, name), was = owner[name]
    owner[name] = make((...args) => was.apply(on, args as never[])) as Any[string]
    this.undo.push(() => { if (own) owner[name] = was; else Reflect.deleteProperty(on, name) })
  }
  private before(on: object, name: string, see: (...args: unknown[]) => void) {
    this.wrap(on, name, was => (...args) => { see(...args); return was(...args) })
  }
  private guard(on: object, name: string) {
    this.wrap(on, name, was => (...args) => {
      if (!this.pictures.length || this.pictures.at(-1) !== this.target) return was(...args)
      if (!this.lets()) return
      was(...args)
      this.wait()
    })
  }
  private lets() {
    let done = this.drawn.get(this.target)
    if (!done) this.drawn.set(this.target, done = new Set())
    if (done.has(this.program)) return false
    // However long the rest of the frame took, a slice brings something new.
    if (this.full) return !(this.left = true)
    this.since ??= this.last = this.now()
    done.add(this.program)
    return true
  }
  // Only a question that needs an answer waits for the driver. While the draws
  // are quick, as on every evening but the first, it is asked less often; but
  // quick ones and slow ones come in runs, and a slow run must not hide in one
  // long wait.
  private wait() {
    if (++this.waiting < this.batch) return
    this.gl.getError()
    const now = this.now()
    this.batch = now - this.last > 4 ? 1 : Math.min(8, this.batch * 2)
    this.waiting = 0
    this.last = now
    this.full = now - this.since! > this.slice
  }
}

// A page that nobody sees gets no frames, and loads on all the same.
const frame = () => new Promise<void>(done => {
  const late = setTimeout(done, 120)
  requestAnimationFrame(() => { clearTimeout(late); setTimeout(done) })
})
/** Draw until nothing in it is new. Stops when going() says no. */
export async function drawInSlices(gate: DrawGate, draw: () => void, going: () => boolean, breathe = frame) {
  for (let i = 0; i < 400 && going(); i++) {
    gate.open()
    try { draw() } finally { gate.close() }
    if (!gate.left) return
    await breathe()
  }
}
