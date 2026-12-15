import type { FieldContext } from './field'
import { tr } from './i18n'
import { tracks } from './tracks'
import { road624 } from './road-624'
import type { RoamDrive } from './roam-drive'
import type { RoamRides } from './roam-rides'
import { roamFindName, type RoamDiscoveries, type RoamFind } from './roam-discoveries'
import { roamCollection } from './roam-collection'
import './roam.css'

const places=tracks.map(t=>({
  name:t.name, x:(t.lon-road624.lon)*45400, z:(road624.lat-t.lat)*111500,
}))

function location(x:number,z:number) {
  let label=z>3000 ? 'Sandsheiði' : 'Ingjaldssandur'
  let nearest=290**2
  for(const place of places) {
    const d=(place.x-x)**2+(place.z-z)**2
    if(d<nearest) {nearest=d;label=place.name}
  }
  return label
}

const art=(inside:string)=>`<svg viewBox="0 0 80 68" aria-hidden="true">${inside}</svg>`
const farm=art(`<path fill="#accfdf" d="M1 43 19 16l10 11L45 4l30 39Z"/>
  <path fill="#fff" d="M34 20 45 4l12 16-9-4-6 5-4-4Z"/>
  <path fill="#96c84b" d="M2 58Q8 37 76 34L63 59Z"/>
  <path fill="white" d="M21 35h43v23H21Z"/><path fill="#40c982" stroke="#17394c" stroke-width="3" d="M14 36 30 23h25l15 13Z"/>
  <path fill="#17394c" d="M26 40h7v7h-7ZM50 40h8v7h-8ZM38 42h8v16h-8Z"/>`)
function bike(six:boolean) {
  const wheels=six?[13,39,65]:[17,63]
  return art(`<path d="M6 39v-12h30l9 6 9-9h12l9 13-20 10H25Z" fill="${six?'#ffc532':'#32ddfb'}" stroke="#ecffff" stroke-width="3"/>
    <path d="M34 26h12M60 24l-5-10h-9" stroke="#eaffff" stroke-width="5" fill="none"/>
    <path d="M66 28h7l3 6h-7Z" fill="#fff8a5"/>
    ${wheels.map(x=>`<circle cx="${x}" cy="47" r="11" fill="#152034" stroke="#e5f4ff" stroke-width="3"/>
      <circle cx="${x}" cy="47" r="4.5" fill="#b7cedb"/>`).join('')}`)
}
const icons:Record<RoamFind['kind'],string>={
  quad:bike(false),six:bike(true),
  treasure:art(`<rect x="10" y="13" width="60" height="46" rx="7" fill="#ef4a26" stroke="#ffe282" stroke-width="4"/>
    <path fill="#058ca8" d="M12 34V18q0-4 6-4h44q6 0 6 4v16Z"/>
    <path stroke="#ffc120" d="M21 14v44M59 14v44M9 34h62" stroke-width="6"/>
    <path fill="#fff585" stroke="#422b37" stroke-width="3" d="M40 22 54 36 40 50 26 36Z"/>
    <path stroke="#3b2036" stroke-width="5" d="M40 32v9"/>`),
  star:art(`<path stroke-linejoin="round" fill="#ffc020" stroke="#fff8bb" stroke-width="4" d="m40 4 10 19 23 3-17 15 4 22-20-11-20 11 4-22L7 26l23-3Z"/>
    <path fill="#fff28c" d="M40 5v31L10 26l20-2ZM40 36l15 5 4 20Z"/><path fill="#f98d14" d="M40 36v16L21 60Z"/>`),
  nitro:art(`<path fill="#ffbf21" d="M31 2h18v9H31Z"/>
    <path fill="#0978d6" stroke="#82faff" stroke-width="5" d="M30 13h20l9 10v33l-6 7H27l-6-7V23Z"/>
    <path fill="white" d="M39 19h12L39 34h13L30 58l6-17H25Z"/>`),
}
const back=art(`<path fill="#6edffd" d="M4 26 27 4v15h17c36 0 36 41 0 41H27V47h18c17 0 17-15 0-15H27v15Z"/>`)

export function roamPanel(ctx:FieldContext,rides:RoamRides,discoveries:RoamDiscoveries) {
  const hud=document.createElement('div')
  hud.className='roam-hud'
  hud.innerHTML=`
    <section class="roam-north">
      <div class="roam-place">${farm}<div><small>${tr('Free Roam','Frjáls akstur')}</small><b data-place></b></div></div>
      <div class="roam-prize" role="status" hidden><i></i><div><small></small><b></b></div></div>
    </section>
    <section class="roam-south">
      <div class="roam-ride" role="status" hidden><i></i><div><b></b><span><kbd></kbd> <strong></strong></span></div></div>
      <div class="roam-controls" data-recover>${back}<kbd></kbd> ${tr('Return to road','Aftur á veg')}</div>
    </section>
    <div class="roam-gauge"><span data-rig></span>
      <div><span data-reverse hidden>R</span> <b data-speed></b> KM/H</div>
      <div class="roam-boost"><span>${tr('Boost','Nitró')}</span><i><em></em></i></div>
    </div>`
  const motion=ctx.motion!==false
  const collection=roamCollection(hud,discoveries,motion)
  ctx.hud.appendChild(hud)
  const el=(s:string)=>hud.querySelector<HTMLElement>(s)!
  const place=el('[data-place]'),speed=el('[data-speed]'),reverse=el('[data-reverse]')
  const rig=el('[data-rig]'),recover=el('[data-recover] kbd'),boost=el('.roam-boost em')
  const ride=el('.roam-ride'),picture=el('.roam-ride i'),name=el('.roam-ride b')
  const key=el('.roam-ride kbd'),action=el('.roam-ride strong')
  const prize=el('.roam-prize'),icon=el('.roam-prize i'),title=el('.roam-prize b'),label=el('.roam-prize small')
  const names={car:ctx.car.model,quad:tr('Quad bike','Fjórhjól'),six:tr('Six-wheeler','Sexhjól')}
  let remaining=0,charge=-1,lastX=Infinity,lastZ=Infinity,kmh=-1
  let current='',shown='',instruction='',button='',reset='',award=''
  return {
    update(dt:number,run:RoamDrive,find?:RoamFind) {
      if(Math.abs(run.x-lastX)+Math.abs(run.z-lastZ)>12) {
        lastX=run.x
        lastZ=run.z
        const here=location(run.x,run.z)
        if(place.textContent!==here)place.textContent=here
      }
      const pace=Math.round(Math.abs(run.speed)*3.6)
      if(kmh!==pace){kmh=pace;speed.textContent=String(pace)}
      const forward=run.speed>=-.05
      if(reverse.hidden!==forward)reverse.hidden=forward
      const level=Math.round(run.nitro*100)
      if(charge!==level) {
        charge=level
        boost.style.transform='scaleX('+level/100+')'
      }
      const binding=ctx.hint?.('reset')??'R'
      if(reset!==binding)recover.textContent=reset=binding

      // A loan can always be returned once stationary, even far from a stop.
      const vehicle=rides.ride, nearby=rides.nearby, offer=rides.offer
      if(current!==vehicle){current=vehicle;rig.textContent=names[vehicle]}
      const target=vehicle==='car'?nearby?.id:(nearby||offer?vehicle:undefined)
      if(!target){
        if(!ride.hidden)ride.hidden=true
      }else{
        if(ride.hidden)ride.hidden=false
        if(shown!==target){
          shown=target
          picture.innerHTML=icons[target]
          name.textContent=names[target]
        }
        const hint=offer?(ctx.hint?.('item')??'V'):(ctx.hint?.('brake')??'S')
        if(button!==hint)key.textContent=button=hint
        const prompt=offer==='car'?tr('Return','Skila'):offer?tr('Borrow','Fá að láni'):tr('Slow down','Hægðu á þér')
        if(instruction!==prompt)action.textContent=instruction=prompt
      }

      if(find){
        const kind=find.kind
        if(kind==='treasure')collection()
        remaining=kind==='treasure'?3.3:kind==='star'?1.65:2.1
        if(award!==kind){award=kind;icon.innerHTML=icons[kind]}
        const caption=roamFindName(find)
        if(title.textContent!==caption)title.textContent=caption
        label.textContent=kind==='star'?tr('Streak','Í röð')+' ×'+discoveries.streak:
          kind==='treasure'?tr('Treasure','Fjársjóður')+' '+discoveries.count+' / '+discoveries.total:
          kind==='nitro'?tr('Ready!','Tilbúið!'):tr('New ride!','Nýtt farartæki!')
        prize.hidden=false
        if(motion)prize.animate([{opacity:0,transform:'translateX(-4%)'},{opacity:1,transform:'none'}],
          {duration:220,easing:'ease-out'})
      }else if(remaining>0 && (remaining-=dt)<=0)prize.hidden=true
    },
    dispose(){hud.remove()},
  }
}
