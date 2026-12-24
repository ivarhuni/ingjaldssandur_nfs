import test from 'node:test'
import assert from 'node:assert/strict'
import { driverPortrait } from '../src/driver-art'
import { drivers } from '../src/drivers'
import { familyFigure, ground, heightRule, heights, topOf, unitsPerCm } from '../src/family-figures'
import { playerCount } from '../src/player-count'
import { actLength, acts, reach, turnEye } from '../src/portrait-life'
import { storySetup, type StorySeats } from '../src/story-seats'

test('every driver has a trick of his own, and it moves parts his portrait really has',()=>{
  const seen=new Set<string>()
  for(const {id} of drivers) {
    const svg=driverPortrait(id), moves=acts[id as keyof typeof acts]
    assert.ok(moves.length,id)
    seen.add(JSON.stringify(moves))
    for(const {part,which=0,to,stops,hide,show} of moves) {
      assert.ok(svg.split('class="pf-'+part+'"').length-1>which,id+' has no '+part+' '+which)
      if(!hide&&!show)assert.equal(to[0]+to.at(-1),'nonenone',id+' '+part+' must end as it began')
      if(stops)assert.equal(stops.length,to.length,id+' '+part)
    }
    assert.ok(actLength(id)>=900&&actLength(id)<=2600,id+' '+actLength(id))
  }
  assert.equal(seen.size,drivers.length)
})

test('a face at rest is the same still drawing: what an act shows is hidden until then',()=>{
  for(const {id} of drivers) {
    const svg=driverPortrait(id), arcs=svg.split('class="pf-joy"').length-1
    assert.equal(svg.split('class="pf-joy" opacity="0"').length-1,arcs,id)
    assert.ok(svg.includes('class="pf-head"'),id)
  }
})

test('a mirrored face looks the same way as the others, and no eye turns too far',()=>{
  const tilt=.12, straight={a:Math.cos(tilt),b:Math.sin(tilt),c:-Math.sin(tilt),d:Math.cos(tilt)}, mirrored={a:-straight.a,b:-straight.b,c:straight.c,d:straight.d}
  for(const [dx,dy] of [[1,0],[-1,0],[.6,.6],[-.3,.9]]) {
    const seen=[straight,mirrored].map(m=>{
      const [x,y]=turnEye(m,dx,dy)
      assert.ok(Math.hypot(x,y)<=reach+1e-9)
      return m.a*x+m.c*y
    })
    assert.ok(Math.abs(seen[0]-seen[1])<.35,seen.join(' '))
    if(Math.abs(dx)>.5)assert.equal(Math.sign(seen[0]),Math.sign(dx))
  }
  assert.deepEqual(turnEye({a:0,b:0,c:0,d:0},1,0),[0,0])
})

// The topmost point of a head, from its own place in the figure.
const crown=(svg:string,tip:number)=>{
  const [,y,k]=svg.match(/translate\([\d.]+ ([\d.]+)\) scale\((\.\d+)\)"><g class="pf-head"/)!.map(Number)
  return y+k*tip
}
test('Aron stands 117 cm tall beside Jói afi, who is 175',()=>{
  assert.deepEqual(heights,{aron:117,joi:175})
  assert.ok(Math.abs(crown(familyFigure('aron',true),1)-topOf('aron'))<unitsPerCm)
  assert.ok(Math.abs(crown(familyFigure('joi',true),8)-topOf('joi'))<unitsPerCm)
  // The notches on the board stand at the same heights.
  // The board shows a big hand and a little one, no figures to read.
  const rule=heightRule()
  assert.doesNotMatch(rule,/<text/)
  for(const who of ['aron','joi'] as const) {
    assert.ok(rule.includes('M18 '+(ground-heights[who]*unitsPerCm)+'H46'))
  }
})

test('there is one wheel, and the one who drives holds it',()=>{
  const seats=(first:'aron'|'joi'):StorySeats=>({players:2,first,plate:'Aron Máni',savedPlate:'Aron Máni'})
  for(const first of ['aron','joi'] as const) {
    const html=storySetup(seats(first),true)
    const [joi,aron]=html.split('data-act="story-').slice(1,3)
    assert.equal(joi.includes('fig-wheel'),first==='joi')
    assert.equal(aron.includes('fig-wheel'),first==='aron')
    assert.equal(html.split('class="fig-wheel"').length,2)
    assert.ok(html.includes('seat-rule'))
    assert.doesNotMatch(familyFigure(first,true),/\sid=|url\(|NaN|undefined/)
  }
})

test('the saga shows who sits down to play: Aron alone, or Aron and his grandfather',()=>{
  const [one,two]=playerCount('story').split('data-players="').slice(1)
  const who=(card:string)=>[...card.matchAll(/player-who" data-star="(\w+)"/g)].map(m=>m[1])
  assert.deepEqual(who(one),['aron'])
  assert.deepEqual(who(two),['joi','aron'])
})
