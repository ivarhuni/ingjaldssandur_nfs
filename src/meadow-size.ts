import { activeGraphics } from './graphics'
import { halves } from './light-formats'

/** One map of the ground that the grass grows from: metres of valley across it, texels, squares a side, and the distance its colours are meant for. */
export type PlanSize = { readonly across: number, readonly texels: number, readonly parts: number, readonly range: number }

/** The map below the standing grass: metres of valley across it, and texels. The painted ground reads it too. */
export const across = 256, texels = 1024
export const nearPlan: PlanSize = { across, texels, parts: 4, range: 42 }
/** The same map, coarser and wider, for the grass from there to the far side of the valley floor. */
export const farPlan: PlanSize = { across: 1024, texels: 1024, parts: 8, range: 150 }

/** First line of every shader that draws into the map: it writes what grows there as well. */
export const herbOut = 'layout(location = 1) out highp vec4 herb;\n'

/** The grass may ask a map for ground this far from the lens. */
export const reachOf = ({ across, parts }: PlanSize) => across / 2 - across / parts / 2

/** Whether the graphics in force have standing grass, and the driver can draw the map it grows from. */
export const standingGrass = () => {
  const { model, shader } = activeGraphics()
  return model === 'high' && shader === 'high' && halves
}
