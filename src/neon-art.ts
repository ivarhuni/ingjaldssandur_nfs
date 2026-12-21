import { bridgeColors, neonHex, type NeonPlace } from './neon-save'

// The ten signs as drawn tubes, 72 units square, for the night map, the
// lever's badge and the chapter list. The same outlines as in the valley.
const flake=Array.from({length:6},(_,i)=>{
  const a=i*Math.PI/3-Math.PI/2,c=Math.cos(a),s=Math.sin(a)
  const p=(u:number,v:number)=>(36+u*c-v*s).toFixed(1)+' '+(36+u*s+v*c).toFixed(1)
  return `M${p(6,0)} ${p(28,0)}M${p(21,-7)} ${p(14,0)} ${p(21,7)}M${p(28,-5)} ${p(23,0)} ${p(28,5)}`
}).join('')
const letters=['M1 28 5 44 9 28','M15 28Q11 28 11 36T15 44Q19 44 19 36T15 28Z','M21 44V28L27 44V28','M29 44 33 28 37 44M30.5 39H35.5',
  'M39 28V44H45','M46 44 50 28 54 44M47.5 39H52.5','M56 44V28L62 44V28','M64 28V44H66Q71 43 71 36T66 28Z']
type Stroke={readonly d:string,readonly color?:string,readonly part?:string,readonly thin?:boolean}
const art:Readonly<Record<NeonPlace,readonly Stroke[]>>={
  brekka:[{d:'M6 45 22 24H50L66 45Z'},{d:'M22 24 28 45M50 24 44 45',thin:true},{d:'M13 45V61H59V45',thin:true}],
  astun:[{part:'wrench',d:'M27 41.5 52 18.500A8 8 0 1 1 57.5 24L33 47A13 13 0 0 1 14 62L22 54 17 49 9.5 57A13 13 0 0 1 27 41.500Z'}],
  bales:[{d:'M6 51a11 11 0 1 0 22 0a11 11 0 1 0-22 0M44 51a11 11 0 1 0 22 0a11 11 0 1 0-22 0M25 31a11 11 0 1 0 22 0a11 11 0 1 0-22 0'},
    {d:'M17 51a3 3 0 1 1-3-4a6 6 0 1 1-3 8M55 51a3 3 0 1 1-3-4a6 6 0 1 1-3 8M36 31a3 3 0 1 1-3-4a6 6 0 1 1-3 8',thin:true}],
  saebol:[{d:'M4 56Q18 52 24 37T45 17Q60 18 59 31Q56 40 47 36Q42 30 48 27'},{d:'M30 56Q38 44 50 50T68 52',thin:true},{d:'M18 54Q26 46 30 37T43 26',thin:true,color:'#d9fbff'}],
  hall:letters.map((d,i)=>({d,part:'letter-'+i})),
  airstrip:[{d:'M12 64 36 50 60 64',part:'chase-0'},{d:'M16 46 36 34 56 46',part:'chase-1'},{d:'M21 29 36 20 51 29',part:'chase-2'}],
  alfadalur:[{d:'M24 60 20 32 28 21H44L52 32 48 60ZM20 32H52M32 21V13H40V21'},{d:'M36 54Q27 47 36 37Q45 47 36 54Z',color:'#ffb52e',part:'flame'}],
  hraun:[{d:flake}],
  gudnabud:[{d:'M27 62V34H45V62ZM25 34Q36 18 47 34'},{d:'M20 28 4 20M20 34 3 37M52 28 68 20M52 34 69 37M36 17V7',part:'beam'}],
  bridge:[{d:'M3 47Q36 17 69 47'},{d:'M3 58Q36 28 69 58'},{d:'M3 47V58M14 39V50M25 34V45M36 32V43M47 34V45M58 39V50M69 47V58',thin:true}],
}

/** One bent tube in any drawing, with the layers of the signs above. */
export function neonTube(d:string,color:string,lit:boolean,width=3.2,extra='') {
  const path=(w:number,paint:string,opacity:number)=>`<path d="${d}" stroke="${paint}" stroke-width="${w}" opacity="${opacity}"/>`
  return `<g fill="none" stroke-linecap="round" stroke-linejoin="round"${extra}>${lit?
    path(width*5,color,.13)+path(width*2.9,color,.3)+path(width,color,1)+path(width*.38,'#fff',.93)
    :path(width*1.6,'#0b1827',.75)+path(width,'#3a4658',1)+path(width*.22,'#7d8ea2',.55)}</g>`
}
/** The red handle, the elf's cord and the knife switch, as pictures. */
export function switchPicture(how:'lever'|'cord'|'great'|'bridge') {
  const ink='#0b243c'
  const art=how==='cord'?`<path d="M14 66 20 8H50" stroke="#7a5738" stroke-width="7"/><path d="M42 9V40" stroke="#e8dfc3"/>
      <circle cx="42" cy="50" r="10" stroke="${ink}" stroke-width="9"/><circle cx="42" cy="50" r="10" stroke="#ffd54a" stroke-width="5"/>`
    :how==='bridge'?`<path d="M4 50Q36 22 68 50V60Q36 34 4 60Z" fill="#d8c08f" stroke="${ink}"/>
      <path d="M17 40H24L29 29H45L52 39 57 41V49H17Z" fill="#e23b24" stroke="${ink}"/><path d="M31 32H43L48 39H28Z" fill="#b3f4fb"/>
      <circle cx="27" cy="49" r="5" fill="${ink}" stroke="#fff9e6" stroke-width="1.6"/><circle cx="48" cy="49" r="5" fill="${ink}" stroke="#fff9e6" stroke-width="1.6"/>`
    :`<rect x="22" y="10" width="38" height="52" rx="4" fill="${how==='great'?'#2c3b47':'#4a5a66'}" stroke="${ink}"/>
      <path d="M27 17 33 17M39 17 45 17M51 17 56 17" stroke="#ffc021" stroke-width="5"/>
      <rect x="35" y="33" width="13" height="13" rx="3" fill="#a9b6bd" stroke="${ink}"/>
      <g class="sa-handle"><path d="M41 39 20 22" stroke="${ink}" stroke-width="12"/><path d="M41 39 27 28" stroke="#d9813f" stroke-width="6"/>
      <path d="M27 28 18 20.500" stroke="#e0222e" stroke-width="8"/><circle cx="15" cy="18" r="7.500" fill="#e0222e" stroke="${ink}"/>
      <circle cx="13" cy="16" r="2" fill="#ffb3a8"/></g>${how==='great'?`<path d="M15 25Q9 44 20 66" stroke="#d8bd86" stroke-width="4"/>`:''}`
  return `<svg aria-hidden="true" focusable="false" viewBox="0 0 72 72" fill="none" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">${art}</svg>`
}

/** One sign. Dark glass when unlit. `id` names the gradient of the bridge
    once for each place it is drawn. */
export function neonSign(id:NeonPlace,lit:boolean,key='') {
  const gradient='neon-rails'+key
  const color=id==='bridge'?`url(#${gradient})`:neonHex[id]
  const draw=(width:(s:Stroke)=>number,paint:(s:Stroke)=>string,extra='')=>art[id].map(s=>
    `<path${s.part?` class="neon-${s.part}"`:''} d="${s.d}" stroke="${paint(s)}" stroke-width="${width(s)}"${extra}/>`).join('')
  const rails=lit&&id==='bridge'?`<defs><linearGradient id="${gradient}">${bridgeColors.map((c,i)=>
    `<stop offset="${(i/8).toFixed(3)}" stop-color="#${c.toString(16).padStart(6,'0')}"/>`).join('')}</linearGradient></defs>`:''
  const tube=(s:Stroke)=>s.thin?2.1:3.2
  return `<g class="neon-sign" data-neon="${id}"${lit?' data-lit':''} fill="none" stroke-linecap="round" stroke-linejoin="round">${rails}${lit?
    draw(s=>tube(s)+13,s=>s.color??color,' opacity=".13"')+draw(s=>tube(s)+6,s=>s.color??color,' opacity=".3"')+
    draw(tube,s=>s.color??color)+draw(s=>tube(s)*.38,()=>'#fff',' opacity=".93"')
    :draw(s=>tube(s)+1.8,()=>'#0b1827',' opacity=".75"')+draw(tube,()=>'#3a4658')+draw(()=>.7,()=>'#7d8ea2',' opacity=".55"')}</g>`
}
export function neonPicture(id:NeonPlace,lit:boolean,key='') {
  return `<svg viewBox="0 0 72 72" aria-hidden="true" focusable="false">${neonSign(id,lit,key)}</svg>`
}
