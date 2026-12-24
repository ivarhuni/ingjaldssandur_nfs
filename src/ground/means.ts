import { cardOf, grounds } from '../material-glsl'

// The mean colour of each ground picture. A place in the valley knows its own colour; divided by its mean, a picture
// brings only the light and dark and the little differences between one blade or stone and the next.
export const groundMeans = 'const vec3 groundMean[' + grounds.length + '] = vec3[](' +
  grounds.map(id => 'vec3(' + cardOf(id).colour.map(c => Math.max(.01, c).toFixed(4)).join(', ') + ')').join(', ') + ');\n'
