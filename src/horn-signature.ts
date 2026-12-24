import type { MuteId } from './cutscene'
import type { SceneCue } from './scene-cues'
import { hornVoice } from './story-horn'

// Short = 150 ms, long = 500 ms. The 120 ms rests stay silent even on
// Kristján's bike: its ordinary Kvitta double beep would mean "Logi".
export const blastGap=.12
export interface Signature {horn:'car'|'bike'|'tractor',blasts:readonly number[],pitch?:number}
export function pattern(machine:string,...blasts:number[]):Signature {
  const voice=hornVoice(machine)
  const horn=voice==='bike'||voice==='tractor'?voice:'car'
  return {horn,blasts}
}
export const hornSignatures:Readonly<Record<MuteId,Signature>>={
  logi:pattern('lancer',.15,.15),
  eyrun:pattern('cx30',.5,.15),
  siggi:pattern('volvo',.5),
  halla:pattern('cx3',.15,.15,.15),
  kristjanG:pattern('motorbike',.15),
  oskar:pattern('massey-super',.5),
}

// A whole signature on the road and the separately timed blasts of a card
// share one rhythm and the same register relative to a car horn.
export function hornSignature(who:MuteId,at=0,pos?:SceneCue['pos']):SceneCue[] {
  const {horn,blasts}=hornSignatures[who]
  const pitch=horn==='bike'?1.5:horn==='tractor'?.5:1
  return blasts.map(length=>{
    const blast:SceneCue={cue:'horn',at,until:at+length,pitch,pos}
    at+=length+blastGap
    return blast
  })
}
