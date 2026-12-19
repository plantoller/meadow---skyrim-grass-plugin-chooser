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
 function ground(x,y){return shapePlot.selectedIndex===1?.32*x:shapePlot.selectedIndex===2?.48*Math.sin(x*.8)*Math.cos(y*.7):0}
 async function localPreview(refs,n){
 if(!spacing.checkValidity()||!typeLimit.checkValidity())throw Error('Check spacing and type limit.')
 const ids=[],grasses={},copies={}
 for(const key of refs){
  let g=G[G[key]?.winner]
  if(!g?.params)continue
  ids.push(g.id);grasses[g.id]=g.params;copies[g.id]=(copies[g.id]||0)+1
 }
 const h=Float32Array.from({length:81},(_,i)=>ground((i%9-4)*128/U,(Math.floor(i/9)-4)*128/U)*U)
 let cutoff=lib.settings.ftexturepctthreshold
 let reply=await simulate({local:true,seed,cells:[{x:0,y:0,h,stride:9,layers:[[['plot',-1,[]]]]}],grasses,refs:{plot:ids},mode:'base',min:+spacing.value,max:+typeLimit.value,box:[162,162,862,862],point:[512,512],cutoff:cutoff>1?cutoff/100:cutoff})
 if(!reply||n!==epoch)return
 let r=unpackGroups(reply.shown,{x:.125,y:.125,base:0})
 for(let [id,item] of r.items)item.refs=copies[id]
 r.missing=ids.length!==refs.length
 return r
 }
 async function addGrass(g,poses,n,target=scene){
 let data=await api('model',{id:g.id,live:true})
 if(n!==epoch)return
 if(data.error)throw Error(data.error)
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
 let geo=new T.PlaneGeometry(10,10,80,80),pos=geo.attributes.position
 for(let i=0;i<pos.count;i++)pos.setZ(i,ground(pos.getX(i),pos.getY(i)))
 geo.computeVertexNormals()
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
 for(let {g,poses,refs} of dict.values()){
 if(n!==epoch)return
 let l=el('label'),cb=el('input'),p=g.params;cb.type='checkbox';cb.checked=!hidden.has(g.id)
 cb.onchange=()=>{cb.checked?hidden.delete(g.id):hidden.add(g.id);scene.children.filter(m=>m.userData.grass===g.id).forEach(m=>m.visible=cb.checked);draw()}
 l.append(cb,document.createTextNode(' '+g.name+(' ×'+refs)),el('small','',poses.length+' instances · Density '+p.density+' · Height ±'+Math.round(100*p.height)+'% · Slope '+p.low+'–'+p.high+'°'))
 plotList.append(l)
 if(poses.length)try{await addGrass(g,poses,n)}catch(e){l.append(el('small','warn',e.message));warnings.push(g.name+' incomplete')}
 if(n!==epoch)return
 draw()
 }
 plotStatus.textContent=[count+' estimated placements',...warnings].join(' · ')
 }
 function run(){rebuild().catch(e=>plotStatus.textContent=e.message)}
 function open(){
 stop();site=null;distance=13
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
