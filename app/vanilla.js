// SPDX-License-Identifier: GPL-3.0-only
// Meadow 1.0.1, 2026-12-20. JavaScript adaptation of panthuncia/FasterNGIO
// 5a1bff6: VanillaPlacement.cpp, Placement.cpp, PlacementCommon.h, CellCache.cpp.
// One independent RNG per complete cell. Never clip before all draws and quadrant caps.
'use strict'
const F=Math.fround,clamp=x=>Math.max(0,Math.min(1,x)),lerp=(a,b,t)=>F(a+F(F(b-a)*t))
function skyrim(seed){
 const s=new Uint32Array(624);s[0]=seed
 for(let i=1;i<624;i++){let p=s[i-1];s[i]=Math.imul(((p>>>30)+i)^p,0x6c078965)}
 let index=623
 return function next(mask){
 if(index===0)for(let i=0;i<624;i++){
 let m=s[(i+1)%624]%624+(s[i]&1)
 s[i]=s[(i+397)%624]^(m*2)^((m&1)?0x9908b0df:0)
 }
 let v=s[index];index=(index+1)%624
 v^=v>>>11;v^=(v&0xff3a58ad)<<7;v^=(v&0xffffdf8c)<<15;v^=v>>>18
 return mask?v&32767:F(F(v>>>0)/2147483648-1)
 }
}
const fb=new Float32Array(1),bits=new Uint32Array(fb.buffer)
function quant(x,base){
 fb[0]=x-base
 let u=bits[0],e=(u>>>23&255)-127
 if(e < -24)return base
 let quantum=2**(Math.max(-14,e)-10)
 return F(base+Math.sign(fb[0])*Math.floor(Math.abs(fb[0])/quantum+.5)*quantum)
}
function surface(cell,x,y){
 const stride=cell.stride||33
 const u=Math.min(stride-1,Math.max(0,(x-cell.x*4096)/128)),v=Math.min(stride-1,Math.max(0,(y-cell.y*4096)/128))
 const i=Math.min(stride-2,u|0),j=Math.min(stride-2,v|0),a=u-i,b=v-j,k=i+j*stride,h=cell.h
 let l,m,n,p,q,r
 if((i+j)&1){
 if(F(a+b)<=1){l=k;m=k+1;n=k+stride;p=F(F(1-a)-b);q=a;r=b}
 else{l=k+(stride+1);m=k+stride;n=k+1;p=F(F(a+b)-1);q=F(1-a);r=F(1-b)}
 }else if(a>b){l=k;m=k+1;n=k+(stride+1);p=F(1-a);q=F(a-b);r=b}
 else{l=k;m=k+(stride+1);n=k+stride;p=F(1-b);q=a;r=F(b-a)}
 const mix=(x,y,z)=>F(F(F(x*p)+F(y*q))+F(z*r))
 const z=mix(h[l],h[m],h[n])
 let dx=(m%stride-l%stride)*128,dy=((m/stride|0)-(l/stride|0))*128,dz=F(h[m]-h[l])
 let ex=(n%stride-l%stride)*128,ey=((n/stride|0)-(l/stride|0))*128,ez=F(h[n]-h[l])
 let X=F(dy*ez-dz*ey),Y=F(dz*ex-dx*ez),Z=dx*ey-dy*ex
 let len=F(Math.sqrt(F(F(F(X*X)+F(Y*Y))+Z*Z)))
 let lum=1
 if(cell.tint?.length){
 const C=cell.tint,t=d=>mix(F(C[3*l+d]/255),F(C[3*m+d]/255),F(C[3*n+d]/255))
 lum=F(F(F(t(0)*F(.299))+F(t(1)*F(.587)))+F(t(2)*F(.114)))
 }
 return [z,F(X/len),F(Y/len),F(Z/len),lum]
}
function waterOK(z,w,g){
 if(w==null)return true
 let lo=F(w-g.water),hi=F(w+g.water)
 switch(g.rule){
 case 0:return z>=lo
 case 1:return z>=w&&z<=hi
 case 2:return z<=lo
 case 3:return z>=lo&&z<=w
 case 4:return z>=hi||z<=lo
 case 5:return z>=lo&&z<=hi
 default:return true
 }
}
const fallback='skyrim.esm|000C16'
function prepare(layers){
 let base=fallback,slots=new Array(6),weights=new Map()
 for(let [id,slot,mask] of layers){
 if(slot<0)base=id||fallback
 else if(slot<6)slots[slot]=[id||fallback,mask]
 }
 let sum=new Float32Array(289),order=[base]
 for(let pair of slots){
 if(!pair||pair[0]===base)continue
 let [id,mask]=pair;order.push(id)
 let row=weights.get(id)||new Float32Array(289);weights.set(id,row)
 for(let i=0;i<289;i++){
 let w=mask[i]||0;w=clamp(w>1?F(w*F(.01)):w)
 sum[i]+=w;row[i]+=w
 }}
 weights.set(base,sum.map(x=>clamp(1-x)))
 return order.map(id=>[id,weights.get(id)])
}
// Match Atlas bilinear sampling and layer compositing at the root.
function coverage(stack,x,y,filters,variant){
 let q=(x>=.5?1:0)+(y>=.5?2:0),weight=0
 x=Math.min(15.999999,(x%.5)*32);y=Math.min(15.999999,(y%.5)*32)
 const j=Math.floor(x)+17*Math.floor(y),a=x%1,b=y%1
 for(const [id,m,order] of stack[q]){
 const w=order<0?1:m.length?((m[j]*(1-a)+m[j+1]*a)*(1-b)+(m[j+17]*(1-a)+m[j+18]*a)*b)/255:0
 weight=weight*(1-w)+(filters[id]?.[variant==='patch'?1:0]?w:0)
 }
 return weight
}
function run(input,variant,capture,probe){
 let {cells,grasses,refs,changes,min,max,cutoff,water,box}=input
 let result={filtered:0,n:0,center:0,limited:false,missing:0,slopeSkip:0,waterSkip:0,capped:0,total:0,groups:{}}
 // Local diagnostics observe the existing decisions without consuming random draws.
 if(input.local)result.trace={}
 let saved=0,checks=0
 cutoff=F(cutoff)
 for(let cell of cells){
 if(cell.noGrass)continue
 const x0=cell.x*4096,y0=cell.y*4096,bx=Math.trunc(cell.x/12)*49152,by=Math.trunc(cell.y/12)*49152
 const random=skyrim(input.local?input.seed:Math.imul(cell.x,cell.y))
 for(let quadrant=0;quadrant<(input.local?1:4);quadrant++){
 let layers=prepare(cell.layers[quadrant]),groups=new Map()
 for(let vx=2;vx<(input.local?8:16);vx+=4)for(let vy=2;vy<(input.local?8:16);vy+=4){
 const cx=x0+((quadrant&1)*16+vx)*128-256,cy=y0+((quadrant>>1)*16+vy)*128-256
 for(let index=0;index<layers.length;index++){
 const [k,weights]=layers[index],ids=(variant==='patch'?changes[k]:null)??refs[k]??[]
 if(!ids.length)continue
 let on=[],peak=0,gate=index?F(Math.trunc(F(cutoff*255))/255):cutoff
 for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
 let value=weights[(vy+dy)*17+vx+dx];peak=Math.max(peak,value);on.push(value>gate)
 }
 if(!peak||index&&peak<=F(25/255))continue
 let used=0
 for(let id of ids){
 let g=grasses[id];if(!g)continue
 if(used++>max){result.limited=true;break}
 if(g.skip){result.missing++;continue}
 const trace=input.local?(result.trace[id]??={eligible:0,rejected:0,passed:0}):null
 let d=on.map(b=>b?F(g.density*F(.01)):0)
 if(F(d.reduce((a,b)=>F(a+b),0)/9)<cutoff){if(trace)trace.density=true;continue}
 let side=min&&g.position>0?Math.min(Math.floor(F(512/min)),Math.floor(F(512/g.position))):0
 if(!side||!g.density){if(trace)trace.spacing=true;continue}
 checks+=side*side
 if(checks>12000000)throw Error('Placement exceeds the preview memory budget. Increase iMinGrassSize.')
 let step=F(512/side),stride=F(2/side)
 let list=groups.get(id)||[];groups.set(id,list)
 const cos=t=>F(Math.cos(F(F(t*F(Math.PI))/180))),low=cos(g.low),high=cos(g.high)
 if(trace&&trace.checked!==true){
  trace.checked=true
  for(let x=1;x<7;x++)for(let y=1;y<7;y++)for(let dx of [.3,.7]){
   const nz=surface(cell,(x+dx)*128,(y+.5)*128)[3]
   if(nz>=high&&nz<=low)trace.eligible++
  }
 }
 for(let j=0;j<side;j++){
 let v=F((j+.5)*stride),iy=Math.min(1,v|0),ty=F(v-iy)
 for(let i=0;i<side;i++){
 let u=F((i+.5)*stride),ix=Math.min(1,u|0),tx=F(u-ix),off=iy*3+ix
 let prob=lerp(lerp(d[off],d[off+1],tx),lerp(d[off+3],d[off+4],tx),ty)
 let t=Math.trunc(prob*32768);if(!t||random(true)>=t)continue
 const x=quant(F(F(cx+F((i+.5)*step))+F(random()*step*.5)),bx)
 const y=quant(F(F(cy+F((j+.5)*step))+F(random()*step*.5)),by)
 let [z,X,Y,Z,luma]=surface(cell,x,y)
 if(water&&!waterOK(z,cell.water,g)){result.waterSkip++;continue}
 const inside=trace&&x>=box[0]&&y>=box[1]&&x<box[2]&&y<box[3]
 if(Z<high||Z>low){if(inside)trace.rejected++;result.slopeSkip++;continue}
 if(inside)trace.passed++
 let shade=clamp(F(luma*F(F(1-g.color)+F(random()*g.color)))),rot=random(),height=random()
 let blade=[x,y,z,X,Y,Z,shade,rot,height]
 if(probe)probe(blade,id)
 if(list.length>=500000)throw Error('Too many candidates in one quadrant.')
 list.push(blade);result.total++
 }
 }
 }
 }
 }
 for(let [id,list] of groups){
 let cap=Math.min(list.length,8191);result.capped+=list.length-cap
 for(let i=0;i<list.length;i++){
 if(cap<list.length&&Math.floor((i+1)*cap/list.length)===Math.floor(i*cap/list.length))continue
 let b=list[i],[x,y]=b
 if(x<box[0]||y<box[1]||x>=box[2]||y>=box[3])continue
 if(input.threshold&&cell.paint&&coverage(cell.paint,(x-x0)/4096,(y-y0)/4096,input.filters,variant)>input.threshold+1e-9){result.filtered++;continue}
 let item=result.groups[id]??={count:0,blades:[]}
 item.count++;result.n++
 if(Math.abs(x-input.point[0])<35&&Math.abs(y-input.point[1])<35)result.center++
 if(capture&&saved++<(input.local?24000:180000))item.blades.push(b)
 }
 }
 }
 }
 return result
}
if(typeof module!=='undefined')module.exports={coverage,run,surface,prepare}
else self.onmessage=({data})=>{
 try{self.postMessage({shown:run(data,data.mode,true),other:data.local?null:run(data,data.mode==='patch'?'base':'patch',false)})}
 catch(e){self.postMessage({error:e.message})}
}
