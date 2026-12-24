import * as T from 'three'

// Everything printed in one cabin lies on one sheet: the faces of the dials,
// the pictures on the warning lamps, labels, a licence, a drawing. The trim
// takes its colour from there, so none of it costs a draw call of its own.

/** A piece of the sheet, in shares of it: left, foot, right, head. reel: it is a digit that turns with that counter. */
export interface Region { u0:number, v0:number, u1:number, v1:number, reel?:number }
export type Paint=(g:CanvasRenderingContext2D, w:number, h:number)=>void

export const face='"Barlow Condensed","Barlow","Helvetica Neue",Arial,sans-serif'
const wide=2048, high=1024, gap=6
/** Digits stand in a row at the foot of the sheet, one cell each: a counter moves along it. */
export const cell={w:112,h:144}
export const digits='N1234567890'

export class Prints {
  readonly texture:T.Texture
  private readonly g?:CanvasRenderingContext2D
  private x=gap
  private y=gap
  private row=0

  constructor() {
    if (typeof document==='undefined') { this.texture=new T.DataTexture(new Uint8Array([120,120,120,255]),1,1); this.texture.needsUpdate=true; return }
    const canvas=document.createElement('canvas')
    canvas.width=wide; canvas.height=high
    this.g=canvas.getContext('2d') ?? undefined
    this.texture=new T.CanvasTexture(canvas)
    this.texture.colorSpace=T.SRGBColorSpace
    this.texture.anisotropy=8
    this.texture.name='What is printed in the cabin'
  }

  /** Puts a picture of so many points on the sheet. */
  paint(w:number, h:number, draw:Paint):Region {
    if (this.x+w+gap>wide) { this.x=gap; this.y+=this.row+gap; this.row=0 }
    if (this.y+h+gap>high-cell.h) throw Error('The sheet of prints is full')
    const {x,y,g}=this
    this.x+=w+gap
    this.row=Math.max(this.row,h)
    if (g) { g.save(); g.beginPath(); g.rect(x-gap/2,y-gap/2,w+gap,h+gap); g.clip(); g.translate(x,y); draw(g,w,h); g.restore(); this.texture.needsUpdate=true }
    return { u0:x/wide, v0:1-(y+h)/high, u1:(x+w)/wide, v1:1-y/high }
  }

  /** The row of digits, in the hand of this machine. */
  numbers(font:string, ink:string, ground:string) {
    const {g}=this
    if (!g) return
    g.save()
    g.translate(0,high-cell.h)
    g.fillStyle=ground; g.fillRect(0,0,wide,cell.h)
    g.fillStyle=ink; g.font=font; g.textAlign='center'; g.textBaseline='middle'
    for (const [i,c] of [...digits].entries()) g.fillText(c,(i+.5)*cell.w,cell.h*.54)
    g.restore()
    this.texture.needsUpdate=true
  }

  dispose() { this.texture.dispose() }
}

/** The window behind which one digit of a counter shows. */
export const digit=(reel:number):Region=>({ u0:0, v0:0, u1:cell.w/wide, v1:cell.h/high, reel })
/** How far the sheet moves for the next digit. */
export const digitStep=cell.w/wide
