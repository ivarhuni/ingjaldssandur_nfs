import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { storyVoiceClips } from '../src/story-voices'

// Icelandic double consonants, measured in every recording (production/story-audio.md has the rules and their sources).
// word, sound, vowel, breath, closure and whole consonant in ms, depth of the closure in dB, fault from 0 (right) to 1 (missing)
type Word=[word:string,sound:'pre'|'stop'|'tl'|'tn'|'long'|'weak'|'lt'|'none',vowel:number,breath:number,closure:number,whole:number,dip:number,fault:number]
const measured=JSON.parse(readFileSync(new URL('./voice-doubles.json',import.meta.url),'utf8')) as Record<string,{mp3:string,words:Word[]}>
const double=/([bdfgklmnprst])\1/i
const wordsOf=(text:string)=>(text.normalize('NFC').match(/\p{L}+/gu)??[]).filter(w=>double.test(w))
const all=Object.values(measured).flatMap(line=>line.words)

test('every recording with a double consonant has been measured, and it is the recording that plays',()=>{
  const need=Object.entries(storyVoiceClips).filter(([,clip])=>wordsOf(clip.text).length)
  assert.deepEqual(Object.keys(measured).sort(),need.map(([id])=>id).sort())
  for(const [id,clip] of need) {
    const bytes=readFileSync(new URL('../src/story-voices/'+clip.file,import.meta.url))
    assert.equal(measured[id].mp3,createHash('sha256').update(bytes).digest('hex').slice(0,12),id+': measure the new recording')
    assert.deepEqual([...new Set(measured[id].words.map(w=>w[0]))],[...new Set(wordsOf(clip.text))],id)
  }
})

test('ekki has its breath, veggur its silence, fjall its t and amma its long m',()=>{
  const typical=(sound:Word[1],column:2|3|4|5|6)=>{const v=all.filter(w=>w[1]===sound).map(w=>w[column] as number).sort((a,b)=>a-b);return v[v.length>>1]}
  assert(typical('pre',3)>=45,'breath before pp, tt, kk: '+typical('pre',3))
  assert(typical('pre',4)>=60,'closure of pp, tt, kk: '+typical('pre',4))
  assert(typical('stop',4)>=65,'closure of bb, dd, gg: '+typical('stop',4))
  assert(typical('stop',3)<=30,'no breath before bb, dd, gg: '+typical('stop',3))
  assert(typical('tl',4)>=44,'closure of ll [tl]: '+typical('tl',4))
  // A hum, a hiss and the l of Halli are held for different times. Measured together, the middle of them moved from 87 to
  // 77 ms when lines were taken out and no recording had changed, so each kind has a measure of its own.
  const held=(letters:string)=>{const v=all.filter(w=>w[1]==='long'&&letters.includes(w[0].toLowerCase().match(double)![1])).map(w=>w[5]).sort((a,b)=>a-b);return v[v.length>>1]}
  assert(held('mn')>=72,'length of mm, nn: '+held('mn'))
  assert(held('sf')>=120,'length of ss, ff: '+held('sf'))
  assert(held('l')>=50,'length of ll in Halli and rúlla: '+held('l'))
})

// Words a family hears again and again, and the ones that were wrong before.
const critical:readonly [line:string,word:string][]=[
  ['rescue-come-1','Kaffið'],['rescue-come-1','heitt'],['rescue-come-10','klettabrún'],['rescue-come-10','kappar'],
  ['rescue-come-4','skeggið'],['rescue-come-5','bílaþvottur'],['rescue-come-6','Þrettán'],['rescue-come-6','einn'],
  ['rescue-come-6','fínn'],['rescue-come-6','bíll'],['rescue-come-7','Úthafssigling'],['rescue-come-8','Dekkin'],
  ['rescue-come-8','yfirleitt'],['rescue-come-9','Pikkfastur'],
  ['rubbish-intro-1','ykkur'],['vaktin-betty-2','Brekkuskotta'],['s02-open-3','Brekkuskotta'],['s06-open-1','Brekkuskotta'],['s07-hver-ertu-1','Brekkuskotta'],['s07-hver-ertu-2','Brekku'],['rally-drive-1','ekki'],['bale-intro-1','ekki'],['s06-mid-10','Bíddu'],
  ['kappakort-mundi-boast','rúllar'],['host-heli-1','rúllaði'],['radio-ad-8','Halli'],['s09-mid-1','Kolla'],['gongur-10','Allar'],
]
test('the critical words are said right',()=>{
  for(const [line,word] of critical) {
    const m=measured[line]?.words.find(w=>w[0]===word)
    assert(m,line+' '+word)
    assert(m[7]<=.15,line+' '+word+' '+JSON.stringify(m))
  }
})

test('the lines that are still too short only become fewer',()=>{
  const faulty=Object.entries(measured).filter(([,line])=>line.words.some(w=>w[7]>.15)).map(([id])=>id)
  assert(faulty.length<=48,faulty.length+' lines: '+faulty.join(' '))
})
