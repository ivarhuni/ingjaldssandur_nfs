import type { FieldContext } from './field'
import { GoSign, KeySign } from './key-sign'
import type { RoamDrive } from './roam-drive'
import { atlasPicture, atlasPlace } from './story-atlas'
import type { ValleyRoute } from './valley-sites'

// The valley drive's HUD: the picture and the name of the visit, and the one
// key that makes the car go for as long as the driver needs to see it.
export function valleyPanel(ctx:FieldContext,route:ValleyRoute) {
  const root=document.createElement('div')
  root.className='valley-drive'
  root.innerHTML=`<div class="valley-target" role="status"><span>${atlasPicture(route.target)}</span><b></b></div>`
  root.querySelector<HTMLElement>('b')!.textContent=atlasPlace(route.target).title
  ctx.hud.appendChild(root)
  const sign=new KeySign(ctx),go=new GoSign()
  return {
    update(dt:number,run:Pick<RoamDrive,'speed'>) {
      sign.update(dt,go.update(dt,run.speed,route.nearby===route.goal)?ctx.hint?.('throttle')??'W':undefined)
    },
    dispose(){sign.dispose();root.remove()},
  }
}
