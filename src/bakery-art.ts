import { driverPortrait } from './driver-art'
import { stampIds, type BakePlay, type BakeStep, type StampId } from './bakery-play'

// Illustrated kitchen for Brauðbakstur í Ástúni. Every moving thing is its
// own small SVG (a sprite) that the scene moves with CSS transforms only.
// Coordinates are in a 1440x800 design space.

const ink='#43202d'
const symbols:Record<BakeStep,string>={
  pour:'M6 4H20L22 9V27Q22 29 20 29H6Q4 29 4 27V9ZM4 11H22M9 4L11 1H17M25 11Q30 15 27 22M27 26V29M29 18V21',
  mix:'M3 16H29Q27 29 16 29T3 16ZM16 16L24 3Q30 2 27 7L20 16M5 10Q8 6 11 10M4 7L5 11L9 12',
  knead:'M3 22Q3 14 9 14C11 18 22 18 24 14Q30 15 29 22Q28 29 16 28Q2 29 3 22ZM16 3V13M11 8L16 13L21 8',
  shape:'M10 3H22V9H18V14H14V9H10ZM4 21Q4 15 16 15T28 21Q28 28 16 28T4 21ZM12 21L16 18L20 21L16 24Z',
  rise:'M3 26C-2 10 34 10 29 26Q17 30 3 26ZM16 11V2M11 7L16 2L21 7M6 14V9M26 14V9',
  bake:'M3 28V12Q3 3 16 3T29 12V28ZM8 23V16Q8 10 16 10T24 16V23ZM12 21Q16 14 20 21',
  share:'M16 16C-3 4 11 0 16 7C21 0 35 4 16 16ZM3 19H7L12 22H18Q22 22 22 25L28 20Q32 19 29 23L22 29H12L7 26H3M15 25H22',
}
export const bakeIcon=(step:BakeStep)=>'<svg aria-hidden="true" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"><path d="'+symbols[step]+'"/></svg>'

const circle=(cx:number,cy:number,r:number)=>'M'+(cx-r)+' '+cy+'a'+r+' '+r+' 0 1 0 '+2*r+' 0a'+r+' '+r+' 0 1 0 '+(-2*r)+' 0'
// Five stamp silhouettes in a -34..34 box that still read at bun size.
export const glyphs:Record<StampId,string>={
  car:'M-31 9V0Q-31-7-23-8L-14-9L-7-19Q-4-22 1-22H13Q18-22 21-17L26-9Q32-8 32-1V9Z'+circle(-17,10,7.5)+circle(18,10,7.5),
  tractor:'M-27 5V-27H-6L-3-9H8V-21H13V-9H22Q27-9 28-3L29 5Z'+circle(-15,10,15)+circle(20,14,9),
  sheep:'M-21 9Q-31 8-29-2Q-33-11-23-14Q-20-23-9-20Q-1-27 8-20Q19-22 19-12Q25-9 21 1Q22 10 12 9ZM17-11Q20-20 28-17Q34-13 32-3Q29 3 23 0ZM-17 8H-11V21H-17ZM8 8H14V21H8Z',
  star:'M0-26L8-9L29-7L14 5L18 22L0 12L-20 22L-15 4L-29-8L-9-10Z',
  heart:'M0 23Q-44-6-22-20Q-9-27 0-10Q11-28 24-19Q43-4 0 23',
}
export const stampColors:Record<StampId,string>={car:'#d8263a',tractor:'#e0412f',sheep:'#f4f1e6',star:'#ffc93e',heart:'#ff5c7a'}
export const stampIcon=(stamp:StampId)=>'<svg aria-hidden="true" viewBox="-34 -34 68 68"><path d="'+glyphs[stamp]+'" fill="currentColor"/></svg>'

const colors:Record<string,string[]>={
  timber:['#c87a3d','#8a4029','#51252b'],metal:['#404551','#8e8274','#473c41'],
  counter:['#f1bb6f','#da8547','#923c2c'],board:['#ffd491','#eca95b','#dc8241'],
  flour:['#fff8d6','#ffe2a3','#d48b4b'],gold:['#ffd36b','#e08a35','#8a3a22'],
  teal:['#92e5d6','#2694a3','#123c5a'],oven:['#61262b','#bf4926','#ffb340'],
  red:['#ff7a5c','#d8402e','#7d1d24'],blue:['#8fd3ff','#2f86d6','#123a6e'],skin:['#ffe0c2','#f0ae82','#b06a44'],
  apron:['#fffaf0','#f3e6cc','#cdb48d'],brass:['#fff0a8','#e2a83a','#8a5418'],
  towel:['#fff6e2','#f4d9a8','#c99766'],wicker:['#f1c27a','#c47e3a','#7b4320'],
}
const gradients=Object.entries(colors).map(([id,stops])=>'<linearGradient id="bk-'+id+'" x2="0" y2="1">'+stops.map((stop,i)=>'<stop offset="'+i*.5+'" stop-color="'+stop+'"/>').join('')+'</linearGradient>').join('')
/** Shared gradients for every sprite; zero-sized, never display:none. */
export function defs() {
  return '<svg class="bk-defs" aria-hidden="true" width="0" height="0"><defs>'+gradients+
    '<radialGradient id="bk-light"><stop stop-color="#ffae33" stop-opacity=".97"/><stop offset="1" stop-color="#ff6534" stop-opacity="0"/></radialGradient>'+
    '<radialGradient id="bk-lamp"><stop stop-color="#fff9af"/><stop offset="1" stop-color="#ffcf45" stop-opacity="0"/></radialGradient>'+
    '<radialGradient id="bk-glow"><stop stop-color="#fff2b0"/><stop offset=".45" stop-color="#ffb43c" stop-opacity=".75"/><stop offset="1" stop-color="#ff6a1f" stop-opacity="0"/></radialGradient>'+
    '<radialGradient id="bk-fire" cy=".7"><stop stop-color="#fff7c2"/><stop offset=".35" stop-color="#ffc240"/><stop offset=".75" stop-color="#f05a1e" stop-opacity=".85"/><stop offset="1" stop-color="#8a1d12" stop-opacity="0"/></radialGradient>'+
    '<radialGradient id="bk-sun" cx=".7" cy=".35"><stop stop-color="#ffd27a" stop-opacity=".55"/><stop offset="1" stop-color="#ff8a3a" stop-opacity="0"/></radialGradient>'+
    '</defs></svg>'
}

/** One sprite: an SVG whose anchor (ox, oy) sits at design point (x, y). */
function sp(name:string,x:number,y:number,w:number,h:number,ox:number,oy:number,inner:string,box=-ox+' '+-oy+' '+w+' '+h,cls='') {
  return '<svg class="bk-sp'+(cls?' '+cls:'')+'" data-sp="'+name+'" data-x="'+x+'" data-y="'+y+'" data-ox="'+ox+'" data-oy="'+oy+'" width="'+w+'" height="'+h+'" viewBox="'+box+'" '+
    'style="transform-origin:'+ox+'px '+oy+'px;transform:translate('+(x-ox)+'px,'+(y-oy)+'px)" aria-hidden="true" overflow="visible">'+inner+'</svg>'
}

// ---------- the room ----------
const ribbon='M409 185Q484 278 565 174Q635 277 720 170Q812 270 875 174Q965 276 1031 185'
const bulbPoints=Array.from({length:4},(_,i)=>[0,.25,.5,.75].map(t=>[410+155*(i+t),176+202*t*(1-t)])).flat()
const bulb=([x,y]:number[],lit:boolean)=>'<g transform="translate('+x+' '+y+')">'+(lit?'<circle cy="10" r="38" fill="url(#bk-light)"/>':'')+
  '<path d="M0 -4V6" stroke="#523539" stroke-width="5"/><ellipse cy="10" rx="6" ry="8" fill="'+(lit?'#ff5a2d':'#7a3a33')+'"/>'+(lit?'<circle cy="7" r="3" fill="#fffaca"/>':'')+'</g>'
const grain=Array.from({length:40},(_,i)=>'<ellipse cx="'+(377+(i*107%690))+'" cy="'+(530+(i*61%80))+'" rx="'+(1+i%7)+'" ry="'+(1+i%3)+'" fill="#fff5cf" opacity=".79"/>').join('')
const handle='<path d="M0 0V9M-12 59V21Q0 2 12 21V59Z" stroke="#482532" stroke-width="7" fill="#b47c46"/><ellipse cy="43" rx="6" ry="12" fill="#68393a"/>'
const spanner=(x:number,y:number,r:number,s:number)=>'<g transform="translate('+x+' '+y+') rotate('+r+') scale('+s+')"><path d="M-6 0H6V64H-6Z" fill="#9aa3ad" stroke="'+ink+'" stroke-width="5"/>'+
  '<path d="M-17 64Q-19 92 0 94Q19 92 17 64L9 72V82H-9V72Z" fill="#c3cbd2" stroke="'+ink+'" stroke-width="5"/><circle r="9" fill="#c3cbd2" stroke="'+ink+'" stroke-width="5"/></g>'
// Wheat ears replace the old red bow: summer, not Christmas (spec R5).
const ear=(r:number)=>'<g transform="rotate('+r+')"><path d="M0 0Q-2-40 0-78" stroke="#a8742c" stroke-width="5" fill="none"/>'+
  [0,1,2,3,4].map(i=>'<ellipse cx="'+(i%2?7:-7)+'" cy="'+(-40-i*9)+'" rx="6" ry="11" transform="rotate('+(i%2?25:-25)+' '+(i%2?7:-7)+' '+(-40-i*9)+')" fill="#f2c25a" stroke="#8a5a1e" stroke-width="3"/>').join('')+
  '<ellipse cy="-86" rx="5" ry="10" fill="#f2c25a" stroke="#8a5a1e" stroke-width="3"/></g>'

// Ólafur Kr. Ólafsson's 2011 "Ball að Ástúni" photos inspired the long
// window, red lights, green pendant and souvenir board. The specific
// building is unconfirmed. This room and baking event are imagined.
// https://www.flickr.com/photos/olafur/6009793355/in/album-72157627344305752
// https://www.flickr.com/photos/olafur/6010344830/in/album-72157627344305752
/** Walls, window (a hole onto the valley) and decorations: never repainted. */
export function roomBack() {
  return '<svg class="bk-room bk-back" aria-hidden="true" viewBox="0 0 1440 800" width="1440" height="800" stroke-linejoin="round" stroke-linecap="round">'+
    '<defs><pattern id="bk-tin" width="27" height="450" patternUnits="userSpaceOnUse"><rect width="27" height="450" fill="url(#bk-metal)"/><path d="M0 0V450" stroke="#302734" stroke-width="9" opacity=".38"/><path d="M6 0V450" stroke="#f1b770" stroke-width="4" opacity=".36"/></pattern>'+
    '<pattern id="bk-boards" width="425" height="56" patternUnits="userSpaceOnUse"><rect width="425" height="56" fill="#8a4632"/><path d="M0 5H425M10 37Q90 37 142 26T287 28L425 35M86 48Q113 48 134 44T243 38" stroke="#f8b15b" stroke-width="3" fill="none" opacity=".35"/><path d="M0 0H425M280 28Q300 45 316 32Q304 23 280 28" stroke="#52262a" stroke-width="5" fill="none"/></pattern></defs>'+
    '<path fill="url(#bk-tin)" fill-rule="evenodd" d="M0 0H1440V500H0ZM405 153H1035V363H405Z"/>'+
    '<path d="M0 0H236V425H0ZM1155 0H1440V425H1155Z" fill="url(#bk-boards)"/>'+
    '<path d="M0 0H1440V500H0Z" fill="url(#bk-sun)"/>'+
    '<path d="M0 106H1440M0 403H1440M236 0V440M1155 0V440M-18 9L236 221M1418 0L1155 221" stroke="#331e29" stroke-width="45" opacity=".75"/>'+
    '<path d="M0 99H1440M0 395H1440M236 0V440M1155 0V440M-18 3L236 215M1418 -6L1155 215" stroke="url(#bk-timber)" stroke-width="34"/>'+
    '<path d="M1 89H1439M1 384H1439M226 0V430M1145 0V440" stroke="#f9b870" opacity=".45" stroke-width="3"/>'+
    '<rect x="390" y="141" width="660" height="235" rx="4" fill="none" stroke="#341c26" stroke-width="19"/>'+
    '<path d="M403 155H1037V359H403ZM508 155V359M614 155V359M720 155V359M826 155V359M932 155V359M403 241H1037" stroke="#66392c" stroke-width="12" fill="none"/>'+
    '<path d="M409 160H1031M513 160V354M619 160V354M725 160V354M831 160V354M937 160V354M409 246H1031" stroke="#e7b368" stroke-width="4" fill="none"/>'+
    '<path d="M420 170H459L422 226ZM523 251H581L523 330ZM632 248H653L632 291ZM847 164H891L847 218Z" fill="#fff" opacity=".14"/>'+
    '<path d="M371 357H1069V384H371Z" stroke="#42202a" stroke-width="6" fill="url(#bk-timber)"/>'+
    '<path d="'+ribbon+'" stroke="#39232c" stroke-width="4" fill="none"/>'+bulbPoints.map(p=>bulb(p,false)).join('')+
    '<g transform="translate(286 127)"><path d="M0 -132V-5" stroke="#332128" stroke-width="7"/><circle cy="70" r="150" fill="url(#bk-lamp)" opacity=".8"/>'+
      '<rect x="-27" width="54" height="85" rx="7" fill="#1b7961" stroke="#39212a" stroke-width="6"/><path d="M-23 15H23M-23 27H23M-23 39H23M-23 51H23M-23 63H23" stroke="#79b351" stroke-width="5"/>'+
      '<ellipse cy="80" rx="25" ry="7" fill="#fff7ae"/><circle cy="52" r="59" fill="url(#bk-lamp)"/></g>'+
    '<circle cx="92" cy="213" r="66" fill="none" stroke="#47252a" stroke-width="38"/><circle cx="92" cy="213" r="66" fill="none" stroke="#b5803d" stroke-width="31"/>'+
    '<circle cx="92" cy="213" r="66" fill="none" stroke="#fad07b" stroke-width="24" stroke-dasharray="4 14"/>'+
    '<g transform="translate(92 164)">'+ear(-38)+ear(-12)+ear(14)+ear(40)+'<path d="M-14 -6Q0 8 14 -6" stroke="#8a5a1e" stroke-width="7" fill="none"/></g>'+
    '<g transform="translate(40 300) rotate(-6)" stroke="#49232b" stroke-width="6"><rect width="149" height="66" rx="4" fill="#23313a"/><text x="74" y="51" text-anchor="middle" fill="#fff5d2" stroke="none" font-family="monospace" font-size="56" font-weight="bold">624</text></g>'+
    '<g stroke="#49232b" stroke-width="6"><path d="M1061 197H1141V213H1061Z" fill="#bd773f"/><g transform="translate(1080 207)">'+handle+'</g>'+spanner(1124,209,8,.8)+'</g>'+
    '<g stroke="#49232b" stroke-width="6"><path d="M1190 62H1420V78H1190Z" fill="#bd773f"/>'+spanner(1220,72,-6,.9)+spanner(1262,72,4,.75)+spanner(1394,72,-3,1)+
      '<g transform="translate(1330 74) rotate(4)"><path d="M-9 0H9V20H-9Z" fill="#b47c46"/><rect x="-16" y="20" width="32" height="120" rx="14" fill="#e7b46a"/><path d="M-9 140H9V160H-9Z" fill="#b47c46"/></g></g>'+
    '</svg>'
}
/** The lit string of bulbs, faded on as the room opens. */
export function lights(part:number) {
  return sp('lights'+part,0,0,1440,400,0,0,bulbPoints.slice(part*4,part*4+4).map(p=>bulb(p,true)).join(''))
}
/** Counter, cloth and the big board: in front of Gummi, behind the props. */
export function roomFront() {
  return '<svg class="bk-room bk-front" aria-hidden="true" viewBox="0 0 1440 800" width="1440" height="800" stroke-linejoin="round" stroke-linecap="round">'+
    '<defs><g id="bk-flower"><path d="M0 4Q-25 0-23 20Q-4 22 0 4Q21 22 27 8Q21-6 0 4" fill="#527a4f"/>'+[0,72,144,216,288].map(a=>'<ellipse cy="-10" rx="8" ry="13" transform="rotate('+a+')" fill="#bf4136"/>').join('')+'<circle r="6" fill="#e5a62f"/></g>'+
    '<pattern id="bk-cloth" width="104" height="114" patternUnits="userSpaceOnUse"><rect width="104" height="114" fill="#ffdb94"/><use href="#bk-flower" x="30" y="30"/><use href="#bk-flower" x="78" y="86"/></pattern></defs>'+
    '<path d="M0 412H1440V800H0Z" fill="url(#bk-counter)"/>'+
    '<path d="M0 429H1440M0 517H1440M0 631H1440" stroke="#82352c" opacity=".6" stroke-width="5"/><path d="M0 434H1440M0 522H1440M0 636H1440" stroke="#ffd989" opacity=".8" stroke-width="3"/>'+
    '<path d="M55 412H310L209 800H-95ZM1147 412H1349L1490 800H1184Z" fill="url(#bk-cloth)"/>'+
    '<path d="M65 420L-29 760M290 418L199 770M1159 412L1190 767M1336 414L1458 790" stroke="#aa4635" stroke-width="5" fill="none"/>'+
    '<ellipse cx="720" cy="589" rx="421" ry="65" fill="#7c362c" opacity=".47"/>'+
    '<path d="M422 453Q384 453 371 477L310 591Q290 640 344 644H1094Q1149 641 1131 591L1069 477Q1056 453 1018 453Z" fill="#a15130" stroke="#632932" stroke-width="7"/>'+
    '<path d="M422 437Q384 437 371 461L310 583Q293 621 348 623H1092Q1146 622 1131 583L1069 461Q1056 437 1018 437Z" fill="url(#bk-board)" stroke="#6c3226" stroke-width="6"/>'+
    '<path d="M409 457H1034M343 588H1098M388 513Q524 502 621 510T958 510M428 554Q421 571 456 567T499 547" stroke="#b5542c" stroke-width="3" fill="none" opacity=".42"/>'+grain+
    '<g stroke="#552833" stroke-width="7" transform="translate(1226 377) rotate(6)"><path d="M7 30H98Q116 41 113 106Q110 132 83 133H19Q-12 129-10 105Q-18 31 7 30Z" fill="#b72d4a"/><path d="M12 34V57L26 49L47 61L64 44L100 61V37" fill="#fff6d7"/>'+
      '<rect x="-2" y="8" width="112" height="25" rx="8" fill="#fbc65b"/><circle cx="51" cy="89" r="29" fill="#fff1bc" stroke="none"/><path d="M51 106Q17 78 39 74Q49 72 51 81Q66 65 72 83Q75 93 51 106" fill="#b33845" stroke="none"/></g>'+
    '</svg>'
}
/** The whole room as one picture (kept for callers of the old page). */
export function barn() {return '<div class="bk-room">'+defs()+roomBack()+roomFront()+'</div>'}

// ---------- shared props ----------
/** A bun with all five stamps drawn; the scene shows one (data-stamp). */
export function bunArt(baked:boolean) {
  return '<ellipse cy="7" rx="95" ry="18" fill="#5b2332" opacity=".26"/>'+
    '<g class="bk-bun"><path d="M-93-25C-93-93-43-127 15-118C88-110 114-38 80-9C51 17-94 18-93-25Z" fill="url(#bk-'+(baked?'gold':'flour')+')" stroke="#672d2c" stroke-width="7"/>'+
    '<path d="M-70-67Q-55-96-30-96M47-91L54-86" stroke="#fff3b6" stroke-width="8" fill="none"/>'+
    stampIds.map(id=>'<path class="bk-glyph" data-stamp="'+id+'" d="'+glyphs[id]+'" transform="translate(0 -66) scale(1.05)" stroke="'+(baked?'#8e3822':'#cc7841')+'" stroke-width="5" fill="'+(baked?'#ffdd77':'#fff4d2')+'"/>').join('')+
    '<path d="M-39-44L-43-35M-59-39L-65-36M-27-26L-30-22M18-24L25-28M62-46L64-42M48-28L52-33" stroke="#ffefa6" stroke-width="5"/></g>'+
    '<g class="bk-bite"><path d="M36-112Q52-88 78-96Q86-70 104-64L120-130Z" fill="#fff3cf" stroke="#c98a45" stroke-width="5"/><circle cx="58" cy="-80" r="5" fill="#d79b52"/><circle cx="80" cy="-62" r="4" fill="#d79b52"/></g>'
}
const bun=(name:string,x:number,y:number,scale:number,baked:boolean,cls='')=>sp(name,x,y,Math.round(220*scale),Math.round(160*scale),Math.round(110*scale),Math.round(135*scale),
  bunArt(baked),'-110 -135 220 160','bk-bunsp'+(cls?' '+cls:''))

export function mitt(name:string,color:'red'|'blue',scale:number) {
  const inner='<path d="M-30 40Q-48 -6 -30 -40Q-18 -62 4 -58Q10 -78 30 -70Q46 -62 40 -30Q52 -10 38 40Z" fill="url(#bk-'+color+')" stroke="'+ink+'" stroke-width="7"/>'+
    '<path d="M-38 40H44V62Q4 72 -38 62Z" fill="#fff4dc" stroke="'+ink+'" stroke-width="7"/><path d="M-30 50H36" stroke="#e1c99a" stroke-width="5"/>'+
    '<path d="M6 -54Q14 -30 10 -6" stroke="'+ink+'" stroke-width="5" fill="none" opacity=".55"/><path d="M-22 -34Q-28 -10 -20 14" stroke="#fff" stroke-width="7" fill="none" opacity=".4"/>'+
    (color==='blue'?'<circle cx="-4" cy="14" r="7" fill="#fff6b8" stroke="'+ink+'" stroke-width="3"/>':'<path d="M-8 6L0 -4L8 6L0 16Z" fill="#ffd56a" stroke="'+ink+'" stroke-width="3"/>')
  return sp(name,0,0,Math.round(110*scale),Math.round(150*scale),Math.round(55*scale),Math.round(80*scale),inner,'-55 -80 110 150','bk-mitt')
}

/** Gummi í Ástúni behind the counter: his portrait on an apron torso. */
export function gummi() {
  const body='<path d="M-128 300Q-132 170 -60 150L60 150Q132 170 128 300Z" fill="#24466b" stroke="'+ink+'" stroke-width="8"/>'+
    '<path d="M-70 160Q-82 250 -78 300H78Q82 250 70 160Q0 186 -70 160Z" fill="url(#bk-apron)" stroke="'+ink+'" stroke-width="7"/>'+
    '<path d="M-50 160L-34 118M50 160L34 118" stroke="#f3e6cc" stroke-width="10"/><path d="M-34 220H34V262H-34Z" fill="#f9eed6" stroke="#cdb48d" stroke-width="5"/>'+
    '<g fill="#fff" opacity=".85"><circle cx="-40" cy="200" r="9"/><circle cx="-26" cy="210" r="6"/><circle cx="30" cy="240" r="8"/><circle cx="46" cy="190" r="5"/></g>'
  const face=driverPortrait('gummi').replace('<svg ','<svg x="-120" y="-130" width="240" height="240" ')
  return sp('gummi',1290,412,300,460,150,410,'<g class="bk-gummi-body">'+body+'</g>','-150 -110 300 460')+
    sp('gummi-head',1290,240,240,240,120,190,face,'-120 -190 240 240')+
    sp('gummi-flour',1290,240,120,60,60,30,'<path d="M-54 6Q-40 -22 -10 -14Q8 -30 30 -14Q56 -18 54 8Q30 18 0 12Q-28 20 -54 6Z" fill="#fffdf2" stroke="#e8dcc0" stroke-width="3"/><circle cx="-30" cy="-6" r="5" fill="#fff"/><circle cx="20" cy="-10" r="4" fill="#fff"/>','-60 -30 120 60')+
    sp('gummi-nose',1290,240,60,50,30,25,'<path d="M-22 4Q-26 -16 -4 -18Q14 -24 22 -6Q28 12 6 16Q-14 22 -22 4Z" fill="#fff2c4" stroke="#d6a55a" stroke-width="4"/><circle cx="-6" cy="-6" r="4" fill="#fff"/>','-30 -25 60 50')+
    sp('gummi-glow',1290,250,300,300,150,150,'<circle r="150" fill="url(#bk-glow)"/>','-150 -150 300 300','bk-add')
}

export function kolla() {
  // A warm rim from the kitchen lamps keeps the black ewe readable against the dusk.
  return sp('kolla',720,560,240,240,120,200,
    '<g fill="none" stroke="#ffd79a" stroke-width="16" opacity=".85"><path d="M-70 40Q-80 -70 0 -86Q80 -70 70 40"/>'+[-50,-20,10,40].map(x=>'<circle cx="'+x+'" cy="-78" r="22"/>').join('')+'<path d="M-60 -50Q-112 -62 -118 -36Q-92 -24 -56 -32Z"/><path d="M60 -50Q112 -62 118 -36Q92 -24 56 -32Z"/></g>'+
    '<path d="M-70 40Q-80 -70 0 -86Q80 -70 70 40Z" fill="#1d1a22" stroke="#0c0a10" stroke-width="7"/>'+
    '<g fill="#2b2731">'+[-50,-20,10,40].map(x=>'<circle cx="'+x+'" cy="-78" r="22"/>').join('')+'</g>'+
    '<path d="M-60 -50Q-112 -62 -118 -36Q-92 -24 -56 -32Z" fill="#2a2530" stroke="#0c0a10" stroke-width="6"/><path d="M60 -50Q112 -62 118 -36Q92 -24 56 -32Z" fill="#2a2530" stroke="#0c0a10" stroke-width="6"/>'+
    '<path d="M-74 -44Q-98 -46 -102 -36" stroke="#5a3a4a" stroke-width="7" fill="none"/><path d="M74 -44Q98 -46 102 -36" stroke="#5a3a4a" stroke-width="7" fill="none"/>'+
    '<ellipse cx="-26" cy="-26" rx="13" ry="15" fill="#fff8e8"/><ellipse cx="26" cy="-26" rx="13" ry="15" fill="#fff8e8"/><circle cx="-23" cy="-23" r="7" fill="#3a2a1e"/><circle cx="29" cy="-23" r="7" fill="#3a2a1e"/>'+
    '<circle cx="-20" cy="-27" r="3" fill="#fff"/><circle cx="32" cy="-27" r="3" fill="#fff"/>'+
    '<path d="M-30 30Q0 50 30 30Q34 8 0 4Q-34 8 -30 30Z" fill="#3b3440"/><ellipse cx="-12" cy="16" rx="6" ry="4" fill="#120e16"/><ellipse cx="12" cy="16" rx="6" ry="4" fill="#120e16"/>'+
    '<path class="bk-kolla-mouth" d="M-14 36Q0 46 14 36" stroke="#120e16" stroke-width="5" fill="none"/>')
}

// ---------- pictograms: the wanted input, beside what it moves ----------
export function pictograms() {
  const pedal='<rect x="-58" y="-58" width="116" height="116" rx="30" fill="#0b1729" stroke="#ffcf66" stroke-width="7"/>'+
    '<g class="bk-pedal-plate"><path d="M-30 -36H30L36 24H-36Z" fill="#c9d3dc" stroke="#33445a" stroke-width="6"/><path d="M-24 -16H24M-26 0H26M-28 14H28" stroke="#33445a" stroke-width="5"/></g>'+
    '<path d="M0 -74V-52M-12 -64L0 -50L12 -64" stroke="#ffcf66" stroke-width="7" fill="none"/>'+
    '<g class="bk-key"><rect x="16" y="24" width="56" height="42" rx="12"/><text x="44" y="54" data-key="throttle">W</text></g>'
  const steer='<rect x="-80" y="-50" width="160" height="100" rx="30" fill="#0b1729" stroke="#ffcf66" stroke-width="7"/>'+
    '<g class="bk-arrow-l"><path d="M-14 -24L-56 0L-14 24Z" fill="#8fe1ff" stroke="#fff" stroke-width="5"/></g><g class="bk-arrow-r"><path d="M14 -24L56 0L14 24Z" fill="#8fe1ff" stroke="#fff" stroke-width="5"/></g>'
  const button='<circle r="60" fill="#0b1729" stroke="#ffcf66" stroke-width="7"/><ellipse cy="14" rx="40" ry="30" fill="#7a1d22"/>'+
    '<g class="bk-button-top"><ellipse cy="0" rx="40" ry="30" fill="url(#bk-red)" stroke="#fff4d3" stroke-width="5"/><ellipse cx="-12" cy="-10" rx="12" ry="7" fill="#fff" opacity=".55"/></g>'+
    '<g class="bk-key"><rect x="16" y="24" width="56" height="42" rx="12"/><text x="44" y="54" data-key="item">V</text></g>'
  return sp('picto-pedal',0,0,140,150,70,75,pedal,'-70 -80 140 150','bk-picto')+
    sp('picto-steer',0,0,180,120,90,60,steer,'-90 -60 180 120','bk-picto')+
    sp('picto-button',0,0,140,140,70,70,button,'-70 -70 140 140','bk-picto')
}

// ---------- stations ----------
function bowlBack() {
  return '<ellipse cx="0" cy="0" rx="233" ry="64" fill="#174c62" stroke="#382032" stroke-width="13"/><ellipse cx="0" cy="8" rx="210" ry="48" fill="#0f3446"/>'
}
function bowlFront() {
  return '<path d="M-240 0C-237 265 227 245 241 0Q175 93 -240 0Z" fill="url(#bk-teal)" stroke="#342035" stroke-width="9"/>'+
    '<path d="M-230 21C-118 90 156 84 227 18" fill="none" stroke="#fff4d0" stroke-width="11"/>'+
    '<path d="M-185 73L-156 104L-113 90L-67 127L-25 103L14 130L63 105L103 118L142 86L173 88" fill="none" stroke="#ffecaf" stroke-width="12"/>'+
    '<path d="M-148 134Q-12 198 125 139" fill="none" stroke="#79d5c5" stroke-width="8"/>'+
    '<path d="M-226 -6Q-228 -40 -200 -46" stroke="#98e5d3" stroke-width="10" fill="none"/>'
}
function batter(swirl:boolean) {
  return '<circle r="200" fill="url(#bk-flour)"/>'+(swirl?
    '<path d="M0 0Q40 -30 70 10Q90 70 10 110Q-90 130 -130 30Q-150 -90 -20 -140Q130 -160 175 -20" fill="none" stroke="#e7b06a" stroke-width="16" stroke-linecap="round"/>'+
    '<path d="M-60 -60Q-20 -90 30 -70" stroke="#fffaf0" stroke-width="14" fill="none" stroke-linecap="round"/><circle cx="110" cy="80" r="16" fill="#fff2c9"/>':
    '<path d="M-120 -40Q-40 -90 60 -60M-90 60Q10 100 120 40" stroke="#ffe7b4" stroke-width="16" fill="none" stroke-linecap="round"/>')
}
function whirl() {
  return '<path d="M0 0Q30 -10 30 20Q20 60 -20 50Q-70 30 -60 -20Q-40 -90 30 -90Q120 -80 120 10Q110 120 0 130Q-140 120 -150 0" fill="none" stroke="#c9813f" stroke-width="12" stroke-linecap="round" opacity=".8"/>'+
    '<path d="M10 -40Q60 -30 70 20" fill="none" stroke="#fffaf0" stroke-width="10" stroke-linecap="round"/>'
}
function sack() {
  return '<path d="M6 177L14 46L3 8L37 14L51 0L68 10L123 3L133 38L153 174Q155 203 127 205H24Q-4 203 6 177Z" fill="url(#bk-flour)" stroke="#552833" stroke-width="7"/>'+
    '<path d="M9 42L135 38M14 62L134 58M11 169L146 168" stroke="#c85f3a" stroke-width="9"/><ellipse cx="76" cy="115" rx="42" ry="45" fill="#327678"/>'+
    '<path d="M77 149V90M77 137Q53 137 55 119Q71 122 77 137M77 119Q54 117 55 100Q73 105 77 119M77 129Q96 128 98 111Q82 113 77 129M77 112Q98 108 95 93Q80 95 77 112M77 102Q62 91 77 78Q88 92 77 102" fill="#ffd687" stroke="#ffd687" stroke-width="4"/>'+
    '<path d="M10 8Q40 -10 70 6Q100 -6 126 4" stroke="#fffaf0" stroke-width="10" fill="none"/>'
}
function jug() {
  return '<path d="M0 25Q-92 21-55 92Q-40 114 0 101" fill="none" stroke="#552833" stroke-width="25"/><path d="M0 25Q-92 21-55 92Q-40 114 0 101" fill="none" stroke="#87caba" stroke-width="12"/>'+
    '<path d="M-10 5H125L97 43Q153 167 95 168H-3Q-52 167-3 43Z" fill="url(#bk-teal)" stroke="#552833" stroke-width="7"/><path d="M-8 83Q46 108 104 81M-8 114Q47 139 104 112" stroke="#fff9cd" stroke-width="10" fill="none"/>'+
    '<path d="M2 12H118L104 30H10Z" fill="#fffdf4"/>'
}
const egg='<ellipse rx="30" ry="38" fill="#fff6e4" stroke="#6b3a2e" stroke-width="6"/><ellipse cx="-10" cy="-14" rx="8" ry="12" fill="#fff" opacity=".8"/><circle cx="12" cy="10" r="3" fill="#d8b58a"/>'
function dough() {
  return '<path d="M-212-42C-214-124-156-158-71-141C-4-136 43-190 132-165C210-150 251-24 147-2C85 17-211 36-212-42Z" fill="url(#bk-flour)" stroke="#733731" stroke-width="9"/>'+
    '<path d="M-176-47Q-132-139-18-99C22-94 75-57 106-76C156-104 73-151 29-136" stroke="#da935b" stroke-width="16" fill="none"/>'+
    '<path d="M-181-84Q-153-128-107-124M90-145Q134-148 159-111" stroke="#fffbda" stroke-width="12" fill="none"/>'+
    '<g class="bk-face-open"><ellipse cx="-50" cy="-66" rx="10" ry="14" fill="#3b2420"/><ellipse cx="50" cy="-66" rx="10" ry="14" fill="#3b2420"/><circle cx="-46" cy="-71" r="4" fill="#fff"/><circle cx="54" cy="-71" r="4" fill="#fff"/><path d="M-14-43Q1-25 16-43" stroke="#593330" stroke-width="8" fill="none"/></g>'+
    '<g class="bk-face-giggle"><path d="M-67-62Q-50-80-34-62M34-62Q50-80 67-62" stroke="#593330" stroke-width="8" fill="none"/><path d="M-22-44Q0-6 22-44Z" fill="#8a2d2d" stroke="#593330" stroke-width="6"/></g>'+
    '<ellipse cx="-85" cy="-36" rx="18" ry="9" fill="#f7a16e"/><ellipse cx="85" cy="-36" rx="18" ry="9" fill="#f7a16e"/>'
}
function stampTool() {
  return '<path d="M-14 -150Q-14 -170 0 -170Q14 -170 14 -150V-60H-14Z" fill="url(#bk-board)" stroke="'+ink+'" stroke-width="7"/><ellipse cy="-160" rx="24" ry="16" fill="#d8402e" stroke="'+ink+'" stroke-width="6"/>'+
    '<path d="M-52 -60H52L46 -20H-46Z" fill="#8a4632" stroke="'+ink+'" stroke-width="7"/><ellipse cy="-20" rx="50" ry="13" fill="#5a2a2a" stroke="#ffc975" stroke-width="5"/>'+
    stampIds.map(id=>'<path class="bk-glyph" data-stamp="'+id+'" d="'+glyphs[id]+'" transform="translate(0 -40) scale(.85 .55)" fill="#fff2b3"/>').join('')
}
function disc(id:StampId) {
  return '<circle r="50" fill="#12253f" stroke="#fff4d3" stroke-width="7"/><circle class="bk-disc-ring" r="60" fill="none" stroke="#ffcf66" stroke-width="9"/>'+
    '<path d="'+glyphs[id]+'" transform="scale(1.1)" fill="'+stampColors[id]+'" stroke="#0b1729" stroke-width="3"/>'
}
function towel() {
  return '<path d="M-330 40Q-340 -40 -300 -60Q-260 -120 -200 -70Q-150 -130 -90 -72Q-40 -130 20 -72Q70 -130 130 -72Q180 -128 240 -70Q300 -116 320 -50Q350 -10 330 40Q0 70 -330 40Z" fill="url(#bk-towel)" stroke="#6b3a2e" stroke-width="8"/>'+
    '<path d="M-320 10Q0 40 320 10M-320 -14Q0 16 320 -14" stroke="#d8402e" stroke-width="10" fill="none"/><path d="M-300 30Q0 56 300 30" stroke="#2f86d6" stroke-width="7" fill="none"/>'+
    '<path d="M-250 -70Q-220 -90 -190 -74M-20 -82Q10 -100 40 -84M200 -78Q230 -96 260 -80" stroke="#fff" stroke-width="8" fill="none" opacity=".7"/>'
}
function tray() {
  return '<path d="M-370 0Q-380 40 -328 37H328Q374 42 366 -4L340 -40H-340Z" fill="#226875" stroke="#24324b" stroke-width="8"/><path d="M-360 -18Q-365 13 -329 16H331Q365 16 356 -20L330 -38H-336Z" fill="#fff1c8"/>'
}
function oven() {
  return '<path d="M-377 208V1C-375 -234 369 -238 377 1V208Z" fill="#ae4c30" stroke="#2e202b" stroke-width="10"/>'+
    '<path d="M-351 163V9C-354 -201 349 -204 351 9V163Z" fill="#603238" stroke="#2e202b" stroke-width="10"/>'+
    '<path d="M-322 160V25C-326 -160 322 -160 322 25V160Z" fill="#2a1418"/>'+
    '<path d="M-292 -53L-335 -97M-172 -97L-198 -151M0 -123V-173M171 -98L197 -151M290 -52L333 -100" stroke="#2e202b" stroke-width="15" opacity=".7"/>'+
    '<path d="M-381 153H381V207H-381Z" fill="#352c3a" stroke="#2e202b" stroke-width="10"/><path d="M-375 180H374" stroke="#97512d" stroke-width="6"/>'+
    Array.from({length:11},(_,i)=>'<path d="M'+(-330+i*66)+' -10Q'+(-320+i*66)+' -60 '+(-300+i*66)+' -100" stroke="#7d3a2c" stroke-width="5" fill="none" opacity=".4"/>').join('')
}
function ovenDoor() {
  return '<path d="M-300 150V40Q-300 -120 0 -126Q300 -120 300 40V150Z" fill="#3d3341" stroke="#2e202b" stroke-width="10"/>'+
    '<path d="M-240 120V50Q-240 -70 0 -74Q240 -70 240 50V120Z" fill="#ffb84a" fill-opacity=".42" stroke="#ffd99a" stroke-width="6"/>'+
    '<rect x="-80" y="126" width="160" height="16" rx="8" fill="#c3cbd2" stroke="#2e202b" stroke-width="5"/>'
}
function dial() {
  return '<circle r="66" fill="#3d3341" stroke="#2e202b" stroke-width="8"/><circle r="53" fill="#fff0c1" stroke="#2e202b" stroke-width="4"/>'+
    [0,1,2,3,4].map(i=>{const a=(i*72-90)*Math.PI/180;return '<circle class="bk-tick" data-tick="'+i+'" cx="'+(Math.cos(a)*40).toFixed(1)+'" cy="'+(Math.sin(a)*40).toFixed(1)+'" r="9" fill="#e3cfa0" stroke="#2e202b" stroke-width="3"/>'}).join('')+
    '<path d="M-14 -66H14V-84H-14Z" fill="#c3cbd2" stroke="#2e202b" stroke-width="5"/><path d="M-30 -84H30V-96H-30Z" fill="#d8402e" stroke="#2e202b" stroke-width="5"/>'
}
const hand='<path d="M0 6V-40" stroke="#d64627" stroke-width="9" stroke-linecap="round"/><circle r="9" fill="#2e202b"/>'
function bellows() {
  return '<path d="M-60 -30L60 -10L60 10L-60 30Z" fill="#8a4632" stroke="'+ink+'" stroke-width="6"/><path d="M-50 -24Q-70 0 -50 24M-30 -20Q-50 0 -30 20M-10 -16Q-30 0 -10 16" stroke="#d6a060" stroke-width="5" fill="none"/>'+
    '<path d="M60 -6H100V6H60Z" fill="#c3cbd2" stroke="'+ink+'" stroke-width="5"/><path d="M-60 -30L-90 -40M-60 30L-90 40" stroke="'+ink+'" stroke-width="9"/>'
}
function bell() {
  return '<path d="M0 -260V-60" stroke="#3a2a2a" stroke-width="7"/><path d="M-14 -70H14V-50H-14Z" fill="#8a5418" stroke="'+ink+'" stroke-width="5"/>'+
    '<path d="M-70 40Q-70 -52 0 -54Q70 -52 70 40L84 58H-84Z" fill="url(#bk-brass)" stroke="'+ink+'" stroke-width="8"/><circle cy="66" r="14" fill="#8a5418" stroke="'+ink+'" stroke-width="5"/>'+
    '<path d="M-40 20Q-40 -26 -10 -36" stroke="#fff8d0" stroke-width="10" fill="none" opacity=".8"/>'
}
function plate(id:string,i:number) {
  const big=id!=='aron'
  const face=driverPortrait(id).replace('<svg ','<svg x="'+(big?-103:-85)+'" y="'+(big?-333:-275)+'" width="'+(big?206:170)+'" height="'+(big?206:170)+'" ')
  return sp('plate'+i,[483,720,957][i],546+(big?0:60),260,420,130,380,
    '<g class="bk-person">'+(big?'<circle cy="-225" r="107" fill="#70ddd6" stroke="#ffefb5" stroke-width="7"/>':'<circle cy="-190" r="90" fill="#70ddd6" stroke="#ffefb5" stroke-width="7"/>')+face+'</g>'+
    '<ellipse cy="-6" rx="115" ry="52" fill="#286c7a" stroke="#492335" stroke-width="7"/><ellipse cy="-19" rx="114" ry="51" fill="#fff1cd" stroke="#492335" stroke-width="6"/><ellipse cy="-19" rx="98" ry="41" fill="none" stroke="#3fa69e" stroke-width="5"/>',
    '-130 -380 260 420')
}
function basket() {
  return '<path d="M-150 -40H150L120 90Q0 120 -120 90Z" fill="url(#bk-wicker)" stroke="'+ink+'" stroke-width="8"/>'+
    '<path d="M-140 -10H140M-132 20H132M-124 50H124M-100 -40V96M-50 -40V104M0 -40V106M50 -40V104M100 -40V96" stroke="#7b4320" stroke-width="5" opacity=".7"/>'+
    '<path d="M-130 -40Q0 -200 130 -40" stroke="#c47e3a" stroke-width="14" fill="none"/><path d="M-130 -40Q0 -200 130 -40" stroke="'+ink+'" stroke-width="4" fill="none" opacity=".6"/>'+
    '<path d="M-160 -48H160V-28H-160Z" fill="#e7a85a" stroke="'+ink+'" stroke-width="7"/><path d="M-150 -38Q-60 -60 40 -40Q110 -30 150 -40" stroke="#fff4dc" stroke-width="8" fill="none"/>'
}

const bunRow=(prefix:string,y:number,scale:number,baked:boolean,x0=440,step=112)=>Array.from({length:6},(_,i)=>bun(prefix+i,x0+i*step,y,scale,baked)).join('')

/** One station's sprites; the scene animates them by name. */
export function stationArt(step:BakeStep) {
  switch(step) {
    case 'pour': return sp('bowl',720,470,500,140,250,70,bowlBack())+sp('level',720,480,400,400,200,200,batter(false),'-200 -200 400 400','bk-squash')+
      sp('bowl-front',720,470,500,260,250,20,bowlFront())+
      sp('sack',440,620,160,210,76,205,sack(),'0 0 160 210')+sp('jug',1010,620,200,180,60,168,jug(),'-60 0 200 180')+
      sp('egg0',1100,600,70,84,35,42,egg)+sp('egg1',1170,606,70,84,35,42,egg)
    case 'mix': return sp('bowl',720,470,500,140,250,70,bowlBack())+sp('batter',720,480,400,400,200,200,batter(true),'-200 -200 400 400','bk-squash')+
      sp('whirl',720,480,320,280,160,140,whirl(),'-160 -140 320 280','bk-squash')+
      sp('spoon',720,470,120,320,30,300,'<path d="M-28 -4C-67-21-56-77-15-70L51-243Q67-269 88-245Q94-238 85-217L16-57Q41-29 11 -2" fill="url(#bk-board)" stroke="#5c2c2a" stroke-width="8"/><path d="M-24-8Q-40-37-18-45Q9-50 6-19" fill="#ad592d"/>','-30 -300 120 320')+
      sp('bowl-front',720,470,500,260,250,20,bowlFront())
    case 'knead': return sp('dough',720,600,480,230,215,200,dough(),'-215 -200 480 230')
    case 'shape': return sp('sheet',720,600,700,80,350,40,'<path d="M-340 0Q-350 -30 -300 -34H300Q350 -30 340 0Q350 30 300 34H-300Q-350 30 -340 0Z" fill="url(#bk-flour)" stroke="#733731" stroke-width="7"/><path d="M-280 -14H260" stroke="#fffbda" stroke-width="8"/>','-350 -40 700 80')+
      sp('pin',720,560,520,80,260,40,'<rect x="-180" y="-26" width="360" height="52" rx="26" fill="#e7b46a" stroke="'+ink+'" stroke-width="7"/><rect x="-250" y="-12" width="72" height="24" rx="12" fill="#b47c46" stroke="'+ink+'" stroke-width="6"/><rect x="178" y="-12" width="72" height="24" rx="12" fill="#b47c46" stroke="'+ink+'" stroke-width="6"/><path d="M-160 -12H160" stroke="#fff4d0" stroke-width="7"/>','-260 -40 520 80')+
      bunRow('raw',610,.46,false)+bun('tiny',1120,616,.22,false)+
      sp('tool',720,420,120,200,60,180,stampTool(),'-60 -180 120 200')+
      stampIds.map((id,i)=>sp('disc'+i,500+i*110,300,140,140,70,70,disc(id),'-70 -70 140 140','bk-disc')).join('')
    case 'rise': return sp('tray',720,610,760,90,380,50,tray(),'-380 -50 760 90')+bunRow('risen',600,.56,false,425,118)+
      sp('towel',720,600,700,220,350,180,towel(),'-350 -180 700 220')
    case 'bake': return sp('oven',720,560,780,470,390,260,oven(),'-390 -260 780 470')+sp('fire',720,560,620,300,310,200,'<ellipse rx="300" ry="160" fill="url(#bk-fire)"/>','-310 -200 620 300','bk-add')+
      bunRow('oven-raw',650,.4,false,480,96)+bunRow('oven-baked',650,.4,true,480,96)+
      sp('door',720,720,620,300,310,290,ovenDoor(),'-310 -140 620 300')+
      sp('dial',720,262,160,200,80,100,dial(),'-80 -100 160 200')+sp('hand',720,262,30,60,15,48,hand,'-15 -48 30 60')+
      sp('bellows',1110,470,220,100,110,50,bellows(),'-110 -50 220 100')+
      sp('bell-glow',1040,300,320,320,160,160,'<circle r="160" fill="url(#bk-glow)"/>','-160 -160 320 320','bk-add')+
      sp('bell',1040,40,200,380,100,20,bell(),'-100 -280 200 380')
    case 'share': return ['joi','aron','gummi'].map(plate).join('')+
      Array.from({length:3},(_,i)=>bun('plate-bun'+i,[483,720,957][i],[530,590,530][i],.62,true)).join('')
  }
}
/** Buns that leave the oven and stay on the counter through the feast. */
export function frontArt() {
  return sp('basket',250,690,340,260,170,120,basket(),'-170 -150 340 260')+
    Array.from({length:6},(_,i)=>bun('fly'+i,0,0,.5,true)).join('')+bun('fly6',0,0,.27,true)+
    sp('gummi-hand',0,0,150,260,75,90,'<path d="M30 60Q70 120 80 170H-80Q-60 120 -30 60Z" fill="#24466b" stroke="'+ink+'" stroke-width="7"/>'+
      '<path d="M-34 60Q-52 10 -36 -30Q-28 -54 -6 -50Q0 -74 20 -66Q40 -60 38 -30Q54 -12 40 60Z" fill="url(#bk-skin)" stroke="'+ink+'" stroke-width="7"/><path d="M-40 54H44V74H-40Z" fill="#fffaf0" stroke="'+ink+'" stroke-width="6"/>','-75 -90 150 260')
}

/** A still of the current station, for previews and tests. */
export function activity(play:BakePlay) {
  return stationArt(play.page.step)
}
