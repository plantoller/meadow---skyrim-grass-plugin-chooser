const Field=(()=>{
 const T=THREE,U=70,loader=new T.TextureLoader(),vec=(...v)=>new T.Vector3(...v)
 let renderer,scene,cam,epoch=0,seed=123,angle=.42,pitch=.59,distance=13,player=false,drag,hidden=new Set(),site=null
 let latest=[]
 function cellAt(x,y){return site.table.get(Math.floor(x/4096)+','+Math.floor(y/4096))}
 let cancelWorker=null
 function unpackGroups(raw,origin=site){
 let items=new Map()
 for(let [id,data] of Object.entries(raw.groups)){
 let g=G[id],p=g.params,poses=[],heights=[]
 for(let [x,y,z,nx,ny,nz,tint,angle,h] of data.blades){
 let up=p.flags&4?vec(nx,ny,nz):vec(0,0,1)
 let right=vec(angle,-Math.sqrt(Math.max(0,1-angle*angle)),0)
 right.addScaledVector(up,-right.dot(up)).normalize()
 let size=(1+p.height*h)*lib.settings.scale,xy=p.flags&2?size:1
 let m=new T.Matrix4().makeBasis(right,up.clone().cross(right),up)
 m.scale(vec(xy/U,xy/U,size/U));m.setPosition((x-origin.x*4096)/U,(y-origin.y*4096)/U,(z-origin.base)/U)
 poses.push([m,tint]);heights.push(size)
 }
 items.set(id,{g,count:data.count,poses,heights})
 }
 return {...raw,items}
 }
 function simulate(input){
 return new Promise((resolve,reject)=>{
 let worker=new Worker('vanilla.js')
 function finish(value,err){worker.terminate();cancelWorker=null;if(err)reject(Error(err));else resolve(value)}
 cancelWorker=()=>finish(null)
 worker.onerror=e=>finish(null,e.message||'Worker failed')
 worker.onmessage=e=>finish(e.data,e.data.error)
 worker.postMessage(input)
 })
 }
 async function compute(n,box){
 let subset=[...site.table.values()].filter(({r})=>r[0]*4096<box[2]&&(r[0]+1)*4096>box[0]&&r[1]*4096<box[3]&&(r[1]+1)*4096>box[1])
 let data=await api('placement',{world:site.world,indices:subset.map(c=>c.r[6]),plan})
 if(n!==epoch)return
 const bytes=str=>Uint8Array.from(atob(str),c=>c.charCodeAt(0))
 for(let cell of data.cells){
 let sample=cellAt(cell.x*4096,cell.y*4096),r=sample.r
 if(roadMode.checked)cell.paint=sample.layers
 cell.h=r[2].map(v=>v*4096);cell.tint=bytes(cell.tint)
 for(let q of cell.layers)for(let layer of q)layer[2]=new Float32Array(bytes(layer[2]).buffer)
 }
 let filters=Object.fromEntries(lib.land.filter(l=>!l.cols.at(-1).deleted).map(l=>[l.id,[bare(l,'base'),bare(l,'patch')]]))
 let input={...data,filters,threshold:!roadMode.checked?0:+roadPct.value/100,mode:cellVariant.value,point:[site.pickX*4096,site.pickY*4096],box,min:Math.trunc(+cellSpacing.value),max:Math.trunc(+cellLimit.value),cutoff:+pctPlot.value/100,water:allowWater.checked}
 if(!roadPct.checkValidity()||!cellSpacing.checkValidity()||!cellLimit.checkValidity()||!pctPlot.checkValidity())throw Error('Check grass settings')
 let reply=await simulate(input)
 if(!reply||n!==epoch)return
 if(data.cells.some(c=>c.noGrass))data.notices.push('Worldspace disables grass')
 return {result:unpackGroups(reply.shown),other:unpackGroups(reply.other),notices:data.notices}
 }
 validatePlot.onclick=()=>{
 let expected=new Map()
 for(let line of refCounts.value.trim().split(/\r?\n/)){
 let [key,n]=line.split(',').map(v=>v.trim().toLowerCase())
 if(!key.includes('|')||!/^\d+$/.test(n)||expected.has(key)){validation.textContent='Enter unique FormID keys and integer counts.';return}
 expected.set(key,+n)
 }
 let actual=new Map(latest.map(a=>[a.g.form.toLowerCase(),a.count])),total=0,error=0,report=[]
 for(let k of new Set([...actual.keys(),...expected.keys()])){
 let a=actual.get(k)||0,b=expected.get(k)||0
 total+=b;error+=Math.abs(a-b);report.push(k+' · '+a+' vs '+b)
 }
 validation.textContent=(total?'Absolute count error '+(100*error/total).toFixed(1)+'%':'No positive reference counts')+'\n'+report.join('\n')
 }
 function release(){
 if(!scene)return
 scene.traverse(m=>{if(m.geometry){m.dispose?.();m.geometry.dispose();m.material.map?.dispose();m.material.dispose()}})
 scene=null
 }
 function draw(){
 if(!scene||!plot.open||!plotView.clientWidth)return
 let w=plotView.clientWidth,h=plotView.clientHeight
 renderer.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix()
 let dir=vec(Math.sin(angle),-Math.cos(angle),0)
 if(player){
 cam.position.copy(dir).multiplyScalar(4).setZ(1.65+ground(dir.x*4,dir.y*4))
 cam.lookAt(0,0,1.65-4*Math.tan(pitch))
 }else{cam.position.copy(dir).multiplyScalar(distance*Math.cos(pitch)).setZ(distance*Math.sin(pitch));cam.lookAt(0,0,.25)}
 renderer.render(scene,cam)
 }
 // The worker and renderer share the same checkerboard triangles in game units.
 function terrainGrid(mode){
 const tan=d=>Math.tan(d*Math.PI/180)
 const rise=Math.sqrt(tan(8)**2-tan(7)**2)
 function axis(steps){
  const z=[0]
  for(const slope of steps)z.push(z.at(-1)+128*slope)
  return z.map(v=>v-z[4])
 }
 // One ascending hillside with shallow shelves and lateral relief.
 const crossGrade=Math.sqrt(tan(35)**2-tan(34)**2)
 const hill=axis([tan(5),tan(5),tan(12),tan(22),tan(34),tan(27),tan(16),tan(10)])
 const cross=axis([0,tan(4),-tan(7),0,crossGrade,-tan(5),tan(2),0])
 const ax=axis([0,0,tan(2),tan(4),0,-tan(7),-tan(3),0])
 const ay=axis([0,tan(2),0,-rise,0,tan(3),tan(1),0])
 return Float32Array.from({length:81},(_,k)=>{
  const i=k%9,j=Math.floor(k/9),x=(i-4)*128/U,y=(j-4)*128/U
  return mode===1 ? hill[i]+cross[j] : mode===2 ? .67*Math.sin(x*.8)*Math.cos(y*.7)*U:ax[i]+ay[j]
 })
 }
 let heights=terrainGrid(0)
 function ground(x,y){
  const u=4+x*U/128,v=4+y*U/128,i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j,k=i+j*9,h=heights
  if((i+j)&1)return (a+b<=1?h[k]*(1-a-b)+h[k+1]*a+h[k+9]*b:h[k+10]*(a+b-1)+h[k+1]*(1-b)+h[k+9]*(1-a))/U
  return (h[k]*(1-Math.max(a,b))+h[k+10]*Math.min(a,b)+(a>b?h[k+1]*(a-b):h[k+9]*(b-a)))/U
 }
 function plotGeometry(){
  // Symmetric crop at +/-350 units preserves each intersected diagonal using extra edge splits.
  const ticks=[-350,-290,-256,-222,-162,-128,-94,-34,0,34,94,128,162,222,256,290,350]
  const vertices=[],uv=[],indices=[],N=ticks.length
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){
   let x=ticks[i]/U,y=ticks[j]/U
   vertices.push(x,y,ground(x,y));uv.push(x/10+.5,y/10+.5)
   if(i===N-1||j===N-1)continue
   const k=j*N+i,odd=(Math.floor(ticks[i]/128)+Math.floor(ticks[j]/128))&1
   if(odd)indices.push(k,k+1,k+N,k+1,k+N+1,k+N)
   else indices.push(k,k+1,k+N+1,k,k+N+1,k+N)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(indices);geo.computeVertexNormals()
  return geo
 }
 async function localPreview(refs,n){
 if(!spacing.checkValidity()||!typeLimit.checkValidity())throw Error('Check spacing and type limit.')
 const ids=[],grasses={},all=new Map()
 for(const [index,key] of refs.entries()){
  let g=G[G[key]?.winner]
  const id=g?.id??key??('missing-'+index)
  if(!all.has(id))all.set(id,{g:g||{id,name:'Unresolved reference #'+(index+1)},refs:0,poses:[],count:0,first:ids.length,reason:!g?.params?'Missing GRAS data':''})
  all.get(id).refs++
  if(!g?.params)continue
  ids.push(g.id);grasses[g.id]=g.params
 }
 const h=heights
 let cutoff=lib.settings.ftexturepctthreshold
 let reply=await simulate({local:true,seed,cells:[{x:0,y:0,h,stride:9,layers:[[['plot',-1,[]]]]}],grasses,refs:{plot:ids},mode:'base',min:+spacing.value,max:+typeLimit.value,box:[162,162,862,862],point:[512,512],cutoff:cutoff>1?cutoff/100:cutoff})
 if(!reply||n!==epoch)return
 let r=unpackGroups(reply.shown,{x:.125,y:.125,base:0})
 for(const [id,item] of all){
  const hit=r.items.get(id),d=r.trace?.[id]
  if(hit)Object.assign(item,hit)
  else if(!item.reason){
   item.reason=item.first>+typeLimit.value?'Type limit reached':
    !item.g.params.density?'Zero density':d?.density?'Below density threshold':
    d?.spacing?'Spacing excludes all placements':
    d?.eligible===0?'Slope requirements not met':
    d?.rejected&&!d?.passed?'All sampled roots failed slope limits':'No instances in this sample'
  }
 }
 r.items=all
 r.missing=ids.length!==refs.length
 return r
 }
 async function addGrass(g,poses,n,target=scene){
 let data=await api('model',{id:g.id,live:true})
 if(n!==epoch)return
 if(data.error||!data.shapes?.length)throw Error(data.error||'No supported mesh shapes')
 for(let s of data.shapes){
 let entry=data.images[s.tex]
 if(!entry?.png)throw Error(entry?.error||'Missing diffuse')
 let map=await loader.loadAsync('data:image/png;base64,'+entry.png)
 if(n!==epoch){map.dispose();return}
 map.flipY=false;map.wrapS=map.wrapT=T.RepeatWrapping;map.colorSpace=T.SRGBColorSpace
 let geo=new T.BufferGeometry(),buf=new T.InterleavedBuffer(new Float32Array(s.v),5)
 geo.setAttribute('position',new T.InterleavedBufferAttribute(buf,3,0))
 geo.setAttribute('uv',new T.InterleavedBufferAttribute(buf,2,3));geo.setIndex(s.f)
 let m=new T.InstancedMesh(geo,new T.MeshBasicMaterial({side:T.DoubleSide,map,alphaTest:Math.max(.05,s.cut)}),poses.length)
 poses.forEach(([mat,c],i)=>{m.setMatrixAt(i,mat);m.setColorAt(i,new T.Color(c,c,c))})
 m.userData.grass=g.id;m.visible=!hidden.has(g.id);target.add(m)
 }
 }
 async function rebuild(){
 cancelWorker?.();let n=++epoch;release();plotList.replaceChildren();plotStatus.textContent='Loading…'
 scene=new T.Scene();scene.background=new T.Color(0x333d40)
 heights=terrainGrid(shapePlot.selectedIndex)
 let geo=plotGeometry()
 let mat=new T.MeshLambertMaterial({color:0x686c61,side:T.DoubleSide})
 scene.add(new T.Mesh(geo,mat),new T.AmbientLight(0xffffff,1.85))
 let sun=new T.DirectionalLight(0xffffff,1.8);sun.position.set(-3,-2,6);scene.add(sun)
 let warnings=[]
 try{
 let src='img?'+encodeURIComponent(current.id)
 let map=await loader.loadAsync(src)
 if(n!==epoch){map.dispose();return}
 map.colorSpace=T.SRGBColorSpace;map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(2,2);mat.map=map;mat.color.set(0xffffff);mat.needsUpdate=true
 }catch{warnings.push('Ground DDS unavailable')}
 if(n!==epoch)return
 draw()
 let refs=(variant.value==='patch'?plan[current.id]:null)??current.cols.at(-1).gs,dict=new Map(),count=0
 let r=await localPreview(refs,n)
 if(!r||n!==epoch)return
 dict=r.items;count=r.n
 if(r.limited)warnings.push('Type limit reached')
 if(r.missing)warnings.push('Unresolved grass data')
 if(count>24000)warnings.push('Displaying 24,000')
 for(let {g,poses,refs,reason,count:placed} of dict.values()){
 if(n!==epoch)return
 let l=el('label'),cb=el('input'),p=g.params;cb.type='checkbox';cb.checked=!hidden.has(g.id)
 cb.onchange=()=>{cb.checked?hidden.delete(g.id):hidden.add(g.id);scene.children.filter(m=>m.userData.grass===g.id).forEach(m=>m.visible=cb.checked);draw()}
 cb.disabled=!poses.length
 if(cb.disabled)cb.checked=false
 l.append(cb,document.createTextNode(' '+g.name+(refs>1?' ×'+refs:'')))
 if(p){
  l.append(el('small','',placed+' instances · Density '+p.density+' · Height ±'+Math.round(100*p.height)+'%'),
   el('small','','Min Slope '+p.low+'° · Max Slope '+p.high+'°'),
   el('small','','Fit to Slope: '+(p.flags&4?'Enabled':'Disabled')))
 }
 if(reason||poses.length<placed)l.append(el('small','warn',reason||'Display limit reached'))
 plotList.append(l)
 if(poses.length)try{await addGrass(g,poses,n)}catch(e){l.append(el('small','warn',e.message));warnings.push(g.name+' incomplete')}
 if(n!==epoch)return
 draw()
 }
 plotStatus.textContent=[[...dict.values()].filter(i=>i.count).length+' / '+dict.size+' types placed',count+' estimated placements',...warnings].join(' · ')
 }
 function run(){rebuild().catch(e=>plotStatus.textContent=e.message)}
 function open(){
 stop();site=null;distance=13;player=false;pitch=.59;angle=.42;drag=null;eye.textContent='Player view'
 plot.showModal()
 try{
 if(!renderer){renderer=new T.WebGLRenderer({canvas:plotView,antialias:true});cam=new T.PerspectiveCamera(52,1,.025,120);cam.up.set(0,0,1)}
 hidden.clear();plotName.textContent='Grass Preview · '+current.name;spacing.value=lib.settings.imingrasssize??20;typeLimit.value=lib.settings.imaxgrasstypespertexure??2
 variant.value='patch';shapePlot.selectedIndex=0;run()
 }catch(e){plotStatus.textContent=e.message}
 }
 function stop(){cancelWorker?.();epoch++;latest=[]}
 async function cell(location){
 stop();site=location
 let n=epoch,a=site.x*4096-2048,b=site.y*4096-2048
 let output=await compute(n,[a,b,a+4096,b+4096])
 if(!output||epoch!==n)return
 latest=[...output.result.items.values()]
 return {...output,add:(g,poses,target)=>addGrass(g,poses,n,target)}
 }
 plot.onclose=()=>{cancelWorker?.();epoch++;release()}
 for(let c of [spacing,typeLimit,variant,shapePlot])c.onchange=run
 reroll.onclick=()=>{seed++;run()}
 eye.onclick=()=>{player=!player;eye.textContent=player?'Orbit':'Player view';pitch=player?.16:.59;draw()}
 plotView.onpointerdown=e=>{drag=[e.clientX,e.clientY];plotView.setPointerCapture(e.pointerId)}
 plotView.onpointermove=e=>{if(!drag||!e.buttons)return;angle-=(e.clientX-drag[0])*.01;pitch=Math.max(player?-.55:.04,Math.min(1.52,pitch+(e.clientY-drag[1])*.009));drag=[e.clientX,e.clientY];draw()}
 plotView.onwheel=e=>{e.preventDefault();distance=Math.min(105,Math.max(.5,distance*Math.exp(e.deltaY*.001)));draw()}
 new ResizeObserver(draw).observe(plotView)
 function bare(l,mode){
 if(!l||l.cols.at(-1).deleted)return false
 return ((mode==='patch'?plan[l.id]:null)??l.cols.at(-1).gs).length===0
 }
 return {open,cell,stop,hidden,bare}
})()
