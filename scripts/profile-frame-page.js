// The in-page half of scripts/profile-frame.mjs. It is injected before the
// game's own code and changes nothing in src/. It replaces the display clock
// with a fixed step and every random seed with a fixed one, so frame N shows
// the same picture in every run and in every build. It reaches the renderer
// through the hook Three offers its browser extension (__THREE_DEVTOOLS__).
export function instrument({ seed, stepMs }) {
  const realNow = performance.now.bind(performance)
  const nativeFrame = window.requestAnimationFrame.bind(window)
  const P = window.sandurProfile = {
    realNow, frame: -1, simulated: 0, hold: false, started: false, ready: () => false, script: [],
    before: null, after: null, renderer: null, world: null, waiters: [], errors: [],
  }

  // The development server sends more files than the list holds by default.
  performance.setResourceTimingBufferSize(5000)

  // Seeds. The race seed comes from crypto; sound and a few effects use Math.random.
  let state = seed >>> 0
  Math.random = () => {
    state = state + 0x6D2B79F5 | 0
    let t = Math.imul(state ^ state >>> 15, 1 | state)
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t
    return ((t ^ t >>> 14) >>> 0) / 4294967296
  }
  crypto.getRandomValues = values => {
    for (let i = 0; i < values.length; i++) values[i] = Math.imul(seed + i + 1, 2654435761) >>> 0
    return values
  }

  // Menus keep real time, because they draft work against a time budget.
  // From the loading screen on, time moves one fixed step per drawn frame.
  // The loading screen stops the clock at one fixed value: it lasts a
  // different number of frames each time, and the game's step accumulator
  // rounds differently at a different time of day.
  const base = 2 ** 21
  const live = () => {
    const screen = document.body?.dataset.screen
    if (screen === 'loading' && P.simulated !== base) P.simulated = base
    return screen === 'loading' || screen === 'race' || screen === 'field'
  }
  let drawn = realNow()
  performance.now = () => live() ? P.simulated : P.simulated + (realNow() - drawn)

  // One native callback runs every callback the game asked for, so the script
  // time of a frame has one start and one end.
  let queue = new Map(), nextId = 1, transferringStill = false
  window.requestAnimationFrame = fn => {
    queue.set(nextId, fn)
    return nextId++
  }
  window.cancelAnimationFrame = id => queue.delete(id)
  P.key = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, key: code, bubbles: true, cancelable: true }))
  function pump() {
    nativeFrame(pump)
    if (transferringStill) return
    const now = realNow()
    if (!live()) P.simulated += now - drawn
    else if (document.body.dataset.screen !== 'loading') P.simulated += P.hold ? 1e-4 : stepMs
    drawn = now
    if (!P.started && P.ready()) P.started = true
    if (P.started && !P.hold) {
      P.frame++
      for (const [at, type, code] of P.script) if (at === P.frame) P.key(type, code)
    }
    P.idle?.()
    P.before?.()
    const start = realNow()
    const run = queue
    queue = new Map()
    for (const [id, fn] of run) {
      if (!run.has(id)) continue
      try {
        fn(P.simulated)
      } catch (error) {
        P.errors.push(String(error?.stack ?? error))
        reportError(error)
      }
    }
    P.after?.(start, realNow())
    if (P.waiters.length) for (const done of P.waiters.splice(0)) done()
  }
  nativeFrame(pump)
  const tick = P.tick = () => new Promise(done => P.waiters.push(done))
  P.until = async frame => { while (P.frame < frame) await tick() }

  window.__THREE_DEVTOOLS__ = new EventTarget()
  window.__THREE_DEVTOOLS__.addEventListener('observe', event => {
    if (!event.detail.isScene && event.detail.shadowMap) P.renderer = event.detail
  })
  const isWorld = scene => scene.isScene && scene.children.length > 2
  const context = () => P.renderer.getContext()

  // Wait until the GPU has finished this frame. Spin for the expected time
  // first: a page that sleeps here is moved between fast and slower cores,
  // which changed script times by a third from run to run. A read-back then
  // confirms the end, because Chrome does not defer it.
  const pixel = new Uint8Array(4)
  let expected = 8
  function harnessSync(start) {
    const gl = context()
    gl.flush()
    while (realNow() - start < expected);
    const before = realNow()
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
    expected += realNow() - before > 1.2 ? .4 : -.1
  }

  // The page can land on either of this Mac's two kinds of fast core, at any
  // clock, and that scales all script alike. Time one fixed loop beside every
  // frame's script, so the report can state script time at one core speed.
  let sink = 1
  function coreLoop() {
    const start = realNow()
    let x = sink | 1
    for (let i = 0; i < 60000; i++) {
      x ^= x << 13
      x ^= x >>> 17
      x ^= x << 5
    }
    sink = x
    return realNow() - start
  }

  // Whole-frame GPU time. One query per frame and never one per pass: on
  // ANGLE Metal a query ends the command buffer, and spans of neighbouring
  // passes overlap (see src/gpu-timer.ts).
  const timer = {
    ext: null, free: [], flight: [], active: null,
    start() {
      const gl = context()
      this.ext ??= gl.getExtension('EXT_disjoint_timer_query_webgl2')
      if (!this.ext) return false
      this.active = this.free.pop() ?? gl.createQuery()
      gl.beginQuery(this.ext.TIME_ELAPSED_EXT, this.active)
      return true
    },
    stop(done) {
      if (!this.active) return
      context().endQuery(this.ext.TIME_ELAPSED_EXT)
      this.flight.push({ query: this.active, done })
      this.active = null
    },
    poll() {
      const gl = context()
      while (this.flight.length && gl.getQueryParameter(this.flight[0].query, gl.QUERY_RESULT_AVAILABLE)) {
        const { query, done } = this.flight.shift()
        done(gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6)
        this.free.push(query)
      }
    },
    async drain() {
      for (let i = 0; i < 400 && this.flight.length; i++) {
        this.poll()
        await tick()
      }
    },
  }
  P.timerSupported = () => !!context().getExtension('EXT_disjoint_timer_query_webgl2')

  // Wall-clock segments inside the world render. Ten clock reads a frame.
  function segmentRenderer() {
    const r = P.renderer, seg = { matrices: 0, cull: 0, shadow: 0, main: 0, post: 0 }
    const render = r.render, shadow = r.shadowMap.render
    let mark = 0, inWorld = false
    r.shadowMap.render = function (...args) {
      if (!inWorld) return shadow.apply(this, args)
      const start = realNow()
      seg.cull += start - mark
      const result = shadow.apply(this, args)
      mark = realNow()
      seg.shadow += mark - start
      return result
    }
    r.render = function (scene, camera) {
      const start = realNow()
      if (!isWorld(scene)) {
        render.call(this, scene, camera)
        seg.post += realNow() - start
        return
      }
      if (P.world !== scene) {
        P.world = scene
        const update = scene.updateMatrixWorld
        scene.updateMatrixWorld = function (force) {
          const begin = realNow()
          update.call(this, force)
          mark = realNow()
          seg.matrices += mark - begin
        }
      }
      mark = start
      inWorld = true
      try {
        render.call(this, scene, camera)
      } finally {
        inWorld = false
        seg.main += realNow() - mark
      }
    }
    return seg
  }

  // Record frames [from, to). sync waits for the GPU after every frame, so a
  // full command buffer never shows up as script time.
  P.record = async ({ from, to, sync = false, segments = false, query = false, profile = false }) => {
    await P.until(from - 4)
    // The first read-back and the first query are slow. Spend them before the window.
    const timed = query && P.timerSupported()
    if (sync) P.after = start => { coreLoop(); harnessSync(start) }
    await P.until(from - 1)
    const n = to - from
    const at = new Float64Array(n + 1), script = new Float64Array(n), core = new Float64Array(n), total = new Float64Array(n), gpu = new Float64Array(n)
    const parts = segments ? { matrices: new Float64Array(n), cull: new Float64Array(n), shadow: new Float64Array(n), main: new Float64Array(n), post: new Float64Array(n) } : undefined
    const seg = segments ? segmentRenderer() : undefined
    let i = 0
    performance.mark('profile-start')
    if (profile) console.profile('frame')
    await new Promise(done => {
      P.before = () => {
        at[i] = realNow()
        if (i === n) {
          P.before = P.after = null
          done()
          return
        }
        if (seg) for (const key in seg) seg[key] = 0
        if (timed) {
          timer.poll()
          timer.start()
        }
      }
      P.after = (start, end) => {
        const k = i++
        if (timed) timer.stop(ms => { gpu[k] = ms })
        script[k] = end - start
        if (sync) core[k] = coreLoop()
        if (sync) harnessSync(start)
        total[k] = realNow() - start
        if (seg) for (const key in seg) parts[key][k] = seg[key]
      }
    })
    if (profile) console.profileEnd('frame')
    performance.mark('profile-end')
    if (timed) await timer.drain()
    const list = a => Array.from(a, v => Math.round(v * 1000) / 1000)
    return {
      interval: list(at.subarray(1).map((v, k) => v - at[k])), script: list(script), core: list(core), total: list(total),
      gpu: timed ? list(gpu) : undefined,
      parts: parts && Object.fromEntries(Object.entries(parts).map(([key, a]) => [key, list(a)])),
      state: P.state(), errors: P.errors,
    }
  }
  P.state = () => {
    const text = s => document.querySelector(s)?.textContent?.trim()
    return { frame: P.frame, speed: text('[data-speed]'), position: text('[data-position]'), screen: document.body.dataset.screen }
  }

  // Which part of the scene an object belongs to.
  const groups = new WeakMap()
  function groupOf(object) {
    let name = groups.get(object)
    if (name !== undefined) return name
    const chain = []
    let top = object
    for (let o = object; o && !o.isScene; o = o.parent) {
      if (o.name) chain.push(o.name)
      top = o
    }
    const index = P.world ? P.world.children.indexOf(top) : -1
    const own = chain.reverse()
    name = (own.length ? own[0] : '#' + index + ' ' + top.type) + (own.length > 1 ? ' / ' + own[1] : '')
    groups.set(object, name)
    return name
  }

  // Name the pass of every render call. Only the final quad writes the canvas.
  function watchPasses() {
    const r = P.renderer, render = r.render, shadow = r.shadowMap.render
    P.pass = 'other'
    r.shadowMap.render = function (...args) {
      const outer = P.pass
      if (outer === 'main') P.pass = 'shadow'
      try { return shadow.apply(this, args) } finally { P.pass = outer }
    }
    r.render = function (scene, camera) {
      const outer = P.pass, target = r.getRenderTarget()
      if (isWorld(scene)) {
        P.world = scene
        P.pass = 'main'
        P.target = target
      } else P.pass = !target ? 'present' : target.texture?.name === 'Sun and lens diffusion' ? 'gather' : 'contact'
      try {
        if (P.clipPass !== P.pass || isWorld(scene)) return render.call(this, scene, camera)
        const open = clip()
        try { return render.call(this, scene, camera) } finally { open() }
      } finally { P.pass = outer }
    }
  }

  // One pixel of scissor: all the geometry work of a pass, none of its pixels.
  function clip() {
    const gl = context(), on = gl.isEnabled(gl.SCISSOR_TEST), box = gl.getParameter(gl.SCISSOR_BOX)
    gl.enable(gl.SCISSOR_TEST)
    gl.scissor(0, 0, 1, 1)
    return () => {
      gl.scissor(...box)
      if (!on) gl.disable(gl.SCISSOR_TEST)
    }
  }

  const bytesOf = data => data == null ? 0 : typeof data === 'number' ? data : data.byteLength ?? ((data.width ?? 0) * (data.height ?? 0) * 4)

  // Count every GL call, sound call and DOM write over the frames [from, to).
  P.count = async ({ from, to }) => {
    await P.until(from - 1)
    watchPasses()
    const r = P.renderer, gl = context()
    const passes = {}, objects = new Map(), targets = {}
    const bucket = () => passes[P.pass] ??= { draws: 0, instancedDraws: 0, multiDraws: 0, subdraws: 0, triangles: 0, programChanges: 0, vertexArrays: 0,
      textureBinds: 0, uniforms: 0, uniformBlocks: 0, otherState: 0, bufferUploads: 0, bufferBytes: 0, textureUploads: 0, textureBytes: 0,
      framebuffers: 0, calls: 0 }
    const mode = { 4: n => n / 3, 5: n => Math.max(0, n - 2), 6: n => Math.max(0, n - 2) }
    const restore = []
    const wrap = (owner, name, note) => {
      const original = owner[name]
      if (typeof original !== 'function') return
      const own = Object.prototype.hasOwnProperty.call(owner, name)
      owner[name] = function (...args) {
        note(args)
        return original.apply(this, args)
      }
      restore.push(() => { if (own) owner[name] = original; else delete owner[name] })
    }
    const proto = WebGL2RenderingContext.prototype
    for (const name of Object.getOwnPropertyNames(proto)) {
      const field = Object.getOwnPropertyDescriptor(proto, name)
      if (typeof field.value !== 'function' || name === 'constructor') continue
      const kind = /^draw(Elements|Arrays)/.test(name) ? 'draw' : name === 'useProgram' ? 'programChanges' : name === 'bindVertexArray' ? 'vertexArrays'
        : name === 'bindTexture' ? 'textureBinds' : /^uniformBlock|^bindBufferBase/.test(name) ? 'uniformBlocks' : /^uniform/.test(name) ? 'uniforms'
        : /^buffer(Sub)?Data$/.test(name) ? 'buffer' : /^(compressed)?[tT]ex(Sub)?(Image|Storage)/.test(name) ? 'texture'
        : name === 'bindFramebuffer' ? 'framebuffers' : /^(enable|disable|blend|depth|cull|stencil|polygon|color|front|scissor|viewport|activeTexture)/.test(name) ? 'otherState' : ''
      wrap(gl, name, args => {
        const b = bucket()
        b.calls++
        if (kind === 'draw') {
          const instanced = name.endsWith('Instanced')
          const n = name.startsWith('drawElements') ? args[1] : args[2]
          b.draws++
          if (instanced) b.instancedDraws++
          b.triangles += (mode[args[0]]?.(n) ?? 0) * (instanced ? args.at(-1) : 1)
        } else if (kind === 'buffer') {
          b.bufferUploads++
          const data = args[name === 'bufferData' ? 1 : 2]
          b.bufferBytes += args[4] ? args[4] * (data.BYTES_PER_ELEMENT ?? 1) : bytesOf(data)
        } else if (kind === 'texture') {
          b.textureUploads++
          if (!/Storage/.test(name)) b.textureBytes += bytesOf(args.findLast(a => a && typeof a === 'object'))
        } else if (kind) b[kind]++
      })
    }
    // Three r180 sends BatchedMeshes through an extension, outside
    // WebGL2RenderingContext. Count the submission once and all of its faces.
    const multi = gl.getExtension('WEBGL_multi_draw')
    function countBatch(type, counts, start, count) {
      const b = bucket()
      b.calls++
      b.draws++
      b.multiDraws++
      b.subdraws += count
      for (let i = start; i < start + count; i++) b.triangles += mode[type]?.(counts[i]) ?? 0
    }
    if (multi) {
      wrap(multi, 'multiDrawElementsWEBGL', ([type, counts, start, , , , count]) => countBatch(type, counts, start, count))
      wrap(multi, 'multiDrawArraysWEBGL', ([type, , , counts, start, count]) => countBatch(type, counts, start, count))
    }
    // Object tables, from the one function every mesh draw goes through.
    const direct = r.renderBufferDirect
    r.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
      const key = P.pass + ' | ' + groupOf(object)
      let row = objects.get(key)
      if (!row) objects.set(key, row = { draws: 0, triangles: 0, instances: 0, meshes: new Set(), materials: new Set() })
      const before = passes[P.pass]?.triangles ?? 0
      direct.call(this, camera, scene, geometry, material, object, group)
      row.draws++
      row.triangles += (passes[P.pass]?.triangles ?? 0) - before
      row.instances += object.isInstancedMesh ? object.count : 1
      row.meshes.add(object.uuid)
      row.materials.add(material.uuid)
    }
    restore.push(() => { r.renderBufferDirect = direct })

    const sound = {}, hear = name => { sound[name] = (sound[name] ?? 0) + 1 }
    for (const name of ['setValueAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime', 'setTargetAtTime', 'setValueCurveAtTime', 'cancelScheduledValues', 'cancelAndHoldAtTime'])
      wrap(AudioParam.prototype, name, () => hear('param schedule'))
    const value = Object.getOwnPropertyDescriptor(AudioParam.prototype, 'value')
    Object.defineProperty(AudioParam.prototype, 'value', { ...value, set(v) { hear('param value'); value.set.call(this, v) } })
    restore.push(() => Object.defineProperty(AudioParam.prototype, 'value', value))
    wrap(AudioNode.prototype, 'connect', () => hear('connect'))
    wrap(AudioNode.prototype, 'disconnect', () => hear('disconnect'))
    for (const type of [AudioScheduledSourceNode, AudioBufferSourceNode]) wrap(type.prototype, 'start', () => hear('source start'))
    wrap(MessagePort.prototype, 'postMessage', () => hear('worklet message'))

    const dom = { attributes: 0, childList: 0, characterData: 0 }
    const watcher = new MutationObserver(list => { for (const m of list) dom[m.type]++ })
    watcher.observe(document.documentElement, { attributes: true, childList: true, characterData: true, subtree: true })
    let canvas2d = 0
    for (const name of ['drawImage', 'fill', 'stroke', 'fillRect', 'clearRect', 'fillText', 'strokeText', 'strokeRect', 'putImageData'])
      wrap(CanvasRenderingContext2D.prototype, name, () => { canvas2d++ })

    await P.until(to - 1)
    for (const undo of restore.reverse()) undo()
    watcher.disconnect()
    const frames = to - from
    const per = v => Math.round(v / frames * 100) / 100
    const describe = t => t && { width: t.width, height: t.height, samples: t.samples, depth: !!t.depthTexture, name: t.texture?.name || undefined }
    targets.world = describe(P.target) ?? { width: gl.drawingBufferWidth, height: gl.drawingBufferHeight, samples: gl.getParameter(gl.SAMPLES), name: 'canvas' }
    targets.canvas = { width: gl.drawingBufferWidth, height: gl.drawingBufferHeight }
    const tree = { objects: 0, visible: 0, meshes: 0, autoUpdate: 0, worldAuto: 0, culled: 0, lights: 0, casters: 0 }
    P.world.traverse(o => {
      tree.objects++
      if (o.matrixAutoUpdate) tree.autoUpdate++
      if (o.matrixWorldAutoUpdate) tree.worldAuto++
      if (o.isLight) tree.lights++
      if (o.isMesh || o.isPoints || o.isLine || o.isSprite) {
        tree.meshes++
        if (o.frustumCulled) tree.culled++
        if (o.castShadow) tree.casters++
      }
      if (o.isDirectionalLight && o.castShadow) targets.shadow = { width: o.shadow.mapSize.x, height: o.shadow.mapSize.y }
    })
    P.world.traverseVisible(() => tree.visible++)
    return {
      frames, passes: Object.fromEntries(Object.entries(passes).map(([k, v]) => [k, Object.fromEntries(Object.entries(v).map(([f, n]) => [f, per(n)]))])),
      objects: [...objects].map(([key, v]) => ({ key, draws: per(v.draws), triangles: Math.round(v.triangles / frames), instances: per(v.instances), meshes: v.meshes.size, materials: v.materials.size }))
        .sort((a, b) => b.triangles - a.triangles),
      sound: Object.fromEntries(Object.entries(sound).map(([k, v]) => [k, per(v)])),
      dom: Object.fromEntries(Object.entries(dom).map(([k, v]) => [k, per(v)])), canvas2d: per(canvas2d),
      programs: r.info.programs.length, textures: r.info.memory.textures, geometries: r.info.memory.geometries, targets, tree, state: P.state(),
    }
  }

  // Which objects the CPU pays for. Over the frames [from, to) follow every
  // object of the world: how often its matrices were rebuilt, how often the
  // result differed, and how often each pass drew it.
  P.census = async ({ from, to }) => {
    await P.until(from - 1)
    watchPasses()
    const r = P.renderer, rows = new Map()
    const work = { composed: 0, multiplied: 0, changed: 0, visited: 0, projected: 0 }
    const row = o => {
      let entry = rows.get(o)
      if (!entry) rows.set(o, entry = { last: null, moved: 0, shown: 0, main: 0, shadow: 0, materials: new Set(), programs: new Set(), material: '' })
      return entry
    }
    const direct = r.renderBufferDirect
    r.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
      direct.call(this, camera, scene, geometry, material, object, group)
      if (P.pass !== 'main' && P.pass !== 'shadow') return
      const entry = row(object)
      entry[P.pass]++
      if (P.pass === 'main') {
        entry.materials.add(material.uuid)
        entry.material = material.name || material.type
        entry.programs.add(r.properties.get(material).currentProgram?.id)
      }
    }
    let frames = 0
    const render = r.render
    r.render = function (scene, camera) {
      if (!isWorld(scene)) return render.call(this, scene, camera)
      // The same rule as Object3D.updateMatrixWorld, counted instead of run.
      const visit = (o, force, shown) => {
        work.visited++
        if (o.matrixAutoUpdate) work.composed++
        const due = o.matrixAutoUpdate || o.matrixWorldNeedsUpdate || force
        if (due) work.multiplied++
        shown &&= o.visible
        if (shown) work.projected++
        row(o).shown += shown ? 1 : 0
        for (const child of o.children) visit(child, due, shown)
      }
      visit(scene, false, true)
      render.call(this, scene, camera)
      frames++
      scene.traverse(o => {
        const entry = row(o), m = o.matrixWorld.elements
        let moved = !entry.last
        if (entry.last) for (let i = 0; i < 16 && !moved; i++) moved = entry.last[i] !== m[i]
        if (moved && entry.last) { entry.moved++; work.changed++ }
        if (moved) entry.last = Float64Array.from(m)
      })
    }
    await P.until(to - 1)
    r.render = render
    r.renderBufferDirect = direct
    const groups = new Map()
    for (const [o, e] of rows) {
      const key = groupOf(o)
      let g = groups.get(key)
      if (!g) groups.set(key, g = { key, objects: 0, shown: 0, still: 0, auto: 0, drawables: 0, main: 0, shadow: 0, materials: new Set(), programs: new Set() })
      g.objects++
      g.shown += e.shown / frames
      if (!e.moved) g.still++
      if (o.matrixAutoUpdate) g.auto++
      if (o.geometry) g.drawables++
      g.main += e.main / frames
      g.shadow += e.shadow / frames
      for (const m of e.materials) g.materials.add(m)
      for (const p of e.programs) g.programs.add(p)
    }
    const tenth = v => Math.round(v * 10) / 10
    const path = o => { const names = []; for (; o && !o.isScene; o = o.parent) names.push(o.name || o.type); return names.reverse().join(' / ') }
    return {
      renders: frames, perRender: Object.fromEntries(Object.entries(work).map(([k, v]) => [k, tenth(v / frames)])),
      groups: [...groups.values()].map(g => ({ ...g, shown: tenth(g.shown), main: tenth(g.main), shadow: tenth(g.shadow), materials: g.materials.size, programs: g.programs.size })).sort((a, b) => b.main + b.shadow - a.main - a.shadow),
      objects: [...rows].filter(([, e]) => e.main || e.shadow).map(([o, e]) => ({ path: path(o), type: o.type, material: e.material, program: [...e.programs].join(), geometry: o.geometry?.id, triangles: Math.round((o.geometry?.index?.count ?? o.geometry?.attributes.position?.count ?? 0) / 3), instances: o.count ?? o.geometry?.instanceCount,
        moved: tenth(e.moved / frames), main: tenth(e.main / frames), shadow: tenth(e.shadow / frames), transparent: !!o.material?.transparent, order: o.renderOrder, culled: o.frustumCulled })),
    }
  }

  // Proof that the frame list changes no picture. Draw every frame twice, as
  // the game does and with Three's own walk of the whole scene, and compare
  // each draw of both passes: the object, its matrix, the part of its
  // geometry it draws and every matrix among its uniforms, in order.
  P.same = async ({ from, to }) => {
    await P.until(from - 1)
    watchPasses()
    const r = P.renderer, direct = r.renderBufferDirect, render = r.render
    const hooks = ['updateMatrixWorld', 'onBeforeRender', 'onAfterRender']
    const name = o => { const names = []; for (; o && !o.isScene; o = o.parent) names.push(o.name || o.type); return names.reverse().join(' / ') }
    let log = null
    r.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
      if (log && (P.pass === 'main' || P.pass === 'shadow')) {
        const row = [P.pass, name(object), object.id, material.id, geometry.id, group?.start ?? '', object.count ?? '', geometry.instanceCount ?? '',
          geometry.drawRange.start, geometry.drawRange.count, object.matrixWorld.elements.join()]
        const { uniforms } = r.properties.get(material)
        for (const key in uniforms) if (uniforms[key]?.value?.isMatrix4) row.push(key + ' ' + uniforms[key].value.elements.join())
        log.push(row.join(' | '))
      }
      direct.call(this, camera, scene, geometry, material, object, group)
    }
    const result = { renders: 0, listed: 0, draws: 0, differentRenders: 0, examples: [] }
    r.render = function (scene, camera) {
      if (!isWorld(scene)) return render.call(this, scene, camera)
      const flat = log = []
      render.call(this, scene, camera)
      const own = Object.getOwnPropertyDescriptors(scene)
      for (const key of hooks) if (own[key]) { delete scene[key]; result.listed += 1 / hooks.length }
      const whole = log = []
      render.call(this, scene, camera)
      log = null
      for (const key of hooks) if (own[key]) Object.defineProperty(scene, key, own[key])
      result.renders++
      result.draws += whole.length
      const at = whole.findIndex((row, i) => row !== flat[i])
      if (at < 0 && flat.length === whole.length) return
      result.differentRenders++
      if (result.examples.length < 12) result.examples.push({ frame: P.frame, flat: flat.length, whole: whole.length, at, want: whole[at], have: flat[at],
        missing: whole.filter(row => !flat.includes(row)).slice(0, 4), extra: flat.filter(row => !whole.includes(row)).slice(0, 4) })
    }
    await P.until(to - 1)
    r.render = render
    r.renderBufferDirect = direct
    return { ...result, listed: Math.round(result.listed), state: P.state(), errors: P.errors }
  }

  // GPU cost by part: hold one frame still, then leave parts out one at a
  // time. Every variant is paired with a full frame right beside it, so a
  // drifting clock or a warm chip cancels out of the difference.
  P.gpu = async ({ at, groups: wanted, casters, blocks, settle, keep }) => {
    await P.until(at)
    if (!P.watching) {
      P.watching = true
      watchPasses()
      const r = P.renderer, direct = r.renderBufferDirect, shadow = r.shadowMap.render, render = r.render
      let open = null
      r.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
        if (P.skipDraw?.(P.pass, object)) return
        return direct.call(this, camera, scene, geometry, material, object, group)
      }
      r.shadowMap.render = function (...args) {
        const result = shadow.apply(this, args)
        if (P.pass === 'main' && P.clipPass === 'main') open = clip()
        return result
      }
      r.render = function (scene, camera) {
        render.call(this, scene, camera)
        open?.()
        open = null
      }
    }
    P.hold = true
    for (let i = 0; i < 6; i++) await tick()
    const r = P.renderer, supported = P.timerSupported()
    const skip = rule => ({ on: () => { P.skipDraw = rule }, off: () => { P.skipDraw = null } })
    const clipped = pass => ({ on: () => { P.clipPass = pass }, off: () => { P.clipPass = null } })
    const part = (pass, source) => {
      const rule = new RegExp(source)
      return skip((p, object) => p === pass && rule.test(groupOf(object)))
    }
    const terrain = []
    P.world.traverse(o => { if (o.isMesh && /ÍslandsDEM/.test(groupOf(o))) terrain.push([o, o.renderOrder]) })
    const variants = [
      ['nothing', { on() {}, off() {} }],
      ['shadow pass', skip(pass => pass === 'shadow')],
      ['world pass', skip(pass => pass === 'main')],
      ['world and shadow passes', skip(pass => pass === 'main' || pass === 'shadow')],
      ['world pixels', clipped('main')],
      ['contact pixels', clipped('contact')], ['gather pixels', clipped('gather')], ['present pixels', clipped('present')],
      ...wanted.map(([name, source]) => ['world: ' + name, part('main', source)]),
      ...casters.map(([name, source]) => ['shadow: ' + name, part('shadow', source)]),
      ['terrain drawn last', { on: () => { for (const [o] of terrain) o.renderOrder = 1 }, off: () => { for (const [o, n] of terrain) o.renderOrder = n } }],
    ]
    // A new size makes the game build a new target, so always take the current one.
    const ratio = r.getPixelRatio()
    const resample = n => { P.target.samples = n; P.target.dispose() }
    const samples = n => ({ on: () => resample(n), off: () => resample(8) })
    const rebuilt = [
      ...P.target?.samples === 8 ? [['4 samples', samples(4)], ['no multisampling', samples(0)]] : [],
      ['half the pixels', { on: () => r.setPixelRatio(ratio / Math.SQRT2), off: () => r.setPixelRatio(ratio) }],
    ]
    const full = [], lost = {}
    // The held frame is the same work every time and anything else on the GPU
    // can only add to it, so the fastest of the few frames is the cleanest.
    const best = a => Math.min(...a)
    let into = null
    P.before = () => { if (supported) { timer.poll(); timer.start() } }
    P.after = start => {
      const list = into
      if (supported) timer.stop(ms => list?.push(ms))
      harnessSync(start)
      if (!supported) list?.push(realNow() - start)
    }
    const sample = async (rest, n) => {
      const list = []
      into = null
      for (let i = 0; i < rest; i++) await tick()
      into = list
      for (let i = 0; i < n; i++) await tick()
      into = null
      return list
    }
    const pairs = []
    const pair = async (name, variant, first, rest, n) => {
      const row = { name }
      for (const step of first ? ['part', 'all'] : ['all', 'part']) {
        if (step === 'part') variant.on()
        row[step] = await sample(rest, n)
        if (step === 'part') variant.off()
      }
      pairs.push(row)
    }
    // The first block warms up and is thrown away.
    for (let block = -1; block < blocks; block++) {
      const order = block & 1 ? [...variants].reverse() : variants
      for (const [name, variant] of order) await pair(name, variant, !!(block & 1), settle, keep)
      if (block < 0) pairs.length = 0
    }
    for (let block = 0; block < 4; block++) for (const [name, variant] of rebuilt) await pair(name, variant, block % 2 === 1, settle + 8, keep)
    // Uncapped and unsynced: the frame as it is, then with no world or shadow
    // draws at all. The second is the floor of the page and the compositor.
    P.before = P.after = null
    const uncapped = { all: [], none: [] }
    for (let block = 0; block < 4; block++) for (const name of block % 2 ? ['none', 'all'] : ['all', 'none']) {
      P.skipDraw = name === 'none' ? () => true : null
      for (let i = 0; i < 12; i++) await tick()
      const start = realNow()
      for (let i = 0; i < 40; i++) await tick()
      uncapped[name].push((realNow() - start) / 40)
    }
    P.skipDraw = null
    if (supported) await timer.drain()
    P.hold = false
    for (const { name, all, part } of pairs) {
      const whole = best(all)
      full.push(whole)
      ;(lost[name] ??= []).push(whole - best(part))
    }
    return { at, supported, full, lost, uncapped }
  }

  // The canvas of frame N as a PNG, read in the task that drew it.
  P.still = async frame => {
    // A full-size PNG can take longer to cross the browser bridge than the
    // gap between two requested frames. Stop the clock until the next call.
    transferringStill = false
    await P.until(frame - 1)
    if (P.frame !== frame - 1) throw Error('Missed capture at ' + frame + ', already at ' + P.frame)
    return new Promise(done => {
      P.after = () => {
        P.after = null
        transferringStill = true
        // Over black, as the page shows it: the split view leaves canvas alpha below one.
        const gl = P.renderer.domElement, copy = document.createElement('canvas')
        copy.width = gl.width
        copy.height = gl.height
        const draw = copy.getContext('2d')
        draw.fillRect(0, 0, copy.width, copy.height)
        draw.drawImage(gl, 0, 0)
        done(copy.toDataURL('image/png'))
      }
    })
  }
}
