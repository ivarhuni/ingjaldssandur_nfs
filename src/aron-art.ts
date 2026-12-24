import { group, ink, joy, line, oval, part, path, rim, shape } from './driver-ink'

// Aron Máni's card. He is four years old and 117 cm tall: a big round head on
// a thin neck, a high forehead with his eyes low under it, full cheeks that a
// grin pushes up, a button of a nose, milk teeth with a gap, and shoulders no
// wider than his ears. Wheat blond hair that will not lie down, and the blue
// Brekka jacket with its knitted yoke, one size too big so he can grow into
// it. His eyes are blue and of natural size: no wider than a sixth of his face.
export const aronInk={
  skin:'#fbcca6', skinMid:'#eba684', skinLight:'#ffe6cd', blush:'#f59b83', crease:'#b56a50', lip:'#a8433f', mouth:'#5f1f2b', tongue:'#f0787a', tooth:'#fffaf0',
  hair:'#edc562', hairShade:'#bb8737', hairLight:'#ffe9a8', hairTip:'#fff6d4', hairDeep:'#8a6128', brow:'#b58440',
  iris:'#3d8fd6', irisRim:'#154a86', irisLight:'#a5e2ff',
}
const {skin,skinMid,skinLight,blush,crease,lip,mouth,tongue,tooth,hair,hairShade,hairLight,hairTip,hairDeep,brow,iris,irisRim,irisLight}=aronInk
const blue='#0b62c4', deepBlue='#063f8a', sky='#23cbf2', gold='#ffd543', navy='#192239'

function jacket() {
  const diamond=(x:number,y:number,tilt:number)=>group('translate('+x+' '+y+') rotate('+tilt+')',path(gold,'M0 -5.6L5.2 0L0 5.6L-5.2 0Z'))
  return shape(blue,'M40 250Q38 224 58 214L94 200H150L184 212Q204 222 204 250Z',4.2)+
    path(deepBlue,'M156 203L184 212Q202 221 202 248H168Q174 222 156 203Z')+
    // The knitted band lies round his small shoulders like a collar of its own.
    path(sky,'M44 234Q50 220 66 213L92 204Q102 222 124 225Q146 222 157 206L182 213Q194 218 200 232L193 243Q186 232 176 228L162 223Q148 238 124 240Q100 238 88 222L70 229Q56 234 50 245Z')+
    path('#16a3d0','M162 223L157 206L182 213Q194 218 200 232L193 243Q186 232 176 228Z')+
    line(navy,'M49 246Q56 234 70 229L88 222Q100 238 124 240Q148 238 162 223L176 228Q186 232 194 244',2.4)+
    diamond(58,227,-32)+diamond(76,217,-20)+diamond(169,217,18)+diamond(186,226,34)+
    line(rim,'M186 215Q200 223 201.5 243',3.4)
}

function collar() {
  return shape(skinMid,'M104 178H142L146 204Q134 218 122 220Q108 216 101 204Z',3.2)+
    path('#d58d6c','M104 184L142 186Q124 200 104 196Z')+
    // A collar that is too wide for the neck in it.
    shape(navy,'M96 190Q88 197 88 209L119 233L124 223Q108 213 103 197Z',3.4)+
    shape(navy,'M151 188Q160 195 160 207L128 233L122 223Q138 213 145 196Z',3.4)+
    path('#3d5078','M97 196L96 206L113 219Q102 208 100 197ZM151 194L154 205L137 219Q148 206 148 195Z')+
    line(gold,'M124 231V250',2.4)+oval(ink,124,234,4.8)+oval(gold,124,234,3.6)+oval(navy,124,234,1.5)
}

// Round and wide awake, with a soft fold above. The white never shows over the iris.
function eye(x:number,y:number,k:number) {
  return group('translate('+x+' '+y+') scale('+k+' .95)',part('eye',
    path('#fdfcf8','M-11.4 1.6Q-8.4 -8.6 .6 -8.8Q9.4 -8.4 11.6 1Q8 8 0 8.4Q-8 8 -11.4 1.6Z')+
    path('#cfdcee','M-11 -.2Q-7 -8.6 .6 -8.8Q8.8 -8.4 11.4 0Q6 -5.4 0 -5.4Q-6 -5.2 -11 -.2Z')+
    part('iris',oval(irisRim,.8,-.3,7.7,8.1)+oval(iris,.8,-.2,6.4,6.8)+oval(irisLight,.8,3.2,4.3,2.7)+oval('#08121f',.8,-.6,3.5,3.7)+
    oval('#ffffff',-1.9,-3.7,2.3,2.5)+oval('#ffffff',3.8,2.1,1))+
    path('#5a3426','M-13.6 2.8Q-10.6 -10.4 .8 -11Q11.4 -10.6 14 .8L11.6 .8Q9 -7.6 .8 -8Q-8 -7.6 -11.4 2.2Z')+
    line(skinMid,'M-10.8 -9.2Q-5.6 -14.6 1.4 -14.6Q8.4 -14 12.4 -8',1.6)+
    line(skinMid,'M-5 10.2Q.6 11.6 6 9.8',1.1))+joy('#5a3426',12,3.8))
}

function head() {
  const ear=(x:number,y:number,k:number)=>group('translate('+x+' '+y+') scale('+k+' 1)',
    shape(skin,'M-6 -13Q4 -21 11.5 -14Q17 -4 11 9Q5 18 -5 14',3.4)+
    path(skinMid,'M-1 -9Q6 -14 8.5 -8Q10 0 5.5 7Q2.5 11 -.5 9.5Q4.5 1 -1 -9Z'))
  const face=shape(skin,'M57 104Q50 40 121 38Q190 40 185 108Q187.5 122 186.5 134Q184 162 162 178Q146 189.5 129 191.5Q117 193.5 106 190Q80 182 65 164Q53 148 56 130Q53.5 118 57 104Z',4.4)+
    // One soft shade down the far cheek and one under the near one: a round face has no edges.
    path(skinMid,'M59.5 104Q57.5 120 60 131Q58 148 69 162Q82 177 106 187Q88 176 78 162Q67 147 69 129Q64 118 66 104Z')+
    path(skinMid,'M184.4 118Q185.5 128 184.2 136Q181 160 160.6 176Q145 187 129 189.2Q120 190.6 112 189.2Q140 184 156 168Q172 152 174 132Q176 122 184.4 118Z')+
    path('#f2b592','M60 100Q82 76 122 76Q164 76 184 102L183 112Q160 88 122 87Q86 88 62 112Z')+
    path(skinLight,'M88 104Q114 92 150 101Q122 103 96 112Z')+
    path(skinLight,'M104 184.5Q114 181 126 184Q116 188.6 106 187.4Z')+
    // Cheeks like two apples.
    oval('#f9b99b',74.5,152,12,9.5)+oval('#f7a68d',73.5,153,9,6.8)+oval('#f9b99b',160.5,152.5,16.5,11.5)+oval('#f7a68d',161.5,153.5,12.5,8.2)+
    path('#ffd0b6','M68 147.5Q74 143.5 81 145.5Q75 147.5 70 150.5ZM152 146.5Q160 142.5 168 145.5Q160 147.5 154 150Z')
  const freckles=[[88,146],[93,150],[87.5,152.5],[139,147],[145,150.5],[138.5,152.5]].map(([x,y])=>oval('#d98a66',x,y,1.25)).join('')
  const brows=part('brow',path(brow,'M127.5 102.5Q134 95.5 145 95.5Q155 96 160.5 104Q152 99.5 145 99.8Q136 100 129.5 105Q126 105.5 127.5 102.5ZM102 101.8Q96.5 95.5 87 95.8Q78 96.5 73.5 104Q81 99.8 87.5 100Q95 100.2 100.3 104.2Q103.5 104.5 102 101.8Z',hairDeep,.4))
  const nose=path(skinMid,'M101 146.5Q98.5 152 104 154.5Q111 157 117.5 154Q121.5 150.5 117.5 146.5Q119 152 112 153.2Q104 153 101 146.5Z')+
    oval(skinLight,107.5,146.8,5,3.8)+line(crease,'M103 154.2Q105.5 156 108 154.8M113 155.2Q116 155.4 118 153.2',1.7)
  // The grin: small milk teeth, and the gap where the first one went.
  const grin=part('mouth',group('translate(110.5 168) rotate(-3) scale(.88 .92) translate(-110.5 -168)',
    shape(mouth,'M84 161.5Q110 168.5 138.5 160Q136 183 112 184.5Q89 183 84 161.5Z',3)+
    path(tongue,'M95 177Q103 171 113 172.5Q124 171.5 129.5 174.5Q123 182.4 112 182.8Q101 182.4 95 177Z')+
    path(tooth,'M87.4 163.6Q91 164.7 95 165.3L94.6 170.2Q90 170.2 88.6 167.2ZM96 165.5Q101 166.2 106.4 166.3L106.2 172.6Q101 173.6 96.2 171.6ZM113.6 166.2Q119 165.9 124 165L124.2 171.2Q119 173.4 113.9 172.4ZM125 164.8Q130 164 134.8 162.7Q134.4 167.6 131 169.4Q128 170.2 125.2 169.8Z')+
    line(lip,'M80.5 159.5Q82.6 160 84 162.6M138.3 161Q139.6 158.4 142 157.5',2.6)))
  // A mop that was combed this morning. Broad locks, each over the next, and two that stand up at the crown.
  const mop=shape(hair,'M60 117Q47 104 47.5 82Q46 55 65 39Q69 31 80 27.5Q92 13.5 112 13.5Q120 10 130 12L134.5 1Q141 5 142 13L155 4.5Q158.5 13 155.5 20.5Q172 26 181.5 42Q194.5 57 194 83Q194.5 104 185 119Q182.5 104 176.5 94Q172 84.5 163 79Q160 85 153 90Q149 80 136 74.5Q134 82 126 87.5Q119 78 105 75Q104 82 97 88Q91 83 82 85Q78 91 74 94Q65 101 60 117Z',4.4)+
    path(hairShade,'M61 109Q51 98 51 82Q51.5 66 59 53Q57 78 66 94Q72 82 82 80Q91 78.5 96.5 82.5Q101 77 101.5 70Q118 72.5 126.5 81.5Q131.5 76 131.5 69Q147 73 154 83.5Q159 79 160 73Q176 80 185 107Q191 96 190.5 78Q188 62 178.5 49Q186 66 178 76Q164 60 140 61Q118 53 98 61Q76 64 67 88Q58 96 61 109Z')+
    path(hairLight,'M63 64Q69 45 90 32Q85 46 77 54Q69 60 63 64ZM94 46Q106 28 130 24Q118 36 112 46Q102 48 94 46ZM136 42Q149 32 163 36Q157 46 152 53Q145 45 136 42ZM170 56Q180 60 184.5 72Q176 68 170 56Z')+
    path(hairTip,'M99 22.5Q111 17 125 18.5Q111 22.5 103 29.5ZM135.5 6.5Q139 9 139.5 13L135 15.5ZM153.5 8.5Q155.5 14 152.5 18L149 16Z')+
    line(hairDeep,'M75 93Q72 66 96 43M97.5 87Q98 62 122 39M126 86.5Q128 62 148 46M153.5 89Q160 74 168 58M62 72Q68 54 84 42',1.7)+
    line(rim,'M184 48Q192 61 191.5 81',2.8)
  return ear(186,130,1)+ear(57,132,-.5)+face+freckles+eye(88,131,.86)+eye(143,131,.94)+brows+nose+grin+mop
}

// The head alone, for the boy who stands at full height in src/family-figures.ts.
export const aronHead=()=>part('head',head())
// He is 117 cm tall, so he holds on to an edge to look over it. For the screens where he does.
const mitt=(x:number,k:number)=>`<g transform="translate(${x} 0) scale(${k} 1)"><path fill="${ink}" d="M-23 34V17Q-23 3 -12 2Q-5 1 -1 4Q3 0 10 2Q14 3 16 6Q25 6 25 18V34Z"/>
  <path fill="${skin}" d="M-19 34V17Q-19 6 -12 6Q-5 6 -5 15V7Q-1 4 4 5Q9 6 9 15V9Q21 8 21 18V34Z"/><path fill="none" stroke="${crease}" stroke-width="2.4" stroke-linecap="round" d="M-5 13V22M9 13V22"/></g>`
export const aronMitts=(name:string)=>'<svg class="'+name+'" viewBox="0 0 300 34" aria-hidden="true" focusable="false">'+mitt(26,1)+mitt(274,-1)+'</svg>'
export const aron=()=>jacket()+collar()+group('translate(0 8) rotate(-3 121 118)',aronHead())
