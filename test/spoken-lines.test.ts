import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { test, type TestContext } from 'node:test'
import { lummurWords } from '../src/bakery-words'
import { ChristmasDrive, finale } from '../src/christmas-drive'
import { sceneLines } from '../src/cutscene'
import { films } from '../src/cutscenes'
import { heliCues } from '../src/flight-heli-cues'
import { FlightPlay, flightIntro } from '../src/flight-play'
import { isIcelandic, setLanguage } from '../src/i18n'
import { rivalLines } from '../src/kappakort-lines'
import { crowned, line as kubbLine } from '../src/kubb'
import { KubbMatch } from '../src/kubb-match'
import { lines as riverWords } from '../src/fishing-words'
import { speakers as boxWords } from '../src/missions/kassabill/lines'
import { parts } from '../src/missions/kassabill/parts'
import { callers, countId, counts, spoken as partyWords } from '../src/party/words'
import { neonPlaces } from '../src/neon-save'
import { leverVoice } from '../src/neon-scene'
import { ploughClip, ploughLines } from '../src/plough-play'
import { rescueLines } from '../src/rescue-lines'
import { roadworksCues } from '../src/roadworks-voice'
import { sagaBeats } from '../src/saga-beats'
import { shepherdWords } from '../src/shepherd-words'
import { tasks as roundUpTasks } from '../src/shepherd-panel'
import { storyBook } from '../src/story-book'
import { StoryPlay } from '../src/story-play'
import { activityVoiceId, storyVoiceId } from '../src/story-voice'
import { storyVoiceClips as clips } from '../src/story-voices'
import { cars, makeTune } from '../src/cars'
import { TrailDrive } from '../src/trailride-drive'
import { words as trailWords } from '../src/trailride-hud'
import { caption, wildlifeConversation } from '../src/wildlife-hud'

// The player is four and cannot read: a line that nobody says is not there
// for him. Every text that a mission shows while it is played or in its film
// is on this list, with the recording the game starts for it at that moment.

type Row={id:string|undefined,is:string,where:string}

// Lines that nobody says yet. This list only gets shorter: a line that has got
// its voice is taken off, and a new line comes with its voice.
const silent=new Set<string>()

// Tasks on the strip that the line of the same step already says in other words.
const saidBy:Readonly<Record<string,string>>={
  'sheep-task-2':'sheep-drive-2','mow-task-1':'mow-intro-2','mow-task-2':'mow-drive-2','rake-task-2':'rake-drive-2',
  'bale-task-2':'bale-drive-2','wrap-task-2':'wrap-drive-2','rubbish-task-2':'rubbish-drive-2','feed-task-1':'feed-drive-1',
  'bonfire-task-3':'bonfire-drive-3','snowmobile-task-1':'snowmobile-drive-1','snowmobile-task-2':'snowmobile-drive-2','rally-task-2':'rally-drive-2',
  'gongur-task-1':'host-shepherd-1','gongur-task-2':'gongur-4','gongur-task-3':'gongur-7',
  'plane-takeoff':'host-plane-2','haywing-takeoff':'host-haywing-1',
}

const source=(dir:string)=>readdirSync(new URL('../src/'+dir,import.meta.url)).filter(f=>f.endsWith('.ts')&&f!=='words.ts'&&f!=='lines.ts')
  .map(f=>readFileSync(new URL('../src/'+dir+f,import.meta.url),'utf8')).join('\n')

async function everyLine() {
  const rows:Row[]=[]
  const add=(where:string,id:string|undefined,is:string)=>{rows.push({where,id,is})}
  // A mission's own table. What stands in it and is never called is not shown.
  const table=(where:string,words:Readonly<Record<string,{is:string}>>,code:string)=>{
    let called=0
    for(const [id,{is}] of Object.entries(words))if(code.includes(`'${id}'`)) {called++;add(where,id,is)}
    assert.ok(called,where+' calls none of its lines')
  }
  for(const dir of readdirSync(new URL('../src/missions/',import.meta.url),{withFileTypes:true}))if(dir.isDirectory()) {
    const here='missions/'+dir.name+'/'
    const file=readdirSync(new URL('../src/'+here,import.meta.url)).find(f=>f==='words.ts'||f==='lines.ts')
    if(!file||dir.name==='kassabill')continue
    // Beside what is said there may stand what is only shown: the name, the signs, the tasks of the pause page.
    const spoken=Object.values(await import(`../src/${here}${file}`)).filter((words):words is Record<string,{is:string}>=>!!words&&typeof words==='object'&&!Array.isArray(words)&&Object.values(words).every(line=>typeof (line as {is?:unknown})?.is==='string'))
    assert.ok(spoken.length,'Mission '+dir.name+' has no lines')
    for(const words of spoken)table('Mission '+dir.name,words,source(here))
  }
  // The celebration: whoever holds the blanket counts, and says something at the end or when they flew past it.
  for(const [id,{is}] of Object.entries(partyWords))add('The celebration',id,is)
  for(const who of callers)counts.forEach(({is},n)=>add('The celebration, the count',countId(who,n),is))
  table('Veiðiferð',riverWords,readFileSync(new URL('../src/fishing.ts',import.meta.url),'utf8'))
  // The type of its table keeps the soap-box race to the lines it calls.
  for(const [id,{is}] of Object.entries(boxWords))add('Kassabíll',id,is)
  for(const part of parts)add('Kassabíll, the bench','kassabill-part-'+part.id,part.name())
  for(const [id,{is}] of Object.entries(shepherdWords))add('Smalað',id==='gongur-1'?'host-shepherd-1':id,is)
  roundUpTasks.forEach((task,i)=>add('Smalað, the strip','gongur-task-'+(i+1),task()))
  for(const [id,{is}] of Object.entries(lummurWords))add('Lummur',id,is)
  for(const line of Object.values(ploughLines))add('Ljósin á Sæbóli',ploughClip(line),line.text)
  for(const cue of roadworksCues)add('Vegavinna',cue.id,cue.is)

  for(const chapter of storyBook) {
    const play=new StoryPlay(chapter,false),where='Story '+chapter.id
    for(const phase of ['intro','outro'] as const)for(play.phase=phase,play.lineIndex=0;play.lineIndex<chapter[phase].length;play.lineIndex++)
      add(where,storyVoiceId(play),play.line.text)
    play.phase='drive'
    play.lineIndex=0
    chapter.steps.forEach((step,i)=>{
      play.step=i
      add(where,storyVoiceId(play),step.line.text)
      add(where+', the strip',chapter.id+'-task-'+(i+1),step.label)
    })
  }

  for(const id of ['heli','plane','haywing'] as const) {
    flightIntro[id].forEach((line,i)=>add('Flight '+id,`host-${id}-${i+1}`,line.text))
    const play=new FlightPlay(id,()=>0,false)
    // The helicopter's helper says every task in his own words.
    if(id!=='heli') {
      const seen=new Set<string>()
      play.phase='drive'
      // The landing is a film: no task stands on the screen.
      for(play.target=0;play.target<play.goals.length;play.target++)if(play.goal.action!=='land'&&!seen.has(play.goal.action)) {
        seen.add(play.goal.action)
        add(`Flight ${id}, the task`,id+'-'+play.goal.action,play.label)
      }
    }
    play.phase='outro'
    add('Flight '+id,`host-${id}-outro-1`,play.line.text)
  }
  heliCues.forEach((cue,i)=>{if(cue.kind!=='intro'&&cue.kind!=='outro')add('Flight heli',activityVoiceId('heli','drive',i),cue.is)})

  const car=cars[0]
  for(const kind of ['quad','six','sled'] as const) {
    const play=new TrailDrive(kind,car,makeTune(car),false,undefined)
    add('Trail '+kind,`host-${kind}-1`,trailWords(play))
    if(kind==='sled')add('Trail sled in the story','host-sled-2',trailWords(play,true))
    play.phase='outro'
    add('Trail '+kind,`host-${kind}-outro-1`,trailWords(play))
    if(kind==='quad')add('Trail quad in the story','host-quad-outro-2',trailWords(play,true))
  }

  const kubb=new KubbMatch(false)
  for(let round=0;round<3;round++) {
    kubb.round=round
    kubb.phase='intro'
    add('Kubb',`host-kubb-${round+1}`,kubbLine(kubb))
    kubb.phase='outro'
    kubb.result='win'
    if(round<2)add('Kubb',activityVoiceId('kubb','outro',round),kubbLine(kubb))
    else add('Kubb','host-kubb-outro-3',crowned())
  }

  const lights=new ChristmasDrive(false)
  for(;lights.phase==='intro';lights.advance())add('Jólaljós',`host-christmas-${lights.line.clip+1}`,lights.line.text)
  for(lights.leg=1;lights.leg<4;lights.leg++)add('Jólaljós',activityVoiceId('christmas','drive',lights.leg),lights.line.text)
  for(const line of finale)add('Jólaljós','host-christmas-finale-'+(line.clip+1),line.text)

  add('Fuglamyndir','host-birds-1',wildlifeConversation(false))
  add('Fuglamyndir','host-birds-outro-1',wildlifeConversation(true))
  for(let i=0;i<3;i++)add('Fuglamyndir, the bird','birds-'+(i+1),caption(i))

  const levers={pull:'Taktu í rofann',cord:'Togaðu í snúruna',great:'Taktu í stóra rofann',bridge:'Aktu yfir brúna'}
  for(const id of new Set(neonPlaces.map(leverVoice)))add('The lever',id,levers[id.slice(6) as keyof typeof levers])

  for(const {scene} of Object.values(films))for(const line of sceneLines(scene))add('Film '+scene.id,line.cue,line.is)
  for(const id of ['gummi','gudni','mundi','siggi','halla','kristjan','halli','logi','eyrun'] as const) {
    const {name,boast,grace}=rivalLines(id)
    for(const line of [name,boast,grace])add('The ladder',line.cue,line.is)
  }
  for(const line of rescueLines)add('Rescue',line.id,line.is)
  return rows
}

function icelandic(t:TestContext) {
  const was=isIcelandic()?'is':'en'
  t.after(()=>setLanguage(was))
  setLanguage('is')
}
const bare=(s:string)=>s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()

test('somebody says every line of every mission, in the words that stand on the screen',async t=>{
  icelandic(t)
  const rows=await everyLine(),missing=new Map<string,string>(),wrong:string[]=[]
  for(const {id,is,where} of rows) {
    if(id&&saidBy[id]) {
      if(!clips[saidBy[id]])missing.set(id,where+': '+is)
      continue
    }
    const clip=clips[id??'']
    if(!clip)missing.set(id??is,where+': '+is)
    else if(bare(clip.text)!==bare(is))wrong.push(`${id} (${where}) shows "${is}" and says "${clip.text}"`)
  }
  const none=(lines:string[],why:string)=>assert.ok(!lines.length,why+':\n'+lines.join('\n'))
  none(wrong,'Other words are said than are shown')
  none([...missing].filter(([id])=>!silent.has(id)).map(r=>r.join('  ')),'Nobody says these')
  none([...silent].filter(id=>!missing.has(id)),'These are said now, or gone: take them off the list')
  assert.ok(rows.length>300,'the list has '+rows.length+' lines')
})

test('what the story beats call has a recording or is a sound of its own',()=>{
  const cues=sagaBeats.flatMap(b=>b.cue??[])
  for(const cue of cues)assert.ok(clips[cue],cue)
})

test('the two heroes never speak',()=>{
  for(const [id,{speaker}] of Object.entries(clips))assert.ok(!['aron','joi'].includes(speaker),id)
})
