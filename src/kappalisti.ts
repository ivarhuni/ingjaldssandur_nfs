import { write } from './party/album'
import { cars } from './cars'
import { drivers, type DriverId } from './driver-roster'
import { localGridSize } from './race'
import type { Car } from './types'

// Up the board by height. The chapter order differs: Logi races before the
// fog and the snow. Nothing about another mission or a saved Cup lives here.
export const rungs = [1,2,3,4,5,6,7,8] as const
export type Rung = typeof rungs[number]
export const ladder = {
  1:{chapter:10, drivers:[],                  step:'road-624', tracks:['road-624'],                          light:['aurora']},
  2:{chapter:5,  drivers:['logi'],            step:'cup-3',    tracks:['vonarland','saebol','saebol-3'], light:['day','sunset','blue']},
  3:{chapter:8,  drivers:['halli'],           step:'rung-3',   tracks:['hraun'],                        light:['blue']},
  4:{chapter:6,  drivers:['kristjan'],        step:'rung-4',   tracks:['hals'],                         light:['blue']},
  5:{chapter:4,  drivers:['halla'],           step:'rung-5',   tracks:['saebol'],                       light:['sunset']},
  6:{chapter:4,  drivers:['siggi'],           step:'rung-6',   tracks:['saebol-1'],                     light:['day']},
  7:{chapter:3,  drivers:['gudni','mundi'],   step:'rung-7',   tracks:['brekka'],                       light:['sunset']},
  8:{chapter:2,  drivers:['gummi'],           step:'rung-8',   tracks:['astun'],                        light:['sunset']},
} as const
export type Rival = typeof ladder[Rung]['drivers'][number] | 'eyrun'
export const rungStep=(n:Rung)=>ladder[n].step
export const rivalDriver=(id:DriverId)=>drivers.find(d=>d.id===id)!
export const rivalCar=(id:DriverId)=>cars.find(c=>c.id===rivalDriver(id).car)!
export const rungOf=(id:Rival)=>rungs.find(n=>(ladder[n].drivers as readonly Rival[]).includes(id))
const trail = [8,7,6,5,2,4,3,1] as const
export const nextRung=(book:Ladder)=>trail.find(n=>!book[n])??trail.find(n=>book[n]!=='gold')??1
export const ladderKey='sandur.kappalisti.v1'
export type Ladder = Partial<Record<Rung,'tick'|'gold'>>
type Store=Pick<Storage,'getItem'|'setItem'>
const local=():Store|undefined=>{
  try {return typeof window==='undefined'?undefined:window.localStorage} catch {return undefined}
}

export function chalkBook(store=local()) {
  const memory:Ladder={}
  function read():Ladder {
    // Re-read before each award. A late, slower run cannot erase a star.
    let saved:unknown
    try {saved=JSON.parse(store?.getItem(ladderKey)??'{}')}catch {}
    if(saved && typeof saved==='object' && !Array.isArray(saved)) {
      for(const n of rungs) {
        const mark=(saved as Ladder)[n]
        if(mark==='gold' || mark==='tick' && !memory[n])memory[n]=mark
      }
    }
    return {...memory}
  }
  function finish(n:Rung,won:boolean) {
    read()
    memory[n]=won||memory[n]==='gold'?'gold':'tick'
    try {if(store)write(store,ladderKey,JSON.stringify(memory))}catch { /* Keep this visit's ticks. */ }
    return {...memory}
  }
  return {read,finish}
}
const book=chalkBook()
export const readLadder=book.read
export const finishRung=book.finish
export const completedRungs=(marks=readLadder())=>trail.filter(n=>marks[n]).map(rungStep)

// Supply these eleven seats in order to Race. A completed neighbour now
// drives their own car, with their own name. Unmet racers' cars can fill the
// remaining places anonymously. Mamma's second red CX-30 is only in the final.
export type StoryCar=Car & { storyPlate?:string }
export function storyGrid(n:Rung|'neon-cup',marks=readLadder()):StoryCar[] {
  const named:readonly DriverId[]=n==='neon-cup'?['logi','eyrun']:ladder[n].drivers
  const ids=new Set<DriverId>(named)
  for(const done of trail)if(marks[done])for(const id of ladder[done].drivers)ids.add(id)
  const field:StoryCar[]=[]
  const used=new Set<Car['id']>(['cx30'])
  for(const id of ids) {
    const car=rivalCar(id)
    field.push({...car,storyPlate:rivalDriver(id).name})
    used.add(car.id)
  }
  for(const car of cars) {
    if(field.length>=localGridSize-1)break
    if(!used.has(car.id))field.push(car)
  }
  return field
}
