import { enamel, type Kit, type Part } from './index'

// Candy twist wrapped round the paper shell. Winding the strip itself
// keeps the border sharp without a texture or a second layer of faces.
function paper(k:Kit, sides:number) {
  const { ink, trim, white, red, lemon, blue } = k
  k.turn([0,0,0],'y',sides,[
    [-.757,0],[-.757,.055,ink],[-.507,.055,trim],[-.5,.235,ink],
    [-.427,.248,trim],[-.388,.248,ink],
  ],0)
  const point = (i:number,h:number):[number,number,number] => {
    const a=2*Math.PI*i/sides+h*.45
    return [.248*Math.cos(a),-.388+.401*h,-.248*Math.sin(a)]
  }
  for (let i=0;i<sides;i++) for (let h=0;h<2;h++) {
    k.face([red,red,white,blue][i%4],point(i,h),point(i+1,h),point(i+1,h+1),point(i,h+1))
  }
  k.turn([0,0,0],'y',sides,[
    [.414,.248],[.433,.277,ink],[.456,.335,trim],[.49,.336,ink],
    [.623,.289,red],[.689,.239,white],[.91,.064,red],[.968,0,lemon],
  ],.9)
  k.box(0x9b573c,[-.235,-.219,.045],[.04,1.2,.04])
}

export function firework(k:Kit) {
  const { trim, ink, lemon, red, white } = k
  const left=k.unit('left')
  k.part('Festival cup',left,()=>{
    k.foot()
    k.turn([0,0,0],'y',10,[
      [.109,.162],[.276,.222,ink],[.349,.237,red],[.36,.11,trim],[.361,0,ink],
    ])
  },0,0,0)
  const shell=k.part('Midnight firework',left,()=>{
    paper(k,16)
    k.box(trim,[-.36,-.283,0],[.042,.605,.045],.83)
    k.box(trim,[-.32,.061,0],[.037,.372,.045],.68)
  },0,.827,0)
  k.anchors.charges=[shell]
  const stars:Part[]=[]
  for (let i=0;i<2;i++) {
    const star=k.part('Sparkler',shell,()=>{
      const ray=(j:number):[number,number,number]=>{
        const a=j*Math.PI/4, r=j%2 ? .068 : .248
        return [r*Math.cos(a),r*Math.sin(a),0]
      }
      for (let j=0;j<8;j++) {
        k.face(j%2 ? white : lemon,ray(j),ray(j+1),[0,0,.08])
        k.face(trim,ray(j+1),ray(j),[0,0,-.08])
      }
    },i ? -.452 : -.582,i ? .244 : -.034,0)
    stars.push(star)
    if (i) star.scale.setScalar(.68)
  }
  k.mark(left,'muzzle',0,1.795,0).rotation.set(-Math.PI/2,0,0)
  k.mark(left,'exhaust',0,.329,0).rotation.x = Math.PI/2
  k.animate=(seconds,fire=0,count=fire>0?0:1)=>{
    shell.visible=count>0
    stars[0].rotation.z=seconds*2.52
    stars[1].rotation.z=-seconds*3.24
  }
}

export function fireworkRocket(k:Kit) {
  k.add('New Year rocket',k.root,()=>k.geometry(()=>paper(k,8)).rotateX(-Math.PI/2),enamel)
  k.mark(k.root,'exhaust',0,0,.5)
}
