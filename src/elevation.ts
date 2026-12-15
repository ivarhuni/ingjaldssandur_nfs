// ÍslandsDEM v1.0, Náttúrufræðistofnun, CC BY 4.0. Adaptation and sources in docs/elevation.md.
import dem from './data/elevation.json'

const { width, height, west, east, north, south } = dem
const xScale = (width - 1) / (east - west)
const yScale = (height - 1) / (north - south)

function decode() {
  const packed = atob(dem.data)
  const values = new Uint16Array(width * height)
  let index = 0
  let previous = 0
  for (let i = 0; i < packed.length; i++) {
    const code = packed.charCodeAt(i)
    if (code < 254) {
      previous += code - 127
    } else {
      const count = packed.charCodeAt(++i) | (packed.charCodeAt(++i) << 8)
      if (code === 254) {
        // Run of sea-level samples. Typed arrays start filled with zeros.
        index += count
        previous = 0
        continue
      }
      previous = count // Absolute height when the delta does not fit in a byte.
    }
    values[index++] = previous
  }
  if (index !== values.length) throw new Error('Invalid Ingjaldssandur elevation grid')
  return values
}

const decimetres = decode()

/** WGS84 decimal degrees to metres above sea level. Outside the crop use its nearest edge. */
export function elevation(lat: number, lon: number): number {
  const x = Math.max(0, Math.min(width - 1, (lon - west) * xScale))
  const y = Math.max(0, Math.min(height - 1, (north - lat) * yScale))
  const col = Math.min(width - 2, Math.floor(x))
  const row = Math.min(height - 2, Math.floor(y))
  const k = row * width + col
  const dx = x - col
  const dy = y - row
  const top = decimetres[k] * (1 - dx) + decimetres[k + 1] * dx
  const bottom = decimetres[k + width] * (1 - dx) + decimetres[k + width + 1] * dx
  return (top * (1 - dy) + bottom * dy) / 10
}
