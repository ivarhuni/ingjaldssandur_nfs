import type { FieldContext } from './field'
import { GlassStrip, GoKey } from './glass'
import type { RoamDrive } from './roam-drive'
import { atlasPicture, stripName } from './story-atlas'
import type { ValleyRoute } from './valley-sites'

// The valley drive's glass: the picture and the name of the visit, and the one
// key that makes the car go for as long as the driver needs to see it.
export function valleyPanel(ctx:FieldContext,route:ValleyRoute) {
  const root=document.createElement('div')
  root.className='valley-drive'
  new GlassStrip(root,{picture:atlasPicture(route.target),title:stripName(route.target)})
  const go=new GoKey(root,ctx)
  ctx.hud.appendChild(root)
  return {
    /** hand: somebody touches a key himself. The car goes by itself when nobody does. */
    update(dt:number,run:Pick<RoamDrive,'speed'>,hand=false) {go.frame(dt,route.nearby!==route.goal,hand,Math.abs(run.speed)>1)},
    dispose(){root.remove()},
  }
}
