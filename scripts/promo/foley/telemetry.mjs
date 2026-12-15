// Re-run the film's fixed simulation from the grid. Only the driver module
// is needed. The browser entry point and WebGL stage are never evaluated.
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import ts from 'typescript'
import 'tsx/esm'
const {DescentTyres}=await import('../../../src/descent-audio.ts')
const source=readFileSync(new URL('../../trailer/fjord-film/drive.ts',import.meta.url),'utf8')
// Resolve the same ../../src alias as the camera's Vite entry point.
const relocated=source.replace(/(['"])\.\.\/\.\.\/src\/([a-z0-9-]+)\1/g,
  (_,q,id)=>q+new URL('../../../src/'+id+'.ts',import.meta.url).href+q)
const compiled=ts.transpile(relocated,{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022})
const {makeDriver}=await import('data:text/javascript;base64,'+Buffer.from(compiled).toString('base64'))

export function play({key,at,car,length}){
  const [site,id,light,tick,from,to]=lenses[key]
  assert.equal(car,id,key+' model does not match the director')
  const range=[]
  const centre=car.startsWith('massey')?1.38:car==='rover'?1.15:.87
  const sim=makeDriver(site,car)
  const rpm=[],speed=[],changes=[],boost=[],deck=[],positions=[]
  const contacts=new DescentTyres(sim.race.player.car,
    (when,force,rear)=>deck.push({when,force,rear}),site==='road-624')
  let previous,boosting=false,launch
  const frames=Math.round(length*60)
  for(let frame=0;frame<frames;frame++){
    const time=frame/60
    const state=sim.advance(tick+2*frame)
    const {player:p}=state
    assert(Number.isFinite(state.rpm+p.speed),key+' invalid state')
    const u=frame/(frames-1),f=.32*u+.68*u*u*(3-2*u)
    const pos=i=>from[i]+(to[i]-from[i])*f
    range.push(Math.hypot(pos(0),pos(1),pos(2)-centre))
    rpm.push([time+.055,state.rpm])
    speed.push([time+.055,p.speed])
    positions.push(p.distance)
    contacts.update(p,state.drifting,1/60,at+time)
    if(frame&&previous!==state.gear)changes.push(at+time)
    if(p.boost&&!boosting)boost.push(at+time)
    if(launch===undefined&&p.speed>.18)launch=at+time
    previous=state.gear
    boosting=p.boost
  }
  return {site,tick,light,rpm,speed,positions,changes,boost,deck,launch,range}
}

// Read only literal lens parameters. Neither Stage nor a
// browser storage object is needed for a reproducible offline rehearsal.
function literal(node){
  if(ts.isAsExpression(node))return literal(node.expression)
  if(ts.isObjectLiteralExpression(node))return Object.fromEntries(node.properties.map(p=>[p.name.text,literal(p.initializer)]))
  if(ts.isArrayLiteralExpression(node))return node.elements.map(literal)
  if(ts.isStringLiteral(node))return node.text
  if(ts.isNumericLiteral(node))return Number(node.text)
  if(ts.isPrefixUnaryExpression(node)&&node.operator===ts.SyntaxKind.MinusToken)return -literal(node.operand)
  if(node.kind===ts.SyntaxKind.TrueKeyword)return true
  if(node.kind===ts.SyntaxKind.FalseKeyword)return false
  throw Error('Non-literal shooting parameter')
}
function data(file,name){
  const source=readFileSync(new URL('../'+file,import.meta.url),'utf8')
  const ast=ts.createSourceFile(file,source,ts.ScriptTarget.Latest,true)
  const declaration=ast.statements.find(s=>ts.isVariableStatement(s)&&s.declarationList.declarations[0].name.text===name)
  return literal(declaration.declarationList.declarations[0].initializer)
}
const lenses=data('director.ts','driving')
const plates=data('plates.ts','shots')
export const plateSpeeds=plates.map(shot=>shot[4])
export const plateWeather=plates.map(shot=>shot[9])
