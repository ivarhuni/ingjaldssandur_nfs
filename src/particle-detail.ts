import { activeGraphics } from './graphics'

// Keep approximately the same projected coverage. A chip shrinks in two
// dimensions, while a streak gets narrower and proportionally fainter.
export function particleDetail() {
  const tier = activeGraphics().particles
  const density = tier === 'high' ? 2 : tier === 'medium' ? 1.5 : 1
  return { density, width: 1 / Math.sqrt(density) }
}
