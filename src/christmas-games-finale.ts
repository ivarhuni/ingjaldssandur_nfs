import { tr } from './i18n'
import { christmasChoir, christmasInk } from './christmas-games-choir'
import { christmasRounds, type ChristmasActivity } from './christmas-games'

type Art=ReturnType<typeof christmasInk>
const navy='#10213e', ice='#b7f5ff', white='#fffdeb', gold='#ffce65'
const tau=Math.PI*2
const shapes=[
  'M0-57L17-18L58-17L25 9L35 51L0 27L-35 51L-25 9L-58-17L-17-18Z',
  'M0-25C29-69 74-36 48 7Q38 25 0 51Q-42 23-49 6C-74-39-27-67 0-25Z',
  'M0-59L-37-14H-21L-47 13H-31L-54 39H-10V54H10V39H54L30 13H47L21-14H37Z',
  'M9-55C-17-10 13 13 54 9A54 54 0 1 1 9-55Z',
  'M-10-42Q-10-59 0-59Q10-59 10-42C45-34 23-3 48 17Q58 33 39 33H-39Q-58 33-48 17C-23-3-45-34-10-42ZM-17 39H17Q14 54 0 54Q-14 54-17 39Z',
  'M0-12Q-21-67-45-44Q-57-26-32-17H-54V6H-46V49H46V6H54V-17H32Q57-26 45-44Q21-67 0-12ZM-11-19Q-22-44-33-36Q-40-27-11-19ZM11-19Q40-27 33-36Q22-44 11-19Z',
  'M-29 29L-47 2Q-57-13-48-20Q-38-28-24-11L-24-27C-24-68 41-67 41-27L39 3Q36 23 26 29ZM-35 36H32V55H-35Z',
  'M0-59L12-23L39-41L30-13L58 0L30 13L39 41L12 23L0 59L-12 23L-39 41L-30 13L-58 0L-30-13L-39-41L-12-23Z',
] as const
const colors=['#ffe575','#ff86a0','#72f6bc','#ffdfa0','#ffab63','#70e7ff','#ccabff','#fff7bd']
const points=[[88,233],[908,225],[190,185],[819,172],[286,142],[720,139],[381,120],[617,120]]

function sky(a:Art,time:number,earned:number,seed:number){
  const {c,cut,line,oval,gradient,glow,star}=a
  c.fillStyle=gradient(0,348,'#0e1535','#163262','#156183','#92cfcf')
  c.fillRect(0,0,1000,600)
  // The light curtain brightens as more cut-outs reach the sky.
  c.save()
  c.globalAlpha=.38+.066*earned
  const veil=gradient(46,271,'#57d9fd00','#58f2d6ac','#85ffbb43','#a3f6ff00')
  for(let i=0;i<3;i++) {
    c.translate(0,8)
    c.fillStyle=veil
    c.beginPath()
    for(let x=0;x<=1000;x+=10) {
      const y=125+49*Math.sin(x*.008+time*.34+i*.21)+17*Math.sin(x*.024-time*.28+i*.29)
      c.lineTo(x,y)
    }
    c.lineTo(1000,0)
    c.lineTo(0,0)
    c.fill()
  }
  c.fillStyle=gradient(-96,0,'#82ffcf00','#78ffd926')
  for(let i=0;i<148;i++) {
    const x=i*6.8,y=138+52*Math.sin(x*.008+time*.34)+22*Math.sin(x*.024-time*.28)
    c.translate(x,y)
    c.fillRect(0,-96,3+2*Math.sin(time+i),96)
    c.translate(-x,-y)
  }
  c.restore()
  for(let i=0;i<106;i++){
    const x=(i*179+seed*67)%1000,y=(i*i*71.3+seed*101)%270
    const radius=1.26+Math.sin(i*2.2+time*1.85)
    if(i%7)oval('#bcdeffbd',x,y,radius*.65)
    else star(white,x,y,radius*2.1)
  }
  // An imagined paper theatre, with the last winter light on the terraces.
  cut('#83c2d6','M0 244L97 237L140 258L234 194L304 190L427 253L591 264L707 216L830 236L946 187L1000 200V400H0Z')
  cut('#3d6d99','M0 262L98 251L150 270L231 206L276 201L246 215L297 208L392 256L503 292L624 255L704 231L792 256L940 201L977 202L917 230L1000 207V381H0Z')
  cut('#22476f','M0 265L126 289L200 259L264 274Q469 334 696 273L754 268L803 283L1000 229V353H0Z')
  cut(gradient(300,405,'#488cab','#70b5cf','#347a9e'),'M0 301Q532 309 1000 296V435H0Z')
  c.fillStyle='#b2e6f752'
  for(let i=0;i<34;i++)c.fillRect((i*167+time*5)%1040-36,308+(i%11)*5,18+i%7*9,1.7)
  cut('#d5edf9','M0 341Q185 378 370 352Q611 342 720 328L1000 288V504H0Z')
  cut('#91b6d7','M0 371Q266 357 392 380Q739 417 1000 338V522H0Z')
  for(let i=0;i<4;i++) {
    c.save()
    c.translate(688+76*i,343-i*11)
    c.scale(i===2?1.12:.88,i===2?1.12:.88)
    cut('#f0e3c6','M-28 0V-34L-8-51L29-33V0Z')
    cut('#778ca3','M-8-51L29-33V0H-8Z')
    cut(i%2?'#ac4146':'#264760','M-36-32L-10-57H18L38-31H6L-10-48L-27-32Z')
    line(ice,5,'M-34-34L-11-57H18L38-33')
    for(const x of [-22,-1,15]){
      const on=earned>=i*2+1
      if(on)glow('#ffd9678f',x+5,-15,21)
      c.fillStyle=on?'#ffe890':navy
      c.fillRect(x,-22,9,13)
    }
    c.restore()
  }
  cut('#ddf4fe','M0 385Q91 352 204 388Q374 424 626 385Q830 333 1000 341V600H0Z')
  cut(gradient(391,593,'#b8cfe8','#7ca1c8','#3b5987'),'M0 398Q191 386 377 414Q600 425 781 394Q908 376 1000 390V600H0Z')
  line('#edffff',8,'M0 393Q191 381 377 409Q600 420 781 389Q908 371 1000 385')
  for(let i=0;i<65;i++)oval('#e3f9ffb0',(i*173+Math.sin(time+i)*13+36)%1000,(i*191+time*(7+i%5))%493,1+i%3*.54)
}

function fox(a:Art,time:number,joy:number){
  const {c,cut,line,oval,star}=a
  c.save()
  c.translate(197,435)
  oval('#46749d8c',-23,17,122,12)
  c.save()
  c.rotate(Math.sin(time*2.3)*.067+joy*.44)
  cut('#b1d3eb','M-18 8Q-87 28-135-19Q-166-50-135-94Q-113-37-52-45L4-19Z',5)
  cut(white,'M-17 0Q-103 14-140-57L-135-91Q-109-36-51-43L-4-16Z')
  cut('#334565','M-143-46Q-152-72-135-92Q-128-65-106-57L-122-60L-117-51L-137-58Z')
  c.restore()
  cut(white,'M-53 7C-88-31-43-95 5-86Q45-80 38 1Q17 19-53 7Z',5)
  cut('#91bddf','M-41 5Q-61-11-45-41Q-23-17 1-8L22-1Z')
  for(const x of [-10,28]){
    oval(navy,x,11,21,10)
    oval(white,x,8,18,9)
  }
  c.save()
  c.translate(3,-83-joy*18)
  c.rotate(-.07+.045*Math.sin(time*1.83)-.17*joy)
  cut('#a0344b','M-49 26Q0 50 44 24L45 42L-21 64L-62 95L-73 75L-39 54Z',4)
  cut('#f55043','M-51 28Q6 53 43 24L45 42Q-12 77-53 44ZM-15 54L-67 72L-57 86Z')
  line(gold,5,'M-51 70L-44 77M-61 71L-54 82')
  cut(white,'M-55-15L-66-69Q-63-86-13-43L17-48Q60-88 61-62L58-18Q67 8 84 13Q61 46 12 44Q-65 42-63 6Z',5)
  cut('#ff9a89','M-54-59Q-34-55-26-37L-47-23ZM33-43L54-65L50-30Z')
  cut('#aacfe8','M-59-9L-31-18L-9-30L-12-13L17-27L10-9Q-26-6-30 22L-48 18L-38 31Q-61 23-59-9Z')
  if(joy>.3)line(navy,5,'M-10-3Q-3-13 5-4M38-12Q47-20 51-12')
  else for(const x of [-1,44]){
    const y=x<0?-4:-11
    oval(navy,x,y,7,10)
    oval(white,x+2,y-4,2.5)
  }
  oval('#ff9c8b',-18,13,10,5)
  oval(navy,70,6,13,8,.27)
  line(navy,3,'M24 18Q38 35 53 16')
  star(gold,18,54,12,0,5,.55)
  if(joy>.05)star(white,73,-49,14*joy,.3)
  c.restore()
  c.restore()
}

function birds(a:Art,time:number,joy:number) {
  const {c,cut,line,oval}=a
  for(let i=0;i<2;i++){
    c.save()
    c.translate(786+89*i,445+i*13)
    if(i)c.scale(.74,.74)
    oval('#4280a683',6,8,49,9)
    c.translate(0,-joy*(i?45:31))
    c.rotate(.06*Math.sin(time*2+i))
    line(navy,5,'M-10-18V4L-21 5M12-18V3L1 5')
    cut('#435479','M12-23L58-49L50-20L18-5Z',4)
    oval(navy,-2,-36,42,37)
    oval(white,-2,-36,39,34)
    cut(i?'#6d91a9':'#314062','M-40-47Q-25-83 8-67L30-51Q-3-64-15-41Z')
    oval(navy,-23,-44,5,6)
    oval(white,-24,-46,1.7)
    cut(gold,'M-38-39L-58-33L-39-27Z',3)
    oval('#f79279',-19,-29,7,4)
    c.save()
    c.translate(7,-39)
    c.rotate(-joy*1.12)
    cut('#587297','M-4-4Q4-23 24-10L48 11Q12 28-4-4Z',4)
    line(ice,3,'M11-2L22 8M18-6L31 4')
    c.restore()
    c.restore()
  }
}

function lantern(a:Art,time:number,shape:number,phase:number,hit:number){
  const {c,cut,line,oval,glow,star,gradient}=a
  const ready=phase>=.38&&phase<=.62
  const t=Math.max(0,Math.abs(.5-phase)-.12)/.38
  const grow=1-t*t*(3-2*t)
  const bright=hit>0?1:grow
  const sigil=shapes[shape]
  const brass=c.createLinearGradient(-134,0,134,0)
  const reflection=['#924326','#ffc461','#fff8cd','#d8893a','#a94929','#ffda81','#8c392b']
  reflection.forEach((p,i)=>brass.addColorStop(i/6,p))
  c.save()
  c.translate(500,334)
  oval('#345f85ae',0,139,183,18)
  glow('#ffd6858c',0,75,204)
  // The handle, punched metal cap and enamel base surround the glass.
  line(navy,19,'M-92-114C-117-249 117-249 92-114')
  line(brass,10,'M-92-114C-117-249 117-249 92-114')
  cut('#203b54','M-103-113H103L116 113H-116Z',9)
  cut(gradient(-102,96,'#68608c','#303969','#568399'),'M-99-96H99L104 101H-104Z',4,'#cb8256')
  c.save()
  c.globalAlpha=.16+.66*bright
  glow('#ffd56d',0,2,154)
  c.restore()
  line('#e7fbff74',6,'M-85-64L-87 2M-87 17L-88 38M80-4L84 63')
  for(const s of [1,-1]){
    c.save()
    c.scale(s,1)
    cut(brass,'M96-96L108-103L119 102L103 104Z',5)
    line(navy,12,'M103-68Q144-78 140-47L147 54Q150 76 113 74')
    line(brass,5,'M103-68Q144-78 140-47L147 54Q150 76 113 74')
    c.restore()
  }
  cut('#264861','M-127-101L-104-118L-57-146L-40-164H40L57-146L104-118L127-101Z',6)
  cut(brass,'M-82-124L-51-150H51L82-124Z',5)
  for(let i=-3;i<=3;i++)star(navy,i*17,-136,6,0,4,.5)
  cut(brass,'M-129-110H129L126-91H-126Z',6)
  line(white,3,'M-114-104H111')
  cut('#28445e','M-128 98H128L109 118L133 136H-133L-109 118Z',6)
  cut(brass,'M-128 93H128L119 108H-119ZM-127 124H127L137 140H-137Z',5)
  oval(navy,0,116,26,22)
  oval(brass,0,116,21,18)
  star(white,0,116,12,0,5,.52)
  c.save()
  const scale=hit>0?1+.08*Math.sin(hit*Math.PI*3):.19+.81*grow
  c.scale(1.19,1.19)
  cut('#192744db',sigil,6,navy)
  line(ice,3.7,sigil)
  c.save()
  c.scale(scale,scale)
  if(ready||hit>0)glow('#fffbbaa6',0,0,88)
  cut(ready||hit>0?white:colors[shape],sigil,3.6,gold)
  c.restore()
  if(ready||hit>0)for(let i=0;i<7;i++) {
    const angle=i*tau/7+.1*Math.sin(time*1.5)
    star(white,65*Math.cos(angle),68*Math.sin(angle),5.4+Math.sin(time*5+i)*2)
  }
  c.restore()
  c.restore()
}

const starlight:ChristmasActivity['draw']=(ctx,time,round,phase,hit,seed=0)=>{
  const a=christmasInk(ctx)
  const {c,cut,glow,star}=a
  c.save()
  c.lineJoin=c.lineCap='round'
  if(!time&&hit>0)hit=1
  const shift=(seed>>>0)%8
  const joy=Math.sin(Math.PI*hit)**2
  const caught=hit>0
  const earned=round+Number(caught)
  sky(a,time,earned,shift)
  const shape=(shift+round)%shapes.length
  if(caught) {
    c.save()
    c.globalAlpha=joy
    const beam=a.gradient(116,318,'#fff7b908','#ffdc7496')
    cut(beam,'M476 290L55 63H942L524 290Z')
    c.restore()
  }
  for(let i=0;i<earned;i++) {
    const id=(i+shift)%8
    const [x,y]=points[i]
    const t=i===round?1-(1-Math.min(1,hit*1.48))**3:1
    c.save()
    c.translate(500+(x-500)*t,306+(y-306)*t-69*Math.sin(Math.PI*t))
    const pulse=1+.06*Math.sin(time*2+i)+joy*(round===7?.33:.085)
    glow(colors[id]+'99',0,0,63*pulse)
    c.rotate(.09*Math.sin(1.65*time+i))
    const s=(.65-.24*t)*pulse
    c.scale(s,s)
    cut(colors[id],shapes[id],5,white)
    c.restore()
  }
  fox(a,time,joy)
  birds(a,time,joy)
  lantern(a,time,shape,phase,hit)
  // A final harmony of eight little constellations, then a steady glow.
  if(caught)for(let j=0;j<(round===7?8:1);j++){
    const [x,y]=points[round===7?j:round]
    for(let k=0;k<9;k++){
      const angle=k*tau/9+.23*j,r=(18+hit*69)*(k%2?.8:1)
      star(k%2?white:gold,x+Math.cos(angle)*r,y+Math.sin(angle)*r+12*hit,joy*(k%2?9:6),angle)
    }
  }
  c.restore()
}

export function finaleGame(stop:2|3):ChristmasActivity {
  return stop===2?{
    title:tr('Conduct the choir','Stjórnaðu kórnum'),
    helper:tr('Honk and the choir sings','Flautaðu, kórinn syngur'),
    job:'conduct',total:christmasRounds,draw:christmasChoir,
  }:{
    title:tr('The starlight lantern','Stjörnuljósið'),
    helper:tr('Fill the lantern with light','Fylltu luktina af ljósi'),
    job:'hold',total:christmasRounds,draw:starlight,
  }
}
