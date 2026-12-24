import type { CueAt, HeldCue } from './scene-sound'

// The children of the valley. They laugh, giggle, squeal and shout a word at
// the most. The voices are designed: no child was recorded. Ask for one like
// any other sound of the road: ctx.prepareCue?.('kid-disa-laugh') while the
// place is made, then ctx.sceneCue?.('kid-disa-laugh',{pan,distance}).
//
// Vala and Vésteinn are the twins of Sæból, Sóley lives at Hraun, Gísli at
// Álfadalur, Dísa is the smallest of the soap-box race and Bjössi the biggest.
// Viðar is four and Ragnar Flóki two.
export const kids=['vala','vesteinn','soley','gisli','disa','bjossi','vidar','ragnar'] as const
export type Kid=typeof kids[number]
export const kidSounds=['laugh','giggle','squeal','jibbi','va'] as const
export type KidSound=typeof kidSounds[number]
export type KidCue=`kid-${Kid}-${KidSound}`
export const isKidCue=(name:string):name is KidCue=>name.startsWith('kid-')

const urls=import.meta.env?.MODE
  ? import.meta.glob<string>('./kid-voices/*.mp3',{query:'?url',import:'default',eager:true})
  : {}
const kept=new WeakMap<BaseAudioContext,Map<KidCue,Promise<AudioBuffer|undefined>|AudioBuffer|undefined>>()

/** Loads a voice ahead of its moment. Asked for twice it comes once. */
export function warmKid(ctx:BaseAudioContext,name:KidCue,url=urls[`./kid-voices/${name}.mp3`]) {
  let shelf=kept.get(ctx)
  if(!shelf)kept.set(ctx,shelf=new Map())
  if(shelf.has(name)||!url)return
  const mine=shelf
  shelf.set(name,fetch(url).then(r=>r.ok?r.arrayBuffer():undefined).then(b=>b&&ctx.decodeAudioData(b)).catch(()=>undefined).then(b=>{mine.set(name,b);return b}))
}

/** A child, now. The first time it only loads: a laugh that comes too late is worse than none. */
export function playKid(ctx:AudioContext,out:AudioNode,name:KidCue,{pan=0,distance,gain=1,pitch=1}:CueAt={}):HeldCue|undefined {
  const buffer=kept.get(ctx)?.get(name)
  if(!buffer||buffer instanceof Promise) {warmKid(ctx,name);return}
  const source=ctx.createBufferSource(), env=ctx.createGain(), side=ctx.createStereoPanner()
  // A child is heard far over a field: half as loud at fourteen metres.
  const level=(d=0,g=1)=>Math.max(0,Math.min(3,g))*14/(14+Math.max(0,d))
  const across=(p:number)=>Math.max(-.85,Math.min(.85,p))
  source.buffer=buffer
  source.playbackRate.value=Math.max(.85,Math.min(1.2,pitch))
  env.gain.value=level(distance,gain)
  side.pan.value=across(pan)
  source.connect(env).connect(side).connect(out)
  const done=new Promise<void>(end=>{source.onended=()=>{side.disconnect();end()}})
  source.start()
  return {
    done,
    move({pan:p=pan,distance:d=distance,gain:g=gain}) {
      pan=p;distance=d;gain=g
      side.pan.setTargetAtTime(across(p),ctx.currentTime,.06)
      env.gain.setTargetAtTime(level(d,g),ctx.currentTime,.08)
    },
    stop(fade=.2) {
      env.gain.setTargetAtTime(0,ctx.currentTime,fade/4)
      source.stop(ctx.currentTime+fade)
    },
  }
}
