// Kvitta is the one answer the children have: a radio double-beep while
// somebody is talking, the vehicle's own horn everywhere else. The valley
// always answers it. A honk is remembered with where and when it sounded,
// so animals in earshot can react to it a moment later.

export type HornVoice='car'|'tractor'|'rover'|'bike'|'aircraft'|'radio'|'bleat'
export type Honk={x:number,z:number,at:number}

// Metres within which an animal hears the horn.
export const earshot=40
// Seconds: the nearest animal looks up after .12 s, the farthest by .27 s.
// Heads stay up for a moment, then go back to grazing.
const react=.12,travel=.15,rise=.2,hold=2.2,fall=.8

export function hornVoice(car:string,flying=false):HornVoice {
  if(flying)return 'aircraft'
  if(car.startsWith('massey'))return 'tractor'
  if(car==='rover')return 'rover'
  if(car==='motorbike')return 'bike'
  return 'car'
}

// Over a spoken line Kvitta is heard as the radio acknowledging the call:
// a parked conversation, or a call that carries on while the vehicle moves.
export function hornAnswer(phase:string|undefined,vehicle:HornVoice,calling=false):HornVoice {
  return answersRadio(phase,calling)?'radio':vehicle
}

// Whether a Kvitta press is heard as the radio. The HUD pictures the
// handset exactly then, and the vehicle's horn otherwise.
export const answersRadio=(phase:string|undefined,calling:boolean)=>
  calling||phase==='intro'||phase==='outro'

// How far an animal at (x, z) has looked up, from 0 to 1, at time now.
export function heard(honk:Honk|undefined,x:number,z:number,now:number) {
  if(!honk)return 0
  const distance=Math.hypot(x-honk.x,z-honk.z)
  if(!(distance<=earshot))return 0
  const t=now-honk.at-react-travel*distance/earshot
  if(t<=0 || t>=rise+hold+fall)return 0
  if(t<rise)return Math.max(1e-3,t/rise)
  if(t<rise+hold)return 1
  return 1-(t-rise-hold)/fall
}

// True while at least one animal can still hear this honk for the first time.
export function inEarshot(honk:Honk,x:number,z:number) {
  return Math.hypot(x-honk.x,z-honk.z)<=earshot
}
