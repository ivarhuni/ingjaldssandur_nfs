/** What the graphics card would compile of a shader, by the switches that are on: enough of the preprocessor for the game's own texts. */
export function active(source: string, defines: Record<string, unknown> = {}) {
  const on = new Map(Object.entries(defines).filter(([, v]) => v !== undefined && v !== false).map(([k, v]) => [k, String(v)]))
  const truth = (text: string) => {
    const plain = text.replace(/\/\/.*/, '').replace(/defined\s*\(\s*(\w+)\s*\)|defined\s+(\w+)/g, (_, a, b) => on.has(a ?? b) ? '1' : '0')
      .replace(/[A-Za-z_]\w*/g, name => /^-?[\d.]+$/.test(on.get(name) ?? '') ? on.get(name)! : '0')
    if (!/^[\d\s.()!&|<>=+*-]*$/.test(plain)) throw new Error('cannot weigh #if ' + text)
    return !!Function('return (' + plain + ')')()
  }
  const out: string[] = [], open: { here: boolean, taken: boolean, above: boolean }[] = []
  for (const line of source.split('\n')) {
    // A graphics card refuses the whole program for this.
    if (/^\s*#\s*(else|endif)\b\s*(?!\/[/*])\S/.test(line)) throw new Error('text behind a switch: ' + line.trim())
    const [, word, rest = ''] = line.match(/^\s*#\s*(\w+)\s*(.*)$/) ?? [], top = open.at(-1), here = top?.here ?? true
    if (word === 'ifdef' || word === 'ifndef' || word === 'if') {
      const yes = here && (word === 'if' ? truth(rest) : on.has(rest.trim().split(/\s/)[0]) === (word === 'ifdef'))
      open.push({ here: yes, taken: yes, above: here })
    } else if (word === 'elif' || word === 'else') {
      top!.here = top!.above && !top!.taken && (word === 'else' || truth(rest))
      top!.taken ||= top!.here
    } else if (word === 'endif') open.pop()
    else if (here) {
      const [name, ...value] = rest.trim().split(/\s+/)
      if (word === 'define') on.set(name, value.join(' '))
      else if (word === 'undef') on.delete(name)
      out.push(line)
    }
  }
  if (open.length) throw new Error('an #if stays open')
  return out.join('\n')
}
/** Steps whose two edges are written as numbers and begin above their end: GLSL leaves open what they are, and some cards draw nothing there. An edge that is a name or a sum is not weighed here: such a line needs a test of its own. */
export const backwardsLiterals = (source: string) => [...source.matchAll(/smoothstep\(\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*,/g)].filter(([, a, b]) => +a >= +b).map(m => m[0])
