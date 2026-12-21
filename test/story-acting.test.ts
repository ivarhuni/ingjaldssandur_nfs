import assert from 'node:assert/strict'
import test from 'node:test'
import { actingBeats, chalkAt, chalkCar, chalkDrawn, heldFor, heroGestures, heroPose, heroStage, hopSeconds, tappedActs,
  type HeroAct, type HeroId, type HeroPose, type HeroStage } from '../src/story-acting'

const both:HeroId[]=['aron','joi']
const act=(who:HeroId,what:string,more:Partial<HeroAct>={}):HeroAct=>({who,t:0,do:what,...more})
const at=(who:HeroId,what:string,t:number,more:Partial<HeroAct>={},stage:HeroStage={})=>heroPose(who,[act(who,what,more)],t,()=>undefined,Infinity,stage)
const way=(yaw:number,pitch:number)=>()=>({yaw,pitch})
const plain=(pose:HeroPose)=>JSON.stringify(pose)
const top=(who:HeroId,i:0|1,pose:HeroPose)=>pose.hands[i].layers.at(-1)!

test('a pose is a pure function of the time: any order of asking gives the same answer',()=>{
  const acts=both.flatMap(who=>heroGestures.map((what,i):HeroAct=>act(who,what,{t:i*.9})))
  const times=Array.from({length:90},(_,i)=>i*.31), first=new Map(times.map(t=>[t,both.map(who=>plain(heroPose(who,acts,t)))]))
  for(const t of times.toReversed())assert.deepEqual(both.map(who=>plain(heroPose(who,acts,t))),first.get(t),'at '+t)
})

test('every gesture moves him, stays finite and lets go again',()=>{
  const numbers=(value:unknown):number[]=>typeof value==='number'?[value]:value&&typeof value==='object'?Object.values(value).flatMap(numbers):[]
  for(const who of both)for(const what of heroGestures) {
    const acts=[act(who,what,{toward:'x'})], bare=(t:number)=>heroPose(who,[],t)
    let moved=false
    for(let t=0;t<=8;t+=.05) {
      const pose=heroPose(who,acts,t,way(.5,-.1))
      assert.ok(numbers(pose).every(Number.isFinite),who+' '+what+' at '+t)
      assert.ok(pose.lids.every(v=>v>=0&&v<=1.001) && pose.brows.every(v=>Math.abs(v)<=1),who+' '+what+' face at '+t)
      moved||=plain(pose)!==plain(bare(t))
    }
    assert.ok(moved,who+' '+what+' does nothing')
    // Sitting lasts until he is told to stand.
    if(what==='sit')continue
    const late=heroPose(who,acts,8,way(.5,-.1)), rest=bare(8)
    for(const key of ['yaw','pitch','roll','eyeYaw','eyePitch','lean','twist','sway','drop','fore','shift','air'] as const)
      // A still holds his own clock, so his breath is elsewhere in its round.
      assert.ok(Math.abs(late[key]-rest[key])<(what==='still'?1:.02),who+' '+what+' keeps '+key+' '+late[key])
    assert.equal(late.torch??late.chalk??late.key,undefined,who+' '+what+' still holds something')
    for(const hand of late.hands)assert.ok(hand.layers.slice(1).every(l=>l.w<.02),who+' '+what+' keeps a hand')
  }
})

test('nothing jumps: no gesture moves a joint faster than an arm can',()=>{
  for(const who of both)for(const what of heroGestures) {
    if(what==='sit'||what==='stand')continue
    let last=heroPose(who,[act(who,what)],.2)
    for(let t=.2+1/120;t<4;t+=1/120) {
      const pose=heroPose(who,[act(who,what)],t)
      for(const key of ['yaw','pitch','roll','lean','twist','sway'] as const)
        assert.ok(Math.abs(pose[key]-last[key])<.06,who+' '+what+' '+key+' jumps at '+t.toFixed(2))
      for(const key of ['drop','fore','shift','air'] as const)
        assert.ok(Math.abs(pose[key]-last[key])<1.5,who+' '+what+' '+key+' jumps at '+t.toFixed(2))
      last=pose
    }
  }
})

test('a side-eye is 25 degrees of the eyes with the head still',()=>{
  for(const who of both) {
    const s=who==='aron'?1:-1, pose=at(who,'sideEye',.4), rest=heroPose(who,[],.4)
    assert.ok(Math.abs(pose.eyeYaw-s*25*Math.PI/180)<.01,who+' looks '+pose.eyeYaw)
    for(const key of ['yaw','pitch','roll','twist'] as const)assert.equal(pose[key],rest[key],key)
  }
})

test('a wink is one lid for a quarter of a second, and his own blink never joins it',()=>{
  for(const who of both) {
    // From every place on his blinking clock.
    for(let start=0;start<12;start+=.37) {
      const shut=[0,0]
      for(let t=0;t<.6;t+=.01) {
        const {lids}=heroPose(who,[act(who,'wink',{t:start})],start+t)
        lids.forEach((v,i)=>{if(v>.5)shut[i]+=.01})
      }
      const [one,other]=who==='aron'?[shut[1],shut[0]]:[shut[0],shut[1]]
      assert.equal(other,0,who+' shuts both at '+start)
      assert.ok(one>.25 && one<.42,who+' winks for '+one)
    }
  }
})

test('a still act stops even the eyelids and the breath, and the clock goes on where it was',()=>{
  for(const who of both) {
    const acts=[act(who,'still',{t:2,dur:3})], first=plain(heroPose(who,acts,2.2))
    for(let t=2.2;t<=5;t+=.05)assert.equal(plain(heroPose(who,acts,t)),first,who+' moves at '+t)
    assert.notEqual(plain(heroPose(who,acts,6)),first)
    const before=heroPose(who,[],2), after=heroPose(who,acts,5.2)
    assert.ok(Math.abs(before.breath-after.breath)<.12)
  }
})

test('Vaktin holds both faces still from the very first frame, even over a seat tap',()=>{
  for(const who of both) {
    const acts=[act(who,'sit'),act(who,'still',{t:18.2,dur:3.1})]
    const first=heroPose(who,acts,18.2)
    for(const t of [18.21,18.26,18.35,19.3,20.7,21.29]) {
      assert.deepEqual(heroPose(who,acts,t),first,who+' moved at '+t)
      assert.deepEqual(heroPose(who,acts,t,undefined,.14),first,who+' nodded at '+t)
    }
    const resumed=heroPose(who,acts,21.41)
    assert.deepEqual(heroPose(who,acts,21.41,undefined,.16),resumed,'a tap inside the hold cannot leak out')
    assert.ok(heroPose(who,acts,21.41,undefined,.1).pitch>resumed.pitch+.1,'a fresh tap works immediately')
  }
})

test('the accusing finger takes a whole second to shoulder height, elbow in, and only the index points',()=>{
  for(const who of both) {
    const i=who==='aron'?1:0, height=who==='aron'?81:124
    let last=-1
    for(let t=.05;t<=1;t+=.05) {
      const {w}=top(who,i,at(who,'accuse',t))
      assert.ok(w>last,who+' at '+t)
      last=w
    }
    assert.ok(top(who,i,at(who,'accuse',.5)).w<.6)
    const {shape,w}=top(who,i,at(who,'accuse',1.2))
    assert.equal(w,1)
    assert.equal(shape.by,'tip')
    assert.ok(Math.abs(shape.at[1]-height)<4,'height '+shape.at[1])
    // Elbow in: the finger is no further out than the arm it hangs from.
    assert.ok(Math.abs(shape.at[0])<30)
    const [thumb,index,...rest]=shape.curl
    assert.ok(index===0 && thumb>.6 && rest.every(c=>c===1))
  }
})

test('afi greets with two fingers and Aron copies him with the wrong two',()=>{
  const wheel=at('joi','greet',.7,{},{}), stood=top('joi',0,wheel)
  assert.ok(stood.shape.curl[1]<.1 && stood.shape.curl[2]<.1 && stood.shape.curl[3]>.8 && stood.shape.curl[4]>.8)
  const aron=top('aron',1,at('aron','greet',.7)).shape.curl
  assert.ok(aron[1]<.1 && aron[2]>.8 && aron[3]>.8 && aron[4]<.1)
  // The index comes first; he has to look for the next one.
  const early=top('aron',1,at('aron','greet',.28)).shape.curl
  assert.ok(early[1]<.1 && early[4]>.8)
  // Up in .3 s, held for dur, down in .3 s, off the rim and back on it.
  const seated=[act('joi','sit',{t:-5}),act('joi','greet')], held=heldFor(seated[1]), {wheel:{at:[,y],r}}=heroStage('joi')
  assert.equal(held,.8)
  for(const [t,w] of [[.3,1],[1.1,1],[1.4,0]]) {
    const layers=heroPose('joi',seated,t).hands[0].layers.filter(l=>l.shape.curl[1]<.1)
    assert.ok(Math.abs((layers[0]?.w??0)-w)<1e-9,'at '+t)
  }
  const lifted=heroPose('joi',seated,.7).hands[0].layers.at(-1)!.shape
  assert.ok(Math.abs(lifted.at[1]-y)<r+3 && lifted.at[1]>y+.8*r,'the heel of the hand stays by the rim')
})

test('pulling leans back twelve degrees with both hands on it, and the handle comes along',()=>{
  for(const who of both)for(const kind of ['bar','cord','rope'] as const) {
    const stage:HeroStage={handle:{at:[0,who==='aron'?80:118,28],kind,give:10}}, pose=at(who,'pull',1.2,{},stage), rest=heroPose(who,[],1.2)
    assert.ok(Math.abs((rest.lean-pose.lean)*180/Math.PI-12)<.5,who+' leans '+(rest.lean-pose.lean))
    for(const hand of pose.hands)assert.ok(hand.layers.at(-1)!.w>.98)
    assert.ok(pose.pulled>.5 && at(who,'pull',.2,{},stage).pulled===0 && at(who,'pull',6,{},stage).pulled===1)
  }
})

test('he hops with both boots at once and lands on the beat',()=>{
  for(const who of both) {
    const hop=act(who,'hop',{dur:3*hopSeconds}), beats=actingBeats(hop), air=(t:number)=>heroPose(who,[hop],t).air
    assert.equal(beats.length,3)
    for(const [i,t] of beats.entries()) {
      assert.ok(air(t-.1)>2 && air(t+.005)<.05,who+' lands '+i)
      assert.ok(Math.abs(heroPose(who,[hop],t+.02).travelled-(i+1)/3)<1e-9)
    }
    assert.equal(heroPose(who,[hop],9).travelled,1)
  }
})

test('he sits from the cut on, his boots swing only while he smiles, and he can stand up again',()=>{
  const stage:HeroStage={seat:52}, sit=act('aron','sit'), smile=act('aron','sit',{face:'smile'})
  assert.equal(heroPose('aron',[sit],3,undefined,Infinity,stage).seat,52)
  const swing=(a:HeroAct)=>Math.max(...Array.from({length:40},(_,i)=>Math.abs(heroPose('aron',[a],i*.1,undefined,Infinity,stage).boots[0])))
  assert.equal(swing(sit),0)
  assert.ok(swing(smile)>.4)
  // A bale is behind his calves.
  for(let t=0;t<9;t+=.1)assert.ok(heroPose('aron',[smile],t,undefined,Infinity,stage).boots.every(b=>b>=0))
  const up=[sit,act('aron','stand',{t:2})]
  assert.equal(heroPose('aron',up,1.9,undefined,Infinity,stage).seat,52)
  assert.equal(heroPose('aron',up,3.5,undefined,Infinity,stage).seat,undefined)
  assert.ok(Math.abs(heroPose('aron',up,3.5,undefined,Infinity,stage).drop)<.01)
})

test('a torch clicks on when it is up and off before it sinks; without a target it stays dark',()=>{
  for(const who of both) {
    const lit=act(who,'torch',{toward:'x',dur:1}), [on,off]=actingBeats(lit), torch=(t:number)=>heroPose(who,[lit],t,way(.2,0)).torch
    assert.equal(torch(on-.02)?.on,false)
    assert.equal(torch(on+.02)?.on,true)
    assert.equal(torch(off-.02)?.on,true)
    assert.equal(torch(off+.02)?.on,false)
    // It is in the hand by the window, so the two beams cross in front of the car.
    assert.equal(torch(on)?.hand,who==='aron'?0:1)
    const dark=act(who,'torch',{dur:4})
    assert.deepEqual(actingBeats(dark),[])
    for(let t=.05;t<4;t+=.25)assert.equal(heroPose(who,[dark],t).torch?.on,false)
  }
})

test('the chalk follows the drawing line by line and the board has what he has drawn so far',()=>{
  assert.deepEqual(chalkDrawn(0),[])
  assert.equal(chalkDrawn(1).length,chalkCar.length)
  assert.deepEqual(chalkDrawn(1).map(l=>l.length),chalkCar.map(l=>l.length))
  let last=0
  for(let u=.005;u<=1;u+=.005) {
    const lines=chalkDrawn(u), {x,y,down}=chalkAt(u), long=lines.reduce((sum,l)=>sum+l.slice(1).reduce((n,p,i)=>n+Math.hypot(p[0]-l[i][0],p[1]-l[i][1]),0),0)
    assert.ok(long>=last-1e-9)
    last=long
    assert.ok(x>=-.02 && x<=1.02 && y>=0 && y<=.85,'off the board at '+u)
    const end=lines.at(-1)?.at(-1)
    if(down && end)assert.ok(Math.hypot(end[0]-x,end[1]-y)<1e-6,'the line ends under the chalk at '+u)
  }
})

test('the tap of a seat starts its act early inside the window, and the scene still ends on time',()=>{
  const finger=act('aron','accuse',{t:23,dur:2,tapBy:'aron',window:[21.3,24.5]}), afi=act('joi','accuse',{t:24,dur:1})
  const acts=[finger,afi]
  assert.equal(tappedActs(acts,{}),acts)
  assert.equal(tappedActs(acts,{aron:[20.9]})[0],finger)
  assert.equal(tappedActs(acts,{joi:[22]})[0],finger,'the other seat does not move it')
  const early=tappedActs(acts,{aron:[20,21.8,22.4]})
  assert.equal(early[0].t,21.8)
  assert.equal(early[0].t+early[0].dur!,25)
  assert.equal(early[1],afi)
  // After the scripted time there is nothing left to start.
  assert.equal(tappedActs(acts,{aron:[23.4]})[0],finger)
})

test('each mouth is his own choice, afi never moves his, and a gesture only lends one',()=>{
  for(const face of ['closed','smile','grin','set','oh'] as const)assert.equal(at('aron','glance',1,{face}).face,face)
  assert.equal(heroPose('aron',[],3).face,'closed')
  // The strain of a pull and the joy of a bounce, and back again.
  assert.equal(at('aron','pull',1).face,'set')
  assert.equal(at('aron','bounce',.4).face,'grin')
  assert.equal(at('aron','bounce',3).face,'closed')
  assert.equal(heroPose('aron',[act('aron','glance',{face:'oh'}),act('aron','bounce',{t:1})],1.4).face,'oh','the scene chose')
  const calm=heroPose('aron',[],2), surprised=at('aron','glance',2,{face:'oh'})
  assert.ok(surprised.brows[0]>calm.brows[0]+.5)
})

test('the stray lock waits until afi has let go, then springs out, and Aron feels the hand on his shoulder',()=>{
  const tuck=act('joi','tuckHair'), [spring]=actingBeats(tuck), lock=(t:number)=>heroPose('aron',[tuck],t).lock
  assert.equal(lock(.4),0)
  for(let t=.95;t<spring;t+=.05)assert.ok(lock(t)>.99,'tucked at '+t)
  // Afi's fingers are gone when it comes loose.
  assert.ok(heroPose('joi',[tuck],spring).hands[0].layers.slice(1).every(l=>l.w<.1))
  assert.ok(Math.min(...Array.from({length:30},(_,i)=>lock(spring+i/60)))<-.3)
  assert.ok(Math.abs(lock(spring+1.9))<.01)
  assert.ok(Math.abs(heroPose('aron',[act('joi','handOnShoulder')],1).sway-heroPose('aron',[],1).sway)>.02)
})

test('a tap of the seat is one small nod on top of the scene',()=>{
  for(const who of both) {
    const quiet=heroPose(who,[],5), tapped=heroPose(who,[],5,undefined,.14)
    assert.ok(tapped.pitch-quiet.pitch>.15)
    assert.equal(plain(heroPose(who,[],5,undefined,.8)),plain(quiet))
  }
})
