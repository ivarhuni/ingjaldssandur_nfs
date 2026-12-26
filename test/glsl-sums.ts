/** Works out sums of GLSL in numbers, for tests that ask what a piece of a shader answers and not only what it says. A vector is a list; plus, minus and times are for single numbers, so a text that multiplies vectors has to be taken apart first. */
const zip = (f: (...n: number[]) => number) => (...of: (number | number[])[]): number | number[] => {
  const long = Math.max(0, ...of.map(v => Array.isArray(v) ? v.length : 0))
  return long ? Array.from({ length: long }, (_, i) => f(...of.map(v => Array.isArray(v) ? v[i] : v))) : f(...of as number[])
}
const words: Record<string, unknown> = {
  vec2: (x: number, y = x) => [x, y], sqrt: Math.sqrt, abs: Math.abs, exp: Math.exp,
  min: zip(Math.min), max: zip(Math.max), clamp: zip((v, a, b) => Math.min(b, Math.max(a, v))), mix: zip((a, b, t) => a + (b - a) * t),
  smoothstep: zip((a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }),
}
/** The body of one GLSL function, or what stands on the right of one assignment, as a function of the names it reads. */
export function sum(text: string, known: Record<string, unknown> = {}) {
  const body = text.replace(/\/\/.*/g, '').replace(/\b(?:const )?(?:float|int|vec2|vec3) (?=\w+ *=)/g, 'var ').replace(/\bfloat\[\]\(([^)]*)\)/g, '[$1]'), names = { ...words, ...known }
  return (values: Record<string, unknown>) => Function(...Object.keys(names), ...Object.keys(values), /\breturn\b/.test(body) ? body : 'return (' + body.replace(/;\s*$/, '') + ')')(...Object.values(names), ...Object.values(values)) as number & number[]
}
/** The text between the braces of a function in a shader. */
export function bodyOf(source: string, name: string) {
  const from = source.search(new RegExp('\\b' + name + '\\([^)]*\\)\\s*\\{')), open = source.indexOf('{', from)
  if (from < 0) throw Error('no function ' + name)
  let deep = 0, end = open
  do { deep += source[end] === '{' ? 1 : source[end] === '}' ? -1 : 0; end++ } while (deep && end < source.length)
  return source.slice(open + 1, end - 1)
}
