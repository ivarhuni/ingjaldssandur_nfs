// Runs a piece of the game's own shader text on numbers, one pixel at a time, so a test can weigh the colour that comes out
// and not the words that went in. It knows what those texts use: floats, vectors, small structs, if, ?: and functions.
// Pictures and the rest of the pixel are handed in as values and functions; what is not handed in is an error, not a zero.
export type Vec = readonly number[]
type Value = number | boolean | Vec | { [field: string]: Value } | ((...a: never[]) => unknown)
type Env = Record<string, any>
type Node = (env: Env) => any

const places = ['xyzw', 'rgba', 'stpq'], isVec = (a: unknown): a is Vec => Array.isArray(a)
const each = (f: (...a: number[]) => number) => (...a: any[]): any => {
  const n = Math.max(...a.map(v => isVec(v) ? v.length : 0))
  if (!n) return f(...a.map(Number))
  if (a.some(v => isVec(v) && v.length !== n)) throw new Error('vectors of two lengths')
  return Array.from({ length: n }, (_, i) => f(...a.map(v => isVec(v) ? v[i] : Number(v))))
}
const vector = (n: number) => (...a: any[]) => {
  const all = a.flat()
  if (all.length === 1) return Array(n).fill(Number(all[0]))
  if (all.length < n) throw new Error('vec' + n + ' of ' + all.length)
  return all.slice(0, n).map(Number)
}
const dot = (a: any, b: any) => isVec(a) ? a.reduce((s, v, i) => s + v * (b as Vec)[i], 0) : a * b
/** GLSL leaves open what a step is whose first edge does not lie under its second, and so does this: it refuses. */
export const smoothstep = each((a, b, x) => {
  if (!(a < b)) throw new RangeError('smoothstep(' + a + ', ' + b + '): the edges fall')
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
})
const known: Env = {
  vec2: vector(2), vec3: vector(3), vec4: vector(4), float: Number, int: Math.trunc, PI: Math.PI, smoothstep, dot,
  mix: each((a, b, t) => a + (b - a) * t), clamp: each((x, a, b) => Math.max(a, Math.min(b, x))), step: each((a, x) => +(x >= a)),
  max: each(Math.max), min: each(Math.min), abs: each(Math.abs), sign: each(Math.sign), floor: each(Math.floor), fract: each(x => x - Math.floor(x)),
  mod: each((x, y) => x - y * Math.floor(x / y)), pow: each(Math.pow), exp: each(Math.exp), log2: each(Math.log2), sqrt: each(Math.sqrt), sin: each(Math.sin), cos: each(Math.cos),
  length: (a: any) => Math.sqrt(dot(a, a)), normalize: (a: Vec) => { const l = Math.hypot(...a) || 1; return a.map(v => v / l) },
}
const sums: Record<string, (a: number, b: number) => number> = { '+': (a, b) => a + b, '-': (a, b) => a - b, '*': (a, b) => a * b, '/': (a, b) => a / b }
const order: Record<string, number> = { '||': 1, '&&': 2, '==': 3, '!=': 3, '<': 4, '>': 4, '<=': 4, '>=': 4, '+': 5, '-': 5, '*': 6, '/': 6 }
const swizzle = (name: string) => { const set = places.find(p => [...name].every(c => p.includes(c))); if (!set) throw new Error('no part ' + name); return [...name].map(c => set.indexOf(c)) }
const part = (a: any, name: string) => {
  if (!isVec(a)) { if (a === undefined || !(name in a)) throw new Error('no field ' + name); return a[name] }
  const at = swizzle(name).map(i => { if (i >= a.length) throw new Error('no .' + name + ' in vec' + a.length); return a[i] })
  return at.length > 1 ? at : at[0]
}
const copy = (v: any) => v && typeof v === 'object' && !isVec(v) ? { ...v } : v

class Back { constructor(readonly value: any) {} }

function read(source: string) {
  const words = [...source.replace(/\/\/.*|\/\*[^]*?\*\//g, '').matchAll(/(?:\d*\.\d+|\d+\.?)(?:e[-+]?\d+)?|[A-Za-z_]\w*|[-+*/]=|[<>=!]=|&&|\|\||\S/g)].map(m => m[0])
  let i = 0
  const structs = new Set<string>(), name = (w = '') => /^[A-Za-z_]/.test(w), eat = (w: string) => { if (words[i++] !== w) throw new Error('wanted ' + w + ' at ' + words.slice(Math.max(0, i - 6), i + 4).join(' ')) }
  const list = (end: string) => { const out: Node[] = []; while (words[i] !== end) { out.push(expression()); if (words[i] === ',') i++ } i++; return out }
  const single = (): Node => {
    const w = words[i++]
    if (w === '-') { const a = single(); return e => each(x => -x)(a(e)) }
    if (w === '!') { const a = single(); return e => !a(e) }
    let node: Node
    if (w === '(') { node = expression(); eat(')') }
    else if (/^[\d.]/.test(w)) { const v = Number(w); node = () => v }
    else if (w === 'true' || w === 'false') node = () => w === 'true'
    else if (words[i] === '(') { i++; const a = list(')'); node = e => { if (typeof e[w] !== 'function') throw new Error(w + ' is not handed in'); return e[w](...a.map(n => copy(n(e)))) } }
    else node = e => { if (!(w in e)) throw new Error(w + ' is not handed in'); return e[w] }
    while (words[i] === '.' || words[i] === '[') {
      const of = node
      if (words[i++] === '.') { const field = words[i++]; node = e => part(of(e), field) }
      else { const at = expression(); eat(']'); node = e => { const v = of(e)[at(e)]; if (v === undefined) throw new Error(w + '[' + at(e) + '] is not handed in'); return v } }
    }
    return node
  }
  const binary = (from: number): Node => {
    let left = single()
    for (let op = words[i]; order[op] >= from; op = words[i]) {
      i++
      const a = left, b = binary(order[op] + 1), sum = sums[op] && each(sums[op])
      left = op === '&&' ? e => a(e) && b(e) : op === '||' ? e => a(e) || b(e) : sum ? e => sum(a(e), b(e))
        : e => { const x = a(e), y = b(e); return op === '<' ? x < y : op === '>' ? x > y : op === '<=' ? x <= y : op === '>=' ? x >= y : op === '==' ? x === y : x !== y }
    }
    return left
  }
  const expression = (): Node => { const test = binary(1); if (words[i] !== '?') return test; i++; const a = expression(); eat(':'); const b = expression(); return e => test(e) ? a(e) : b(e) }
  const several = (): Node => { const all: Node[] = []; while (i < words.length && words[i] !== '}') all.push(statement()); return e => { for (const s of all) { const r = s(e); if (r instanceof Back) return r } } }
  const inner = (body: Node): Node => e => { const own = Object.create(e); return body(own) }
  const statement = (): Node => {
    if (words[i] === ';') { i++; return () => {} }
    if (words[i] === '{') { i++; const body = several(); eat('}'); return inner(body) }
    if (words[i] === 'uniform' || words[i] === 'varying') { while (words[i++] !== ';'); return () => {} }
    if (words[i] === 'return') { i++; const a = expression(); eat(';'); return e => new Back(a(e)) }
    if (words[i] === 'if') {
      i++; eat('('); const test = expression(); eat(')'); const yes = statement(); let no: Node = () => {}
      if (words[i] === 'else') { i++; no = statement() }
      return e => { const t = test(e); if (typeof t !== 'boolean') throw new Error('if of a number'); return t ? yes(e) : no(e) }
    }
    if (words[i] === 'struct') {
      const made = words[i + 1], fields: string[] = []; i += 3
      while (words[i] !== '}') { i++; fields.push(words[i++]); eat(';') } i++; eat(';'); structs.add(made)
      return e => { e[made] = (...a: any[]) => Object.fromEntries(fields.map((f, k) => [f, a[k]])) }
    }
    if (words[i] === 'const') i++
    if (name(words[i]) && name(words[i + 1])) {
      const kind = words[i++]
      if (words[i + 1] === '(') {
        const made = words[i]; i += 2; const taken: string[] = []
        while (words[i] !== ')') { i++; taken.push(words[i++]); if (words[i] === ',') i++ } i++
        eat('{'); const body = several(); eat('}')
        return e => { e[made] = (...a: any[]) => { const own = Object.create(e); taken.forEach((t, k) => { own[t] = a[k] }); return (body(own) as Back).value } }
      }
      const all: [string, Node | undefined][] = []
      do { const made = words[i++]; let from: Node | undefined; if (words[i] === '=') { i++; from = expression() } all.push([made, from]) } while (words[i++] === ',')
      return e => { for (const [made, from] of all) {
        const v = from ? copy(from(e)) : /^vec/.test(kind) ? vector(+kind[3])(0) : structs.has(kind) || !/^(float|int|bool)$/.test(kind) ? {} : 0
        if (/^vec/.test(kind) && !(isVec(v) && v.length === +kind[3]) || kind === 'float' && typeof v !== 'number') throw new Error(kind + ' ' + made + ' gets something else')
        e[made] = v
      } }
    }
    const made = words[i++]; let field = ''
    if (words[i] === '.') { field = words[i + 1]; i += 2; if (words[i] === '.') { field += '.' + words[i + 1]; i += 2 } }
    const how = words[i++], from = expression(); eat(';')
    if (!/^[-+*/]?=$/.test(how)) throw new Error('cannot read ' + made + ' ' + how)
    return e => {
      let home = e
      while (home && !Object.hasOwn(home, made)) home = Object.getPrototypeOf(home)
      if (!home) throw new Error(made + ' is not handed in')
      const put = (into: any, parts: string[], v: any): any => {
        const was = !parts.length ? into : how === '=' && parts.length < 2 && !isVec(into) ? 0 : part(into, parts[0])
        const now = parts.length > 1 ? put(was, parts.slice(1), v) : how === '=' ? copy(v) : each(sums[how[0]])(was, v)
        if (!parts.length) return now
        if (!isVec(into)) return { ...into, [parts[0]]: now }
        const out = [...into]; swizzle(parts[0]).forEach((k, n) => { out[k] = isVec(now) ? now[n] : now }); return out
      }
      home[made] = put(home[made], field ? field.split('.') : [], from(e))
    }
  }
  const all = several()
  if (i < words.length) throw new Error('text left over at ' + words.slice(i, i + 6).join(' '))
  return all
}

/** Everything the text has set, after it has run on these values. */
export function shade(text: string, values: Record<string, Value | unknown> = {}): Env {
  const env: Env = Object.assign(Object.create(known), values)
  read(text)(env)
  return env
}
/** The text from `from` to the end of the braces that open after it, or up to `to`. */
export function piece(source: string, from: string, to?: string) {
  const start = source.indexOf(from)
  if (start < 0 || source.indexOf(from, start + 1) >= 0) throw new Error((start < 0 ? 'nowhere: ' : 'more than once: ') + from)
  if (to) { const end = source.indexOf(to, start); if (end < 0) throw new Error('nowhere: ' + to); return source.slice(start, end) }
  let deep = 0
  for (let i = source.indexOf('{', start); i < source.length; i++) if (source[i] === '{') deep++; else if (source[i] === '}' && !--deep) return source.slice(start, i + 1)
  throw new Error('open: ' + from)
}
