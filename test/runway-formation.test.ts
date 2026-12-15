import assert from 'node:assert/strict'
import test from 'node:test'
import { RunwayFormation, wingLine } from '../src/runway-formation'

const length = 3252.26 // Keep a fractional lap seam in the tests.

function fly(run:RunwayFormation, side:number, from:number, to:number, lap=0, stride=.5) {
  for (let d=from; d<to; d+=stride) run.step(lap*length+d,side*wingLine(d))
  run.step(lap*length+to,side*wingLine(to))
}

test('the guide starts at the outside cog and sweeps out before turning back towards centre',()=>{
  assert.equal(wingLine(85),4.25)
  assert.equal(wingLine(120),5.075)
  assert.equal(wingLine(155),5.9)
  assert.equal(wingLine(180),5.9)
  assert.equal(wingLine(236.5),3.825)
  assert.equal(wingLine(293),1.75)
  for (let d=85;d<293;d++) {
    assert.ok(wingLine(d)>1.65 && wingLine(d)<=5.9)
    assert.ok(d<155 ? wingLine(d+1)>=wingLine(d) : wingLine(d+1)<=wingLine(d))
  }
})

test('both wings count only from 142 m, cap at 88 m and wait for the rendezvous',()=>{
  for (const side of [-1,1]) for (const stride of [.125,.43,1,1.75]) {
    const run = new RunwayFormation(length)
    run.step(-32.3,3.45)
    run.step(-.1,3.45)
    run.step(.3,3.45)
    assert.equal(run.lap,0)
    fly(run,side,90,142,0,stride)
    assert.deepEqual([run.left,run.right],[0,0])
    fly(run,side,142,229,0,stride)
    assert.equal(run.left+run.right,87)
    fly(run,side,229,292.75,0,stride)
    assert.deepEqual([run.left,run.right],side<0 ? [88,0] : [0,88])
    assert.equal(run.salute,0)
    run.step(293.2,1.75*side)
    assert.equal(run.salute,side)
    run.step(400,-5*side)
    assert.equal(run.salute,side)
  }
})

test('sweep partial entry and exit at both edges of a band',()=>{
  for (const side of [-1,1]) for (const edge of [-1,1]) {
    const run = new RunwayFormation(length)
    run.step(141.6,side*wingLine(141.6))
    run.step(142.25,side*wingLine(142.25))
    assert.equal(run.left+run.right,.25)
    const rim = side*wingLine(160)+edge*1.65
    run.step(160,rim+edge*.25)
    run.step(161,rim-edge*.75)
    run.step(162,rim+edge*.25)
    assert.ok(Math.abs(run.left+run.right-1.75)<1e-7)
    run.step(162,rim)
    run.step(163,rim)
    assert.ok(Math.abs(run.left+run.right-2.75)<1e-7)
  }
})

test('measure the lateral at 293 m, not at either end of that tick',()=>{
  for (const side of [-1,1]) for (const end of [3.4,3.401]) {
    const run = new RunwayFormation(length)
    fly(run,side,142,230)
    run.step(292.5,side*(end+.3))
    run.step(293.5,side*(end-.3))
    assert.equal(run.salute,end===3.4 ? side : 0)
    run.step(292.5,0)
    run.step(293.5,0)
    assert.equal(run.salute,end===3.4 ? side : 0)
  }
})

test('88 m can include gaps but cannot combine left and right or count re-driven metres',()=>{
  for (const first of [44,43.99]) {
    const run = new RunwayFormation(length)
    fly(run,-1,142,142+first)
    fly(run,1,150,185)
    assert.equal(run.right,0)
    fly(run,1,190,225)
    // The first point on the new side has the same station as the last
    // point of the old side. There was no forward motion between them.
    fly(run,-1,225,269)
    assert.equal(run.right,35)
    assert.ok(Math.abs(run.left-(44+first))<1e-8)
    run.step(292.7,0)
    run.step(293,0)
    assert.equal(run.salute,first===44 ? -1 : 0)
  }
})

test('a partial retreat cannot earn the replayed part of the next forward tick',()=>{
  const run = new RunwayFormation(length)
  run.step(160,5)
  run.step(161,5)
  run.step(160.25,5)
  run.step(161.5,5)
  run.step(161.5,5)
  assert.equal(run.right,1.5)
  run.step(280,0)
  run.step(160,5)
  run.step(161,5)
  assert.equal(run.right,1.5)
})

test('recovery, large jumps and invalid samples skip the break and keep completed work',()=>{
  const run = new RunwayFormation(length)
  fly(run,1,142,160)
  run.breakPath()
  run.step(160.1,5.8)
  assert.equal(run.right,18)
  run.step(161.1,5.8)
  assert.equal(run.right,19)
  run.step(161.2,0)
  run.step(161.3,-5.9)
  run.step(163.8,-5.9)
  run.step(164,NaN)
  run.step(164.2,-5.9)
  run.step(Infinity,-5.9)
  run.step(164.4,-5.9)
  assert.deepEqual([run.left,run.right],[0,19])
  fly(run,-1,164.4,292.95)
  assert.equal(run.left,88)
  run.breakPath()
  run.step(293.02,-1.74)
  run.step(292.9,-1.74)
  run.step(293.1,-1.74)
  assert.equal(run.salute,0)
})

test('only a forward lap change or retry clears a completed formation',()=>{
  const run = new RunwayFormation(length)
  for (let lap=0;lap<3;lap++) {
    const side = lap===1 ? 1 : -1
    run.step(lap*length,0)
    assert.deepEqual([run.lap,run.left,run.right,run.salute],[lap,0,0,0])
    fly(run,side,142,293,lap)
    run.step(lap*length-.1,0)
    fly(run,-side,142,293,lap)
    assert.equal(run.lap,lap)
    assert.equal(run.salute,side)
    run.step((lap+1)*length-.1,0)
  }
  run.reset()
  assert.deepEqual([run.lap,run.left,run.right,run.salute],[0,0,0,0])
  fly(run,1,142,293)
  assert.equal(run.salute,1)
})
