import { farmFinish } from './farm-finish'
import type { Frame } from './farm-kit'

const ivory = 0xf8f8f2, zinc = 0xc3cfd0, slate = 0x35434b, glassBlue = 0x1d3342
const lit = 0xffc383, honey = 0xffdfac
const sides = [-1,1]

// Sæból 1. The house and the four shed gables behind it identify this view
// of the southeast end and northeast wall. Heights and bay centres are estimates.
// https://skraning.minjastofnun.is/Verkefni_1761.pdf#page=10 (fig. 6)
// https://sogurogsagnir.is/sagnabrunnur/saebol/ describes the yard-facing dormer.
export function saebolWest(p: Frame, w: number, d: number) {
  const { quad, glass, step, finish } = farmFinish(p)
  const h = 3.14, rise = 3.19, plinth = .23
  const wall = 0xe6ece9, base = 0x929f9e

  function sash(f: Frame, width: number, height: number, tint: number, divided = true) {
    f.box(0x879595,0,-.03,.024,width+.24,height+.24,.073)
    f.box(ivory,0,0,.072,width+.175,height+.167,.092)
    f.shape(tint ? 'pane' : 'box',tint || glassBlue,0,0,.124,width,height,.028)
    glass(f.at(0,0,.147),width,height,tint,'curtains')
    if (tint) f.shape('halo',0xf29a54,0,0,.21,width*1.85,height*1.92,1)
    if (divided) f.box(ivory,0,0,.164,.065,height+.046,.055)
    f.box(ivory,0,.235*height,.162,width+.02,.063,.056)
    f.box(0xa0aba9,0,-height/2-.104,.105,width+.31,.082,.27)
    f.box(ivory,0,-height/2-.067,.117,width+.29,.05,.316)
  }

  function entrance(f: Frame) {
    const door = f.at(0,plinth,0)
    door.box(slate,0,1.094,.04,1.25,2.28,.115)
    door.box(ivory,0,1.104,.099,1.187,2.21,.088)
    door.box(0x696863,0,1.052,.145,1.034,2.113,.06)
    for (const s of sides) {
      door.box(0x474641,s*.232,1.067,.18,.41,1.9,.04)
      door.box(0x77756c,s*.232,1.067,.199,.35,1.84,.032)
    }
    door.box(0x829090,0,.068,.203,1.02,.125,.044)
    door.box(0x2c3636,.417,1.035,.227,.078,.264,.048)
    door.box(0xffda9f,.364,1.079,.264,.157,.045,.064)
    f.box(base,0,plinth-.77,.41,1.5,1.54,.85)
    step(f,plinth,.41,1.5,.85)
    f.at(0,0,.45).shade(3.6,3.1,.42)
  }

  // Let the ribs run continuously up the gable ends.
  function clad(f: Frame, a: number, low: number, high: number, paint: number, peak = false, eave = high) {
    const b = peak ? .001 : a
    quad(f,paint,[6,peak ? high+1 : eave,0,0],[-a,low,.018,-a,low],[a,low,.018,a,low],
      [b,high,.018,b,high],[-b,high,.018,-b,high])
  }

  // Raised seam sheets sit just above the plain backing roof, which also
  // supplies the distant silhouette and the shadow of each pitched plane.
  function roof(q: Frame, width: number, length: number, eave: number, lift: number) {
    const run = width/2+.21, end = length/2+.16
    const top = eave+lift+.072, fall = lift*run/(width/2)
    const slope = Math.atan2(fall,run), breadth = Math.hypot(run,fall)
    const outer = top + .105
    for (const s of sides) {
      const side = q.at(0,0,0,s*Math.PI/2)
      q.box(zinc,s*run/2,top-fall/2,0,breadth,.146,2*end,-s*slope)
      quad(side,zinc,[1,.399,0,0],[-end,outer-fall,run,-end,0],[end,outer-fall,run,end,0],
        [end,outer,0,end,breadth],[-end,outer,0,-end,breadth])
      side.box(0x607478,0,top-fall-.063,run-.08,2*end,.171,.161)
      side.box(zinc,0,top-fall+.019,run+.012,2*end,.103,.091)
      for (const t of sides) {
        q.beam(ivory,[0,top,t*end],[s*run,top-fall,t*end],.202,.11)
      }
    }
    q.box(0xe6edeb,0,outer+.04,0,.208,.102,2*end+.077)
  }

  // The return takes up part of the original measured envelope.
  const projection = 1.05, main = w-projection, house = p.at(projection/2,0,0)
  p.shade(w+4,d+4)
  house.box(base,0,plinth-3.2,0,main+.126,6.4,d+.126)
  house.box(wall,0,(h+plinth)/2,0,main,h-plinth,d)
  house.shape('gable',wall,0,h,0,main,rise,d)
  roof(house,main,d,h,rise)
  for (const side of sides) {
    const end = house.at(0,0,side*d/2,side > 0 ? 0 : Math.PI)
    const flank = house.at(side*main/2,0,0,side*Math.PI/2)
    clad(end,main/2,h,h+rise,wall,true)
    for (const [f,half] of [[end,main/2],[flank,d/2]] as const) {
      quad(f,base,[3,0,0,0],[-half,-1,.072,-half,-1],[half,-1,.072,half,-1],
        [half,plinth,.072,half,plinth],[-half,plinth,.072,-half,plinth])
      clad(f,half,plinth,h,wall,false,f === end ? h+rise : h)
      f.box(0xc3ceca,0,plinth+.022,.053,2*half,.096,.107)
    }
    for (const s of sides) {
      flank.box(ivory,s*(d/2-.028),h/2+.038,.014,.13,h-.24,.129)
      const pipe = flank.at(s*(d/2-.24),0,0)
      pipe.box(0xb6c3c4,0,h/2,.147,.106,h-.39,.114)
      pipe.beam(zinc,[0,h-.21,.147],[0,h-.063,.209],.115)
      pipe.beam(zinc,[0,.23,.147],[0,.126,.389],.111)
      for (const y of [.5,h-.57]) pipe.box(0x768484,0,y,.144,.139,.051,.143)
    }
  }

  // The two openings below the southeast loft light are wider and lower.
  const se = house.at(0,0,d/2)
  sash(se.at(-3.56,1.68,0),1.68,1.24,lit)
  sash(se.at(3.52,1.68,0),1.68,1.24,honey)
  sash(se.at(0,4.43,0),1.55,1.19,0)
  const yard = p.at(w/2,0,0,Math.PI/2)
  sash(yard.at(-7.15,1.77,0),1.57,1.26,honey)
  sash(yard.at(-4.57,1.77,0),.89,1.26,honey,false)
  entrance(yard.at(-2.76,0,0))
  sash(yard.at(-.24,1.77,0),1.66,1.26,lit)
  sash(yard.at(3.58,1.77,0),.91,1.26,0,false)
  sash(yard.at(6.7,1.77,0),1.66,1.26,honey)
  yard.at(-.24,0,.52).pool(4.4,5.3,.13)

  // The 2012 hillside view shows the taller, offset southwest return.
  // https://www.flickr.com/photos/petroarktos/7755019346/
  // The narrow strip and staggered windows are visible. The low dark
  // opening retains the game's door interpretation.
  const sw = p.at(-w/2,0,-1.26,-Math.PI/2)
  const half = 3.29, run = w/2+projection/2, low = 5.87, high = h+rise+.135
  const angle = Math.atan2(high-low,run)
  sw.box(base,0,plinth-3.2,-projection/2,2*half+.1,6.4,projection+.12)
  sw.box(ivory,0,(plinth+low)/2,-run/2,2*half,low-plinth,run)
  sw.shape('box',ivory,0,(high+low)/2-.34,-run/2,2*half,.68,run,0,angle)
  sw.shape('box',zinc,0,(high+low)/2,-run/2,2*half+.35,.154,run+.32,0,angle)
  sw.box(0x849699,0,low-.064,.13,2*half+.35,.157,.128)
  quad(sw,zinc,[1,.399,0,0],[-half-.17,low+.09,.13,-half,0],[half+.17,low+.09,.13,half,0],
    [half+.17,high+.1,-run,half,run],[-half-.17,high+.1,-run,-half,run])
  quad(sw,ivory,[4,1.65-low,.94,.73],[-half,plinth,.014,-half-.66,plinth-low],[half,plinth,.014,half-.66,plinth-low],
    [half,low,.014,half-.66,0],[-half,low,.014,-half-.66,0])
  sash(sw.at(-2.46,3.34,0),.43,3.12,lit,false)
  sash(sw.at(-.66,4.32,0),.55,1.25,honey,false)
  sash(sw.at(1.63,4.32,0),1.55,1.21,honey)
  sash(sw.at(.66,1.65,0),1.46,1.16,0)
  entrance(sw.at(-1.24,0,0))

  // The hillside view shows the northwest loft opening. Keep the previous
  // three ground-floor bays below it, hidden behind the shed roofs.
  const nw = house.at(0,0,-d/2,Math.PI)
  for (const i of [-1,0,1]) sash(nw.at(i*main/3,1.77,0),1.45,1.16,i === 0 ? lit : honey)
  sash(nw.at(0,4.43,0),1.13,1.21,0)

  // A square-cheeked cross gable runs back into the main pitch. Its sides
  // disappear into the sheets as the roof rises to the centre of the house.
  const cheek = 4.34, eave = 5.38, lift = .83, paint = 0xf3e5ca
  const depth = main/2-.48
  const dormer = yard.at(-.14,0,-.29)
  const centre = dormer.at(0,0,-depth/2)
  centre.box(wall,0,(h+eave)/2,0,cheek,eave-h,depth)
  centre.shape('gable',paint,0,eave,0,cheek,lift,depth)
  roof(centre,cheek,depth,eave,lift)
  for (const s of sides) {
    clad(centre.at(s*cheek/2,0,0,s*Math.PI/2),depth/2,h,eave,wall)
    dormer.box(ivory,s*(cheek/2-.024),(eave+h)/2,.01,.127,eave-h,.128)
  }
  clad(dormer,cheek/2,h,eave,paint,false,eave+lift)
  clad(dormer,cheek/2,eave,eave+lift,paint,true)
  sash(dormer.at(0,4.45,0),1.66,1.26,0)
  dormer.box(zinc,0,h+.34,.061,cheek+.11,.124,.144)
  finish('Sæból 1 · yard dormer and silver gables')
}
