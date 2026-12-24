import type { ItemKind, RaceItems } from './race-items'

// What an item leaves on this driver's own glass: muck, a fried egg, whipped
// cream. It hits with a smack, hangs on a moment and slides down. Always round
// the edges, so that the road stays free.

const outline='M58 8C70 1 86 9 88 24 104 19 120 33 113 50 124 63 115 82 99 82 97 92 99 104 98 118 97 128 85 128 84 118 84 106 84 98 82 90 78 93 75 92 72 92 70 106 72 122 70 137 69 147 55 147 54 137 54 120 54 106 52 94 46 96 41 95 37 91 34 96 36 102 35 109 34 116 24 116 24 109 24 98 25 90 23 83 6 82 -1 64 11 52 0 37 12 20 29 27 32 12 45 3 58 8Z'
const drops='M108 96C112 100 111 107 106 107 101 107 100 101 103 98ZM7 92C10 95 10 101 5 101 1 101 1 96 3 94ZM100 8C104 7 107 11 104 14 100 16 97 11 100 8ZM10 14C14 12 17 17 14 20 10 22 6 17 10 14Z'
// Thick at the rim and thin in the middle, as wet things hang on glass.
const blob=(name:string, fill:string, rim:string, light:string, middle='')=>'<svg viewBox="-4 -4 130 156" aria-hidden="true"><defs><radialGradient id="splat-'+name+'" cx=".42" cy=".34" r=".62"><stop offset="0" stop-color="'+light+'"/><stop offset=".34" stop-color="'+fill+'"/><stop offset=".80" stop-color="'+fill+'"/><stop offset="1" stop-color="'+rim+'"/></radialGradient></defs>'
  +'<path d="'+outline+drops+'" fill="url(#splat-'+name+')" stroke="'+rim+'" stroke-opacity=".55" stroke-width="2.500"/>'
  +'<path d="M106 58C104 70 96 76 86 77 78 86 64 88 54 84 44 90 30 86 27 76 42 82 62 82 76 74 90 74 100 68 106 58ZM93 112C95 118 94 123 91 124 88 123 89 116 93 112ZM65 130C67 137 66 142 62 143 59 142 60 135 65 130Z" fill="'+rim+'" opacity=".6"/>'
  +middle+'<path d="M28 41C33 25 45 16 57 17 45 22 36 31 33 43 32 46 27 45 28 41ZM93 30C99 30 103 34 104 39 100 36 96 35 92 35Z" fill="#fff" opacity=".62"/><circle cx="30" cy="54" r="3" fill="#fff" opacity=".55"/></svg>'
const straw='<path d="M40 60 58 52M66 36 83 45M50 72 47 84M88 60 97 66M70 66 84 62" stroke="#b9934a" stroke-width="2.200" stroke-linecap="round" opacity=".85"/><path d="M58 58C62 62 70 60 72 54" stroke="#2f1d0b" stroke-width="3" fill="none" opacity=".5"/>'
const yolk='<ellipse cx="61" cy="54" rx="26" ry="23" fill="#d9d2ba" opacity=".7"/><circle cx="60" cy="50" r="23" fill="#ffb21a"/><path d="M81 58A23 23 0 0 1 40 62 28 28 0 0 0 81 58Z" fill="#e97f06"/><path d="M45 45C46 36 54 31 62 32 54 35 50 40 49 46 48 49 45 48 45 45Z" fill="#fffbe6"/>'
const cherry='<circle cx="60" cy="47" r="15" fill="#d81534"/><path d="M73 53A15 15 0 0 1 47 55 20 20 0 0 0 73 53Z" fill="#8d0a22"/><path d="M50 44C51 38 56 35 61 36 56 38 54 41 53 45 52 47 50 46 50 44Z" fill="#fff"/><path d="M62 33C64 25 70 20 78 19" stroke="#5e7f2c" stroke-width="3" fill="none" stroke-linecap="round"/>'
export const splats:Readonly<Partial<Record<ItemKind,string>>>={
  slurry:blob('muck','#54361a','#2c1a0a','#7d5a30',straw), egg:blob('egg','#fbf8ea','#cfc8b0','#ffffff',yolk), waffle:blob('cream','#fff6e6','#dcc9a6','#ffffff',cherry),
}
// Where, how large (in the smaller side of the view) and how much it leans.
const spots=[[.13,.24,.42,-14],[.86,.17,.50,17],[.93,.62,.34,8],[.06,.68,.32,-9],[.60,.05,.26,4],[.33,.02,.22,-6]] as const

export class SplatHud {
  readonly node=document.createElement('div')
  private last?:RaceItems
  private serial=0

  constructor(parent:HTMLElement) {
    this.node.className='hud-splat'
    this.node.setAttribute('aria-hidden','true')
    this.node.hidden=true
    // First of all, so that every figure stands in front of it.
    if(parent.prepend)parent.prepend(this.node)
    else parent.append(this.node)
  }

  update(items:RaceItems, active:boolean) {
    if(this.last!==items){this.last=items;this.serial=0;this.clear()}
    for(const e of items.events){
      if(e.id<=this.serial)continue
      this.serial=e.id
      const art=e.kind==='hit' && e.racer===items.playerIndex && e.item ? splats[e.item] : undefined
      if(active && art)this.throw(art,e.id)
    }
    if(!active && !this.node.hidden)this.clear()
  }

  private clear() {this.node.hidden=true;this.node.replaceChildren?.()}

  private throw(art:string, seed:number) {
    if(typeof this.node.animate!=='function')return
    this.clear()
    this.node.hidden=false
    spots.forEach(([x,y,size,lean],i)=>{
      const it=document.createElement('i'), flip=(seed+i)%2 ? -1 : 1, wait=i*38, slide=26+13*((seed*7+i*5)%4)
      it.style.cssText=`left:${100*x}%;top:${100*y}%;--size:${size}`
      it.innerHTML=art
      this.node.append(it)
      const still=`translate(-50%,-50%) scaleX(${flip}) rotate(${lean}deg)`
      const run=it.animate([
        {transform:still+' scale(.1)',opacity:0,offset:0},
        {transform:still+' scale(1.16)',opacity:1,offset:.05,easing:'ease-out'},
        {transform:still+' scale(1)',opacity:1,offset:.11},
        {transform:still+' scale(1,1.03)',opacity:1,offset:.42,easing:'cubic-bezier(.5,0,.9,.6)'},
        {transform:`translate(-50%,calc(-50% + ${slide}vmin)) scaleX(${flip}) rotate(${lean}deg) scale(.86,1.42)`,opacity:0,offset:1},
      ],{duration:1900+90*i,delay:wait,fill:'both'})
      if(i===spots.length-1)run.onfinish=()=>{if(it.parentNode)this.clear()}
    })
  }
}
