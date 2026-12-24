import type { WebGLRenderer } from 'three'

// Puts the two pictures of a surface (art/materials/tray.py) together on the
// graphics card: colour with height, slope with roughness and open sky, and
// every smaller size of them. A smaller size cannot show the slopes it has
// lost, so they turn into roughness: wet gravel glitters at the driver's feet
// and only shines at the end of the straight.

const vertex = '#version 300 es\nvoid main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1., 0., 1.); }'
const head = /* glsl */'#version 300 es\nprecision highp float; precision highp int;\n' + /* glsl */`
uniform sampler2D colour, sheet;
uniform int skip, full, kind;
out vec4 o;
// The sheet: two planes of full size, then four of half size in the row above.
float whole(ivec2 at, int k) { return texelFetch(sheet, ivec2(k * (full >> skip), 0) + at, skip).r; }
float small(ivec2 at, int k) {
  int lod = max(skip - 1, 0), n = (full / 2) >> lod;
  ivec2 corner = ivec2(k * n, full >> lod);
  if (skip > 0) return texelFetch(sheet, corner + at, lod).r;
  vec2 q = (vec2(at) + .5) * .5 - .5; ivec2 a = ivec2(floor(q)); vec2 f = q - vec2(a);
  ivec2 b = (a + 1) & (n - 1); a &= n - 1;
  return mix(mix(texelFetch(sheet, corner + a, lod).r, texelFetch(sheet, corner + ivec2(b.x, a.y), lod).r, f.x),
             mix(texelFetch(sheet, corner + ivec2(a.x, b.y), lod).r, texelFetch(sheet, corner + b, lod).r, f.x), f.y);
}
`
const first = head + /* glsl */`
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy);
  if (kind == 0) { o = vec4(texelFetch(colour, at, skip).rgb, small(at, 0)); return; }
  if (kind == 1) { o = vec4(whole(at, 0), whole(at, 1), small(at, 1), small(at, 2)); return; }
  if (kind == 2) { vec2 n = vec2(whole(at, 0), whole(at, 1)) * 2.007843 - 1.003922; o = vec4(n * .5 + .5, sqrt(max(0., 1. - dot(n, n))) * .5 + .5, 1.); return; }
  if (kind == 3) { o = vec4(small(at, 2), small(at, 1), small(at, 3), small(at, 0)); return; }
  o = vec4(texelFetch(colour, at, skip).rgb, 1.);
}
`
const next = head + /* glsl */`
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy) * 2;
  vec4 a = texelFetch(colour, at, 0), b = texelFetch(colour, at + ivec2(1, 0), 0), c = texelFetch(colour, at + ivec2(0, 1), 0), d = texelFetch(colour, at + 1, 0);
  o = (a + b + c + d) * .25;
  if (kind == 1) {
    vec2 m = o.xy * 2. - 1.; a.xy = a.xy * 2. - 1. - m; b.xy = b.xy * 2. - 1. - m; c.xy = c.xy * 2. - 1. - m; d.xy = d.xy * 2. - 1. - m;
    float spread = (dot(a.xy, a.xy) + dot(b.xy, b.xy) + dot(c.xy, c.xy) + dot(d.xy, d.xy)) * .25, r = o.z * o.z;
    o.z = sqrt(sqrt(min(1., r * r + .55 * spread)));
  }
}
`

/** What a texture holds: the ground's colour and height, its slope, roughness and sky, or the three maps of a single material. */
export const kinds = { ground: 0, relief: 1, normal: 2, surface: 3, colour: 4 } as const
export type Kind = keyof typeof kinds
export type Plate = { texture: WebGLTexture, size: number, layers: number }

export class Uploader {
  private readonly gl: WebGL2RenderingContext
  private readonly programs = new Map<string, { program: WebGLProgram, at: Record<string, WebGLUniformLocation | null> }>()
  private readonly frame: WebGLFramebuffer
  private readonly none: WebGLVertexArrayObject
  constructor(private readonly r: WebGLRenderer) {
    this.gl = r.getContext() as WebGL2RenderingContext
    this.frame = this.gl.createFramebuffer()!
    this.none = this.gl.createVertexArray()!
  }
  private program(text: string) {
    let made = this.programs.get(text)
    if (made) return made
    const { gl } = this, program = gl.createProgram()!
    for (const [kind, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, text]] as const) {
      const shader = gl.createShader(kind)!
      gl.shaderSource(shader, source); gl.compileShader(shader); gl.attachShader(program, shader); gl.deleteShader(shader)
    }
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error('Materials: ' + gl.getProgramInfoLog(program))
    made = { program, at: Object.fromEntries(['colour', 'sheet', 'skip', 'full', 'kind'].map(name => [name, gl.getUniformLocation(program, name)])) }
    this.programs.set(text, made)
    return made
  }
  private format(kind: Kind) { return kind === 'ground' || kind === 'colour' ? this.gl.SRGB8_ALPHA8 : this.gl.RGBA8 }

  /** An empty texture (layers 0) or array. fill gives every layer one colour until its picture is there. */
  plate(kind: Kind, size: number, layers: number, filter: number, fill: (layer: number) => readonly [number, number, number, number]): Plate {
    const { gl } = this, target = layers ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D, texture = gl.createTexture()!, levels = Math.log2(size) + 1
    gl.bindTexture(target, texture)
    if (layers) gl.texStorage3D(target, levels, this.format(kind), size, size, layers)
    else gl.texStorage2D(target, levels, this.format(kind), size, size)
    gl.texParameteri(target, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(target, gl.TEXTURE_WRAP_T, gl.REPEAT)
    gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    const more = gl.getExtension('EXT_texture_filter_anisotropic')
    if (more) gl.texParameterf(target, more.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(filter, gl.getParameter(more.MAX_TEXTURE_MAX_ANISOTROPY_EXT)))
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.frame)
    gl.disable(gl.SCISSOR_TEST); gl.colorMask(true, true, true, true)
    for (let layer = 0; layer < Math.max(1, layers); layer++) for (let level = 0; level < levels; level++) {
      if (layers) gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, texture, level, layer)
      else gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, target, texture, level)
      gl.clearBufferfv(gl.COLOR, 0, fill(layer))
    }
    this.rest()
    return { texture, size, layers }
  }

  /** Lays one surface into the plates. The pictures may be closed afterwards. */
  lay(colour: ImageBitmap, sheet: ImageBitmap, into: { kind: Kind, plate: Plate, layer: number }[]) {
    const { gl } = this, full = colour.width
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4)
    const source = (unit: number, image: ImageBitmap, inside: number, format: number) => {
      const t = gl.createTexture()!
      gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t)
      gl.texImage2D(gl.TEXTURE_2D, 0, inside, format, gl.UNSIGNED_BYTE, image)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST_MIPMAP_NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
      gl.generateMipmap(gl.TEXTURE_2D)
      return t
    }
    const pictures = [source(0, colour, gl.SRGB8_ALPHA8, gl.RGBA), source(1, sheet, gl.R8, gl.RED)]
    for (const state of [gl.BLEND, gl.DEPTH_TEST, gl.STENCIL_TEST, gl.SCISSOR_TEST, gl.CULL_FACE, gl.SAMPLE_ALPHA_TO_COVERAGE]) gl.disable(state)
    gl.colorMask(true, true, true, true); gl.bindVertexArray(this.none); gl.bindFramebuffer(gl.FRAMEBUFFER, this.frame)
    for (const { kind, plate, layer } of into) {
      let before: WebGLTexture | undefined
      for (let level = 0, size = plate.size; size >= 1; level++, size >>= 1) {
        const { program, at } = this.program(level ? next : first), step = gl.createTexture()!
        gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, step)
        gl.texStorage2D(gl.TEXTURE_2D, 1, this.format(kind), size, size)
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, step, 0)
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, before ?? pictures[0])
        if (before) { gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST) }
        gl.useProgram(program)
        gl.uniform1i(at.colour, 0); gl.uniform1i(at.sheet, 1); gl.uniform1i(at.full, full); gl.uniform1i(at.kind, kinds[kind]); gl.uniform1i(at.skip, Math.round(Math.log2(full / plate.size)))
        gl.viewport(0, 0, size, size)
        gl.drawArrays(gl.TRIANGLES, 0, 3)
        gl.activeTexture(gl.TEXTURE2)
        if (plate.layers) { gl.bindTexture(gl.TEXTURE_2D_ARRAY, plate.texture); gl.copyTexSubImage3D(gl.TEXTURE_2D_ARRAY, level, 0, 0, layer, 0, 0, size, size) }
        else { gl.bindTexture(gl.TEXTURE_2D, plate.texture); gl.copyTexSubImage2D(gl.TEXTURE_2D, level, 0, 0, 0, 0, size, size) }
        if (before) gl.deleteTexture(before)
        before = step
      }
      if (before) gl.deleteTexture(before)
    }
    for (const t of pictures) gl.deleteTexture(t)
    this.rest()
  }
  retire(plate: Plate) { this.gl.deleteTexture(plate.texture) }
  /** Three knows nothing of the above, so it must not trust what it remembers. */
  private rest() { this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, null); this.gl.bindVertexArray(null); this.r.resetState() }
}
