import assert from 'node:assert/strict'
import {cuts,duration,mode,field,gust,voice,metal,thud,burst,sampleRate,tau,noise,smooth,mix,db} from './studio.mjs'
import {play,plateSpeeds,plateWeather} from './telemetry.mjs'
import {drive,shift,stack} from './engine.mjs'
import {rolling,downpour,shore} from './surface.mjs'

const edits=new Map(cuts.map(([at,key,car],i)=>[key,{key,at,car,length:(cuts[i+1]?.[0]??duration)-at}]))
export const cues=[]
function cue(name,at,meta={}){cues.push({name,at,sample:Math.round(at*sampleRate),...meta})}
const arc=(from,to)=>(t,p)=>mix(from,to,smooth(p))
const fleet=['massey-rod','massey-rally','massey','massey-super','massey-max']

// Pull the wind back in the two landscape shots. Let the first lamp
// clicks and each engine rev cut through the music.
export function envelope(t) {
  const fall=(a,b)=>smooth((t-a)/.47)*smooth((b-t)/.47)
  const grid=smooth((t-81.12)/1.37)*smooth((92.45-t)/.46)
  // Keep the grass under the farmhouse piano phrase, then release
  // the surf as the final notes recede.
  const home=smooth((t-92.4)/.83)*smooth((97.15-t)/1.95)
  return db(3.65*grid-4.7*fall(4.8,7.06)-4.5*fall(28.8,31.62)-4.8*home)
}

// An editorial pan can enlarge the arc of a moving camera. The gearbox,
// wheel speed and deck crossings all come from the fixed-step take itself.
function race(key,gain,from,to,options={}){
  const shot=edits.get(key),{at,car,length}=shot
  const {site,tick,rpm,speed,deck,changes,boost,launch,range}=play(shot)
  const surface=options.surface??(site==='airport'?'paved':'gravel')
  const scope={at:at-.055,length:length+.14}
  const pan=arc(from,to)
  const tractor=car.startsWith('massey')
  cue('race '+key,at,{car,site,tick,surface,firstRpm:rpm[0][1],lastRpm:rpm.at(-1)[1]})
  drive(car,scope.at,scope.length,rpm,gain,{pan,range})
  rolling(scope.at,scope.length,options.grit??gain+2.7,surface,{speed,pan,tractor,range,slip:options.slip??0})
  for(const t of changes){
    cue('shift '+car,t)
    if(range[Math.round((t-at)*60)]<20)shift(t,(from+to)*.5,tractor)
  }
  for(const t of boost){
    cue('intake '+car,t)
    burst(t,.64,-21,from,1740,.83,.058)
  }
  for(const {when,force,rear} of deck){
    // The four muted seams are gated to the actual 624 take. The same
    // distance on a circuit never fires a bridge noise.
    cue(rear?'rear axle at Áin':'front axle at Áin',when)
    thud(when,-23+force*(rear?2:3),rear?.15:-.12,rear?98:124,.155)
    burst(when,.117,-26,rear?.27:-.13,650,.86,.005)
  }
  return launch
}

function moving(key,rpm,gain,speed,surface,pan=0,slip=0) {
  const {at,car,length}=edits.get(key)
  cue('on location '+key,at,{car,surface})
  drive(car,at-.052,length+.12,rpm,gain,{pan})
  rolling(at-.028,length+.1,gain+3.3,surface,{speed,pan,tractor:car.startsWith('massey'),slip})
}

function ignition(){
  cue('CX-30 ignition',.31)
  metal(.302,-19,-.23,1.21,.52)
  let phase=0
  const teeth=mode(974,1.36),tension=mode(206,.76)
  voice(.318,.69,-14,(t,p)=>{
    const n=noise()
    phase+=tau*(96+134*p+18*Math.sin(t*61))/sampleRate
    return (.31*Math.sin(phase)+.18*Math.sin(phase*3.12)+1.48*teeth(n)+1.96*tension(n))
      *(.68+.33*Math.sin(phase*.089))
  },{pan:.09,attack:.057,release:.22})
  drive('cx30',.64,1.11,[[0,486],[.21,1810],[.36,1100],[.84,3570],[1.1,2110]],
    -14,{pan:arc(-.18,.34),attack:.19,release:.22})
}

function reveal(){
  for(const [i,id] of fleet.entries()){
    const {at,length}=edits.get('light-up')
    const t=at+i*length/fleet.length,pan=(i-2)*.366
    cue('lamp '+id,t)
    metal(t,i===0?-19.6:i===4?-20:-22.3,pan,1.55+.067*i,.46)
    metal(t+.041,-28.7,pan,.83,.31)
    burst(t+.001,.13,-24.7,pan,2360,1.4,.0025)
    drive(id,t+.09,at+length-t,[[0,1150],[.24,2410],[.77,2270],[1.85,3260],[4.12,3020]],
      -27.2-.64*Math.abs(i-2),{pan,attack:.18,release:.27})
  }
  gust(3.91,1.18,-16,-.43,.66,.79)
  // Two beats at each moving rear axle. Vary exhaust weight and throttle
  // timing as the camera comes close enough to hear the short stack.
  const portraits=[
    ['volvo',1450,2630,.49],['massey',1980,3260,.65],['lancer',1520,3770,.33],
    ['rover',1250,2150,.29],['massey-rod',2770,4130,.76],['cx3',1470,2840,.49],
    ['legacy01',1380,3190,.28],['corolla',1430,2640,.66],['massey-rally',2540,4070,.38],
    ['legacy03',1720,3560,.55],['cx30',1280,3700,.72],
  ]
  for(const [i,[id,idle,peak,apex]] of portraits.entries()){
    const {at,car,length}=edits.get('plate-'+i)
    assert.equal(id,car)
    const direction=i%2===0?1:-1
    cue('plate '+id,at)
    drive(id,at-.047,length+.12,[[0,idle],[apex,peak],[apex+.34,idle*1.34],[length+.13,idle]],
      i===10?-14.6:-16.3,{pan:arc(i===10?0:.26*direction,-.32*direction),attack:.098,release:.127})
    rolling(at-.04,length+.11,-25,plateWeather[i]==='rain'?'wet':'gravel',{speed:plateSpeeds[i],tractor:id.startsWith('massey')})
    if(id.startsWith('massey'))stack(id,at-.02,length+.06,
      [[0,idle*.48],[apex,peak*.55],[length,idle*.67]],-16,.19*direction)
  }
}

export function render(){
  assert.equal(cuts.at(-1)[0],duration)
  for(const [key,at] of Object.entries({ignition:0,'light-up':1.8,homestead:4.8,departure:7.2,
      whiteout:16.8,switchback:19.2,crossing:21,headland:28.8,runway:34.2,ring:37.8,arena:40.2,
      'plate-0':43.2,stalk:48,slingshot:54.6,heritage:60,red:67.2,line:69.6,highland:72,'sea-drift':77.4,
      grid:81,start:82.8,roof:92.4,'last-light':94.8})){
    assert.equal(edits.get(key).at,at,'Review sync for '+key)
  }
  field(0,8.39,-21.1,'wind',.24)
  ignition()
  reveal()
  field(4.63,5.64,-20.2,'grass',.62)
  gust(5.55,1.93,-18.8,.27,-.53,1.2)
  race('departure',-15.5,.44,-.25)
  race('meeting',-16.3,-.13,.17)
  field(11.6,5.12,-21.4,'grass')
  race('estate',-16.3,.31,-.46)
  race('ridge',-16.7,-.31,.32)
  field(16.14,6.09,-18.7,'wind',1.68)
  gust(16.09,2.05,-16.1,-.61,.74,1.48)
  race('whiteout',-16.3,.34,-.25,{surface:'snow'})
  race('switchback',-16.7,-.27,.26,{surface:'snow',slip:.27})
  downpour(20.76,8.81,-17.4)
  field(20.94,3.32,-17.9,'water',.42)
  race('crossing',-14.6,.65,-.51,{surface:'wet',grit:-15.4})
  race('squall',-17.1,-.38,.31,{surface:'wet'})
  race('saloon',-17.4,.11,.4,{surface:'wet'})
  field(28.07,4.28,-15.9,'wind')
  gust(28.69,3.15,-16.5,-.78,.61,.86)
  race('storm',-16.6,-.41,.1)
  moving('runway',[[0,4120],[1.52,5940],[2.28,4850],[3.03,5650],[4.15,4310]],-17,29,'snow',arc(-.28,.41),.74)
  gust(34.34,1.36,-19,-.24,.32,1.49)
  gust(36.14,1.43,-19.5,.43,-.33,1.71)
  // Spiral from the overhead crowd to the fender-height contact.
  drive('massey-max',37.76,2.53,[[0,3180],[1.17,4490],[1.94,5470],[3.13,4040]],-17.3,{pass:[1.81,16,17]})
  rolling(37.8,2.4,-15.4,'gravel',{speed:24,tractor:true,slip:.6})
  gust(39.02,1.32,-17.5,.61,-.36,.72)
  moving('arena',[[0,3810],[1.08,5560],[1.49,4020],[2.46,5530],[3.13,4690]],-17.1,25,'gravel',arc(.2,-.26),.63)
  drive('legacy01',40.29,2.87,[[0,2920],[1.03,4610],[2.87,5270]],-18.3,{pass:[1.34,-21,10]})
  // The first frame of the ground ring precedes the beat by one
  // exposure. Start the thump on contact and the metal on the beat.
  const hit=edits.get('arena').at+edits.get('arena').length*.40-1/60
  cue('fender contact',hit)
  thud(hit,-10.3,.06,66,.4)
  metal(hit+1/60,-17,.24,.51,.82)
  burst(hit+.03,.68,-17.2,.32,2100,.73,.017)
  gust(42.51,1.23,-16.3,-.44,.35,.89)
  field(43.04,29.1,-24.6,'wind',.4)
  // The front camera sees the tractor on screen right. Reverse the
  // stereo image when we cut behind the same pair in the chase camera.
  race('stalk',-16.3,-.1,-.2,{grit:-17.6})
  drive('massey-super',47.94,1.94,[[0,3820],[.72,5140],[1.94,6280]],-17.5,{pan:arc(.4,.58)})
  downpour(49.68,4.99,-23.4)
  race('slingshot',-16.1,.22,.06,{grit:-17})
  drive('massey-super',54.56,1.93,[[0,6240],[.59,6550],[.73,4420],[1.93,6670]],-14,{pass:[.44,9.2,5.1],pan:arc(-.5,-.1)})
  shift(55.24,-.29,true)
  // Ease the gravel back. Hear Heritage lug, the low rod stumble off
  // throttle and the Redline blow off at the final upshift.
  race('heritage',-16,.27,-.36,{grit:-21.2})
  stack('massey',59.94,1.94,[[0,850],[.38,798],[.83,1320],[1.35,1780],[1.94,1060]],-8.7,arc(.28,-.27))
  race('fell',-15.8,-.37,.25,{slip:.19,grit:-19.8})
  stack('massey-rally',61.78,1.9,[[0,1340],[.91,2230],[1.13,1510],[1.9,2390]],-13.4,arc(-.26,.26))
  race('low',-16.3,.29,-.35,{grit:-20.9})
  stack('massey-rod',63.53,1.95,[[0,1560],[.4,1650],[.65,998],[1.15,989],[1.95,1710]],-8.2,arc(.23,-.27))
  race('pull',-15.4,.5,-.33,{grit:-16.6})
  stack('massey-super',65.37,1.86,[[0,2300],[.35,1820],[1,2380],[1.12,1780],[1.86,2640]],-16.2,arc(.43,-.36))
  race('red',-15.2,-.28,.47,{grit:-16.7})
  stack('massey-max',67.17,2.53,[[0,1790],[.53,2340],[.65,1810],[1.23,3210],[1.39,1530],[2.53,2800]],-11.8,arc(-.21,.36))
  cue('Redline release',68.45)
  burst(68.45,.45,-16,.34,1290,1.1,.013)
  burst(68.53,.36,-20,.25,2440,.79,.023)
  gust(69.28,.78,-19.2,.71,-.76,.83)
  for(const [i,id] of fleet.entries()){
    const pan=(i-2)*.34
    drive(id,69.54+i*.016,2.5,[[0,3730+i*172],[1.27,5480+i*188],[1.51,4230+i*147],[4.15,5880+i*114]],
      -22.5-.57*Math.abs(i-2),{pan:arc(pan+.06,pan-.06)})
  }
  rolling(69.6,2.45,-13.9,'paved',{speed:[[0,23],[4,37.4]],tractor:true})
  race('highland',-16.5,.28,-.39,{slip:.18})
  race('straight',-16.5,.08,.17)
  drive('corolla',73.76,1.94,[[0,4990],[.86,5890],[1.28,6370],[1.9,5510]],
    -17.1,{pass:[.16,6,5.6],pan:arc(-.46,-.11)})
  shore(75.23,6.14,-19.8)
  race('beach',-16.5,.18,-.44)
  moving('sea-drift',[[0,3980],[1.49,5590],[2.1,4970],[3.24,6220],[4.1,5410]],-16.9,30,'sand',arc(.44,-.39),.89)
  race('grid',-17.3,.31,-.16)
  drive('lancer',81.05,1.92,[[0,1400],[.63,2400],[.87,1980],[1.47,4100],[1.92,3050]],-19.4,{pan:-.41})
  const launch=race('start',-16.5,.03,-.06,{grit:-12.8})
  // The tree turns green two frames before the wheels bite. Let the relay
  // fall on green, then release a short spray as the tyres pick up speed.
  cue('cup green',launch-2/60)
  metal(launch-2/60,-18.1,.07,1.36,.46)
  cue('cup launch',launch)
  thud(launch,-12.9,.12,82,.21)
  burst(launch,.37,-16.6,-.15,940,.73,.005)
  for(const [i,id] of ['legacy03','volvo'].entries()){
    drive(id,82.8,2.53,[[0,3970],[.61,2860],[1.04,4610],[1.25,2480],[3.17,5330]],-23,{pan:i?.66:-.67})
  }
  gust(launch-.2,1.18,-17,-.31,.66)
  race('chase',-15.9,.06,-.09)
  race('fender',-14.6,-.43,-.32,{grit:-14.3})
  // The pale Lancer is a car length ahead in this sweep. Wind sweeps
  // over the front wheel as it crosses the line, without any collision.
  gust(85.72,.87,-17.6,-.63,.47,1.29)
  race('surge',-15.2,.21,.32,{grit:-14.8})
  race('pass',-15.1,-.66,.61)
  race('duel',-16.1,.42,-.12)
  race('race-home',-16.3,.34,-.3)
  field(91.98,3.91,-18.9,'grass',.57)
  field(91.95,8.43,-24.9,'wind',.79)
  shore(94.29,6.46,-13.2)
  gust(95.38,4.08,-22.7,.47,-.29,.97)
  cues.sort((a,b)=>a.sample-b.sample)
}
