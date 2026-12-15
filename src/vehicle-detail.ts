import { activeGraphics } from './graphics'

// Sample only at build time. The live rig keeps the same contact dimensions
// and moving parts, even when the next model is built at a different tier.
export function vehicleDetail(low: number, medium: number, high: number) {
  const tier = activeGraphics().model
  return tier === 'high' ? high : tier === 'medium' ? medium : low
}

// Keep atlas coordinates in the original design space. A full 2× upscale
// would quadruple every rival's wrap, including the large road-car sheets.
export const vehicleDensity = () => vehicleDetail(1, 1.25, 1.5)
export function vehicleCanvas(width: number, height: number) {
  const density = vehicleDensity()
  const canvas = document.createElement('canvas')
  canvas.width = width * density
  canvas.height = height * density
  const ctx = canvas.getContext('2d')
  if (density !== 1) ctx?.scale(density, density)
  return { canvas, ctx, density }
}

// The rolled stainless edge sits outside the enamel, so it never hides the
// flag or lettering. Submit it in the vehicle's existing polished metal batch.
type Point = [number, number, number]
export function plateRim(y: number, z: number, width: number, height: number,
                         tube: (a: Point, b: Point, facets: number) => void) {
  const facets = vehicleDetail(0, 5, 8)
  if (!facets) return
  const x = width / 2 + .0025, h = height / 2 + .0025
  for (const side of [-1, 1]) {
    tube([-x, y + side*h, z], [x, y + side*h, z], facets)
    tube([side*x, y - h, z], [side*x, y + h, z], facets)
  }
}
