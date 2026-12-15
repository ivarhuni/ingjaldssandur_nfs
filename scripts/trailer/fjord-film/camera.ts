import * as T from 'three'
import {isTractor} from '../../src/cars'
import {terrainFor} from '../../src/terrain-height'
const {smoothstep:s,lerp:L}=T.MathUtils
const V=T.Vector3
export const stock=(shot)=>['chase','wide'].includes(shot.camera)
export const emitter=r=>isTractor(r.car)?1.19:.74
export function station(track,d,x,y){
 const f=track.at(d)
 f.position.y+=y
 return f.position.addScaledVector(f.right,x)
}
export function centre(track,r){
 return station(track,r.distance,r.lateral,emitter(r))
}
export function shoot(view,shot,u,race){
 const {player:p,track}=race
 const land=terrainFor(track)
 const m=p.distance,H=emitter(p)
 const a=s(u,-.1,1.1),b=s(u,.17,1.08),q=Math.sin(u*Math.PI)
 function aim(eye,target,fov,roll=0,bias=0){
  view.position.copy(eye)
  view.lookAt(target)
  view.rotateY(bias)
  view.rotateZ(roll)
  view.fov=fov
  view.updateProjectionMatrix()
  view.updateMatrixWorld()
  return target
 }
 function ground(x,y,z){return new V(x,Math.max(land.water,land.height(x,z))+y,z)}
 function glide(A,B,C,D,F,G,bias=0){
  return aim(ground(...A).lerp(ground(...B),.54*u+.46*a),
   ground(...C).lerp(ground(...D),a),L(F,G,a),.007-.012*a,bias)
 }
 const at=(d,x,y)=>station(track,d,x,y)
 const point=(d,x,y=H)=>at(m+d,p.lateral+x,y)
 const ride=(d,x,y,fov,target=point(0,0),bank=0,bias=0)=>aim(point(d,x,y),target,fov,bank,bias)
 switch(shot.camera){
 case 'valley':return glide([-190,93,149],[-118,51,77],[-18,30,-138],[18,9,-71],53,45)
 case 'roof':return glide([14,15,-49],[-7,9,-42],[-5,4,-18],[-8,3.7,-17],36,34)
 case 'grid':return ride(-5.7-2.2*a,3.4-3.28*a,.98+1.71*a,36+8*a,point(.8,.0,.93),.021-.039*a,.12-.055*a)
 case 'rail':return ride(-10.4+4.05*a,-5.8+3.4*a,.94-.46*q+.26*u,48-7*a,point(.2,-3.55+2.37*a,.93),.036-.061*a)
 case 'vanish':return ride(7.53+1.52*u,2.4+4.7*a,1.62+2.72*a,31+1.6*a,point(0,.33,.8),-.024+.052*a)
 case 'hayfields':return glide([115,44,-109],[54,20,-47],[-3,8,36],[-1,5,8],43,38,.09)
 case 'estate':return aim(at(m+4.15-9.12*a,7.18,1.34+.81*q+.4*u),point(0,0,.83),49+12*q,.035-.066*a)
 case 'rise':return ride(-7-19*a,-2.8-14*a,2.1+18*a,41+6*a,point(1+9*a,-.5-.6*a,.8),.003+.056*a)
 case 'hall':return glide([37,8.1,31],[22,4.6,10],[4,3.7,13],[3.4,3.9,14],34,41,.105)
 case 'taxi':return ride(7.8-1.52*a,4.2-6.5*a,1.88-1.07*a,33+3*a,point(0,-.4,.82),-.022+.035*a)
 case 'lamps':return ride(-6.4+.51*a,-3.38+6.85*a,1.41-.55*q+1.48*b,37+2.7*q,point(0,0,.8),.042-.061*a)
 case 'banks':return glide([147,43,99],[74,23,53],[22,9,-32],[2,4,-16],44,39,.075)
 case 'fjall':return aim(at(m+6.67-12.6*a,6.48,2.38-.71*q),point(0,0,1.29),46+10*q,-.03+.061*a)
 case 'gorge':return ride(-12.8-13*a,-9.5-12*a,8.1+22*a,44+7*a,point(4+11*a,-1.2,.85),-.024-.026*u)
 case 'bends':return glide([-349,34,-131],[-275,17,-50],[-297,5,67],[-289,6,70],47,42,.064)
 case 'side':return aim(at(m-6.2+10.8*a,7.21,1.91-.87*q),point(0,0,.81),43+8*q,.02-.055*a)
 case 'peak':return glide([12,319,985],[131,319,873],[432,54,1169],[432,54,1169],43,39,.053)
 case 'nose':return ride(7.7+2.55*a,2.9+1.85*a,.82+3.92*b,34-4*a,point(.1,.14,.85),.025-.047*a)
 case 'over':return ride(-13+8*a,-2.6-2.6*a,26-13*a,40+3*a,point(3-1.35*u,0,.55),-.16+.18*u)
 case 'cellar':return glide([16,5.1,-11],[10,2.5,-4],[1,1.55,0],[.89,1.57,.17],35,41,.085)
 case 'pipes':return ride(4.81+2.2*a,4.28+.66*a,1.33+.7*a,45-5*a,point(.47,.32,1.16),-.031+.026*a)
 case 'rod':return ride(-7.2-2.24*a,4.56-5.75*a,1.44+2.53*a,41-4*a,point(.18,0,1.17),-.04+.045*a)
 case 'farms':return glide([96,56,85],[52,30,43],[-13,8,-65],[-6,5,-31],47,43,.065)
 case 'sweep':return ride(-7.72-10.4*a,2.4+12.8*a,2.01+14.9*b,41+9*a,point(.84+10*a,1.26*u,.9),.013-.072*a)
 case 'bay':return glide([-147,76,142],[-85,41,85],[98,17,-56],[44,8,-19],43,38,.067)
 case 'heritage':return aim(at(m+6.8-12.97*a,6.75,2.59-.88*q+.65*a),point(0,0,1.25),42+8*q,-.021+.049*a)
 case 'wheel':return ride(-5.6-3.26*a,3.51-2.67*a,1.57-.6*q+2.6*b,43+4*q,point(-.28,.08,1.27),.02-.035*a)
 case 'church':return glide([23,6.69,5],[41,2.81,-4],[58,3.9,-17],[58,4.39,-17],33,39,.082)
 case 'cape':return aim(new V(-18+48*u,4.6-3*u,-214+4.5*u),new V(58+90*a,1.72,-387),37-5*a,-.006+.009*u)
 case 'shore':return ride(-7.84-19*a,3+9*a,2.33+13.85*b,43+10*a,point(2+10*b,1+3*a,1.1),.019-.052*a)
 case 'strip':return glide([-191,97,-474],[-120,55,-296],[25,12,77],[18,8,183],45,41,.06)
 case 'super':return aim(at(m+7.45,11.24-7.99*b,1.42+.96*q),point(0,0,1.28),39+3*q,.025-.043*a)
 case 'redline':return ride(-7.86-1.23*a,3.14-3.36*a,1.3+2.12*a,39+5*a,point(.48,0,1.34),-.03+.05*a,.11-.045*a)
 case 'blast':return aim(at(m-7.9,10.35-6.62*b,1.02+.92*a),point(.47,0,1.29),41+5*q,.024-.046*a)
 case 'speed':return ride(7.2,.26+5.67*a,1.18+1.73*a,38-3*a,point(.26,.18,1.29),-.03+.072*a)
 case 'lift':return ride(-9.4-22.5*b,-4.6-7.28*a,2.4+24.9*b,45+6*a,point(.65+18*b,-.4,1.1),.017-.094*a)
 case 'snow':return ride(-21+9*a,7.5-5*a,14.6-10.9*a,48-6*a,point(6+2*a,.2,1.36),.018-.025*a,.09)
 case 'hairpin':return aim(at(3857,-3.4-3.8*a,38-17*a),point(.5,.02,.61),37+6*q,.017-.047*a)
 case 'river':{
   const v=Math.min(1.24,u*4/3),away=s(v,.17,1.31)
   return aim(at(6106.9+11*v,-9.55-2.9*v-55.5*away,2.68+1.32*v+23.8*away),
              point(.11,0,.87).lerp(at(6105,0,.87),.12+.33*away),42+17*a,-.014+.023*a)
 }
 case 'fjord':return glide([-114,5.6,-208],[-313,50,-327],[108,19,-178],[126,32,-200],44,54)
 default:throw Error(shot.camera)
 }
}
