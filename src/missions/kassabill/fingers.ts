import * as T from 'three'
import { mostMarks, smears, type Mark } from './parts'

// Finger paint on both sides of the car. Every touch is kept as a few numbers,
// so the shed can paint the same hands on again next summer.

const wide=512, tall=256
/** Metres of the car's side that the paint reaches: from z to z, and from y to y. */
export const reach={z0:-1.02,z1:1.02,y0:-.06,y1:.56}
const perX=wide/(reach.z1-reach.z0), perY=tall/(reach.y1-reach.y0)
/** A place on the side as the marks keep it. */
export const stepOf=(z:number,y:number):[number,number]=>[Math.round(255*Math.max(0,Math.min(1,(z-reach.z0)/(reach.z1-reach.z0)))),Math.round(255*Math.max(0,Math.min(1,(y-reach.y0)/(reach.y1-reach.y0))))]

export class FingerPaint {
  readonly texture:T.CanvasTexture
  readonly material:T.MeshStandardMaterial
  private readonly p:CanvasRenderingContext2D
  constructor(public marks:Mark[]) {
    const canvas=document.createElement('canvas')
    canvas.width=wide*2;canvas.height=tall
    this.p=canvas.getContext('2d')!
    this.texture=new T.CanvasTexture(canvas)
    Object.assign(this.texture,{name:'Kassabill finger paint',colorSpace:T.SRGBColorSpace,premultiplyAlpha:true,anisotropy:8})
    const map=this.texture
    this.material=new T.MeshStandardMaterial({vertexColors:true,roughness:.42,metalness:.05})
    this.material.name='Kassabill coat'
    this.material.onBeforeCompile=shader=>{
      shader.uniforms.fingerMap={value:map}
      shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vFinger;').replace('#include <begin_vertex>','#include <begin_vertex>\nvFinger=position;')
      shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nuniform sampler2D fingerMap;varying vec3 vFinger;')
        .replace('#include <color_fragment>',`#include <color_fragment>
        { vec2 q=vec2((vFinger.z-(${reach.z0.toFixed(3)}))/${(reach.z1-reach.z0).toFixed(3)},(vFinger.y-(${reach.y0.toFixed(3)}))/${(reach.y1-reach.y0).toFixed(3)});
          vec4 smear=texture2D(fingerMap,vec2(clamp(q.x,.002,.998)*.5+(vFinger.x>0.?.5:0.),clamp(q.y,.004,.996)));
          diffuseColor.rgb=diffuseColor.rgb*(1.-smear.a)+smear.rgb; }`)
    }
    this.redraw()
  }
  redraw() {
    this.p.clearRect(0,0,wide*2,tall)
    for(const m of this.marks)this.draw(m)
    this.texture.needsUpdate=true
  }
  /** A new touch. The oldest ones are painted over when there are too many. */
  add(mark:Mark) {
    this.marks.push(mark)
    if(this.marks.length>mostMarks){this.marks.splice(0,this.marks.length-mostMarks);this.redraw()}
    else {this.draw(mark);this.texture.needsUpdate=true}
  }
  /** The last line goes on to here. */
  stretch(at:readonly [number,number]) {
    const was=this.marks.at(-1)
    if(!was||was.length>150)return
    const next=[...was,...at]
    this.marks[this.marks.length-1]=next
    this.draw([...next.slice(0,3),...next.slice(-4)])
    this.texture.needsUpdate=true
  }
  wash() {this.marks.length=0;this.redraw()}
  private draw(m:Mark) {
    const {p}=this, [side,kind,tint]=m, at=(i:number):[number,number]=>[(side?wide:0)+m[i]/255*wide,tall-m[i+1]/255*tall]
    p.save()
    // Nothing runs round to the other side.
    p.beginPath();p.rect(side?wide:0,0,wide,tall);p.clip()
    p.fillStyle=p.strokeStyle='#'+smears[tint].toString(16).padStart(6,'0')
    p.lineCap=p.lineJoin='round'
    if(kind===0) {
      // Two fingers beside each other, a little thinner where the paint runs out.
      for(const o of [-.016,.016]) {
        p.lineWidth=.026*perX
        p.beginPath()
        for(let i=3;i<m.length;i+=2) {const [x,y]=at(i);if(i===3)p.moveTo(x+o*perX,y+o*perY);else p.lineTo(x+o*perX,y+o*perY)}
        p.stroke()
      }
    } else {
      const [x,y]=at(3), k=kind===1?.105:.165, turn=((m[3]*7+m[4]*3)%60-30)/90
      p.translate(x,y);p.scale(perX*k,perY*k);p.rotate(turn)
      p.globalAlpha=.94
      p.beginPath();p.ellipse(0,.12,.42,.4,0,0,7);p.fill()
      p.lineWidth=.2
      const finger=(a:number,x0:number,y0:number,long:number)=>{p.beginPath();p.moveTo(x0,y0);p.lineTo(x0+Math.sin(a)*long,y0-Math.cos(a)*long);p.stroke()}
      finger(-.34,-.3,-.1,.52);finger(-.1,-.1,-.2,.64);finger(.12,.11,-.2,.62);finger(.36,.3,-.08,.46);finger(side?-1.15:1.15,side?-.34:.34,.2,.36)
      // The dry middle of the hand.
      p.globalCompositeOperation='destination-out';p.globalAlpha=.4
      p.beginPath();p.ellipse(.04,.14,.16,.2,.3,0,7);p.fill()
      // A run of paint under it.
      p.globalCompositeOperation='source-over';p.globalAlpha=.94;p.lineWidth=.07
      p.beginPath();p.moveTo(-.1,.45);p.lineTo(-.1,.62+(m[3]%10)*.03);p.stroke()
    }
    p.restore()
  }
  dispose() {this.texture.dispose();this.material.dispose()}
}
