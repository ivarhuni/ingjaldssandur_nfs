import { tr } from './i18n'
import type { RoamDrive } from './roam-drive'

export type RoamZone = { id:string, name:string, x:number, z:number }
export type RoamFind = {
  id:string, zone:string, x:number, z:number, radius:number,
  kind:'treasure'|'nitro'|'star'|'quad'|'six'
}

// Play placements in the same east/south frame as 624. The keepsakes are
// fictional, just off the approach lanes, never inside a building or in Áin.
export const roamZones:readonly RoamZone[] = [
  {id:'brekka', name:'Brekka', x:76, z:2},
  {id:'hraun', name:'Hraun', x:109, z:684},
  {id:'alfadalur', name:'Álfadalur', x:-647, z:-478},
  {id:'vonarland', name:'Samkomuhúsið', x:-712, z:-793},
  {id:'astun', name:'Ástún', x:-637, z:-1309},
  {id:'airport', name:'Flugvöllur', x:-555, z:-1661},
  {id:'saebol', name:'Sæból', x:-866, z:-2476},
]

const treasures = roamZones.map(({id,x,z}):RoamFind=>({
  id:id+'-treasure', zone:id, x, z, kind:'treasure', radius:12,
}))

function trail(zone:string,...points:[kind:'star'|'nitro',x:number,z:number][]):RoamFind[] {
  return points.map(([kind,x,z],i)=>({id:zone+'-'+kind+'-'+i,zone,x,z,kind,radius:9}))
}

export const roamFinds:readonly RoamFind[] = [
  ...treasures,
  {id:'brekka-quad',zone:'brekka',kind:'quad',x:28,z:7,radius:12},
  {id:'hraun-six',zone:'hraun',kind:'six',x:82,z:700,radius:12},
  // Hold just the accelerator for the first star and treasure. Curve back
  // through the meadow to the bridge, then follow either fork in any order.
  ...trail('brekka',['star',50,2],['nitro',112,39],['star',128,155],['star',138,249],['nitro',65,242]),
  ...trail('hraun',['star',-111,225],['nitro',-64,335],['star',-18,491],['star',54,624]),
  ...trail('alfadalur',['nitro',-183,16],['star',-304,-196],['star',-421,-468],['nitro',-532,-473]),
  ...trail('vonarland',['star',-424,-767],['nitro',-550,-769],['star',-679,-769]),
  ...trail('astun',['nitro',-435,-967],['star',-497,-1260],['star',-614,-1262]),
  ...trail('airport',['nitro',-541,-1455],['star',-585,-1650],['star',-644,-1944]),
  ...trail('saebol',['nitro',-660,-2143],['star',-682,-2352],['star',-754,-2408]),
]

export function roamFindName(find:RoamFind) {
  switch(find.kind) {
    case 'star':return tr('Star','Stjarna')
    case 'nitro':return tr('Full boost','Fullt nitró')
    case 'quad':return tr('Quad bike','Fjórhjól')
    case 'six':return tr('Six-wheeler','Sexhjól')
    case 'treasure':
      switch(find.zone) {
        case 'brekka':return tr('Golden sheep bell','Gullbjalla')
        case 'hraun':return tr('Lava heart','Hraunhjarta')
        case 'alfadalur':return tr('Elf key','Álfalykill')
        case 'vonarland':return tr('Kubb king','Kubbakóngur')
        case 'astun':return tr('Golden wrench','Gullskiptilykill')
        case 'airport':return tr('Toy plane','Leikfangaflugvél')
        case 'saebol':return tr('Silver shell','Silfurskel')
        default:return tr('Treasure','Fjársjóður')
      }
  }
}

const key='sandur.roam.discoveries.v1'
type StorageSlot=Pick<Storage,'getItem'|'setItem'>
type Traveller=Pick<RoamDrive,'x'|'z'|'nitro'|'recovered'>

export class RoamDiscoveries {
  private readonly found=new Set<string>()
  private readonly cooling=new Map<string,number>()
  private clock=0
  private lastStar=-Infinity
  private previousX?:number
  private previousZ=0
  readonly total=treasures.length
  streak=0

  constructor(private readonly store:()=>StorageSlot=()=>localStorage) {
    try {
      const records:unknown=JSON.parse(store().getItem(key)??'null')
      if(Array.isArray(records))for(const f of roamFinds) {
        if(f.kind!=='star' && f.kind!=='nitro' && records.includes(f.id))this.found.add(f.id)
      }
    } catch { /* Play normally without a readable save. */ }
  }

  get count() {return treasures.reduce((n,f)=>n+Number(this.found.has(f.id)),0)}

  unlocked(kind:'quad'|'six') {
    return roamFinds.some(f=>f.kind===kind && this.found.has(f.id))
  }

  // Stations remain usable on every visit. Their first approach is the
  // discovery, while actually borrowing a ride always takes a button press.
  available(find:RoamFind) {
    return find.kind==='treasure' ? !this.found.has(find.id) : !this.cooling.has(find.id)
  }

  nearest(x:number,z:number) {
    let closest:RoamFind|undefined, best=Infinity
    for(const f of treasures) {
      if(this.found.has(f.id))continue
      const d=(f.x-x)**2+(f.z-z)**2
      if(d<best){best=d;closest=f}
    }
    return closest
  }

  // Picking up a star and greeting Álfasteinninn share the same clock.
  star(run:Pick<Traveller,'nitro'>) {
    this.streak++
    this.lastStar=this.clock
    run.nitro=Math.min(1,run.nitro+.25)
  }

  update(dt:number,run:Traveller):RoamFind|undefined {
    this.clock+=dt
    if(this.clock-this.lastStar>20)this.streak=0
    const {x,z}=run
    const dx=x-(this.previousX??x), dz=this.previousX===undefined?0:z-this.previousZ
    this.previousX=x
    this.previousZ=z
    if(run.recovered || dt<=0)return

    // Sweep short steps for fast vehicles. A reset or relocation must
    // never collect everything along the line to the new position.
    const length2=dx*dx+dz*dz
    for(const f of roamFinds) {
      if(this.found.has(f.id))continue
      const u=f.x-x, v=f.z-z
      const ready=this.cooling.get(f.id)
      if(ready!==undefined) {
        // A parked car cannot farm the same pickup on a timer.
        if(this.clock>=ready && u*u+v*v>(f.radius+4)**2)this.cooling.delete(f.id)
        continue
      }
      if(Math.abs(u)>f.radius+20 || Math.abs(v)>f.radius+20)continue
      const t=length2>0 && length2<=20**2?Math.max(0,Math.min(1,-(u*dx+v*dz)/length2)):0
      if((u+dx*t)**2+(v+dz*t)**2>f.radius**2)continue
      if(f.kind==='star' || f.kind==='nitro') {
        this.cooling.set(f.id,this.clock+15)
        if(f.kind==='nitro')run.nitro=1
        else this.star(run)
      } else {
        this.found.add(f.id)
        try {this.store().setItem(key,JSON.stringify([...this.found]))}
        catch { /* Keep finds for this outing even if storage is disabled. */ }
      }
      return f
    }
  }
}
