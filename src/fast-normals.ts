import { BufferAttribute, Float32BufferAttribute, type BufferGeometry } from 'three'

// three's computeVertexNormals reads and writes every corner of every face
// through a Vector3. This is the same sum over plain arrays, rounded to 32
// bits at the same points and in the same order, so the bytes are the same.
// Anything but plain Float32 positions and normals takes three's own method.
const plain = (a: unknown): a is BufferAttribute => (a as BufferAttribute)?.isBufferAttribute === true &&
  (a as BufferAttribute).array instanceof Float32Array && (a as BufferAttribute).itemSize === 3 &&
  !(a as BufferAttribute).normalized

export function fastNormals<G extends BufferGeometry>(geometry: G): G {
  const { position, normal: previous } = geometry.attributes, index = geometry.index
  if (!plain(position) || (previous !== undefined && !plain(previous)) ||
      (previous && previous.count !== position.count) ||
      (index && (index.normalized || !(index.array instanceof Uint16Array || index.array instanceof Uint32Array)))) {
    geometry.computeVertexNormals()
    return geometry
  }
  const normal = (previous as BufferAttribute | undefined) ??
    new Float32BufferAttribute(new Float32Array(position.count * 3), 3)
  if (!previous) geometry.setAttribute('normal', normal)
  const p = position.array, n = normal.array as Float32Array
  if (index) {
    n.fill(0)
    const corners = index.array, count = index.count
    for (let i = 0; i < count; i += 3) {
      const a = corners[i] * 3, b = corners[i + 1] * 3, c = corners[i + 2] * 3
      const bx = p[b], by = p[b + 1], bz = p[b + 2]
      const ux = p[c] - bx, uy = p[c + 1] - by, uz = p[c + 2] - bz
      const vx = p[a] - bx, vy = p[a + 1] - by, vz = p[a + 2] - bz
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx
      // Read all three sums before writing any, as three does. A face that
      // names one corner twice keeps the last of them.
      const ax = n[a] + x, ay = n[a + 1] + y, az = n[a + 2] + z
      const ex = n[b] + x, ey = n[b + 1] + y, ez = n[b + 2] + z
      const fx = n[c] + x, fy = n[c + 1] + y, fz = n[c + 2] + z
      n[a] = ax; n[a + 1] = ay; n[a + 2] = az
      n[b] = ex; n[b + 1] = ey; n[b + 2] = ez
      n[c] = fx; n[c + 1] = fy; n[c + 2] = fz
    }
  } else {
    const end = position.count * 3
    for (let a = 0; a < end; a += 9) {
      const b = a + 3, c = a + 6
      const bx = p[b], by = p[b + 1], bz = p[b + 2]
      const ux = p[c] - bx, uy = p[c + 1] - by, uz = p[c + 2] - bz
      const vx = p[a] - bx, vy = p[a + 1] - by, vz = p[a + 2] - bz
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx
      n[a] = n[b] = n[c] = x
      n[a + 1] = n[b + 1] = n[c + 1] = y
      n[a + 2] = n[b + 2] = n[c + 2] = z
    }
  }
  for (let i = 0; i < n.length; i += 3) {
    const x = n[i], y = n[i + 1], z = n[i + 2]
    const scale = 1 / (Math.sqrt(x * x + y * y + z * z) || 1)
    n[i] = x * scale
    n[i + 1] = y * scale
    n[i + 2] = z * scale
  }
  normal.needsUpdate = true
  return geometry
}
