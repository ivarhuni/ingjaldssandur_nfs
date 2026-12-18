import { activeGraphics, type Tier } from './graphics'

// Keep approximately the same projected coverage. A chip shrinks in two
// dimensions, while a streak gets narrower and proportionally fainter.
export function particleDetail() {
  const tier = activeGraphics().particles
  const density = tier === 'high' ? 2 : tier === 'medium' ? 1.5 : 1
  return { density, width: 1 / Math.sqrt(density) }
}

// Item blasts (decision §2.7): the layers of one M boom and the pool sizes,
// for High, Medium and Low. An L boom takes 1.5 times the layer counts.
export interface BlastBudget {
  fire:number; smoke:number; surface:number; sparks:number; stars:number; dome:number; debris:number
  alpha:number; additive:number; debrisPool:number; ink:boolean
}
export const blastBudgets:Readonly<Record<Tier, BlastBudget>> = {
  high: {fire:10, smoke:14, surface:16, sparks:24, stars:12, dome:1, debris:24, alpha:480, additive:320, debrisPool:144, ink:true},
  medium: {fire:6, smoke:8, surface:10, sparks:14, stars:8, dome:1, debris:14, alpha:288, additive:192, debrisPool:84, ink:true},
  low: {fire:4, smoke:4, surface:6, sparks:8, stars:4, dome:0, debris:8, alpha:160, additive:112, debrisPool:48, ink:false},
}
export const blastBudget = (tier:Tier = activeGraphics().particles) => blastBudgets[tier]
