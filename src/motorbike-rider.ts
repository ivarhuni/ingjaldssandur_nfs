import * as T from 'three'
import { loft } from './motorbike-loft'
import { BodyMesh, mix, type P } from './body-mesh'
import { vehicleDetail, vehicleCanvas } from './vehicle-detail'

const tau=2*Math.PI
const {cos,sin,PI}=Math

// One shared map, including the unprinted graphite at the lower left.
// The one-draw rival uses the same wrap. Keep the number on the broad
// face of the back protector, clear of its wraparound edges.
function jacket(){
  if(typeof document==='undefined')return null
  const scale=vehicleDetail(.5,.75,1)
  const {canvas,ctx}=vehicleCanvas(1024*scale,512*scale)
  if(!ctx)return null
  const c=ctx
  c.scale(scale,scale)
  const red='#fa4025', ivory='#fff6df', dark='#111827'
  c.fillStyle='#374050'
  c.fillRect(0,0,1024,512)
  function patch(color:string,...points:number[]){
    c.fillStyle=color
    c.beginPath()
    for(let i=0;i<points.length;i+=2)c.lineTo(points[i],points[i+1])
    c.closePath()
    c.fill()
  }
  for(const side of [1,-1]){
    c.save()
    if(side===-1){c.translate(1024,0);c.scale(-1,1)}
    // The front zipper sits at the UV seam. The shoulder yoke wraps
    // around the ribcage and exposes a ribbed stretch gusset below.
    patch(dark,0,12,213,55,208,159,127,289,80,369,0,361)
    patch('#586575',6,125,218,61,170,139,102,277,8,182)
    patch(red,8,105,205,53,191,82,9,153)
    patch(ivory,8,159,174,95,137,135,7,183)
    patch('#96a5b0',2,42,5,42,5,364,2,364)
    patch('#202838',118,341,217,130,298,125,414,349,372,367,206,358)
    for(let i=0;i<9;i++){
      const y=189+18*i
      patch('#4a5564',291,y,344+i*4,y+7,350+i*4,y+17,292,y+9)
      patch('#101925',290,y+9,350+i*4,y+17,350+i*4,y+20,289,y+12)
    }
    patch('#657487',258,66,417,43,514,53,514,93,358,100)
    patch(dark,233,94,347,80,514,98,514,155,442,187,435,347,316,197)
    patch(red,238,86,363,67,514,87,514,119,360,105,438,317,344,203)
    patch('#ff8056',267,90,355,72,514,91,514,96,358,77)
    patch(ivory,249,101,316,126,408,297,295,188)
    patch('#b82018',349,145,411,260,429,317,402,284)
    patch(ivory,341,56,417,60,514,72,514,81,408,69,334,65)
    patch(ivory,352,100,398,111,438,278,423,246)
    // Contrast stitch along the tapered outside edge.
    c.fillStyle='#ffb699'
    for(let i=0;i<19;i++)c.fillRect(354+i*3.9,113+i*10.2,1.5,4.5)
    c.restore()
  }
  patch(dark,402,125,622,125,604,222,572,252,452,252,420,222)
  patch('#303c50',414,132,610,132,592,226,432,226)
  c.fillStyle=ivory
  c.font='italic 800 93px "Barlow Condensed", Arial, sans-serif'
  c.textAlign='center'
  c.textBaseline='middle'
  c.fillText('624',512,177,155)
  patch(red,464,229,560,229,548,236,476,236)
  for(let i=0;i<5;i++){
    const x=440+4*i, y=258+14*i
    patch(dark,x,y,1024-x,y,1018-x,y+10,x+6,y+10)
    patch('#6b7785',x+4,y,1020-x,y,1018-x,y+3,x+6,y+3)
  }
  c.fillStyle=dark
  c.fillRect(0,343,1024,38)
  c.fillStyle=red
  c.fillRect(0,338,1024,6)
  c.fillStyle='#596478'
  c.fillRect(0,379,1024,4)
  // Twin rows of perforations across the back of the yoke.
  c.fillStyle='#361d25'
  for(let y=105;y<=114;y+=9)for(let x=428+(y%2)*4;x<596;x+=9)c.fillRect(x,y,3,3)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.name='Rider leathers'
  map.anisotropy=4
  return map
}

// Jacket, armour, boots and gloves stay in the sprung chassis batches.
// The only moving group is the original helmet pivot.
export function bikeRider(g:BodyMesh, frame:T.Group, visor:T.Material, steel:T.Material, ink:T.Material) {
  const leather=(name:string,color:number,roughness:number)=>new T.MeshStandardMaterial({
    name,color,roughness,metalness:.13,side:T.DoubleSide
  })
  const suit=leather('Graphite leathers',0x374050,.56)
  suit.map=jacket()
  if(suit.map)suit.color.set(0xffffff)
  const pads=leather('Rider armour',0x657383,.36)
  const red=leather('Vermilion panels',0xf1311c,.32)
  const white=leather('Reflective piping',0xfff2dc,.29)
  const cnt=vehicleDetail(12,16,22)
  // Pelvis, tucked waist, lower ribs, scapulae and trapezius. Round the
  // sides of the spine hump into the jacket instead of adding a backpack.
  const torso=loft([
    [.767,.308,.078,.064],[.811,.305,.159,.131],[.878,.296,.184,.154],
    [.94,.266,.173,.142],[1.002,.219,.151,.130],[1.058,.183,.165,.146],
    [1.119,.133,.196,.165],[1.173,.085,.223,.177],[1.219,.035,.236,.184],
    [1.258,-.008,.242,.173],[1.302,-.048,.215,.155],
    [1.333,-.081,.165,.127],[1.355,-.096,.109,.082]
  ])
  const body=(a:number,t:number,o=0):P=>{
    const [y,z,rx,rz]=torso(t)
    const back=Math.max(0,cos(a))
    const hump=.057*back**9*Math.exp(-(((t-8.2)/2.75)**2))
    const tuck=.005*sin((t-4)*PI*3)*back*Math.exp(-((t-4)**2))
    return [(rx+o)*sin(a),y,z+(rz+o)*cos(a)+hump+tuck]
  }
  g.grid(suit,cnt*2,vehicleDetail(18,24,30),(u,v)=>body(PI+u*tau,12*v),(u,v)=>[u,v])
  // Pleats wrap around the flexion point above the kidney belt.
  for(let i=0;i<3;i++){
    g.grid(ink,cnt,2,(u,v)=>body((u-.5)*3.3,4.04+.33*i+.18*v,.005+.004*sin(PI*v)))
  }
  g.grid(pads,8,2,(u,v)=>body((u-.5)*.81,3.24+.45*v,.005))
  g.grid(ink,8,1,(u,v)=>body((u-.5)*.71,3.32+.27*v,.009))
  // A padded roll closes the gap to the moving helmet at full lean.
  const collar=loft([[1.304,-.071,.128,.131],[1.332,-.086,.142,.144],
    [1.35,-.096,.13,.13],[1.362,-.111,.115,.112],[1.39,-.134,.096,.096],[1.434,-.15,.087,.088]])
  const neck=(a:number,t:number,d=0):P=>{
    const [y,z,w,l]=collar(t)
    return [(w+d)*sin(a),y,z+(l+d)*cos(a)]
  }
  g.grid(suit,cnt,9,(u,v)=>neck(u*tau,v*5))
  g.grid(red,cnt,2,(u,v)=>neck(u*tau,.55+.86*v,.005))
  g.grid(white,cnt,1,(u,v)=>neck(u*tau,1.66+.27*v,.005))
  for(const s of [-1,1]){
    // A single casing from hip to ankle, with a shaped kneecap and
    // an accordion panel through the back of the bend.
    const leg=loft([
      [.933,.108,.303,.036,.046],[.905,.122,.291,.086,.106],
      [.858,.136,.232,.103,.142],[.805,.173,.172,.108,.172],
      [.758,.205,.089,.094,.166],[.706,.228,.013,.091,.127],
      [.664,.24,-.034,.084,.103],[.62,.235,.012,.078,.133],
      [.563,.221,.074,.08,.133],[.503,.214,.154,.082,.13],
      [.439,.209,.224,.074,.115],[.368,.208,.278,.065,.081],[.316,.21,.29,.061,.059]
    ])
    const trouser=(t:number,a:number,d=0):P=>{
      const [y,x,z,rx,rz]=leg(t)
      return [s*(x+(rx+d)*cos(a)),y,z-(rz+d)*sin(a)]
    }
    g.grid(suit,cnt,vehicleDetail(13,18,22),(u,v)=>trouser(7.85*v,u*tau))
    g.grid(red,5,10,(u,v)=>trouser(1.41+v*4.05,-.65+1.1*v+(.87-.42*v)*u,.006))
    g.grid(white,2,9,(u,v)=>trouser(1.74+v*3.65,-.76+1.02*v+.166*u,.009))
    g.grid(ink,9,7,(u,v)=>trouser(5+2.41*v,-.25+2.75*u,.007))
    g.grid(pads,8,6,(u,v)=>trouser(5.31+1.88*v,-.18+2.16*u,.012))
    g.grid(ink,5,4,(u,v)=>trouser(5.61+1.15*v,.03+1.18*u,.018))
    g.grid(red,5,2,(u,v)=>trouser(6.28+.21*v,.06+.97*u,.023))
    for(let i=0;i<3;i++)g.grid(pads,6,1,(u,v)=>trouser(5.42+.45*i+.14*v,-1.96+1.34*u,.006))
    // Boots overlap the trouser cuffs and stop just above the pegs.
    g.grid(ink,cnt,9,(u,v)=>trouser(7.4+4.6*v,tau*u,.006))
    g.grid(red,cnt,2,(u,v)=>trouser(7.54+.45*v,tau*u,.011))
    g.grid(pads,8,6,(u,v)=>trouser(8.04+3.45*v,-.87+1.99*u,.011))
    g.grid(white,2,6,(u,v)=>trouser(8.24+2.83*v,.29+.18*u+.27*v,.016))
    g.grid(red,5,6,(u,v)=>trouser(8.13+3.6*v,-2.31+.55*v+1.22*u,.012))
    for(let i=0;i<2;i++)g.grid(ink,8,1,(u,v)=>trouser(9.13+i*.97+.19*v,-2.16+2.37*u,.016))
    const foot=loft([[.284,.222,.231,.069,.137],[.302,.222,.223,.074,.148],
      [.332,.224,.225,.073,.147],[.353,.222,.234,.069,.128],
      [.375,.218,.269,.067,.092],[.402,.213,.278,.059,.072]])
    const boot=(t:number,a:number,d=0):P=>{
      const [y,x,z,rx,rz]=foot(t)
      return [s*(x+cos(a)*(rx+d)),y,z+sin(a)*(rz+d)]
    }
    g.grid(ink,cnt,8,(u,v)=>boot(v*5,u*tau))
    g.grid(ink,cnt,1,(u,v)=>{
      const [x,y,z]=boot(0,u*tau)
      return [mix(x,s*.222,v),y,mix(z,.231,v)]
    })
    g.grid(pads,9,3,(u,v)=>boot(1.34+1.57*v,-2.33+2.32*u,.006))
    g.grid(red,9,3,(u,v)=>boot(1.13+1.56*v,.27+2.11*u,.006))
    g.grid(white,8,1,(u,v)=>boot(.76+.34*v,-1.67+3.46*u,.005))
    // One continuous sleeve from the shoulder to the handlebars. The
    // local cross section rolls around the elbow as the arm bends.
    // Each sample gives x/y/z, width, depth, bend and lateral slope.
    const arm=loft([
      [.152,1.278,-.065,.047,.069,-.36,.72],[.194,1.248,-.05,.085,.099,-.33,.75],
      [.229,1.215,-.032,.094,.109,-.32,.72],[.259,1.179,-.019,.081,.09,-.33,.65],
      [.288,1.137,-.006,.073,.082,-.2,.56],[.31,1.098,.001,.067,.073,.12,.5],
      [.323,1.064,-.009,.069,.073,.56,.35],[.33,1.042,-.041,.069,.071,1.08,.12],
      [.33,1.032,-.097,.068,.074,1.44,0],[.329,1.025,-.155,.061,.066,1.45,0],
      [.328,1.018,-.213,.053,.055,1.45,0],[.327,1.011,-.286,.046,.044,1.45,0],
      [.326,1.005,-.342,.042,.042,1.45,0]
    ])
    const sleeve=(t:number,a:number,d=0):P=>{
      const [x,y,z,width,depth,bend,slope]=arm(t)
      const outer=(width+d)*cos(a)/Math.hypot(1,slope)
      const h=(depth+d)*sin(a)
      return [s*(x+outer),y+slope*outer*cos(bend)+h*sin(bend),z+slope*outer*sin(bend)-h*cos(bend)]
    }
    g.grid(suit,cnt,vehicleDetail(15,21,27),(u,v)=>sleeve(12*v,u*tau))
    // Formed shoulder cup, contrasting yoke, elbow slider and forearm.
    g.grid(red,10,6,(u,v)=>sleeve(.86+2.89*v,-2.32+.27*v+3.94*u,.007))
    // The bevel returns each plate to its leather backing at the edge.
    const cup=(u:number,v:number,d:number):P=>{
      const corner=(2*u-1)**4
      return sleeve(1.08+1.8*v+corner*(.32-.61*v),-1.23+2.24*u,d)
    }
    g.grid(ink,8,5,(u,v)=>cup(u,v,.011))
    g.grid(pads,10,6,(u,v)=>cup(.045+.91*u,.055+.88*v,.011+.014*Math.min(1,6*u,6-6*u,6*v,6-6*v)))
    for(let i=0;i<3;i++)g.grid(ink,4,1,(u,v)=>cup(.27+.46*u,.28+i*.18+.073*v,.027))
    g.grid(white,8,3,(u,v)=>sleeve(2.79+.62*v+.3*u,-2.07+2.63*u,.013))
    g.grid(red,8,6,(u,v)=>sleeve(4.02+3.08*v,-1.89+.79*v+2.37*u,.006))
    g.grid(ink,7,6,(u,v)=>sleeve(4.91+2.46*v,-1.72+2.08*u,.012))
    g.grid(pads,8,6,(u,v)=>sleeve(5.12+1.97*v,-1.61+1.76*u,.012+.012*Math.min(1,6*u,6-6*u,6*v,6-6*v)))
    g.grid(white,5,1,(u,v)=>sleeve(5.68+.2*v,-1.38+1.18*u,.026))
    g.grid(red,7,5,(u,v)=>sleeve(7.29+2.76*v,-.42+.42*v+(1.94-.97*v)*u,.006))
    g.grid(white,3,5,(u,v)=>sleeve(7.56+2.5*v,-.47+.48*v+.24*u,.011))
    // The cuff leads into one glove palm with four fingers curling
    // around the transverse grip. The thumb tucks under the bar.
    g.grid(ink,cnt,4,(u,v)=>sleeve(9.78+2.08*v,tau*u,.008))
    g.grid(red,cnt,2,(u,v)=>sleeve(9.84+.43*v,tau*u,.012))
    g.grid(pads,5,2,(u,v)=>sleeve(10.57+.71*v,-.8+1.47*u,.014))
    g.grid(white,4,1,(u,v)=>sleeve(10.75+.21*v,-.68+1.21*u,.017))
    g.oval(ink,[s*.328,1.005,-.343],.061,.048,.058,10)
    g.oval(red,[s*.329,1.034,-.34],.059,.026,.056,10)
    for(let finger=0;finger<4;finger++) {
      const x=s*(.287+.027*finger),k=finger===3?.87:1
      g.grid(ink,7,7,(u,v)=>{
        const a=-.46+3.45*v, r=(.039+.013*cos(tau*u))*k
        return [x+.013*sin(tau*u),1.005+cos(a)*r,-.349-sin(a)*r]
      })
      g.oval(pads,[x,1.045,-.373],.011,.014*k,.021*k,6)
    }
    g.oval(red,[s*.283,.994,-.347],.022,.017,.049,8)
  }
  // The moving shell has a short chin guard, an inset shield and a
  // swept extractor. Keep both the badge and the brow legible in profile.
  const head=new T.Group()
  head.name='Rider helmet'
  head.position.set(0,1.513,-.182)
  frame.add(head)
  const h=new BodyMesh()
  const shell=loft([
    [-.154,-.041,.089,.112],[-.139,-.051,.126,.152],[-.106,-.041,.144,.174],
    [-.063,-.026,.154,.179],[-.006,-.006,.158,.179],[.052,.003,.153,.172],
    [.104,.003,.131,.143],[.14,.002,.094,.107],[.16,.001,.052,.061],[.167,0,.001,.001]
  ])
  const point=(a:number,t:number,d=0):P=>{
    const [y,z,rx,rz]=shell(t)
    return [(rx+d)*sin(a),y,z+(rz+d)*cos(a)]
  }
  const count=vehicleDetail(22,28,36)
  h.grid(suit,count,18,(u,v)=>point(u*tau,9*v))
  h.grid(ink,count,2,(u,v)=>point(u*tau,.85*v,.004))
  // Sweep both visor edges to the pivot, keeping the optical area tall.
  const shield=(u:number,v:number,d:number):P=>{
    const a=(u-.5)*3.05, edge=Math.pow(Math.abs(2*u-1),3)
    return point(PI+a,2.92+.64*edge+v*(2.55-1.19*edge),d)
  }
  h.grid(ink,count,5,(u,v)=>shield(u*1.046-.023,v*1.14-.07,.005))
  h.grid(visor,count,6,(u,v)=>shield(u,v,.011))
  h.grid(steel,count,1,(u,v)=>shield(u,.93+.039*v,.014))
  h.grid(red,count,3,(u,v)=>point(PI+(u-.5)*3.79,1.04+.85*v+.62*Math.abs(2*u-1),.005))
  h.grid(white,count,1,(u,v)=>point(PI+(u-.5)*3.66,1.89+.23*v+.62*Math.abs(2*u-1),.006))
  for(const s of [-1,1]){
    // Swept enamel from the hinge to the crown and a thin cream keyline.
    h.grid(red,8,7,(u,v)=>point(s*(.17+1.12*u+.36*v),1.46+1.28*u+4.74*v,.004))
    h.grid(white,3,7,(u,v)=>point(s*(.16+.18*u+.43*v),1.64+4.64*v,.009))
    h.grid(ink,7,4,(u,v)=>point(s*(.51+.86*u+.16*v),1.87+.93*u+.94*v,.01))
    h.grid(red,5,3,(u,v)=>point(s*(2.09+.52*u-.43*v),5.51+.05*u+2.46*v,.006))
    // Concentric rings share the pivot axis. The closing disk is raised.
    const pivot=(x:number,r:number,a:number):P=>[s*x,.002+cos(a)*r,.013+sin(a)*r]
    for(const [mat,x,r] of [[ink,.166,.031],[steel,.169,.023],[pads,.171,.016],[ink,.172,.009]] as const){
      h.grid(mat,12,1,(u,v)=>pivot(x-.004*v,r*v,tau*u))
    }
    // Slotted chin intake and two small eyebrow ducts.
    h.grid(ink,6,3,(u,v)=>point(PI+s*(.034+.83*u),.77+.97*v+.61*u-.22*u*v,.01))
    for(let i=0;i<2;i++)h.grid(pads,5,1,(u,v)=>point(PI+s*(.121+.63*u),1.04+.35*i+.12*v+.42*u,.012))
    h.grid(ink,5,3,(u,v)=>point(PI+s*(.18+.36*u+.06*v),5.67+.51*v-.12*u,.006))
    h.grid(pads,5,1,(u,v)=>point(PI+s*(.18+.36*u),5.67+.13*v-.12*u,.011))
  }
  // The rear view has one central air outlet between the racing stripes.
  h.grid(red,6,8,(u,v)=>point((u-.5)*.39,1.34+7.66*v,.006*Math.min(1,6-6*v)))
  h.grid(white,4,8,(u,v)=>point((u-.5)*.095,1.34+7.66*v,.009*Math.min(1,6-6*v)))
  const vent=(u:number,v:number,d:number):P=>{
    const x=2*u-1
    return point(x*1.04,4.96+.53*v+.38*x*x,d*(1-.79*x*x))
  }
  h.grid(ink,14,2,(u,v)=>vent(u,v,.001+.024*v))
  h.grid(pads,14,2,(u,v)=>vent(u,1+.31*v,.025-.013*v))
  h.grid(red,14,1,(u,v)=>vent(u,1.31+.35*v,.012-.011*v))
  for(const s of [0,1])h.grid(ink,4,1,(u,v)=>vent(s,1.66*u,.005*v))
  h.finish(head)
}
