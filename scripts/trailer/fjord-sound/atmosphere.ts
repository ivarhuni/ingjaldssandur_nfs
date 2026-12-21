// A continuous listener for each place, including the two airport runs.
// Reuse the game's seeded wind, birds, water, surf and rain synthesis.
// The extra loop catches air passing the camera on fast crane moves.
import {Studio} from '../../src/audio'
import {Landscape} from './landscape-sound'
import {rainBuffers,RainSound} from '../../src/rain-audio'
import {terrainFor} from '../../src/terrain-height'
import {tracks} from '../../src/tracks'
import {road624} from '../../src/road-624'
const routes=[...tracks,road624],sr=48000
const clamp=(x:number)=>Math.max(0,Math.min(1,x))
window.atmosphere=async({track,poses,rain,pre,post,id})=>{
 let seed=130847+id*3251
 Math.random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)
 const route=routes.find(t=>t.id===track)
 const terrain=terrainFor(route)
 const n=(poses.length+pre+post)*800,channels=6
 const ctx=new OfflineAudioContext(channels,n,sr)
 let now=0
 Object.defineProperty(ctx,'currentTime',{get:()=>now})
 const studio=new Studio(ctx),out=new ChannelMergerNode(ctx,{numberOfInputs:channels})
 out.connect(ctx.destination)
 const pick=(node,j)=>{
   node.disconnect()
   const split=new ChannelSplitterNode(ctx,{numberOfOutputs:2})
   node.connect(split);split.connect(out,0,j);split.connect(out,1,j+1)
 }
 const landscape=new Landscape(studio,route)
 landscape.mode('tour')
 if(rain){
   const drops=new RainSound(ctx,studio.sfx,studio.noise,rainBuffers(ctx))
   drops.mode('photo')
   drops.bus.disconnect()
   drops.bus.connect(landscape.bus)
 }
 pick(landscape.bus,0)
 pick(landscape.sea,2)
 const source=new AudioBufferSourceNode(ctx,{buffer:studio.noise,loop:true})
 const gust=new BiquadFilterNode(ctx,{type:'bandpass',frequency:250,Q:.70})
 const rush=new BiquadFilterNode(ctx,{type:'bandpass',frequency:1280,Q:.48})
 const level=new GainNode(ctx,{gain:.002})
 const pan=new StereoPannerNode(ctx)
 source.connect(gust).connect(level)
 source.connect(rush).connect(new GainNode(ctx,{gain:.31})).connect(level)
 level.connect(pan)
 pick(pan,4)
 source.start(0,.7)
 const facts=[]
 const f=Math.min(poses.length-1,100)
 for(let i=-pre;i<poses.length+post;i++){
   now=(i+pre)/60
   const p=poses[Math.max(0,Math.min(i,poses.length-1))]
   const [x,y,z]=p.eye
   const c=poses[i-1]
   const d=p.eye.map((v,j)=>c&&p.shot===c.shot?(v-c.eye[j])*60:0)
   const speed=Math.min(135,Math.hypot(...d)),side=d.reduce((a,v,j)=>a+v*p.right[j],0)/(speed+2)
   const air=clamp((speed-4)/80)
   const exposure=clamp((y-terrain.height(x,z)-2)/20)
   level.gain.setTargetAtTime(.015+(.22+.09*exposure)*air**1.26,now,.13)
   pan.pan.setTargetAtTime(Math.min(.64,Math.max(-.64,side*.81)),now,.13)
   gust.frequency.setTargetAtTime(208+180*air,now,.12)
   source.playbackRate.setTargetAtTime(.65+.5*air,now,.12)
   landscape.tour(route,x,z,p.right[2])
   if(i>=0&&i<poses.length)facts.push({shore:z-terrain.shoreline(x),stream:terrain.riverDistance(x,z),exposure,speed,side})
 }
 const buffer=await ctx.startRendering()
 window.audio=buffer
 return {n,channels,facts}
}
window.pull=async(first,count)=>{
 const parts=[]
 for(let c=first;c<first+count;c++)parts.push(window.audio.getChannelData(c))
 return new Promise(resolve=>{
   const reader=new FileReader()
   reader.onload=()=>resolve(reader.result.split(',')[1])
   reader.readAsDataURL(new Blob(parts))
 })
}
