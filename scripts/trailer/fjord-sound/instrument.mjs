// Meter each acoustic layer before the music and the final gain ride.
import {hz,block,actorRows,clamp,smooth,color} from './geometry.mjs'
const db=x=>x?+(10*Math.log10(x)).toFixed(2):null
function interp(y,i){
 const k=Math.floor(i),z=i-k,a=y[k-1],b=y[k],c=y[k+1],d=y[k+2]
 return b+.5*z*(c-a+z*(2*a-5*b+4*c-d+z*(3*(b-c)-a+d)))
}
function rand(seed){
 return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/2147483648)-1
}
export function renderActor({s,v,data,scene,poses,j,output,from,to,proof}){
 const {rows,stats}=actorRows(v,s,scene,poses,j)
 const origin=(s.startTick-v.first)*400,offset=s.firstFrame*block,len=s.count*block
 const read=(ch,k)=>interp(data,ch*v.n+k)
 const river=s.camera==='river',wet=v.sky==='rain',stage=v.layout.stage
 const [gain,loGain,hiGain,focus,loHz,hiHz]=color[stats.id]
 const lowCoeff=1-Math.exp(-2*Math.PI*loHz/hz),highCoeff=1-Math.exp(-2*Math.PI*hiHz/hz)
 const noise=rand(20470+113*s.i+29*j)
 const sum={power:0,mechanical:0,scape:0,rail:0,tyres:0,wake:0,deck:0,total:0}
 let lo=0,hi=0,motor=0,air=0,wall=0,rumble=0,foam=0,hiss=0
 const surface=[0,0],spray=[0,0],intake=[0,0],taps=[0,0]
 const note=proof.joints.filter(q=>q.shot===s.i).map(q=>Object.assign(q,{idx:Math.round(q.seconds*hz),peakAbs:0,peakMs:null}))
 // Boundary overlap follows the previous/next shot. Camera changes share
 // the identical phase while a jump to a new race uses a separate fade.
 const start=Math.max(-offset,-from,2-origin),end=Math.min(len+to,(output.length>>1)-offset)
 let hitIndex=0
 for(let i=start;i<end;i++){
  const o=i+offset
  const f=Math.max(0,Math.min(s.count-1,i/block)),k=f|0,z=f-k
  const a=rows[k],h=rows[Math.min(k+1,s.count-1)]
  const t=p=>a[p]+z*(h[p]-a[p])
  const d=t('d'),front=t('front'),rear=t('rear'),centre=(front+rear)*.5
  const w=(from?smooth((i+from)/(2*from)):smooth(i/1800))*(to?smooth((len+to-i)/(2*to)):smooth((len-i)/3500))
  let amp=w*t('amp')
  const pos=origin+i-t('delay'),filter=t('filter')
  if(pos<1||pos>=v.n-2)continue
  motor+=filter*(read(j?j+7:13,pos)-motor)
  lo+=lowCoeff*(motor-lo)
  hi+=highCoeff*(motor-hi)
  const shade=gain*(motor+loGain*lo*(1.21-.36*t('view'))+hiGain*(motor-hi)*(.87+.41*t('view')))
  const pressure=t('wake')
  const white=noise()
  rumble+=.021*(white-rumble)
  foam+=.30*(white-foam)
  hiss+=.71*(white-hiss)
  if(j){
    const pass=.43*rumble+.11*foam
    for(let c=0;c<2;c++){
      const p=Math.sqrt(1+(c*2-1)*.92*centre)
      const shock=p*pressure*w*pass
      const y=p*amp*shade+shock
      output[o*2+c]+=y;sum.total+=y*y;sum.wake+=shock*shock
    }
    continue
  }
  const vroom=shade*t('vocal')
  air+=filter*(read(14,pos)-air)
  const wind=read(6,pos),slide=read(7,pos)
  const reflection=t('tight'),pulse=t('pulse'),side=t('side')
  const early=pos>3800?read(13,pos-2*t('depth')*hz/343):0
  wall+=.030*(early-wall)
  const slap=(early-.82*wall)*reflection*(.23+.22*pulse)+wind*(.22*reflection+.48*pulse)
  const grit=t('grit'),gust=t('wind'),direct=t('direct'),mechanical=air*focus*t('air')
  // Low-frequency tyre pressure, fine spray and a delayed tail panned
  // behind the rear contact. Rain retains the game's roof and glass layers.
  const rate=t('rush')
  const water=wet?.105*rate*(hiss-.53*foam):0
  const skim=(v.gravel?.056:.081)*rate*(foam-.54*rumble)
  const airPulse=(.55*rumble+.115*foam)*pressure
  const deck=stage?read(15,pos):0
  let contact=0
  for(let c=0;c<2;c++){
    const sign=2*c-1,center=Math.sqrt(1+sign*.9*centre),bonnet=Math.sqrt(1+sign*.92*front),pipe=Math.sqrt(1+sign*.92*rear)
    const direction=direct*bonnet+(1-direct)*pipe
    const dry=amp*vroom*direction
    const piston=amp*mechanical*bonnet
    const rail=amp*slap*Math.sqrt(1+sign*.79*side)
    const dust=v.gravel&&!stage?read(11+c,pos)*grit:0
    const rough=read(c,pos)*(river?1.22:1.07)+dust+slide*(v.gravel?.53:.92)+wind*gust
    const eddy=pos>505?read(6,pos-(c?211:431))*(.18+.16*reflection):0
    spray[c]+=(.31+.08*c)*(noise()-spray[c])
    const splash=water+rate*(wet?.086:.027)*spray[c]
    surface[c]+=(.86*filter)*(rough+eddy+skim-surface[c])
    const tyres=amp*(center*surface[c]+pipe*splash)
    const scape=w*((wet?.92*read(4+c,pos):0)+.72*read(2+c,pos))
    const whoosh=amp*center*airPulse
    let shadow=0,tap=0
    if(pos>3700){
      const time=c?1827:2841
      shadow=amp*read(13,pos-time)*(river?.17:stage?.125:.063)
      intake[c]+=.205*(shadow-intake[c])
      shadow=intake[c]
      if(stage)tap=amp*center*(1.48*deck+.245*read(15,pos-time))
    }
    const y=dry+piston+rail+tyres+whoosh+scape+shadow+tap
    output[2*o+c]+=y
    contact+=.5*tap
    sum.power+=dry**2;sum.mechanical+=piston**2;sum.rail+=rail**2;sum.tyres+=tyres**2;sum.wake+=whoosh**2;sum.scape+=scape**2;sum.deck+=tap**2;sum.total+=y*y
  }
  if(hitIndex<note.length){
    const hit=note[hitIndex]
    if(o>=hit.idx&&o<hit.idx+block&&Math.abs(contact)>hit.peakAbs){
      hit.peakAbs=Math.abs(contact);hit.peakMs=1000*(o/hz-hit.seconds)
    }
    if(o>=hit.idx+block)hitIndex++
  }
 }
 stats.levels=Object.fromEntries(Object.entries(sum).filter(([k,v])=>v).map(([k,v])=>[k,db(v/(len*2))]))
 return stats
}
