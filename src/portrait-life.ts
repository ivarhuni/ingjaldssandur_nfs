import type { DriverId } from './drivers'
import type { Part } from './driver-ink'
import { EASE_OUT, POP } from './flow'

// The drawn faces in the menus are alive. They blink, their eyes follow the
// tile or the pointer the player is on, and the one who is chosen does the
// thing he is known for: Aron hops with laughter, Gummi's glasses slide off,
// Kristján G. opens his visor. Every move is a Web Animation on a part that
// src/driver-ink.ts named, so a face without a player looking at it (the HUD,
// a results row) is the same still drawing as before.

// One move: the part, its transforms from start to end, how long, and when.
export type Move={part:Part, to:readonly string[], ms:number, at?:number, which?:number, ease?:string, stops?:readonly number[], hide?:true, show?:true}
const hold=[0,.18,.8,1]
// Eyes that close with laughter: the open one goes, the arc comes.
const shut=(ms:number,at=0,which?:number):Move[]=>[
  {part:'eye',to:[],ms,at,which,hide:true},{part:'joy',to:[],ms,at,which,show:true}]
const smile=(ms:number,at=0,k=1.12):Move=>({part:'mouth',to:['none','scale('+k+','+(k+.08)+')','scale('+k+','+(k+.03)+')','none'],ms,at,stops:hold})
const lift=(ms:number,at=0,y=-4,which?:number):Move=>({part:'brow',to:['none','translateY('+y+'px)','translateY('+y+'px)','none'],ms,at,which,stops:hold})

export const acts:Record<DriverId,readonly Move[]>={
  // Down on his knees, up in the air, and once more because it was fun.
  aron:[{part:'head',to:['none','translateY(7px) scale(1.05,.92)','translateY(-24px) scale(.96,1.06)','translateY(5px) scale(1.05,.94)','translateY(-13px) rotate(4deg)','translateY(2px) scale(1.02,.98)','none'],ms:1250,stops:[0,.12,.34,.52,.72,.9,1]},
    ...shut(1050,140),smile(1250,60,1.15),lift(1200,60,-6)],
  // A slow wink that only the driver beside him is meant to see.
  joi:[{part:'head',to:['none','rotate(4deg) translateY(2px)','rotate(4deg) translateY(2px)','none'],ms:1300,stops:hold},...shut(720,260,1),lift(1200,80,-5,0),smile(1300,120,1.1)],
  logi:[{part:'head',to:['none','rotate(-6deg) translateY(-6px)','rotate(-6deg) translateY(-6px)','none'],ms:1000,stops:hold},lift(1000,60,-4),...shut(420,340,1),smile(900,80,1.12)],
  // The pony tail swings after the head.
  eyrun:[{part:'head',to:['none','rotate(5deg)','rotate(-4deg)','rotate(2deg)','none'],ms:1200},{part:'tail',to:['none','rotate(-11deg)','rotate(9deg)','rotate(-5deg)','none'],ms:1500,at:80},...shut(620,300),smile(1100,120,1.1)],
  // Work goggles down, a look round, and up again.
  brodir:[{part:'specs',to:['none','translate(-3px,58px) rotate(9deg)','translate(-3px,53px) rotate(9deg)','translate(-3px,53px) rotate(9deg)','translateY(-7px)','none'],ms:1700,stops:[0,.13,.18,.7,.88,1]},
    {part:'head',to:['none','translateY(4px)','rotate(-4deg)','rotate(4deg)','none'],ms:1700,stops:[0,.16,.36,.6,1]},smile(1400,260,1.16)],
  oskar:[{part:'brow',to:['none','translateY(-6px)','translateY(1px)','translateY(-6px)','translateY(1px)','none'],ms:1100},{part:'head',to:['none','rotate(-4deg)','rotate(-4deg)','none'],ms:1100,stops:hold},smile(1100,60,1.14)],
  // The visor goes up, two eyes look left and right, and it snaps shut.
  kristjan:[{part:'visor',to:['none','rotate(-52deg)','rotate(-47deg)','rotate(-47deg)','rotate(3deg)','none'],ms:2100,stops:[0,.13,.18,.84,.95,1],ease:'cubic-bezier(.4,0,.2,1)'},
    {part:'iris',to:['none','translateX(-4px)','translateX(-4px)','translateX(4px)','translateX(4px)','none'],ms:1500,at:280,stops:[0,.12,.42,.54,.86,1]},
    {part:'head',to:['none','translateY(-4px)','none','none','translateY(5px)','none'],ms:2100,stops:[0,.13,.2,.86,.95,1]}],
  // The thick pair slides off his nose. Without it he is two small dots that
  // see nothing. Then he tosses it back up and sees you again.
  gummi:[{part:'specs',to:['none','translateY(9px) rotate(-2deg)','translateY(31px) rotate(-7deg)','translateY(31px) rotate(-7deg)','translateY(-6px) rotate(2deg)','none'],ms:2400,stops:[0,.16,.4,.74,.86,1],ease:'ease-in-out'},
    {part:'eye',to:[],ms:1500,at:420,hide:true},{part:'lens',to:[],ms:1500,at:420,hide:true},
    {part:'head',to:['none','rotate(3deg)','rotate(-3deg)','rotate(3deg) translateY(4px)','rotate(-2deg) translateY(-9px)','none'],ms:2400,stops:[0,.44,.58,.74,.84,1]},
    {part:'brow',to:['none','translateY(-7px)','translateY(-7px)','none'],ms:2000,at:300,stops:hold}],
  // Halli laughs with all of himself.
  halli:[{part:'head',to:['none','translateY(-9px) rotate(-2deg)','translateY(2px)','translateY(-9px) rotate(2deg)','translateY(2px)','translateY(-7px)','translateY(1px)','none'],ms:1150},{part:'tash',to:['none','scaleY(1.05)','scaleY(.98)','scaleY(1.05)','scaleY(.98)','none'],ms:1150},smile(1150,0,1.14)],
  // Two eyes over the edge of the dark glasses.
  sigurvins:[{part:'specs',to:['none','translateY(17px) rotate(-3deg)','translateY(17px) rotate(-3deg)','none'],ms:1500,stops:hold},{part:'head',to:['none','translateY(5px) rotate(3deg)','translateY(5px) rotate(3deg)','none'],ms:1500,stops:hold},lift(1200,160,-5)],
  halla:[{part:'head',to:['none','rotate(-5deg)','rotate(4deg)','none'],ms:1100},{part:'ring',to:['none','rotate(22deg)','rotate(-18deg)','rotate(11deg)','rotate(-6deg)','none'],ms:1500,at:60},...shut(560,260),smile(1000,120,1.1)],
  gudni:[{part:'head',to:['none','translateY(8px) rotate(2deg)','translateY(-2px)','translateY(6px) rotate(2deg)','none'],ms:1150},{part:'tash',to:['none','scaleY(1.07)','scaleY(.97)','scaleY(1.05)','none'],ms:1150},lift(1100,80,-5)],
  // The moustache wags.
  siggi:[{part:'tash',to:['none','rotate(7deg)','rotate(-7deg)','rotate(7deg)','rotate(-7deg)','rotate(5deg)','none'],ms:1100},{part:'cap',to:['none','translateY(-9px)','none','translateY(-6px)','none'],ms:1100},...shut(620,300)],
  // She sees everything. One brow, and the bun nods in agreement.
  betty:[lift(1300,0,-7),{part:'bun',to:['none','scale(1.08,.9)','scale(.94,1.1) translateY(-3px)','none'],ms:700,at:200},{part:'ring',to:['none','rotate(16deg)','rotate(-12deg)','none'],ms:900,at:180},{part:'head',to:['none','rotate(-4deg)','rotate(-4deg)','none'],ms:1300,stops:hold}],
  // He lifts his cap, as one does.
  mundi:[{part:'cap',to:['none','translate(4px,-15px) rotate(8deg)','translate(4px,-15px) rotate(8deg)','translateY(3px)','none'],ms:1400,stops:[0,.2,.66,.9,1]},{part:'head',to:['none','translateY(6px) rotate(3deg)','translateY(6px) rotate(3deg)','none'],ms:1400,stops:hold},...shut(520,360),lift(1200,60,-4)],
}
export const actLength=(id:string)=>Math.max(0,...(acts[id as DriverId]??[]).map(m=>(m.at??0)+m.ms))

type Playable=Pick<Element,'querySelectorAll'>
const parts=(face:Playable,name:Part)=>[...face.querySelectorAll('.pf-'+name)] as SVGGElement[]
// A face that is in the middle of its act does not blink through it.
const busy=new WeakMap<Element,number>()

export function perform(face:Element,id:string) {
  const list=acts[id as DriverId]
  if(!list||typeof face.animate!=='function')return 0
  const length=actLength(id)
  busy.set(face,performance.now()+length)
  for(const {part,to,ms,at=0,which,ease,stops,hide,show} of list) {
    const frames:Keyframe[]=hide||show
      ?[{opacity:hide?1:0},{opacity:hide?0:1,offset:.001},{opacity:hide?0:1,offset:.999},{opacity:hide?1:0}]
      :to.map((transform,i)=>({transform,...stops?{offset:stops[i]}:{}}))
    parts(face,part).forEach((el,i)=>{
      if(which!==undefined&&i!==which)return
      el.animate(frames,{duration:ms,delay:at,easing:hide||show?'linear':ease??'ease-in-out'})
    })
  }
  return length
}

function blink(face:Element) {
  if((busy.get(face)??0)>performance.now())return
  const twice=Math.random()<.16
  for(const el of parts(face,'eye'))el.animate([{transform:'none'},{transform:'scaleY(.07)',offset:.42},{transform:'scaleY(.07)',offset:.55},{transform:'none'}],
    {duration:170,easing:'ease-in-out',iterations:twice?2:1})
}

// How far, in the drawing's own units, an eye turns: enough to read from the
// sofa, never so far that the white shows over the iris.
export const reach=2.7
// Turns a direction on the screen into the eye's own axes. Half the faces are
// drawn facing the other way, and every tile is skewed a little.
export function turnEye({a,b,c,d}:Pick<DOMMatrix,'a'|'b'|'c'|'d'>,dx:number,dy:number):[number,number] {
  const det=a*d-b*c
  if(!det)return [0,0]
  const x=(d*dx-c*dy)/det, y=(a*dy-b*dx)/det, long=Math.hypot(x,y)||1
  const pull=Math.min(1,Math.hypot(dx,dy))*reach
  return [x/long*pull,y/long*pull*.55]
}

export function gaze(face:Element,dx:number,dy:number) {
  for(const iris of parts(face,'iris')) {
    const socket=iris.closest('.pf-eye')?.parentElement as SVGGElement|null|undefined
    const m=socket?.getScreenCTM?.()
    if(!m)continue
    const [x,y]=turnEye(m,dx,dy)
    iris.style.transform='translate('+x.toFixed(2)+'px,'+y.toFixed(2)+'px)'
  }
}

// Everybody drawn on the screen looks at the point; whoever is standing under
// it looks straight out at the player.
function watch(root:ParentNode,x:number,y:number) {
  for(const face of living(root)) {
    const r=face.getBoundingClientRect()
    if(!r.width)continue
    const dx=x-(r.left+r.width/2), dy=y-(r.top+r.height*.45), far=Math.hypot(dx,dy)
    if(far<r.width*.42)gaze(face,0,0)
    else {
      const k=Math.min(1,.55+far/1100)
      gaze(face,dx/far*k,dy/far*k)
    }
  }
}
const living=(root:ParentNode)=>[...root.querySelectorAll<SVGSVGElement>('svg')].filter(svg=>svg.querySelector('.pf-iris,.pf-joy'))

// Everybody's eyes on a thing in the air.
export function follow(root:ParentNode,thing:Element,ms:number) {
  const end=performance.now()+ms
  const step=()=>{
    const r=thing.getBoundingClientRect()
    if(!r.width)return
    watch(root,r.left+r.width/2,r.top+r.height/2)
    if(performance.now()<end)requestAnimationFrame(step)
  }
  step()
}

// Jumps through the lineup from the driver who was picked, like a wave in the stands.
export function cheer(root:ParentNode,id:string) {
  const hero=root.querySelector('[data-star="'+id+'"] svg')
  if(hero){perform(hero,id);next.set(hero,performance.now()+actLength(id)+5200)}
  const from=root.querySelector('[data-portrait="'+id+'"]')?.getBoundingClientRect()
  if(!from)return
  for(const tile of root.querySelectorAll('[data-portrait]')) {
    const r=tile.getBoundingClientRect(), away=Math.hypot(r.left-from.left,r.top-from.top)/Math.max(1,r.width)
    for(const head of parts(tile,'head'))head.animate(
      [{transform:'none'},{transform:'translateY(6px) scale(1.04,.94)',offset:.2},{transform:'translateY(-22px) scale(.97,1.04)',offset:.55},{transform:'none'}],
      {duration:440,delay:90+away*75,easing:'ease-in-out'})
  }
}

// How the big portrait takes its place. Aron is too small for the counter:
// first there is hair behind it, then a pair of eyes, and then he is up.
export function takePlace(bust:Element,id:string) {
  const face=bust.querySelector('svg')
  if(!face||typeof face.animate!=='function')return
  if(id==='aron') {
    face.animate([{translate:'0 74%',easing:EASE_OUT},{translate:'0 57%',offset:.2},{translate:'0 57%',offset:.32,easing:EASE_OUT},{translate:'0 33%',offset:.5},{translate:'0 35%',offset:.62,easing:POP},{translate:'0 0'}],{duration:1150})
    bust.parentElement?.querySelector('.driver-hands')?.animate([{translate:'0 130%',easing:POP},{translate:'0 0',offset:.24},{translate:'0 0'}],{duration:900})
    next.set(face,performance.now()+1000)
    return
  }
  face.animate([{translate:'0 34%',scale:'.96 1.05',easing:EASE_OUT},{translate:'0 -2.5%',scale:'1.015 .985',offset:.6},{translate:'0 0',scale:'1 1'}],{duration:430})
  next.set(face,performance.now()+650)
}

// When each star of a screen plays again.
const next=new WeakMap<Element,number>()

// Bring the faces on this screen to life until the returned function is called.
export function livePortraits(root:HTMLElement) {
  if(!living(root).length)return ()=>{}
  let timer:ReturnType<typeof setTimeout>, frame=0, last=0
  const beat=()=>{
    const faces=document.hidden?[]:living(root), now=performance.now()
    if(faces.length&&now-last>2600/faces.length) {
      last=now
      blink(faces[Math.floor(Math.random()*faces.length)])
    }
    if(!document.hidden)for(const star of root.querySelectorAll<HTMLElement>('[data-star]')) {
      const face=star.querySelector('svg')
      if(!face)continue
      const due=next.get(face)
      if(due===undefined)next.set(face,now+700)
      else if(now>due)next.set(face,now+perform(face,star.dataset.star!)+5200+Math.random()*3000)
    }
    timer=setTimeout(beat,150+Math.random()*170)
  }
  const at=(target:EventTarget|null)=>{
    if(!(target instanceof Element)||!root.contains(target)||target===root)return
    const r=target.getBoundingClientRect()
    watch(root,r.left+r.width/2,r.top+r.height/2)
  }
  const onFocus=(e:Event)=>at(e.target)
  const onMove=(e:PointerEvent)=>{
    if(e.pointerType!=='mouse'||!(e.movementX||e.movementY)||frame)return
    frame=requestAnimationFrame(()=>{frame=0;watch(root,e.clientX,e.clientY)})
  }
  root.addEventListener('focusin',onFocus)
  root.addEventListener('pointermove',onMove)
  at(document.activeElement)
  beat()
  return ()=>{
    clearTimeout(timer)
    cancelAnimationFrame(frame)
    root.removeEventListener('focusin',onFocus)
    root.removeEventListener('pointermove',onMove)
  }
}
