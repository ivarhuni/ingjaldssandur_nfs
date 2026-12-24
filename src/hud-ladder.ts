import { driverPortrait } from './driver-art'
import { drawnMachine, machineShots } from './machine-shots'
import { enamel } from './plate-art'
import { plateStyle } from './plates'
import type { Race } from './race'
import { callOf, markOf } from './race-cast'

// Three rungs of the running order: the machine in front, your own and the
// one behind, as photographs of this very grid. When a place changes hands
// the two rungs slide past each other, so a child sees who went by whom.

type Racer=Race['racers'][number]

// Until the photographs are ready: the drawn machine on its side, nose to the
// right as in the picture that takes its place.
function lying(car:Racer['car']) {
  const canvas=document.createElement('canvas')
  canvas.width=208
  canvas.height=130
  const c=canvas.getContext?.('2d')
  if(c) {
    c.translate(112,65)
    c.rotate(Math.PI/2)
    c.drawImage(drawnMachine(car,130),-65,-65)
  }
  return canvas
}

/** Racers from first to last, by the rule of Race.position. The list comes in grid order. */
export function runningOrder(racers:readonly Pick<Racer,'finished'|'distance'>[], out:number[]=[]) {
  out.length=racers.length
  for(let i=0;i<racers.length;i++)out[i]=i
  return out.sort((a,b)=>{
    const p=racers[a], q=racers[b]
    if(p.finished!==null || q.finished!==null)return (p.finished ?? Infinity)-(q.finished ?? Infinity) || a-b
    return q.distance-p.distance || a-b
  })
}

/** The first place shown: three rungs, your own in the middle unless you lead or trail. */
export const ladderFrom=(own:number,count:number,rungs=3)=>Math.max(0,Math.min(count-rungs,own-1))

export class Ladder {
  readonly root=document.createElement('div')
  private readonly rows:{node:HTMLElement,place:HTMLElement,slot:number,rank:number}[]
  private readonly order:number[]=[]
  private next=-1
  private gone=false

  constructor(race:Race, driver:{name:string,id:string}|undefined, private readonly alone:boolean) {
    this.root.className='hud-ladder'
    if(alone)this.root.dataset.alone=''
    const racers=alone ? race.racers.slice(0,1) : race.racers
    this.rows=racers.map(({car},i)=>{
      const node=document.createElement('div'), place=document.createElement('b')
      node.className=i ? 'hud-rung' : 'hud-rung is-me'
      node.setAttribute('aria-hidden','true')
      node.append(place,lying(car))
      if(!i && driver)node.append(this.badge(driver,car.id))
      // Everybody else: his name on the white of his plate, his second colour along the edge.
      else if(i) {
        const name=document.createElement('em')
        name.textContent='storyPlate' in car ? String(car.storyPlate) : race.crew[i] ? callOf(race.crew[i]) : ''
        node.style.setProperty('--mark',markOf(car).second)
        if(name.textContent)node.append(name)
      }
      this.root.append(node)
      return {node,place,slot:NaN,rank:-1}
    })
    this.rows[0].node.removeAttribute('aria-hidden')
    void machineShots(race.racers.map(({car})=>car)).then(shots=>{
      if(shots && !this.gone)this.rows.forEach(({node},i)=>node.querySelector('canvas')?.replaceWith(shots.side[i]))
    })
  }

  private badge(driver:{name:string,id:string}, car:Racer['car']['id']) {
    const portrait=document.createElement('div')
    portrait.className='hud-driver'
    portrait.innerHTML=driverPortrait(driver.id)+'<span></span>'
    const style=plateStyle(car)
    portrait.dataset.design=style
    const name=portrait.querySelector('span')!
    name.textContent=driver.name
    if(style!=='classic') {
      const {top,bottom,ink,rim}=enamel[style]
      name.style.background='linear-gradient('+top+','+bottom+')'
      name.style.color=ink
      name.style.borderColor=rim
    }
    return portrait
  }

  update({racers,time}:Race) {
    if(this.alone || time<this.next && time>=this.next-.1)return
    this.next=time+.1
    const order=runningOrder(racers,this.order), from=ladderFrom(order.indexOf(0),order.length)
    for(let rank=0;rank<order.length;rank++) {
      const row=this.rows[order[rank]], slot=Math.max(-1,Math.min(3,rank-from))
      if(rank!==row.rank)row.place.textContent=String((row.rank=rank)+1)
      if(slot===row.slot)continue
      row.slot=slot
      row.node.style.transform='translateY('+slot*100+'%)'
      row.node.classList.toggle('is-out',slot<0 || slot>2)
    }
  }

  dispose() {this.gone=true}
}
