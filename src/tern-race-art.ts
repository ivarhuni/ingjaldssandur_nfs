import * as T from 'three'
import { featureAnchor } from './course-cards'
import { coral, gold, ink, sea, snow, type Point } from './race-festival-kit'
import { terrainFor } from './terrain-height'
import { Paper, paperTern } from './tern-paper'
import type { TernPose } from './tern-race'
import type { Track } from './types'

const wood=0x754332, brass=0xd47b21, cream=0xffee95, ocean=0x064570

const playerStart=featureAnchor('villingadalur.tern','tern.start')
const ternStart=featureAnchor('villingadalur.tern','tern.launch')
const finishLine=featureAnchor('villingadalur.tern','tern.finish')

// Local x runs across the road, y is height above it and +z faces
// approaching drivers. Put the foot of every pole in the actual meadow.
function mount(p:Paper,track:Track,d:number,x:number,height:number,faceFrom?:number) {
  const {position,right,forward}=track.at(d)
  position.addScaledVector(right,x)
  const back=faceFrom ? track.at(faceFrom).position.sub(position) : forward.negate()
  back.y=0
  back.normalize()
  right.set(back.z,0,-back.x)
  p.frame.makeBasis(right,new T.Vector3(0,1,0),back).setPosition(position)
  const foot=terrainFor(track).height(position.x,position.z)-position.y-.16
  const pole=(r:number,low:number,high:number,colour:number)=>{
    p.panel(colour,[-r,low,0],[r,low,0],[r,high,0],[-r,high,0])
    p.panel(wood,[0,low,-r],[0,low,r],[0,high,r],[0,high,-r])
  }
  pole(.1,foot,height,brass)
  pole(.15,foot,foot+.8,ink)
  pole(.14,height-.15,height+.16,gold)
}

function markers(track:Track,finish:boolean) {
  const p=new Paper()
  for(const side of [-1,1]){
    if(finish){
      mount(p,track,finishLine,side*10.25,5.7)
      for(let i=0;i<3;i++)for(let j=0;j<5;j++){
        const at=(x:number,y:number):Point=>[side*.62*x,5.6-.62*y+.16*Math.sin(x),.32*Math.sin(x*2)]
        p.panel((i+j)%2?ink:snow,at(i,j),at(i+1,j),at(i+1,j+1),at(i,j+1))
      }
    } else {
      // Matching split pennants at the two staggered starts.
      const h=side===1?5.5:8.8
      mount(p,track,side===1?playerStart:ternStart,side===1?10.8:-21.7,h)
      for(let i=0;i<2;i++){
        const y=h-.15-i*1.2
        const fold:Point=[side*1.76,y-.16,.29]
        p.face(i?cream:snow,[0,y,0],fold,[0,y-.56,0])
        p.panel(i?gold:coral,[0,y-.56,0],fold,[side*3.46,y-.32,.34],[0,y-1.12,0])
      }
    }
  }
  return p.finish()
}

// A small striped windsock tops a shield cut from painted timber.
function finishBoard(p:Paper) {
  const outline=[[-.62,1],[.62,1],[1,.68],[1,-.5],[.71,-.84],[0,-1],[-.71,-.84],[-1,-.5],[-1,.68]]
  const plate=(hex:number,r:number,z:number)=>{
    const edge=(i:number):Point=>[r*outline[i][0],8+r*outline[i][1],z]
    for(let i=0;i<outline.length;i++)p.face(hex,[0,8,z],edge(i),edge((i+1)%outline.length))
  }
  plate(ink,3.44,.16)
  plate(snow,3.28,.2)
  plate(ocean,3.09,.24)
  for(const side of [-1,1]){
    const x=side*2.47
    p.panel(gold,[x,8.3,.28],[x+.15,8.57,.28],[x,8.84,.28],[x-.15,8.57,.28])
  }
  const edge=(i:number,s:number):Point=>[.6+i*.71,12.04-.052*i*i+s*(.53-.06*i),.18*Math.sin(i)]
  p.face(brass,[0,12,0],edge(0,-1),edge(0,1))
  for(let i=0;i<5;i++){
    p.panel(i%2?snow:coral,edge(i,1),edge(i+1,1),edge(i+1,0),edge(i,0))
    p.panel(i%2?0xb4c9da:0xc32d2c,edge(i,0),edge(i+1,0),edge(i+1,-1),edge(i,-1))
  }
}

function feather(p:Paper,light=true) {
  // Cut the two vanes separately along a bowed quill. The notch on
  // each side and the exposed stem still read at the finish line.
  const v=(x:number,y:number,z=.36):Point=>[x,8+y,z]
  const tip=v(1.52,2.74),root=v(-.96,.63),knee=v(-.06,1.66)
  const bright=light?cream:0x6098aa,dark=light?gold:0x34708e
  p.panel(bright,root,v(-1.16,1.31),v(-.78,1.97),knee)
  p.face(bright,knee,v(-.78,1.97),v(-.42,1.93))
  p.panel(bright,knee,v(-.57,2.21),v(.28,2.58),tip)
  p.panel(dark,root,knee,v(.45,1.05),v(-.18,.69))
  p.face(dark,knee,v(.45,1.05),v(.42,1.41))
  p.panel(dark,knee,v(.78,1.31),v(1.24,1.99),tip)
  const shaft=light?0xb95a11:ocean
  p.panel(shaft,v(-1.66,.08,.41),v(-1.41,-.05,.41),v(.04,1.56,.41),v(-.16,1.76,.41))
  p.face(shaft,v(-.16,1.76,.41),v(.04,1.56,.41),v(1.48,2.72,.41))
  p.face(light?snow:0x98c5da,v(-1.66,.08,.45),v(-1.54,.02,.45),v(-.16,1.76,.45))
}

function winner(p:Paper,car:boolean) {
  feather(p)
  for(const s of [-1,1]){
    const v=(x:number,y:number,z=.36):Point=>[s*x,8+y,z]
    if(car){
      p.panel(snow,v(0,-.16),v(1.06,-.16),v(1.53,-1.14),v(0,-1.14))
      p.panel(ink,v(0,-.39,.4),v(.9,-.39,.4),v(1.19,-.98,.4),v(0,-.98,.4))
      p.panel(ink,v(1,-1.58),v(1.67,-1.58),v(1.67,-2.29),v(1,-2.29))
      p.panel(coral,v(0,-1.03,.42),v(1.71,-1.03,.42),v(1.72,-1.96,.42),v(0,-1.96,.42))
      p.panel(snow,v(.82,-1.28,.46),v(1.54,-1.18,.46),v(1.46,-1.56,.46),v(.9,-1.56,.46))
      p.panel(ink,v(0,-1.61,.46),v(.64,-1.61,.46),v(.52,-1.92,.46),v(0,-1.92,.46))
    }else{
      p.panel(snow,v(0,-1.2),v(.97,-.17),v(1.14,-.61),v(0,-1.91))
      p.face(snow,v(.97,-.17),v(2.76,-.86),v(1.14,-.61))
      p.face(sea,v(1.14,-.61),v(2.76,-.86),v(2.01,-1.07))
      p.face(snow,v(0,-1.42),v(.81,-2.36),v(0,-1.92))
      p.face(ink,v(0,-.9,.4),v(.38,-1.31,.4),v(0,-1.44,.4))
      p.face(coral,v(0,-1.8,.46),v(.27,-1.31,.46),v(0,-1.31,.46))
    }
  }
  return p.finish()
}

export class TernRaceArt {
  readonly root=new T.Group()
  private readonly paint=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false})
  private readonly tern=paperTern()
  private readonly bird=new T.Mesh(this.tern.geometry,this.paint)
  private readonly start:T.Mesh
  private readonly finish:T.Mesh
  private readonly board:T.Mesh
  private readonly signEnd:number
  private readonly player:T.Mesh
  private readonly rival:T.Mesh
  private readonly basis=new T.Matrix4()
  private readonly up=new T.Vector3()
  private readonly frame

  constructor(parent:T.Group|T.Scene,private readonly track:Track) {
    this.frame=track.at(0)
    this.root.name='Villingadalur · paper tern race'
    this.bird.name='Arctic tern'
    this.start=new T.Mesh(markers(track,false),this.paint)
    this.finish=new T.Mesh(markers(track,true),this.paint)
    this.start.name='Split pennants'
    this.finish.name='Chequered posts'
    const board=new Paper(),car=new Paper(),rival=new Paper()
    mount(board,track,finishLine+70,14,12.3,finishLine+14)
    finishBoard(board)
    this.signEnd=board.count
    // Before the finish the feather is unlit above a chequered ribbon.
    feather(board,false)
    for(let x=-3;x<3;x++)for(let y=0;y<2;y++){
      const v=(i:number,j:number):Point=>[i*.57,6.19+j*.57,.34]
      board.panel((x+y)%2?0x397e9d:0x6098aa,v(x,y),v(x+1,y),v(x+1,y+1),v(x,y+1))
    }
    car.frame.copy(board.frame)
    rival.frame.copy(board.frame)
    this.board=new T.Mesh(board.finish(),this.paint)
    this.player=new T.Mesh(winner(car,true),this.paint)
    this.rival=new T.Mesh(winner(rival,false),this.paint)
    this.board.name='Windsock'
    this.player.name='Gold feather · driver'
    this.rival.name='Gold feather · tern'
    this.root.add(this.start,this.finish,this.board,this.player,this.rival,this.bird)
    this.root.visible=false
    parent.add(this.root)
  }

  update(distance:number,time:number,pose:TernPose|undefined,motion:boolean) {
    const at=distance%this.track.length
    this.root.visible=!!pose && (pose.visible || at>=playerStart-260 && at<finishLine+110)
    if(!this.root.visible || !pose)return
    this.start.visible=at>=playerStart-260 && at<ternStart+30
    this.finish.visible=at>=ternStart+50 && at<finishLine+30
    this.board.visible=at>=ternStart+150 && at<finishLine+110
    this.board.geometry.setDrawRange(0,pose.result?this.signEnd:Infinity)
    this.player.visible=this.board.visible && pose.result==='player'
    this.rival.visible=this.board.visible && pose.result==='tern'
    this.bird.visible=pose.visible
    if(!pose.visible)return

    const {position,right,forward,curvature}=this.track.at(pose.station,this.frame)
    const beat=motion ? 7.8*time : 0
    this.bird.position.copy(position).addScaledVector(right,pose.lateral)
    this.bird.position.y+=pose.altitude+(motion?.11*Math.sin(beat-.6):0)
    // An offset path shortens on the inside of a bend. Aim along its
    // tangent, including the sweep in from the field and the final climb.
    const slope=forward.y
    forward.multiplyScalar(1-curvature*pose.lateral).addScaledVector(right,pose.lateralSlope)
    forward.y=slope+pose.altitudeSlope
    forward.normalize()
    right.set(-forward.z,0,forward.x).normalize()
    this.up.crossVectors(right,forward)
    this.bird.quaternion.setFromRotationMatrix(this.basis.makeBasis(right,this.up,forward.negate()))
    if(motion)this.bird.rotateZ(.56*pose.exit+T.MathUtils.clamp(-curvature*22,-.25,.25))
    this.tern.pose(beat,motion && pose.boost)
  }

  dispose() {
    this.root.removeFromParent()
    for(const part of this.root.children)(part as T.Mesh).geometry.dispose()
    this.paint.dispose()
  }
}
