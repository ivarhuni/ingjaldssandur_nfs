import { tr } from './i18n'
import { pocketFrame, prizeCard, prizeReel, revealStrip, showReel, stampRays } from './hud-item-art'
import { revealTime } from './item-reveal'
import type { Pocket } from './item-rack'
import { itemName, legacyTier, type ItemEvent, type RaceItems } from './race-items'

// The two pockets behind the front window: half its size, in a row under it.
// Pictures only. A reel for one of them pops out to full size beside the
// front window, which keeps its own prize and its key all the while.
type Rack = Pick<RaceItems,'pockets'|'player'|'events'|'playerIndex'|'availableKinds'|'legacyDeck'>

// The stamp holds the popped window this long before it shrinks back.
export const stampHold=.32
const turn=.18, advance=.15

export const laneOfPocket=(pocket:Pick<Pocket,'lane'>)=>
  pocket.lane<0 ? 'support' : pocket.lane>0 ? 'attack' : 'mixed'

// The pickup one pocket's reel belongs to, even after a switch on the host.
export function pickupOf(items:Pick<RaceItems,'events'|'playerIndex'>, pocket:Pick<Pocket,'event'>|undefined) {
  const id=pocket?.event ?? -1
  for(let i=items.events.length-1;i>=0;i--) {
    const event=items.events[i]
    if(event.kind==='pickup' && event.racer===items.playerIndex && (id<0 || event.id===id))return event
  }
}

// The newest event of one kind for this seat after the given id.
export function heardSince(items:Pick<RaceItems,'events'|'playerIndex'>, kind:ItemEvent['kind'], id:number) {
  for(let i=items.events.length-1;i>=0 && items.events[i].id>id;i--) {
    const event=items.events[i]
    if(event.kind===kind && event.racer===items.playerIndex)return event
  }
}

// Where each pocket of the rack stood on the last frame: -1 for a new one.
export const cameFrom=(now:readonly Pocket[], before:readonly Pocket[])=>now.map(pocket=>before.indexOf(pocket))

interface Cell {
  node:HTMLElement
  prize:HTMLElement
  pips:HTMLElement
  pocket?:Pocket
  mode:'empty'|'rolling'|'held'
  face:string
  shots:number
  reel?:HTMLElement|null
  stampAt:number
  popped:boolean
}

export class PocketRow {
  readonly root=document.createElement('div')
  private readonly cells:Cell[]
  private readonly key=document.createElement('kbd')
  private before:Pocket[]=[]
  private full=-1
  private last=-1
  private label=''
  private popX=0

  constructor(private readonly motion:boolean, private readonly setKey:(el:HTMLElement,value:string)=>void) {
    this.root.className='hud-pockets'
    this.root.classList.toggle('with-motion',motion)
    this.root.hidden=true
    this.root.setAttribute('role','group')
    this.cells=[1,2].map(()=>{
      const node=document.createElement('span'), prize=document.createElement('span'), pips=document.createElement('span')
      node.className='hud-pocket'
      node.dataset.empty=''
      node.innerHTML=pocketFrame
      prize.className='hud-prize'
      pips.className='hud-pocket-pips'
      node.append(prize,pips)
      this.root.append(node)
      return {node,prize,pips,mode:'empty',face:'',shots:0,stampAt:-Infinity,popped:false}
    })
    this.key.className='hud-switch-key'
    this.key.hidden=true
    this.root.append(this.key)
  }

  // front is the big window's prize, shake the whole rack. reach() gives the
  // pixels from the rack's edge to the end of the front window's keys.
  update(items:Rack, time:number, shown:boolean, key:string, front:HTMLElement|null, shake:HTMLElement, reach:()=>number) {
    const {rack}=items.player
    const visible=shown && items.pockets>1
    if(this.root.hidden===visible)this.root.hidden=!visible
    // A retry restarts the race clock and the event ids.
    if(time<this.last-.25)this.full=-1
    this.last=time
    const full=heardSince(items,'full',this.full)
    if(full) {
      this.full=full.id
      if(visible && this.motion)shake.animate?.([0,-6,6,-6,6,0].map(x=>({transform:'translateX('+x+'px)'})),{duration:200})
    }
    if(!visible) {
      this.before=rack.slice()
      for(const cell of this.cells)if(cell.mode!=='empty')this.clear(cell)
      if(!this.key.hidden)this.setKey(this.key,'')
      return
    }
    const from=cameFrom(rack,this.before), shrunk=rack.length<this.before.length
    for(let k=1;k<3;k++)this.draw(items,this.cells[k-1],rack[k],time,reach)
    if(this.motion)from.forEach((at,k)=>{
      if(at>=0 && at!==k)this.slide(k,at,front,shrunk ? advance : turn)
    })
    if(this.before.length!==rack.length || from.some((at,k)=>at!==k))this.before=rack.slice()
    const ready=rack.filter(pocket=>!pocket.rolling)
    const button=ready.length>1 ? key : ''
    if((this.key.dataset.binding ?? '')!==button)this.setKey(this.key,button)
    const label=ready.length>1 ? tr('Also held: ','Líka með: ')+rack.slice(1).filter(p=>!p.rolling)
      .map(p=>itemName(p.kind,items.legacyDeck)).join(', ') : ''
    if(label!==this.label)this.root.setAttribute('aria-label',this.label=label)
  }

  private clear(cell:Cell) {
    cell.mode='empty'
    cell.pocket=undefined
    cell.face=''
    cell.prize.innerHTML=''
    cell.node.dataset.empty=''
    delete cell.node.dataset.lane
    delete cell.node.dataset.hot
    delete cell.node.dataset.level
    delete cell.node.dataset.stamp
    this.shots(cell,0)
    this.pop(cell,false)
  }

  // Shots left, as dots: a child counts them, nobody reads a number.
  private shots(cell:Cell,count:number) {
    if(count===cell.shots)return
    cell.shots=count
    cell.pips.innerHTML='<i></i>'.repeat(count)
  }

  private pop(cell:Cell,on:boolean,reach?:()=>number) {
    if(on===cell.popped)return
    const other=this.cells.find(c=>c!==cell)!
    cell.popped=on
    cell.node.classList.toggle('is-drawing',on)
    if(!on)return
    // Two at once stand side by side, in the order they arrived.
    cell.node.style.setProperty('--nth',other.popped && other.node.style.getPropertyValue?.('--nth')!=='1' ? '1' : '0')
    const x=reach ? Math.round(reach()) : 0
    if(x && x!==this.popX)this.root.style.setProperty('--pop-x',(this.popX=x)+'px')
  }

  private draw(items:Rack, cell:Cell, pocket:Pocket|undefined, time:number, reach:()=>number) {
    if(!pocket) {
      if(cell.mode!=='empty')this.clear(cell)
      return
    }
    const {node}=cell, legacy=items.legacyDeck
    const mode=pocket.rolling>0 ? 'rolling' : 'held'
    const face=mode==='rolling' ? 'reel '+pocket.event : pocket.kind+' '+pocket.level
    const fresh=pocket!==cell.pocket
    const stamped=!fresh && mode==='held' && (cell.mode==='rolling' || face!==cell.face && pocket.level>1)
    if(fresh) {
      cell.pocket=pocket
      node.dataset.lane=laneOfPocket(pocket)
      cell.stampAt=-Infinity
      delete node.dataset.stamp
    }
    if(fresh || mode!==cell.mode || face!==cell.face) {
      delete node.dataset.empty
      cell.mode=mode
      cell.face=face
      node.dataset.level=String(pocket.level)
      if(pocket.hot)node.dataset.hot=''
      else delete node.dataset.hot
      if(mode==='rolling') {
        const strip=revealStrip(pickupOf(items,pocket),items.availableKinds,pocket.kind)
        cell.prize.innerHTML=prizeReel(strip,legacy)
        cell.reel=cell.prize.querySelector<HTMLElement>('.hud-reel')
      } else {
        cell.reel=undefined
        cell.prize.innerHTML=(stamped ? stampRays : '')+prizeCard(pocket.kind,pocket.level,legacy)
      }
      if(stamped) {
        cell.stampAt=time
        node.dataset.stamp=pocket.level===3?'jackpot':pocket.level===2?'rare':legacyTier(pocket.kind)
      }
    }
    // The second draw of a twin starts a moment after the first.
    if(mode==='rolling')showReel(cell.reel,Math.max(0,revealTime-pocket.rolling),this.motion)
    this.shots(cell,mode==='held' && pocket.charges>1 ? pocket.charges : 0)
    const holding=time>=cell.stampAt && time-cell.stampAt<stampHold
    if(!holding && node.dataset.stamp!==undefined)delete node.dataset.stamp
    this.pop(cell,mode==='rolling' || holding,reach)
  }

  // The carousel: each prize travels from the place it held a frame ago.
  // Places in half windows: the front window stands above the first pocket.
  private slide(k:number, from:number, front:HTMLElement|null, seconds:number) {
    const el=k ? this.cells[k-1].node : front
    if(!el?.animate)return
    const half='var(--window)*.5 + var(--pocket-gap)', whole='var(--window) + var(--pocket-gap)'
    // Offsets are in the moving element's own box, its top left corner fixed.
    const at=(place:number)=>place===0 ? ['0px','-1*('+whole+')',2] as const : [place===2 ? half : '0px','0px',1] as const
    const [x0,y0,s0]=at(from), [x1,y1,s1]=at(k)
    const scale=s0/s1
    el.animate([
      {transformOrigin:'0 0',transform:`translate(calc((${x0}) - (${x1})),calc((${y0}) - (${y1}))) scale(${scale})`},
      {transformOrigin:'0 0',transform:'translate(0px,0px) scale(1)'},
    ],{duration:seconds*1000,easing:'cubic-bezier(.2,.8,.2,1)'})
  }
}

// The same two pockets in a split panel: small, still and in the seat's own
// corner. A reel runs in place.
export function splitPockets(nodes:readonly HTMLElement[], motion:boolean) {
  const shown=nodes.map(()=>({face:'',reel:null as HTMLElement|null}))
  return (items:Rack)=>{
    nodes.forEach((node,n)=>{
      const pocket=items.player.rack[n+1], seen=shown[n]
      const rolling=!!pocket && pocket.rolling>0
      const face=!pocket ? '' : rolling ? 'reel '+pocket.event : pocket.kind+' '+pocket.level
      if(face!==seen.face) {
        seen.face=face
        node.innerHTML=!pocket ? '' : rolling ?
          prizeReel(revealStrip(pickupOf(items,pocket),items.availableKinds,pocket.kind),items.legacyDeck) :
          prizeCard(pocket.kind,pocket.level,items.legacyDeck)
        seen.reel=rolling ? node.querySelector<HTMLElement>('.hud-reel') : null
        if(pocket) {
          node.dataset.lane=laneOfPocket(pocket)
          node.dataset.level=String(pocket.level)
          if(pocket.hot)node.dataset.hot=''
          else delete node.dataset.hot
        } else {
          delete node.dataset.lane
          delete node.dataset.hot
          delete node.dataset.level
        }
        if(rolling)node.dataset.rolling=''
        else delete node.dataset.rolling
      }
      if(rolling)showReel(seen.reel,Math.max(0,revealTime-pocket.rolling),motion)
    })
  }
}
