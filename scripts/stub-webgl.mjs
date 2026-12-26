// A stub browser for running the real Stage and the real three.js renderer in
// plain node: no GPU, no raster. Timings through it are JavaScript only.
// With {record:true} it also keeps what each draw would read (program source,
// attribute, index and texture content, uniforms, state), so two builds can be
// compared draw by draw however they got their data onto the GPU.
import { createHash } from 'node:crypto'

const digest = value => createHash('sha1').update(value).digest('base64').slice(0, 16)
const bytes = view => ArrayBuffer.isView(view) ? new Uint8Array(view.buffer, view.byteOffset, view.byteLength)
  : new Uint8Array(view)

// Only the values three.js compares with literals need to be the real ones.
const known = {
  FLOAT: 0x1406, FLOAT_VEC2: 0x8b50, FLOAT_VEC3: 0x8b51, FLOAT_VEC4: 0x8b52, INT: 0x1404, BOOL: 0x8b56,
  FLOAT_MAT2: 0x8b5a, FLOAT_MAT3: 0x8b5b, FLOAT_MAT4: 0x8b5c, SAMPLER_2D: 0x8b5e, SAMPLER_3D: 0x8b5f,
  SAMPLER_CUBE: 0x8b60, SAMPLER_2D_SHADOW: 0x8b62, SAMPLER_2D_ARRAY: 0x8dc1, INT_VEC2: 0x8b53, INT_VEC3: 0x8b54,
  INT_VEC4: 0x8b55, UNSIGNED_INT: 0x1405, UNSIGNED_BYTE: 0x1401, UNSIGNED_SHORT: 0x1403, HALF_FLOAT: 0x140b,
  TEXTURE0: 0x84c0, TEXTURE_2D: 0x0de1, TEXTURE_CUBE_MAP: 0x8513, TEXTURE_CUBE_MAP_POSITIVE_X: 0x8515,
  COLOR_BUFFER_BIT: 0x4000, DEPTH_BUFFER_BIT: 0x100, STENCIL_BUFFER_BIT: 0x400, DEPTH_ATTACHMENT: 0x8d00, DEPTH_STENCIL_ATTACHMENT: 0x821a,
  COLOR_ATTACHMENT0: 0x8ce0, ARRAY_BUFFER: 0x8892, ELEMENT_ARRAY_BUFFER: 0x8893, NO_ERROR: 0,
  FRAMEBUFFER_COMPLETE: 0x8cd5, VERTEX_SHADER: 0x8b31, FRAGMENT_SHADER: 0x8b30,
  ACTIVE_UNIFORMS: 0x8b86, ACTIVE_ATTRIBUTES: 0x8b89, LINK_STATUS: 0x8b82, COMPILE_STATUS: 0x8b81,
  RGBA: 0x1908, RGB: 0x1907, RED: 0x1903, RGBA8: 0x8058, SRGB8_ALPHA8: 0x8c43, DEPTH_TEST: 0x0b71,
}
const glslTypes = {
  float: known.FLOAT, vec2: known.FLOAT_VEC2, vec3: known.FLOAT_VEC3, vec4: known.FLOAT_VEC4, int: known.INT, bool: known.BOOL,
  mat2: known.FLOAT_MAT2, mat3: known.FLOAT_MAT3, mat4: known.FLOAT_MAT4, sampler2D: known.SAMPLER_2D, sampler3D: known.SAMPLER_3D,
  samplerCube: known.SAMPLER_CUBE, sampler2DShadow: known.SAMPLER_2D_SHADOW, sampler2DArray: known.SAMPLER_2D_ARRAY,
  ivec2: known.INT_VEC2, ivec3: known.INT_VEC3, ivec4: known.INT_VEC4, uint: known.UNSIGNED_INT,
}

// Just enough of the GLSL preprocessor to leave the uniforms a program uses.
function preprocess(source) {
  const defines = new Map([['GL_ES', '1']])
  const expand = (text, depth = 0) => depth > 8 ? text : text.replace(/\b[A-Za-z_]\w*\b/g,
    word => defines.has(word) && defines.get(word) !== word ? expand(defines.get(word), depth + 1) : word)
  const test = text => {
    const plain = text.replace(/defined\s*\(?\s*(\w+)\s*\)?/g, (_, name) => defines.has(name) ? '1' : '0')
    const value = expand(plain).replace(/\b[A-Za-z_]\w*\b/g, '0').replace(/(\d+)u\b/g, '$1')
    try { return !!Function('return (' + (value.trim() || '0') + ')')() } catch { return false }
  }
  const out = [], macros = [], stack = []
  let live = true
  for (const raw of source.replace(/\/\*[\s\S]*?\*\//g, '').split('\n')) {
    const line = raw.replace(/\/\/.*$/, '').trim()
    const match = /^#\s*(\w+)\s*(.*)$/.exec(line)
    if (!match) { if (live && line) out.push(line); continue }
    const [, word, rest] = match
    if (word === 'if' || word === 'ifdef' || word === 'ifndef') {
      const ok = live && (word === 'if' ? test(rest) : defines.has(rest.trim().split(/\s/)[0]) === (word === 'ifdef'))
      stack.push({ outer: live, taken: ok })
      live = ok
    } else if (word === 'elif' || word === 'else') {
      const top = stack.at(-1)
      live = top.outer && !top.taken && (word === 'else' || test(rest))
      top.taken ||= live
    } else if (word === 'endif') live = stack.pop().outer
    else if (live && word === 'define') {
      const name = /^(\w+)(\([^)]*\))?\s*(.*)$/.exec(rest)
      macros.push(name?.[3] ?? '')
      if (name && !name[2]) defines.set(name[1], name[3] || '')
    } else if (live && word === 'undef') defines.delete(rest.trim())
  }
  return { text: out.join('\n'), macros: macros.join('\n'), size: text => { try { return Number(Function('return (' + expand(text) + ')')()) } catch { return 1 } } }
}

function declared(source, keyword) {
  const { text, macros, size } = preprocess(source)
  const structs = new Map()
  // A compiler drops what a program declares and never reads.
  const read = name => (text + '\n' + macros).split(new RegExp('\\b' + /^\w*/.exec(name)[0] + '\\b')).length > 2
  for (const [, name, body] of text.matchAll(/struct\s+(\w+)\s*\{([^}]*)\}/g)) {
    structs.set(name, [...body.matchAll(/(?:(?:lowp|mediump|highp)\s+)?(\w+)\s+([^;]+);/g)]
      .flatMap(([, type, names]) => names.split(',').map(field => [type, field.trim()])))
  }
  const found = new Map()
  const add = (type, name) => {
    const [, plain, length] = /^(\w+(?:(?:\[\d+\])?\.\w+)*)\s*(?:\[([^\]]+)\])?$/.exec(name) ?? []
    if (!plain) return
    const count = length === undefined ? undefined : size(length)
    if (structs.has(type)) {
      for (let i = 0; i < (count ?? 1); i++) for (const [t, field] of structs.get(type)) {
        add(t, plain + (count === undefined ? '' : '[' + i + ']') + '.' + field)
      }
    } else if (glslTypes[type]) found.set(plain + (count === undefined ? '' : '[0]'), { type: glslTypes[type], size: count ?? 1 })
  }
  const matcher = new RegExp('\\b' + keyword + '\\s+(?:(?:flat|lowp|mediump|highp)\\s+)*(\\w+)\\s+([^;]+);', 'g')
  for (const [, type, names] of text.matchAll(matcher)) for (const name of names.split(/,(?![^[]*\])/)) if (read(name.trim())) add(type, name.trim())
  return found
}

const sourceCache = new Map()
function reflect(vertex, fragment) {
  const key = vertex + '\0' + fragment
  let info = sourceCache.get(key)
  if (!info) {
    const uniforms = new Map([...declared(vertex, 'uniform'), ...declared(fragment, 'uniform')])
    const attributes = new Map([...declared(vertex, 'attribute'), ...declared(vertex, 'in')])
    // Materials that compile to the same source share a program under the first one's name.
    const plain = key.replace(/#define SHADER_NAME .*/g, '')
    sourceCache.set(key, info = { id: digest(plain), name: /#define SHADER_NAME (.*)/.exec(fragment)?.[1] ?? '',
      uniforms: [...uniforms].map(([name, v]) => ({ name, ...v })),
      attributes: [...attributes].map(([name, v]) => ({ name, ...v })) })
  }
  return info
}

export class StubGL {
  counts = { links: 0, draws: 0, bufferData: 0, bufferBytes: 0, texImage: 0, programsDeleted: 0, buffersDeleted: 0, vaos: 0, vaosDeleted: 0 }
  /** One entry per draw while recording is on. */
  draws = []
  recording = false

  constructor(canvas, { record = false } = {}) {
    this.canvas = canvas
    this.record = record
    this.buffers = new Map()
    this.units = []
    this.unit = 0
    this.state = new Map()
    this.vao = this.defaultVao = { attributes: new Map(), index: null }
    this.drawingBufferWidth = canvas.width
    this.drawingBufferHeight = canvas.height
    // Unknown constants get a number of their own, unknown calls do nothing.
    let next = 0x100000
    const prototype = Object.getPrototypeOf(this)
    Object.setPrototypeOf(this, new Proxy(prototype, { get: (target, key, self) => {
      if (key in target) return Reflect.get(target, key, self)
      if (typeof key !== 'string') return undefined
      let value
      if (/^[A-Z][A-Z0-9_]*$/.test(key)) value = known[key] ?? (next += 64)
      else if (/^(is|get)[A-Z]/.test(key)) value = () => null
      else if (/^[a-z]/.test(key)) value = () => {}
      Object.defineProperty(self, key, { value, configurable: true, writable: true })
      return value
    } }))
    // Own properties are found before the proxy, so calls stay cheap to make.
    for (const name of Object.getOwnPropertyNames(prototype)) if (name !== 'constructor') this[name] = prototype[name]
    if (record) for (const name of ['enable', 'disable', 'blendFunc', 'blendFuncSeparate', 'blendEquation', 'depthFunc', 'depthMask',
      'colorMask', 'cullFace', 'frontFace', 'polygonOffset', 'scissor', 'viewport']) {
      this[name] = (...args) => {
        const slot = name === 'enable' || name === 'disable' ? 'cap' + args[0] : name
        this.state.set(slot, name === 'enable' ? 1 : name === 'disable' ? 0 : args.join())
      }
    }
  }

  getContextAttributes() { return { alpha: true, antialias: false, depth: true, stencil: false } }
  getExtension(name) {
    if (name === 'KHR_parallel_shader_compile') return { COMPLETION_STATUS_KHR: 0x91b1 }
    if (name === 'EXT_texture_filter_anisotropic') return { MAX_TEXTURE_MAX_ANISOTROPY_EXT: 0x84ff, TEXTURE_MAX_ANISOTROPY_EXT: 0x84fe }
    if (/^(EXT_color_buffer|OES_texture_float_linear)/.test(name)) return {}
    return null
  }
  getSupportedExtensions() { return [] }
  getParameter(name) {
    if (name === 0x84ff) return 16
    if (name === this.VERSION) return 'WebGL 2.0 (stub)'
    if (name === this.SHADING_LANGUAGE_VERSION) return 'WebGL GLSL ES 3.00'
    if (name === this.SCISSOR_BOX || name === this.VIEWPORT) return new Int32Array([0, 0, this.canvas.width, this.canvas.height])
    if (name === this.MAX_TEXTURE_IMAGE_UNITS || name === this.MAX_VERTEX_TEXTURE_IMAGE_UNITS || name === this.MAX_VERTEX_ATTRIBS) return 16
    if (name === this.MAX_COMBINED_TEXTURE_IMAGE_UNITS) return 32
    if (name === this.MAX_SAMPLES) return 8
    if (name === this.MAX_VARYING_VECTORS) return 30
    if (name === this.MAX_VERTEX_UNIFORM_VECTORS || name === this.MAX_FRAGMENT_UNIFORM_VECTORS) return 1024
    return 16384
  }
  getInternalformatParameter() { return new Int32Array([8, 4, 2]) }
  getShaderPrecisionFormat() { return { precision: 23, rangeMin: 127, rangeMax: 127 } }
  getError() { return 0 }
  isContextLost() { return false }
  checkFramebufferStatus() { return known.FRAMEBUFFER_COMPLETE }
  fenceSync() { return {} }
  clientWaitSync() { return this.CONDITION_SATISFIED }
  getSyncParameter() { return this.SIGNALED }

  createShader(type) { return { type } }
  shaderSource(shader, source) { shader.source = source }
  getShaderParameter() { return true }
  getShaderInfoLog() { return '' }
  getShaderSource(shader) { return shader.source }
  createProgram() { return { values: new Map(), shaders: {} } }
  attachShader(program, shader) { program.shaders[shader.type === known.VERTEX_SHADER ? 'vertex' : 'fragment'] = shader.source }
  linkProgram(program) {
    this.counts.links++
    program.info = reflect(program.shaders.vertex, program.shaders.fragment)
    program.locations = new Map()
    let at = 0
    program.attributes = program.info.attributes.map(a => {
      const location = at
      at += a.type === known.FLOAT_MAT4 ? 4 : a.type === known.FLOAT_MAT3 ? 3 : a.type === known.FLOAT_MAT2 ? 2 : 1
      return { ...a, location }
    })
  }
  deleteProgram() { this.counts.programsDeleted++ }
  getProgramInfoLog() { return '' }
  getProgramParameter(program, name) {
    if (name === known.ACTIVE_UNIFORMS) return program.info.uniforms.length
    if (name === known.ACTIVE_ATTRIBUTES) return program.attributes.length
    return true
  }
  getActiveUniform(program, i) { return program.info.uniforms[i] }
  getActiveAttrib(program, i) { return program.attributes[i] }
  getAttribLocation(program, name) { return program.attributes.find(a => a.name === name)?.location ?? -1 }
  getUniformLocation(program, name) {
    let location = program.locations.get(name)
    if (!location) program.locations.set(name, location = { program, name })
    return location
  }
  useProgram(program) { this.program = program }

  createBuffer() { return {} }
  bindBuffer(target, buffer) {
    if (target === known.ELEMENT_ARRAY_BUFFER) this.vao.index = buffer
    else this.buffers.set(target, buffer)
  }
  #bound(target) { return target === known.ELEMENT_ARRAY_BUFFER ? this.vao.index : this.buffers.get(target) }
  bufferData(target, data) {
    this.counts.bufferData++
    this.counts.bufferBytes += typeof data === 'number' ? data : data.byteLength
    if (!this.record) return
    const buffer = this.#bound(target)
    if (buffer) { buffer.data = typeof data === 'number' ? new Uint8Array(data) : bytes(data).slice(); buffer.hash = buffer.parts = undefined }
  }
  bufferSubData(target, offset, data, from = 0, length = 0) {
    if (!this.record) return
    const buffer = this.#bound(target)
    if (!buffer?.data) return
    const size = data.BYTES_PER_ELEMENT ?? 1
    const part = length ? bytes(data).subarray(from * size, (from + length) * size) : bytes(data).subarray(from * size)
    buffer.data.set(part, offset)
    buffer.hash = buffer.parts = undefined
  }
  deleteBuffer() { this.counts.buffersDeleted++ }
  createVertexArray() { this.counts.vaos++; return { attributes: new Map(), index: null } }
  bindVertexArray(vao) { this.vao = vao ?? this.defaultVao }
  deleteVertexArray() { this.counts.vaosDeleted++ }
  enableVertexAttribArray(i) { if (this.record) this.#slot(i).on = true }
  disableVertexAttribArray(i) { if (this.record) this.#slot(i).on = false }
  #slot(i) {
    let slot = this.vao.attributes.get(i)
    if (!slot) this.vao.attributes.set(i, slot = {})
    return slot
  }
  vertexAttribPointer(i, ...layout) { if (this.record) Object.assign(this.#slot(i), { buffer: this.buffers.get(known.ARRAY_BUFFER), layout: layout.join() }) }
  vertexAttribIPointer(i, ...layout) { this.vertexAttribPointer(i, ...layout) }
  vertexAttribDivisor(i, divisor) { if (this.record) this.#slot(i).divisor = divisor }

  createTexture() { return { levels: new Map(), params: new Map() } }
  activeTexture(unit) { this.unit = unit - known.TEXTURE0 }
  bindTexture(target, texture) { this.units[this.unit] = texture }
  #texel(target, level, ...parts) {
    const texture = this.units[this.unit]
    if (!texture) return
    const source = parts.at(-1)
    const content = source == null ? 'empty' : ArrayBuffer.isView(source) ? digest(bytes(source))
      : typeof source === 'object' ? 'canvas ' + (source.drawn?.() ?? source.src ?? '') : ''
    texture.levels.set(target + '/' + level + '/' + (parts.length > 4 ? parts.slice(0, 2).join() : ''),
      parts.slice(0, -1).join() + content)
    texture.hash = undefined
  }
  texImage2D(target, level, ...rest) { this.counts.texImage++; if (this.record) this.#texel(target, level, ...rest) }
  texSubImage2D(target, level, ...rest) { this.counts.texImage++; if (this.record) this.#texel(target, level, ...rest) }
  texStorage2D(target, levels, ...rest) {
    const texture = this.units[this.unit]
    if (texture) { texture.storage = [levels, ...rest].join(); texture.hash = undefined }
  }
  texParameteri(target, name, value) { const t = this.units[this.unit]; if (t) { t.params.set(name, value); t.hash = undefined } }
  texParameterf(...args) { this.texParameteri(...args) }
  createFramebuffer() { return { into: [] } }
  bindFramebuffer(target, framebuffer) { this.framebuffer = framebuffer }
  framebufferTexture2D(target, attachment, kind, texture, level) {
    if (this.record && this.framebuffer && texture) this.framebuffer.into.push([texture, kind + '/' + level, attachment])
  }
  // Wipes what was painted before. A clipped clear leaves the rest of the picture,
  // and a cube or a mip level is only a part of its texture.
  clear(bits) {
    if (!this.record || !this.framebuffer || this.state.get('cap' + this.SCISSOR_TEST)) return
    for (const [texture, part, attachment] of this.framebuffer.into) {
      if (part !== this.TEXTURE_2D + '/0' || !texture.painted) continue
      const bit = attachment === this.DEPTH_ATTACHMENT || attachment === this.DEPTH_STENCIL_ATTACHMENT ? this.DEPTH_BUFFER_BIT : this.COLOR_BUFFER_BIT
      if (bits & bit) texture.painted = texture.hash = undefined
    }
  }
  createRenderbuffer() { return {} }
  createQuery() { return {} }
  createSampler() { return {} }

  #content(texture) {
    return texture.hash ??= digest(JSON.stringify([texture.storage, [...texture.levels].sort(), [...texture.params].sort(), texture.painted]))
  }
  // Settings behind a switch that is off cannot show in the draw.
  #settings() {
    const { state } = this, on = cap => state.get('cap' + this[cap]) ? 1 : 0
    const entries = [...state].filter(([name]) => !name.startsWith('cap') &&
      (!name.startsWith('blend') || on('BLEND')) && (name !== 'cullFace' || on('CULL_FACE')) &&
      (name !== 'polygonOffset' || on('POLYGON_OFFSET_FILL')) && (name !== 'depthFunc' || on('DEPTH_TEST')) &&
      (name !== 'scissor' || on('SCISSOR_TEST')))
    const caps = ['BLEND', 'CULL_FACE', 'DEPTH_TEST', 'POLYGON_OFFSET_FILL', 'SCISSOR_TEST', 'STENCIL_TEST', 'SAMPLE_ALPHA_TO_COVERAGE']
    return caps.map(cap => cap + on(cap)).join() + '|' + entries.sort().join('|')
  }
  #draw(kind, args) {
    this.counts.draws++
    if (!this.record) return
    const { program, vao } = this
    const hash = buffer => buffer?.data ? buffer.hash ??= digest(buffer.data) : 'none'
    // Room left after the last drawn instance does not show.
    const instances = kind.endsWith('Instanced ') ? args.at(-1) : 0
    const drawn = ({ buffer, layout, divisor }) => {
      // One entry serves as many instances as its divisor says.
      const [size, type, , stride] = layout.split(',').map(Number), end = Math.ceil(instances / divisor) * (stride || size * (type === known.FLOAT ? 4 : 1))
      if (!divisor || !buffer?.data || !instances || end >= buffer.data.length) return hash(buffer)
      buffer.parts ??= new Map()
      return buffer.parts.get(end) ?? buffer.parts.set(end, digest(buffer.data.subarray(0, end))).get(end)
    }
    const attributes = program.attributes.map(a => {
      const slot = vao.attributes.get(a.location)
      return a.name + ':' + (slot?.on ? slot.layout + '/' + (slot.divisor ?? 0) + '/' + drawn(slot) : 'off')
    })
    const uniforms = program.info.uniforms.map(u => {
      const value = program.values.get(u.name)
      if (value === undefined) return u.name + ':unset'
      const sampler = [known.SAMPLER_2D, known.SAMPLER_CUBE, known.SAMPLER_2D_SHADOW, known.SAMPLER_3D, known.SAMPLER_2D_ARRAY].includes(u.type)
      if (!sampler) return u.name + ':' + value
      return u.name + ':' + String(value).split(',').map(unit => this.units[unit] ? this.#content(this.units[unit]) : 'none')
    })
    const entry = { program: program.info.id, name: program.info.name, call: kind + args.join(),
      index: hash(vao.index), attributes, uniforms, state: this.#settings() }
    entry.hash = digest(JSON.stringify({ ...entry, name: '' }))
    if (this.framebuffer) for (const [texture] of this.framebuffer.into) {
      // The order of opaque draws does not show in the picture.
      const painted = texture.painted ??= { solid: 0, blended: '' }
      if (this.state.get('cap' + this.BLEND)) painted.blended = digest(painted.blended + painted.solid + entry.hash)
      else painted.solid = (painted.solid + parseInt(createHash('sha1').update(entry.hash).digest('hex').slice(0, 12), 16)) % 2 ** 48
      texture.hash = undefined
    }
    if (this.recording) this.draws.push(entry)
  }
  drawElements(...args) { this.#draw('elements ', args) }
  drawArrays(...args) { this.#draw('arrays ', args) }
  drawElementsInstanced(...args) { this.#draw('elementsInstanced ', args) }
  drawArraysInstanced(...args) { this.#draw('arraysInstanced ', args) }
}
for (const [name, size] of [['1f', 0], ['2f', 0], ['3f', 0], ['4f', 0], ['1i', 0], ['2i', 0], ['3i', 0], ['4i', 0], ['1ui', 0],
  ['1fv', 1], ['2fv', 1], ['3fv', 1], ['4fv', 1], ['1iv', 1], ['2iv', 1], ['3iv', 1], ['4iv', 1]]) {
  StubGL.prototype['uniform' + name] = function (location, ...value) {
    if (this.record && location) location.program.values.set(location.name, size ? Array.from(value[0]).join() : value.join())
  }
}
for (const name of ['2', '3', '4']) StubGL.prototype['uniformMatrix' + name + 'fv'] = function (location, transpose, value) {
  if (this.record && location) location.program.values.set(location.name, Array.from(value).join())
}

// A 2D context that paints nothing but remembers what it was asked to paint.
function context2d(canvas, record) {
  let seen = ''
  const note = text => {
    seen += text + ';'
    if (seen.length > 4096) seen = digest(seen)
  }
  const describe = value => typeof value === 'number' || typeof value === 'string' || typeof value === 'boolean' ? value
    : value?.drawn ? value.drawn() : value?.data ? digest(bytes(value.data)) : value?.commands ? value.commands() : typeof value
  const image = (width, height) => ({ width, height, data: new Uint8ClampedArray(Math.max(1, width * height * 4)) })
  const store = { canvas, globalAlpha: 1, lineWidth: 1, font: '10px sans-serif', fillStyle: '#000', strokeStyle: '#000' }
  const methods = {
    measureText: text => { const w = String(text).length * 20; return { width: w, actualBoundingBoxLeft: 0, actualBoundingBoxRight: w,
      actualBoundingBoxAscent: 24, actualBoundingBoxDescent: 6, fontBoundingBoxAscent: 24, fontBoundingBoxDescent: 6 } },
    getImageData: (x, y, w, h) => image(w, h), createImageData: (w, h) => image(w?.width ?? w, w?.height ?? h),
    getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }), isPointInPath: () => false, getLineDash: () => [],
  }
  for (const name of ['createLinearGradient', 'createRadialGradient', 'createConicGradient']) methods[name] = (...args) => {
    const gradient = { text: name + args, addColorStop(at, color) { this.text += at + color }, drawn() { return this.text } }
    return gradient
  }
  methods.createPattern = (...args) => ({ drawn: () => 'pattern ' + args.map(describe) })
  canvas.drawn = () => canvas.width + 'x' + canvas.height + ' ' + digest(seen)
  return new Proxy(store, {
    get(target, key) {
      if (key in target) return target[key]
      return target[key] = record ? (...args) => { note(String(key) + args.map(describe)); return methods[key]?.(...args) } : methods[key] ?? (() => {})
    },
    set(target, key, value) {
      if (record) note(String(key) + '=' + describe(value))
      target[key] = value
      return true
    },
  })
}

export class StubCanvas extends EventTarget {
  #context
  width = 300
  height = 150
  style = {}
  dataset = {}
  constructor(record) { super(); this.record = record }
  setAttribute() {}
  removeAttribute() {}
  getContext(kind, options) {
    if (kind === '2d') return this.#context ??= context2d(this, this.record)
    return this.#context ??= new StubGL(this, { record: this.record })
  }
  toDataURL() { return 'data:,' }
  toBlob(done) { done(null) }
  remove() {}
}

/** Installs window, document and the rest a Stage reads. Returns the undo. */
export function installBrowser({ record = false, width = 1440, height = 825 } = {}) {
  const element = tag => tag === 'canvas' ? new StubCanvas(record) : Object.assign(new EventTarget(), {
    tagName: tag, style: { setProperty() {} }, dataset: {}, hidden: false, children: [], classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    setAttribute() {}, removeAttribute() {}, appendChild(child) { return child }, append() {}, remove() {}, querySelector: () => null, querySelectorAll: () => [] })
  const storage = () => { const map = new Map(); return { getItem: k => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)), removeItem: k => map.delete(k) } }
  const window = Object.assign(new EventTarget(), { innerWidth: width, innerHeight: height, devicePixelRatio: 2, crypto: globalThis.crypto,
    sessionStorage: storage(), localStorage: storage(), matchMedia: () => new EventTarget(), setTimeout: globalThis.setTimeout, location: { search: '' } })
  window.sessionStorage.setItem('sandur.plate-seed', '624')
  class Path2D { text = ''; commands() { return this.text } }
  for (const name of ['moveTo', 'lineTo', 'closePath', 'arc', 'arcTo', 'bezierCurveTo', 'quadraticCurveTo', 'rect', 'ellipse', 'roundRect', 'addPath']) {
    Path2D.prototype[name] = function (...args) { this.text += name + args }
  }
  const values = { window, document: Object.assign(element('document'), { createElement: element, createElementNS: (_, tag) => element(tag),
    documentElement: element('html'), body: element('body'), fonts: { load: () => Promise.resolve([]), check: () => true, ready: Promise.resolve() } }),
    matchMedia: window.matchMedia, devicePixelRatio: 2, innerWidth: width, innerHeight: height, HTMLCanvasElement: StubCanvas, Path2D,
    sessionStorage: window.sessionStorage, localStorage: window.localStorage }
  const saved = Object.keys(values).map(name => [name, Object.getOwnPropertyDescriptor(globalThis, name)])
  for (const [name, value] of Object.entries(values)) Object.defineProperty(globalThis, name, { configurable: true, writable: true, value })
  return { host: element('div'), restore() {
    for (const [name, original] of saved) {
      if (original) Object.defineProperty(globalThis, name, original)
      else Reflect.deleteProperty(globalThis, name)
    }
  } }
}
