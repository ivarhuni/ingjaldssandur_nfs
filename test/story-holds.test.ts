import assert from 'node:assert/strict'
import { test } from 'node:test'
import { lummurWords } from '../src/bakery-words'
import { sceneLines, type Cutscene } from '../src/cutscene'
import { films } from '../src/cutscenes'
import { ploughClip, ploughLines } from '../src/plough-play'
import { storyVoiceClips as clips } from '../src/story-voices'

// What one place of the story says must not be denied by another.

const line=(scene:Cutscene,cue:string)=>sceneLines(scene).find(l=>l.cue===cue)!
const shot=(scene:Cutscene,t:number)=>scene.shots.find(s=>t>=s.t0&&t<s.t0+s.dur)!

test('the Cup is theirs for the lights they lit, which is true whether the final was won or lost',()=>{
  const {scene}=films['s10-end'],gives=line(scene,'s10-end-3'),next=line(scene,'s10-end-4')
  assert.match(gives.is,/kveiktuð ljósin.*Bikarinn er ykkar/)
  assert.deepEqual([gives.shown?.who,next.shown?.who],['logi','eyrun'])
  for(const l of [gives,next]) {
    assert.ok(l.is.endsWith(l.shown!.is),'the words on the glass are the end of what is said')
    assert.ok(clips[l.cue].duration<=(l.hold??0),l.cue)
  }
  assert.ok(gives.t+clips['s10-end-3'].duration<next.t&&next.t+clips['s10-end-4'].duration<26)
})

test('lummur are fried for one hungry great-grandmother, from the first word to the last',()=>{
  const said=Object.values(lummurWords).map(w=>w.is)
  assert.match(said[0],/^Adda Langamma er svöng/)
  assert.match(said.at(-1)!,/handa þér, Adda Langamma/)
  for(const words of said)assert.doesNotMatch(words,/keppni|boll[ua]|brauð/i)
})

test('somebody says why the lights went out, while the picture shows it',()=>{
  const {scene}=films['s07-hver-ertu'],why=line(scene,'s07-hver-ertu-5'),insert=shot(scene,why.t)
  assert.ok(insert.props?.includes('winter'))
  assert.ok(why.t+clips['s07-hver-ertu-5'].duration<=insert.t0+insert.dur,'said before the picture goes')
  assert.match(why.is,/slökkti ljósin/)
})

test('the washing line opens with where the finish will be',()=>{
  const {scene}=films['s04-end'],place=line(scene,'s04-end-1')
  assert.match(place.is,/^Markið verður hjá mér/)
  assert.ok(clips['s04-end-1'].duration<2.8&&place.t+clips['s04-end-1'].duration<line(scene,'s04-end-2').t)
})

test('nobody turns the lights on before the great switch, and the hut on the heath has its own name',()=>{
  assert.equal(ploughClip(ploughLines.own),'s09-mid-6')
  for(const id of ['s09-mid-1','s09-mid-2','s09-mid-3','s09-mid-4','s09-mid-6','host-sled-2'])
    assert.doesNotMatch(clips[id].text,/kveik|ljósin(?!a)|kofa/i,id)
  assert.match(clips['host-sled-2'].text,/Guðnabúð/)
})

test('the opening lines of the visits are short enough for a child of four',()=>{
  for(const id of ['kassabill-start','host-plane-2','fjall-1','feed-drive-1','host-birds-outro-1','host-quad-1','host-sled-1','host-roadworks-1','host-heli-1','host-six-1','host-sled-2']) {
    const {text,duration}=clips[id],words=text.split(/\s+/).filter(w=>/\p{L}/u.test(w))
    assert.ok(words.length<=8,id+' has '+words.length+' words')
    assert.ok(duration<=(id==='host-sled-2'?3.4:3.2),id+' takes '+duration+' s')
  }
  assert.doesNotMatch(clips['fjall-1'].text,/níutíu/,'nobody tells her age')
  assert.match(clips['kassabill-start'].text,/^Viðbúin … tilbúin/)
})
