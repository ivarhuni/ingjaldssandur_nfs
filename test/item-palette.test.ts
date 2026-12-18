import { strict as assert } from 'node:assert'
import test from 'node:test'
import { arenaGold, ItemPalette } from '../src/item-core'

// CIE76 on CIE Lab (D65), from gamma-encoded sRGB.
const rgb=(hex:string)=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255)
const linear=(c:number)=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4
function lab([r,g,b]:number[]) {
  const [R,G,B]=[r,g,b].map(linear)
  const X=(.4124564*R+.3575761*G+.1804375*B)/.95047, Y=.2126729*R+.7151522*G+.072175*B,
    Z=(.0193339*R+.119192*G+.9503041*B)/1.08883
  const f=(t:number)=>t>216/24389?Math.cbrt(t):(24389/27*t+16)/116
  return [116*f(Y)-16,500*(f(X)-f(Y)),200*(f(Y)-f(Z))]
}
const deltaE=(a:number[],b:number[])=>{const A=lab(a),B=lab(b);return Math.hypot(A[0]-B[0],A[1]-B[1],A[2]-B[2])}

test('every arena colour and every in-between ramp point stays 20 ΔE from the arena gold',()=>{
  const gold=rgb(arenaGold)
  const row=ItemPalette.arena
  for(const hex of [...row.fire,...row.sparks,...row.confetti,...row.additive]){
    assert.match(hex,/^#[0-9A-F]{6}$/i)
    assert.ok(deltaE(rgb(hex),gold)>=20,hex)
  }
  let closest=Infinity
  for(let i=0;i+1<row.fire.length;i++)for(const f of [.25,.5,.75]){
    const a=rgb(row.fire[i]), b=rgb(row.fire[i+1])
    closest=Math.min(closest,deltaE(a.map((v,k)=>v+(b[k]-v)*f),gold))
  }
  assert.ok(closest>=20,String(closest))
})

test('the arena draws only white and cyan additively',()=>{
  assert.deepEqual(ItemPalette.arena.additive,['#FFFFFF','#50DFFF'])
})

test('the circuit fire ramp runs from white to soot',()=>{
  const fire=ItemPalette.circuit.fire
  assert.equal(fire[0],'#FFFFFF')
  assert.ok(lab(rgb(fire[fire.length-1]))[0]<30)
})
