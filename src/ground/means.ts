import { cardOf, grounds } from '../material-glsl'

// The mean colour of each ground picture. A place in the valley knows its own colour; divided by its mean, a picture
// brings only the light and dark and the little differences between one blade or stone and the next.
export const groundMeans = 'const vec3 groundMean[' + grounds.length + '] = vec3[](' +
  grounds.map(id => 'vec3(' + cardOf(id).colour.map(c => Math.max(.01, c).toFixed(4)).join(', ') + ')').join(', ') + ');\n'

/**
 * How much sky a point of each picture of plants sees, on average, and the mean of its power of 1.5, which is what is left of a
 * low sun (groundShade in material-glsl.ts). Between the stems of the turf that is less than a half. Whoever lays such a picture
 * over a place that knows its own brightness divides by these, or the ground goes dark wherever the picture begins.
 * Read from public/materials; test/ground-light.test.ts reads them again.
 */
export const openSky = { turf: [.422, .286], moss: [.523, .382], heath: [.403, .267], stubble: [.416, .276] } as const
const opens = (k: 0 | 1) => 'float[](' + grounds.map(id => (openSky[id as keyof typeof openSky]?.[k] ?? 1).toFixed(3)).join(', ') + ')'
/**
 * evenLight(): how much sun (x) and sky (y) a point of the picture gets against the mean of its picture. Both are 1 on average at every
 * height of the sun, high: the gaps between the stems stay dark, the tips take what those lose. Follows groundGLSL.
 */
export const evenLightGLSL = `
  const float groundSky[${grounds.length}] = ${opens(0)}, groundGap[${grounds.length}] = ${opens(1)};
  vec2 evenLight(int id, Ground g, float high) {
    return min(vec2(2.2), vec2(groundShade(g, high) / mix(groundGap[id], 1., smoothstep(.25, 1., high)), g.open / groundSky[id]));
  }
`
