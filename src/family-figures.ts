import { aronHead } from './aron-art'
import { joiHead } from './driver-art'
import { cream, group, ink, line, oval, path, rim, shape } from './driver-ink'
import type { StoryHero } from './story-controls'

// Aron Máni and Jói afi from top to toe, for the screen where one of them
// takes the wheel. Both stand on the same ground and are drawn to the same
// scale, so the boy of four comes up to his grandfather's chest: 117 and
// 175 centimetres. The heads are the ones from their cards.
export const heights:Record<StoryHero,number>={aron:117,joi:175}
export const unitsPerCm=2.2, ground=404, stage={width:240,height:420}
export const topOf=(who:StoryHero)=>ground-heights[who]*unitsPerCm

const part=(name:string,body:string)=>'<g class="fig-'+name+'">'+body+'</g>'
const limb=(colour:string,d:string,w:number)=>line(ink,d,w+6.5)+line(colour,d,w)
const hand=(skin:string,x:number,y:number,r:number)=>oval(ink,x,y,r+2.6)+oval(skin,x,y,r)
// Held up: a fist with the thumb in the air.
const thumb=(skin:string,x:number,y:number,r:number,side:1|-1)=>line(ink,'M'+(x-side*r*.5)+' '+(y-r*.4)+'V'+(y-r*2),r*1.45)+
  line(skin,'M'+(x-side*r*.5)+' '+(y-r*.4)+'V'+(y-r*2),r*.95)+hand(skin,x,y,r)+
  line(ink,'M'+(x-r*.1)+' '+(y-r*.25)+'h'+side*r*.8+'M'+(x-r*.1)+' '+(y+r*.3)+'h'+side*r*.75,1.7)

function wheel(x:number,y:number,r:number) {
  const circle=(stroke:string,w:number)=>'<circle r="'+r+'" fill="none" stroke="'+stroke+'" stroke-width="'+w+'"/>'
  return group('translate('+x+' '+y+')',part('wheel',
    line(ink,'M'+-r+' 1H'+r+'M0 0V'+r,15)+line('#8ea6c9','M'+-r+' 1H'+r+'M0 0V'+r,8.5)+
    circle(ink,16)+circle('#26344f',10)+
    '<path fill="none" stroke="#f0412c" stroke-width="10" d="M'+(-r*.26).toFixed(1)+' '+(-r*.966).toFixed(1)+'A'+r+' '+r+' 0 0 1 '+(r*.26).toFixed(1)+' '+(-r*.966).toFixed(1)+'"/>'+
    '<path fill="none" stroke="#7c93bd" stroke-width="2.2" d="M'+(-r*.98).toFixed(1)+' '+(-r*.42).toFixed(1)+'A'+(r+2.4)+' '+(r+2.4)+' 0 0 1 '+(-r*.4).toFixed(1)+' '+(-r*1.01).toFixed(1)+'"/>'+
    oval(ink,0,1,12.5)+oval('#ffce53',0,1,9.8)+path('#0c2037','M0 -5.6L1.9 -1.4L6.4 -1L3 2L4 6.6L0 4.2L-4 6.6L-3 2L-6.4 -1L-1.9 -1.4Z')))
}

function joi(drives:boolean) {
  const skin='#edac87', red='#e23a32', deep='#a3262f', slate='#25354a', denim='#38557d'
  const legs=shape(denim,'M75 240Q120 252 165 240L163 386H128L121 282L113 386H77Z',4)+
    path('#263c5c','M146 246L165 241L163 384H148Q156 310 146 246ZM107 384L116 290L121 284L113 384Z')+line('#6f8fbc','M84 256L86 372',2.6)
  const shoes=shape('#1c2636','M114 383V403H70Q62 403 64 394Q67 385 82 382Z',4)+shape('#1c2636','M127 383V403H171Q179 403 177 394Q174 385 159 382Z',4)+
    line(cream,'M70 401H112M129 401H171',3.4)
  const jacket=shape(red,'M86 133L104 124H136L154 133Q170 139 171 156L169 238Q120 250 71 238L69 156Q70 139 86 133Z',4.4)+
    path(deep,'M147 130L154 133Q170 139 171 156L169 238Q156 242 142 243Q156 190 147 130Z')+
    path(cream,'M69 176L171 176L170.5 189L69.5 189Z')+path('#c9b48f','M151 176H171L170.5 189H151Z')+
    shape(slate,'M70 229Q120 241 170 229L169 243Q120 255 71 243Z',3.4)+line(cream,'M120 160V232',2.4)+
    path('#ff8068','M78 146Q82 138 92 135L88 144Q80 150 77 168Z')
  const neck=shape('#cd7c5c','M103 112H138L141 136L121 156L100 136Z',3)
  const collar=shape(slate,'M99 122L121 156L112 168L88 136Z',3.2)+shape(slate,'M142 122L121 156L130 168L154 136Z',3.2)
  const cuff=(d:string)=>line(slate,d,22)
  const near=drives?limb(red,'M83 150Q50 172 55 202Q61 216 82 209',22)+cuff('M74 212L82 209')
    :limb(red,'M83 150Q44 176 54 206Q62 226 80 226',22)+cuff('M74 226L80 226')
  const far=drives?limb(deep,'M157 150Q190 172 185 202Q179 216 158 209',22)+cuff('M166 212L158 209')
    :limb(deep,'M157 150Q188 172 196 160Q203 150 202 138',22)+cuff('M202 146L202 140')
  const grip=drives?wheel(120,204,33)+hand(skin,88,206,10.5)+hand(skin,152,206,10.5):hand(skin,88,227,10)+thumb(skin,203,126,11.5,-1)
  const head=group('translate(43.2 14) scale(.64)',joiHead())
  return legs+shoes+neck+jacket+collar+part('arms',near+far+grip)+head
}

function aron(drives:boolean) {
  const skin='#fbcca6', blue='#0b62c4', deep='#063f8a', sky='#23cbf2', gold='#ffd543', navy='#26365c'
  const diamond=(x:number,y:number)=>path(gold,'M'+x+' '+(y-5)+'L'+(x+4.6)+' '+y+'L'+x+' '+(y+5)+'L'+(x-4.6)+' '+y+'Z')
  const legs=shape(navy,'M82 322Q120 332 158 322L157 378H124L120 346L116 378H83Z',3.8)+line('#4d6496','M91 334L92 366',2.4)+
    shape('#f0592e','M128 342L148 340L150 357L130 359Z',2.4)+line(cream,'M132 346L145 345M133 354L146 353',1.4)
  // Rubber boots, for puddles.
  const boot=(k:number)=>group('translate('+(k<0?240:0)+' 0) scale('+k+' 1)',shape('#f7c22f','M85 369H116V403H72Q63 403 65 393Q68 385 85 383Z',4)+
    path('#d3941b','M108 372H116V401H104Q110 386 108 372Z')+line('#fff0b4','M91 375V384',2.6)+line(ink,'M70 398H114',2.6))
  const jacket=shape(blue,'M99 254H141Q158 259 161 273L166 322Q120 335 74 322L79 273Q82 259 99 254Z',4)+
    path(deep,'M147 257Q159 262 161 273L166 322Q154 326 142 327.5Q152 292 147 257Z')+
    path(sky,'M79.5 271Q82 259 99 254H141Q158 259 160.5 271Q142 290 120 290Q98 290 79.5 271Z')+
    line(ink,'M80 272Q98 290.5 120 290.5Q142 290.5 160 272',2)+diamond(92,271)+diamond(107,279)+diamond(133,279)+diamond(148,271)+
    line('#7fe3ff','M76 315Q120 328 164 315',4.4)+line(gold,'M120 292V326',2.4)
  const neck=shape('#eba684','M108 244H133L136 260Q120 270 104 260Z',2.6)
  const collar=shape(navy,'M103 250Q98 256 99 262L119 276L122 268Q108 262 107 252Z',2.6)+shape(navy,'M137 250Q142 256 141 262L121 276L119 268Q133 262 133 252Z',2.6)
  const near=drives?limb(blue,'M88 270Q62 284 66 302Q70 311 88 307',17)+line(navy,'M82 309L87 307.5',17)
    :limb(blue,'M88 270Q64 284 62 306',17)+line(navy,'M62.4 302L62 307',17)
  const far=drives?limb(deep,'M152 270Q178 284 174 302Q170 311 152 307',17)+line(navy,'M158 309L153 307.5',17)
    :limb(deep,'M152 270Q182 270 189 240',17)+line(navy,'M188 245L189.6 239',17)
  // The helper's spanner is nearly as long as his arm.
  const spanner=group('translate(60 318) rotate(14)',line(ink,'M0 -8V36',12.5)+line('#b9c9dc','M0 -8V36',7)+
    shape('#b9c9dc','M-10 -26L-4 -21V-13H4V-21L10 -26Q14 -12 5 -4H-5Q-14 -12 -10 -26Z',2.8)+oval(ink,0,38,8.6)+oval('#b9c9dc',0,38,6)+oval(ink,0,38,2.6))
  const grip=drives?wheel(120,303,27)+hand(skin,93,304,8.6)+hand(skin,147,304,8.6)
    :spanner+hand(skin,61,317,8.8)+thumb(skin,191,228,9.6,-1)
  const head=group('translate(52.6 146.2) scale(.56)',aronHead())
  return legs+boot(1)+boot(-1)+neck+jacket+collar+part('arms',near+far+grip)+head
}

const frame=(view:string,body:string)=>'<svg xmlns="http://www.w3.org/2000/svg" viewBox="'+view+'" aria-hidden="true" focusable="false" stroke-linejoin="round" stroke-linecap="round">'+body+'</svg>'
const figures={joi,aron}
export function familyFigure(who:StoryHero,drives:boolean) {
  return frame('0 0 '+stage.width+' '+stage.height,
    '<ellipse class="fig-shade" cx="120" cy="'+(ground+1)+'" rx="'+(who==='joi'?74:62)+'" ry="10" fill="#030a18" opacity=".5"/>'+
    part('body',figures[who](drives)))
}

// A handprint in wet paint, the big hand and the little one.
const print=(colour:string,x:number,y:number,k:number)=>group('translate('+x+' '+y+') scale('+k+')',
  line(colour,'M-5 1L-8 -6.5M-1.8 -1L-2.8 -10M1.8 -1L2.6 -9.6M5 1L7.6 -5.6',3.5)+line(colour,'M4 6.5L10.4 2',3.7)+oval(colour,0,4.6,6.6,5.9))

// The board in the farmyard where everybody at Brekka is measured. The two
// notches are cut at their real heights, and each has its owner's hand beside it.
export function heightRule() {
  const y=(cm:number)=>ground-cm*unitsPerCm
  const marks=Array.from({length:18},(_,i)=>(i+1)*10).map(cm=>line('#5b3315','M22 '+y(cm)+'H'+(cm%50?33:42),cm%50?2.4:3.6)).join('')
  const notch=(cm:number,fill:string,side:1|-1,size:number)=>{
    const at=y(cm), x=side>0?50:14, h=14.5*size, w=(k:number)=>x+side*k
    return line('#fff3cf','M18 '+at+'H46',3.4)+shape(fill,'M'+x+' '+at+'L'+w(12)+' '+(at-h)+'H'+w(14+36*size)+'V'+(at+h)+'H'+w(12)+'Z',2.8)+
      print(side>0?'#0a4a63':'#8a3d10',w(12+18*size),at+.4,1.12*size)
  }
  return frame('-48 0 160 420',
    '<ellipse cx="32" cy="'+(ground+1)+'" rx="40" ry="8" fill="#030a18" opacity=".45"/>'+
    shape('#b9793c','M16 404V8L32 -2L48 8V404Z',4)+path('#8f5626','M40 4L48 8V404H40Z')+path('#dda260','M19 10L24 7V402H19Z')+
    line('#8f5626','M31 40Q28 90 32 130M34 190Q31 240 35 290M29 320Q32 350 30 392',1.8)+marks+
    '<g class="rule-joi">'+notch(heights.joi,'#ffce53',-1,1)+'</g><g class="rule-aron">'+notch(heights.aron,'#4fe3ee',1,.7)+'</g>')
}

const width=(el:Element)=>el.getBoundingClientRect().width||1
// The wheel leaves one pair of hands, turns over in the air and is caught by
// the other. The one who caught it jumps. Returns when it lands, in ms.
export function tossWheel(to:Element,from:Element) {
  const wheel=to.querySelector<SVGGElement>('.fig-wheel'), body=to.querySelector('.fig-body')
  if(!wheel||typeof wheel.animate!=='function')return 0
  const a=from.getBoundingClientRect(), b=to.getBoundingClientRect(), k=stage.width/width(to), dx=(a.left-b.left)*k
  const up=(Number(to.getAttribute('data-star')==='aron')*2-1)*96
  const land=620, spin=Math.sign(-dx)||1, frames:Keyframe[]=[]
  for(let i=0;i<=16;i++) {
    const t=i/16, x=dx*(1-t), y=-up*(1-t)-4*150*t*(1-t)
    frames.push({transform:'translate('+x.toFixed(1)+'px,'+y.toFixed(1)+'px) rotate('+(spin*-540*(1-t)).toFixed(0)+'deg)',offset:t})
  }
  wheel.animate(frames,{duration:land,easing:'linear'})
  body?.animate([{transform:'none'},{transform:'translateY(5px) scale(1.05,.94)',offset:.2},{transform:'translateY(-30px) scale(.97,1.05)',offset:.5},{transform:'translateY(3px) scale(1.04,.95)',offset:.78},{transform:'none'}],
    {duration:560,delay:land-40,easing:'ease-in-out'})
  return land
}
