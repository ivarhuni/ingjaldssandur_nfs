import fs from 'node:fs'
const name=process.argv[2]||'trial'
const data=fs.readFileSync(name+'.wav')
const sr=48000,n=224*sr
const pcm=new Float32Array(data.buffer,data.byteOffset+56,n*2)
const size=4096
const bands=[0,35,72,120,250,660,1800,3900,6400,12000,24000]
const cuts=[0,8,24,40,56,72,86,100,116,130,144,162,176,178,192,212,216,224]
const stats=cuts.slice(1).map(()=>new Float64Array(bands.length-1))
const wn=Float64Array.from({length:size},(_,n)=>.5-.5*Math.cos(2*Math.PI*n/size))
const perm=Int32Array.from({length:size},(_,n)=>{let rev=0;for(let j=0;j<12;j++){rev=rev*2+(n&1);n>>=1}return rev})
const cosine=wn.map((v,n)=>Math.cos(2*Math.PI*n/size)),sine=wn.map((v,n)=>-Math.sin(2*Math.PI*n/size))
const group=perm.map((v,n)=>bands.findIndex(b=>b>sr*n/size)-1)
const re=new Float64Array(size),im=new Float64Array(size)
for(let i=0;i<n-size;i+=size/2)for(let ch=0;ch<2;ch++){
 const bins=stats[cuts.findIndex(v=>v*sr>i+size/2)-1]
 im.fill(0)
 for(let j=0;j<size;j++)re[perm[j]]=pcm[(i+j)*2+ch]*wn[j]
 for(let s=2;s<=size;s*=2)for(let j=0;j<s/2;j++){
   const a=cosine[j*size/s],b=sine[j*size/s]
   for(let h=j;h<size;h+=s){
    const q=h+s/2,x=a*re[q]-b*im[q],y=a*im[q]+b*re[q]
    re[q]=re[h]-x;im[q]=im[h]-y;re[h]+=x;im[h]+=y
   }
 }
 for(let j=0;j<size/2;j++)bins[group[j]]+=re[j]*re[j]+im[j]*im[j]
}
const report=stats.map((row,i)=>{
 const sum=row.reduce((a,b)=>a+b)
 return {start:cuts[i],...Object.fromEntries([...row].map((s,j)=>['to '+bands[j+1],+(100*s/sum).toFixed(2)]))}
})
console.table(report)
fs.writeFileSync(name+'-bands.json',JSON.stringify(report,null,2))
