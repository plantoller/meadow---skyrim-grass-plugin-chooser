const AtlasUI=(()=>{
let renderer,cam,scene,mesh,meta,world,rows,markers,selected,hitMap,grid,results,icons=[],cx,cy,scale,angle=0,tilt=.56,drag,resizeTimer,lastKey,seq=0
const T=THREE,K=(x,y)=>x+','+y,V=(x,y,z)=>new T.Vector3(x,y,z)
const types=['Site','City','Town','Settlement','Cave','Camp','Fort','Nordic ruin','Dwemer ruin','Shipwreck','Grove','Landmark','Dragon lair','Farm','Mill','Mine','Imperial camp','Stormcloak camp','Standing stone','Mill','Smelter','Stable','Tower','Clearing','Pass','Altar','Rock','Lighthouse','Stronghold','Giant camp','Shack','Tower','House','Docks','Shrine']
const type=m=>m[5]===0?'City':m[5]===1?'Town':types[m[4]]||(m[4]<53?'Castle':'Landmark')
const icon=m=>m[5]===0?'♜':m[5]===1?'◆':({4:'◭',5:'△',6:'♖',7:'◇',8:'◈',9:'⚓',12:'✦',15:'⚒',27:'✧',33:'⚓',34:'✧'}[m[4]]||'⌂')
const E=id=>document.getElementById(id)
function unpack(data){
 let b=Uint8Array.from(atob(data),c=>c.charCodeAt(0)),v=new DataView(b.buffer),a=new Float32Array(1089),row=v.getFloat32(0,true)
 for(let i=0;i<a.length;i++){row=(i%33?row:i?a[i-33]*512:row)+v.getInt8(i+4);a[i]=row/512}
 return a
}
function height(x,y){
 let r=grid.get(K(Math.floor(x),Math.floor(y)))
 if(!r?.[2])return 0
 return r[2][Math.round((y-r[1])*32)*33+Math.round((x-r[0])*32)]
}
let overview=null,run=0,live=0,taskTimer,detailsKey='',overlayErrors=[],loadingState='',materialCache=new Map(),failedMaterials=new Set()
const blank=(w,h,d=4)=>new Uint8Array(w*h*d)
function tex(data,w,h,fmt=T.RGBAFormat,kind=T.UnsignedByteType,linear=true){
 let x=new T.DataTexture(data,w,h,fmt,kind);x.minFilter=x.magFilter=linear?T.LinearFilter:T.NearestFilter;x.needsUpdate=true;return x
}
function arrayMap(bytes,size,n){
 let x=new T.DataArrayTexture(bytes,size,size,n);x.wrapS=x.wrapT=T.RepeatWrapping
 x.magFilter=T.LinearFilter;x.minFilter=T.LinearMipmapLinearFilter;x.generateMipmaps=true;x.needsUpdate=true;return x
}
function swap(name,value){
 let u=mesh.material.uniforms[name];if(u.value?.isTexture&&value!==u.value)u.value.dispose()
 u.value=value
}
function bytes(data){
 let a=atob(data),b=new Uint8Array(a.length);for(let i=0;i<a.length;i++)b[i]=a.charCodeAt(i);return b
}
async function decode(data){
 let im=new Image();im.src='data:image/png;base64,'+data;await im.decode()
 let c=document.createElement('canvas');c.width=im.naturalWidth;c.height=im.naturalHeight
 let ctx=c.getContext('2d');ctx.drawImage(im,0,0)
 return new Uint8Array(ctx.getImageData(0,0,c.width,c.height).data.buffer)
}
function surfaceUniforms(){
 let o={overviewMap:tex(blank(1,1),1,1),shadeMap:tex(blank(1,1),1,1),tiles:new T.Vector4(1,1,1,1),ready:0,liveOn:0,layerTable:tex(blank(1,1),1,1),masks:tex(blank(1,1),1,1),albedo:arrayMap(blank(1,1),1,1),normals:arrayMap(blank(1,1),1,1),mode:0,cutoff:.05,sunOn:1,repeatRate:.5,normalOn:1}
 return Object.fromEntries(Object.entries(o).map(([k,value])=>[k,{value}]))
}
function status8(text){
 loadingState=text;textureStatus.textContent=text
 let errors=overview?[...overview.missing,...overlayErrors]:[]
 if(overview?.absent)errors.unshift(overview.absent+' quadrants have no explicit base layer. Neutral fallback used.')
 if(overview?.unweighted)errors.unshift(overview.unweighted+' overlays have no vertex weights and were omitted.')
 surfaceWarnings.hidden=!errors.length;surfaceWarnings.textContent=errors.length+' notices';surfaceWarnings.title='Inspect missing or limited terrain data'
 surfaceWarnings.onclick=()=>msg(errors.join('\n'),'Terrain diagnostics')
}
async function prepareSurface(){
 let id=++run,w=world,k=current.id
 ++live;clearTimeout(taskTimer);overview=null;detailsKey='';overlayErrors=[]
 mesh.material.uniforms.ready.value=0;mesh.material.uniforms.liveOn.value=0
 status8('Compositing DDS overview…')
 try{
 let o=await api('overview',{world:w,id:k})
 if(id!==run)return
 phase(5,"Uploading terrain to WebGL")
 let colors=bytes(o.pixels);o.pixels=null
 let shading=await decode(o.tint);o.tint=null
 if(id!==run)return
 overview=o
 swap('overviewMap',tex(colors,o.width,o.height));swap('shadeMap',tex(shading,o.width,o.height))
 mesh.material.uniforms.tiles.value.set(o.cols,o.side,o.width,o.height)
 mesh.material.uniforms.ready.value=1;status8('Composite · '+o.side+' px / cell');paint();schedule()
 }catch(e){if(id===run){status8('Relief only · overview failed');msg(e.message,'Terrain material error')}}
}
function schedule(){
 clearTimeout(taskTimer)
 if(!overview||!mesh)return
 if(scale<48||mapMode.value==='relief'||!mapBox.open){
 live++;detailsKey='';mesh.material.uniforms.liveOn.value=0;status8(mapMode.value==='relief'?'Relief':('Composite · '+overview.side+' px / cell'));return
 }
 taskTimer=setTimeout(()=>stream().catch(e=>{status8('Composite · detail unavailable');console.warn(e)}),240)
}
async function material(k,size){
 let crop=null
 let key=size+':'+crop+':'+k
 if(materialCache.has(key)){let data=materialCache.get(key);materialCache.delete(key);materialCache.set(key,data);return data}
 if(failedMaterials.has(key))return null
 try{
 let res=await api('material',{id:k,size,crop}),o={rgb:await decode(res.rgb),normal:res.normal?await decode(res.normal):null,paths:res.paths}
 if(!o.normal&&res.paths[1])overlayErrors.push('Normal map unavailable: '+res.paths[1])
 materialCache.set(key,o)
 let len=0
 for(let v of materialCache.values())len+=v.rgb.length+(v.normal?.length||0)
 while(len>104857600&&materialCache.size>1){let first=materialCache.keys().next().value,v=materialCache.get(first);len-=v.rgb.length+(v.normal?.length||0);materialCache.delete(first)}
 return o
 }catch(e){overlayErrors.push(k+' · '+e.message);failedMaterials.add(key);return null}
}
async function stream(){
 let target=overview;if(!target||!mapBox.open||scale<48||mapMode.value==='relief')return
 let size=scale>=220?1024:512,limit=size===1024?14:40
 let crop=false
 if(focus){size=+resolution.value;limit=size===2048?6:24}
 let within=[]
 for(let r of rows){
 if(!nearRow(r))continue
 let a=V(r[0]+.5,r[1]+.5,height(r[0]+.5,r[1]+.5)).project(cam)
 if(focus||Math.abs(a.x)<1+4*scale/stage.clientWidth&&Math.abs(a.y)<1+4*scale/stage.clientHeight)within.push([a.x*a.x+a.y*a.y,r[6]])
 }
 let indices=within.sort((a,b)=>a[0]-b[0]).slice(0,512).map(p=>p[1])
 if(!indices.length)return
 let key=size+'/'+focus+'/'+indices.slice().sort((a,b)=>a-b).join(',')
 if(key===detailsKey)return
 let n=++live
 status8('Streaming near terrain…')
 let batch=await api('detail',{world,indices})
 if(n!==live||target!==overview)return
 if(focus&&size===2048&&new Set(batch.filter(t=>t[0]===grid.get(K(...selected))[6]).flatMap(t=>t[1].flat().map(v=>v[0]))).size>6){size=1024;limit=24}
 if(focus)batch.sort((a,b)=>Number(b[0]===grid.get(K(...selected))[6])-Number(a[0]===grid.get(K(...selected))[6]))
 let keys=[...new Set(batch.flatMap(([i,ls])=>ls.flatMap(l=>l.map(t=>t[0]))))].slice(0,limit)
 let ready=new Map(),layerIds=new Map()
 for(let k of keys){
 if(n!==live||target!==overview||!mapBox.open)return
 let v=await material(k,size);if(v){layerIds.set(k,ready.size);ready.set(k,v)}
 }
 if(n!==live||target!==overview)return
 let depth=Math.max(1,ready.size),stride=size*size*4,colors=new Uint8Array(stride*depth),normals=new Uint8Array(stride*depth)
 let cursor=0
 for(let value of ready.values()){colors.set(value.rgb,cursor);if(value.normal)normals.set(value.normal,cursor);cursor+=stride}
 let tableStart=rows.length*4,max=tableStart+batch.length*4*12
 let data=new Float32Array(1024*Math.ceil(max/1024)*4),p=tableStart,weights=[],loaded=0,skipped=0
 for(let [i,stack] of batch)for(let q=0;q<4;q++){
 let block=stack[q]
 if(!block.length)continue
 if(block.length>12||block.some(v=>!ready.has(v[0]))){skipped++;continue}
 let head=(i*4+q)*4;data[head]=p;data[head+1]=block.length;loaded++
 for(let [k,raw,order] of block){
 let offset=p++*4
 data[offset]=hiddenLayers.has(k)?-1:layerIds.get(k);data[offset+1]=order<0?-1:weights.length
 data[offset+2]=Number(k===current.id);data[offset+3]=Number(!!ready.get(k).normal)
 if(order>=0)weights.push(bytes(raw))
 }}
 let mw=17*128,mh=17*Math.max(1,Math.ceil(weights.length/128)),mask=blank(mw,mh,1)
 weights.forEach((v,i)=>{for(let j=0;j<17;j++)mask.set(v.subarray(j*17,j*17+17),(Math.floor(i/128)*17+j)*mw+i%128*17)})
 swap('masks',tex(mask,mw,mh,T.RedFormat));swap('layerTable',tex(data,1024,data.length/4096,T.RGBAFormat,T.FloatType,false))
 swap('albedo',arrayMap(colors,size,depth));swap('normals',arrayMap(normals,size,depth))
 mesh.material.uniforms.cropped.value=crop?1:0;mesh.material.uniforms.liveOn.value=loaded?1:0;detailsKey=key
 status8(loaded?'Live DDS · '+(crop?size*2:size)+' px · '+loaded+' quadrants'+(skipped||within.length>512?' + composite':''):'Composite only');paint()
}
const frag=`varying vec3 wp;varying vec3 local;varying float code;
uniform float cropped;uniform vec3 accent;
uniform float gridOn,lightOn,ready,liveOn,mode,cutoff,sunOn,normalOn,repeatRate;
uniform vec2 pick;uniform vec4 tiles;
uniform sampler2D overviewMap,shadeMap,masks,layerTable;
uniform highp sampler2DArray albedo,normals;
vec4 lookupEntry(int i){return texelFetch(layerTable,ivec2(i%1024,i/1024),0);}
void main(){
 vec3 normal=normalize(cross(dFdx(wp),dFdy(wp)));if(normal.z<0.)normal=-normal;
 float q=step(.5,local.x)+2.*step(.5,local.y);
 vec3 land=vec3(.32,.39,.45);float weight=0.;
 int idx=int(floor(code+.5));
 vec2 uv=wp.xy*repeatRate,dx=dFdx(uv),dy=dFdy(uv);
 vec2 point=clamp(local.xy,vec2(0.),vec2(.999999));
 vec2 p=(vec2(mod(float(idx),tiles.x),floor(float(idx)/tiles.x))*tiles.y+clamp(point*tiles.y,vec2(.5),vec2(tiles.y-.5)))/tiles.zw;
 vec3 bump=vec3(0.);
 if(ready>.5&&mode!=1.){
 vec4 coarse=texture2D(overviewMap,p);land=coarse.rgb;weight=coarse.a;
 if(liveOn>.5){
 vec4 info=lookupEntry(idx*4+int(q));
 if(info.y>.5){
 if(cropped>.5){dx*=2.;dy*=2.;}
 land=vec3(.298,.333,.373);weight=0.;
 for(int i=0;i<12;i++){
 if(i>=int(info.y))break;
 vec4 slot=lookupEntry(int(info.x)+i);if(slot.x<0.)continue;float alpha=1.;
 if(slot.y>=0.){
 vec2 start=vec2(mod(slot.y,128.),floor(slot.y/128.))*17.;
 vec2 maskUV=(start+.5+fract(point*2.)*16.)/vec2(textureSize(masks,0));
 alpha=texture2D(masks,maskUV).r;
 }
 vec3 coord=vec3(cropped>.5?point:uv,slot.x);
 land=mix(land,textureGrad(albedo,coord,dx,dy).rgb,alpha);
 weight=mix(weight,slot.z,alpha);
 vec2 detail=vec2(0.);
 if(slot.w>.5&&normalOn>.5)detail=textureGrad(normals,coord,dx,dy).rg*2.-1.;
 bump.xy=mix(bump.xy,detail,alpha);
 }
 }}
 land*=mix(vec3(1.),texture2D(shadeMap,p).rgb,.4);
 }
 float sun=clamp(dot(normalize(normal+.38*bump),normalize(vec3(-.5,.7,.72))),0.,1.);
 if(sunOn>.5)land*=.57+.68*sun;
 if(lightOn>.5&&ready>.5&&mode!=1.){
 float visible=weight>=cutoff?weight:0.;
 if(mode==2.)land=mix(land*.17,land,visible);
 else if(mode==3.)land=mix(vec3(.055,.09,.14),mix(accent*.40,accent,visible),sqrt(visible));
 else land=mix(land,accent,visible > 0.0 ? 0.5+0.4*sqrt(visible) : 0.0);
 }
 vec2 edge=min(local.xy,1.-local.xy)/max(fwidth(local.xy),vec2(.00001));
 float d=min(edge.x,edge.y);
 if(gridOn>.5)land=mix(land,vec3(.035,.065,.075),.68*(1.-smoothstep(.0,.9,d)));
 if(distance(wp.xy-local.xy,pick)<.2)land=mix(land,vec3(1.),1.-smoothstep(1.,2.5,d));
 gl_FragColor=vec4(land,1.);}`
function init(){
 if(renderer)return
 renderer=new T.WebGLRenderer({canvas:E('relief'),antialias:true,preserveDrawingBuffer:true})
 renderer.setPixelRatio(Math.min(2,devicePixelRatio));renderer.setClearColor(0x101b20)
 scene=new T.Scene();cam=new T.OrthographicCamera(-10,10,10,-10,.01,400000);cam.up.set(0,0,1)
 let mat=new T.ShaderMaterial({side:T.DoubleSide,uniforms:{...surfaceUniforms(),cropped:{value:0},accent:{value:new T.Vector3()},pick:{value:new T.Vector2(-1e6,-1e6)},gridOn:{value:1},lightOn:{value:1}},vertexShader:`attribute vec3 cell;attribute float cover;varying float code;varying vec3 local;varying vec3 wp;void main(){wp=position;code=cover;local=cell;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:frag})
 mesh=new T.Mesh(new T.BufferGeometry(),mat);scene.add(mesh)
 new ResizeObserver(()=>{if(mapBox.open&&grid&&scale)paint(true)}).observe(stage)
}
function geometry(){
 let w=stage.clientWidth,h=stage.clientHeight,radius=Math.hypot(w,h)/scale/2/Math.cos(tilt)+9
 let visible=rows.filter(nearRow).filter(([x,y])=>Math.abs(x-cx)<radius&&Math.abs(y-cy)<radius)
 let n=focus?32:scale>60?32:scale>25?16:scale>12?8:scale>6?4:2
 while(n>2&&visible.length*n*n>850000)n/=2
 let count=visible.length*(n+1)**2,codes=new Float32Array(count),pos=new Float32Array(count*3),attr=new Float32Array(count*3),idx=new Uint32Array(visible.length*n*n*6),v=0,k=0
 for(let [x,y,a,,, ,code] of visible){
 let mask=hitMap.get(K(x,y))?.[3]||0
 for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
 let z=a?a[(j*33+i)*(32/n)]:0
 codes[v]=code||0;pos[v*3]=x+i/n;pos[v*3+1]=y+j/n;pos[v*3+2]=z
 attr[v*3]=i/n;attr[v*3+1]=j/n;attr[v*3+2]=mask
 if(i<n&&j<n&&focus&&((i+j)&1)){idx[k++]=v;idx[k++]=v+1;idx[k++]=v+n+1;idx[k++]=v+1;idx[k++]=v+n+2;idx[k++]=v+n+1}
 else if(i<n&&j<n){idx[k++]=v;idx[k++]=v+1;idx[k++]=v+n+2;idx[k++]=v;idx[k++]=v+n+2;idx[k++]=v+n+1}
 v++
 }}
 let g=new T.BufferGeometry()
 g.setAttribute('cover',new T.BufferAttribute(codes,1));g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('cell',new T.BufferAttribute(attr,3));g.setIndex(new T.BufferAttribute(idx,1))
 mesh.geometry.dispose();mesh.geometry=g
 lod.textContent=(n+1)+' × '+(n+1)+' samples / cell'
}
// Crossing overhead reverses the on-screen horizontal frame; keep +Z upright.
function viewAngle(){return angle+(!eyeCam&&tilt<0?Math.PI:0)}
function paint(rebuild=false){
 if(!mapBox.open||!rows||!scale)return
 let w=stage.clientWidth,h=stage.clientHeight;if(!w||!h)return
 if(rebuild)geometry()
 if(labels.width!==w||labels.height!==h){renderer.setSize(w,h,false);labels.width=w;labels.height=h}
 let a=Math.sin(viewAngle()),b=Math.cos(viewAngle()),pitch=Math.abs(tilt),z=focus?groundLevel(cx,cy)+orbitHeight:height(cx,cy)
 cam.left=-w/2/scale;cam.right=-cam.left;cam.top=h/2/scale;cam.bottom=-cam.top
 let dist=focus?Math.max(12,2*Math.hypot(w,h)/scale):Math.max(500,2*Math.hypot(w,h)/scale)
 cam.far=focus?dist+48:400000
 cam.position.set(cx+dist*a*Math.sin(pitch),cy-dist*b*Math.sin(pitch),z+dist*Math.cos(tilt))
 cam.up.set(-a*Math.cos(tilt),b*Math.cos(tilt),Math.sin(pitch))
 cam.lookAt(cx,cy,z);cam.updateProjectionMatrix();cam.updateMatrixWorld(true)
 let uniforms=mesh.material.uniforms
 let rgb=parseInt(hitColor.value.slice(1),16)
 uniforms.accent.value.set(rgb>>16,(rgb>>8)&255,rgb&255).divideScalar(255)
 mapBox.style.setProperty('--accent',hitColor.value)
 uniforms.mode.value=mapMode.selectedIndex;uniforms.cutoff.value=Number(threshold.value)/100
 uniforms.normalOn.value=Number(showNormals.checked);uniforms.sunOn.value=Number(showLight.checked)
 mesh.material.uniforms.gridOn.value=showGrid.checked&&scale>4?1:0
 mesh.material.uniforms.lightOn.value=showHits.checked?1:0
 mesh.material.uniforms.pick.value.set(selected?.[0]??-1e6,selected?.[1]??-1e6)
 if(scale<48||mapMode.value==='relief')uniforms.liveOn.value=0
 if(eyeCam){
 eyeCam.aspect=w/h;eyeCam.updateProjectionMatrix()
 let level=eyeZ??eyeTarget()
 eyeCam.position.set(cx,cy,level);eyeCam.lookAt(cx-a,cy+b,level+Math.tan(eyePitch))
 }
 renderer.render(scene,eyeCam||cam);if(rebuild)schedule()
 let c=labels.getContext('2d');c.clearRect(0,0,w,h);icons=[]
 if(eyeCam)return
 if(showGrid.checked&&showCoords.checked&&scale>88){
 c.font='12px Consolas, monospace';c.textAlign='center'
 for(let [x,y] of rows){
 if(Math.abs(x-cx)>w/scale+10||Math.abs(y-cy)>h/scale+10)continue
 let p=V(x+.5,y+.5,height(x+.5,y+.5)).project(cam),i=(1+p.x)*w/2,j=(1-p.y)*h/2
 if(i<0||i>w||j<0||j>h)continue
 let str=x+', '+y,sz=c.measureText(str).width+9
 c.fillStyle='#08181ca6';c.fillRect(i-sz/2,j-9,sz,17);c.fillStyle='#ffffff';c.fillText(str,i,j+3)
 }
 c.textAlign='left'
 }
 if(showPlaces.checked)for(let m of markers){
 if(m[5]===0&&!showCities.checked||m[5]===1&&!showTowns.checked||m[5]>=2&&!showSites.checked)continue
 let rank=m[5]
 if(rank===3&&scale<19||rank===2&&scale<9)continue
 let t=V(m[0],m[1],height(m[0],m[1])).project(cam),x=w*(1+t.x)/2,y=h*(1-t.y)/2
 if(x<0||y<0||x>w||y>h)continue
 let text=icon(m)+' '+m[2].slice(0,36);c.font=rank===0?'bold 14px Segoe UI,sans-serif':rank===1?'bold 13px Segoe UI,sans-serif':'12px Segoe UI,sans-serif'
 let width=c.measureText(text).width+14
 let ink=['#ffd081','#91eff2','#e5d8f9','#eef4f8'][rank]
 c.fillStyle=ink;c.strokeStyle='#101923';c.lineWidth=1.7;c.beginPath();c.arc(x,y,rank===0?5:rank===1?4:2.7,0,7);c.fill();c.stroke()
 let positions=[[x-width/2,y-33],[x-width/2,y+9],[x+10,y-10],[x-width-10,y-10]]
 if(rank<=1)for(let dy of [-57,34,-81,58])positions.push([x-width/2,y+dy],[x+8,y+dy],[x-width-8,y+dy])
 for(let [l,top] of positions){
 l=Math.max(2,Math.min(w-width-2,l))
 if(top<0||top+22>h||icons.some(([a,b,d])=>l<b+2&&l+width>a-2&&Math.abs(d-top)<24))continue
 if(rank<=1){c.strokeStyle=ink;c.lineWidth=1;c.beginPath();c.moveTo(x,y);c.lineTo(Math.max(l,Math.min(x,l+width)),top+11);c.stroke()}
 icons.push([l,l+width,top,m]);c.fillStyle=rank===0?'#34291bf5':rank===1?'#10343df0':'#0b161ce8';c.fillRect(l,top,width,22);c.fillStyle=ink;c.fillText(text,l+7,top+15);break
 }
 }
 compass.style.transform='rotate('+(-viewAngle())+'rad)'
}
function fit(){
 leave()
 let left=Infinity,right=-Infinity,low=Infinity,high=-Infinity
 for(let [x,y] of rows){left=Math.min(left,x);right=Math.max(right,x+1);low=Math.min(low,y);high=Math.max(high,y+1)}
 cx=(left+right)/2;cy=(low+high)/2;scale=Math.min(112,stage.clientWidth/(right-left+1),stage.clientHeight/(high-low+1))*.91;angle=0;tilt=.46;incline.value=26;selected=null;paint(true)
}
function nearest(x,y,test){
 let best,d=Infinity
 for(let m of markers){if(!test(m))continue;let n=Math.hypot(x-m[0],y-m[1]);if(n<d){best=m;d=n}}
 if(!best)return null
 let bearing=['east','northeast','north','northwest','west','southwest','south','southeast'][(8+Math.round(Math.atan2(y-best[1],x-best[0])*4/Math.PI))%8]
 return {m:best,description:d<.5?'In the immediate vicinity':d.toFixed(1)+' cells '+bearing+' of '+best[2]}
}
function kv(root,key,value){let p=el('div','kv');p.append(el('small','',key),el('span','',value));root.append(p)}
let pendingPlacement=false,resumePoint=null,grassGroup=null,generation=0,eyeCam=null,eyePitch=0,orbit=null,checks=new Map()
function clearGrass(){

 generation++;Field.stop()
 if(grassGroup){
 scene.remove(grassGroup)
 for(const m of grassGroup.children){m.dispose?.();m.geometry.dispose();m.material.map?.dispose();m.material.dispose()}
 }
 grassGroup=null;checks.clear();cellGrassList.replaceChildren();validation.textContent=''
}
function visibility(){
 if(!grassGroup)return
 grassGroup.visible=showGrass.checked
 for(const m of grassGroup.children)m.visible=!Field.hidden.has(m.userData.grass)&&!!m.isPoints===rootPlot.checked
 for(const [id,cb] of checks)cb.checked=!Field.hidden.has(id)
 paint()
}
function selectGrass(keep){
 Field.hidden.clear()
 for(let id of checks.keys())if(keep!==true&&id!==keep)Field.hidden.add(id)
 showGrass.checked=true;visibility()
}
function tabView(grass){
 grassPane.hidden=!grass;cellText.hidden=grass
 layerTab.setAttribute('aria-pressed',String(!grass));grassTab.setAttribute('aria-pressed',String(grass))
}
layerTab.onclick=()=>tabView(false);grassTab.onclick=()=>tabView(true)
allGrass.onclick=()=>selectGrass(true);noGrass.onclick=()=>selectGrass(false)
showGrass.onchange=rootPlot.onchange=visibility
function startCell(){
 if(!focus||!selected)return
 const r=grid.get(K(...selected))
 if(!r||!samples.has(r[6]))return
 clearGrass();paint()
 const serial=generation
 roadPct.disabled=!roadMode.checked
 rootReport.textContent='Placing grass…'
 const x=r[0]+.5,y=r[1]+.5
 ngioArgs.hidden=meta.worlds[world].toLowerCase()!=='tamriel'
 ngioArgs.value='--world 0x3C --cell '+r[0]+' '+r[1]+' --placement vanilla --inspect-grass Meadow_'+r[0]+'_'+r[1]+'.csv'
 if(!r[2]){rootReport.textContent='No LAND heights in this cell.';return}
 const table=new Map([[K(...selected),{r,layers:samples.get(r[6])}]])
 Field.cell({world,x,y,pickX:x,pickY:y,base:0,table}).then(async out=>{
 if(!out||serial!==generation)return
 let {result,other,notices,add}=out
 const group=grassGroup=new T.Group()
 group.position.set(x,y,0);group.scale.setScalar(70/4096);scene.add(group)
 let report=result.n.toLocaleString()+' roots · '+result.filtered+' filtered · '+other.n.toLocaleString()+' in '+(cellVariant.value==='patch'?'Original':'Modified')
 if(result.n>180000)notices.push('Display limited to 180,000 roots')
 if(result.limited)notices.push('Type limit reached')
 let entries=[...result.items.values()].sort((a,b)=>b.count-a.count)
 for(const {g,poses,count} of entries){
 let row=el('div','row'),cb=el('input'),label=el('label')
 cb.type='checkbox';checks.set(g.id,cb)
 cb.onchange=()=>{if(cb.checked){Field.hidden.delete(g.id);showGrass.checked=true}else Field.hidden.add(g.id);visibility()}
 label.append(cb,document.createTextNode(' '+g.name),el('small','',count.toLocaleString()+' instances · '+g.form),el('small','', 'Density '+g.params.density+' · Height variation '+Math.round(g.params.height*100)+'% · Slope '+g.params.low+'–'+g.params.high+'°'))
 row.append(label,tool('Solo','Show only this grass type',()=>selectGrass(g.id)));cellGrassList.append(row)
 const coords=new Float32Array(poses.length*3)
 poses.forEach(([m],i)=>coords.set([m.elements[12],m.elements[13],m.elements[14]+.025],3*i))
 let geo=new T.BufferGeometry();geo.setAttribute('position',new T.BufferAttribute(coords,3))
 let dots=new T.Points(geo,new T.PointsMaterial({color:0x00ffff,size:5,sizeAttenuation:false}))
 dots.userData.grass=g.id;group.add(dots)
 }
 if(!entries.length)cellGrassList.textContent='No grass generated for this cell.'
 visibility()
 for(const [i,{g,poses}] of entries.entries()){
 if(serial!==generation)return
 rootReport.textContent=report+' · Loading '+(i+1)+' / '+entries.length
 try{if(poses.length)await add(g,poses,group)}
 catch(e){if(serial!==generation)return;checks.get(g.id).parentNode.append(el('small','warn',e.message));notices.push(g.name+' incomplete')}
 if(serial!==generation)return
 visibility()
 }
 rootReport.textContent=[report,...notices].join(' · ')
 }).catch(e=>{if(serial===generation)rootReport.textContent=e.message})
}
for(let input of [cellVariant,roadMode,roadPct,allowWater,pctPlot,cellSpacing,cellLimit])input.onchange=startCell
function activate(x,y){
 if(!focus||!grid.has(K(x,y)))return
 clearGrass();activeCell.textContent='Active cell ['+x+', '+y+'] · 3 × 3 terrain'
 pendingPlacement=true;refCounts.value='';rootReport.textContent='Reading layers…'
 pick(x,y);detailsKey='';live++;paint(true)
}
const held=new Set(),toCell=70/4096
let orbitHeight=0,eyeZ=null,speed=1.5,lastFrame=0,frame=0
function captured(){return document.pointerLockElement===labels}
function hint(){
 moveHint.textContent=eyeCam?
 (captured()?'Mouse look · Esc to release':'Click to look · Drag if mouse capture is unavailable')+' · WASD · '+speed.toFixed(1)+' m/s · V to orbit':
 'WASD to move · R + drag to orbit · F to reset view · V to walk'
}
function stopMoving(){
 held.clear();drag=null
 if(frame)cancelAnimationFrame(frame)
 frame=lastFrame=0
}
function resetEye(){
 stopMoving()
 if(captured())document.exitPointerLock()
 if(orbit){[cx,cy,angle]=orbit;orbit=null}
 eyeCam=null;eyeZ=null;walk.textContent='Player view';hint()
}
walk.onclick=()=>{
 if(eyeCam)resetEye()
 else{
 stopMoving();orbit=[cx,cy,angle];angle=viewAngle();cx=selected[0]+.5;cy=selected[1]+.5;eyePitch=-.14
 eyeCam=new T.PerspectiveCamera(68,1,.0004,12);eyeCam.up.set(0,0,1);walk.textContent='Orbit view';hint()
 }
 paint(true)
}
function groundLevel(x,y){
 const r=grid.get(K(Math.floor(x),Math.floor(y))),h=r?.[2]
 if(!h)return 0
 const u=(x-r[0])*32,v=(y-r[1])*32,i=Math.min(31,Math.floor(u)),j=Math.min(31,Math.floor(v)),a=u-i,b=v-j,k=i+j*33
 if((i+j)&1)return a+b<=1?h[k]*(1-a-b)+h[k+1]*a+h[k+33]*b:h[k+34]*(a+b-1)+h[k+1]*(1-b)+h[k+33]*(1-a)
 return h[k]*(1-Math.max(a,b))+h[k+34]*Math.min(a,b)+(a>b?h[k+1]*(a-b):h[k+33]*(b-a))
}
function eyeTarget(){return groundLevel(cx,cy)+(held.has('KeyC')||held.has('ControlLeft')||held.has('ControlRight') ? 0.95 : 1.65)*toCell}
function ensureFrame(){if(!frame)frame=requestAnimationFrame(advance)}
function advance(now){
 frame=0
 if(!focus||!mapBox.open)return stopMoving()
 let dt=lastFrame?Math.min(.05,(now-lastFrame)/1000):1/60;lastFrame=now
 const key=k=>+held.has('Key'+k),f=key('W')-key('S'),r=key('D')-key('A'),z=key('E')-key('Q')
 const boost=held.has('ShiftLeft')||held.has('ShiftRight')?3:1
 let step=(eyeCam?speed*toCell:220/scale)*dt*boost/Math.max(1,Math.hypot(f,r))
 const az=viewAngle();let x=cx+(r*Math.cos(az)-f*Math.sin(az))*step,y=cy+(r*Math.sin(az)+f*Math.cos(az))*step
 let ix=Math.floor(x),iy=Math.floor(y)
 if(eyeCam){
 if(grid.get(K(ix,iy))?.[2]){
 cx=x;cy=y
 if(ix!==selected[0]||iy!==selected[1]){
 if(!nearRow([ix,iy]))focus=[ix,iy]
 activate(ix,iy)
 }
 }
 let target=eyeTarget()
 eyeZ=Math.max(groundLevel(cx,cy)+.75*toCell,(eyeZ??target)+(target-(eyeZ??target))*(1-Math.exp(-18*dt)))
 }else{
 cx=x;cy=y;orbitHeight=Math.max(-2,Math.min(2,orbitHeight+z*step))
 }
 paint()
 if(f||r||(!eyeCam&&z)||(eyeCam&&Math.abs(eyeTarget()-eyeZ)>1e-6))ensureFrame()
 else lastFrame=0
}
function look(dx,dy){
 angle-=dx*.004;eyePitch=Math.max(-1.45,Math.min(1.35,eyePitch-dy*.004));paint()
}
function keyDown(e){
 if(!mapBox.open||document.querySelector?.('dialog[open]:not(#mapBox)')||e.metaKey||e.target?.closest?.('input,textarea,select,[contenteditable=true]'))return
 if(!focus&&e.code!=='KeyR')return
 if(e.ctrlKey&&!captured()&&!e.code.startsWith('Control'))return
 if(e.code==='Escape'&&captured()){e.preventDefault();document.exitPointerLock();return}
 if(e.altKey||!/^Key[WASDQERVFC]$|^(Shift|Control)(Left|Right)$/.test(e.code))return
 if(e.ctrlKey&&!eyeCam)return
 e.preventDefault()
 if(e.repeat)return
 if(e.code==='KeyV'){walk.onclick();return}
 if(e.code==='KeyF'&&!eyeCam){cx=selected[0]+.5;cy=selected[1]+.5;angle=0;tilt=Math.PI/4;incline.value=45;orbitHeight=0;scale=Math.min(stage.clientWidth,stage.clientHeight)*.82;paint(true);return}
 held.add(e.code);if(focus)ensureFrame()
}
document.addEventListener('keydown',keyDown)
document.addEventListener('keyup',e=>{if(held.delete(e.code))ensureFrame()})
document.addEventListener('pointerlockchange',()=>{if(!captured())stopMoving();hint()})
document.addEventListener('pointerlockerror',()=>{moveHint.textContent='Mouse capture unavailable. Drag with the left button to look.'})
document.addEventListener('mousemove',e=>{if(eyeCam&&captured())look(e.movementX,e.movementY)})
window.addEventListener('blur',()=>{stopMoving();eyeZ=null})
document.addEventListener('visibilitychange',stopMoving)
mapBox.addEventListener('cancel',e=>{if(eyeCam){e.preventDefault();resetEye();paint(true)}})

let focus=null,previous=null,tokenCell=0,samples=new Map(),hiddenLayers=new Set()
function nearRow(r){return !focus||Math.max(Math.abs(r[0]-focus[0]),Math.abs(r[1]-focus[1]))<=1}
function weights(stack,x,y){
 let q=(x>=.5?1:0)+(y>=.5?2:0),v={}
 x=Math.min(15.999999,(x%0.5)*32);y=Math.min(15.999999,(y%0.5)*32)
 let j=Math.floor(x)+17*Math.floor(y),a=x%1,b=y%1
 for(let [id,m,order] of stack[q]){
 let w=order<0?1:m.length?((m[j]*(1-a)+m[j+1]*a)*(1-b)+(m[j+17]*(1-a)+m[j+18]*a)*b)/255:0
 for(let k in v)v[k]*=1-w
 v[id]=(v[id]||0)+w
 }
 return v
}
function distribution(stack){
 let counts={}
 for(let q of stack)for(let [k] of q)counts[k]=0
 for(let j=0;j<64;j++)for(let i=0;i<64;i++)for(let [k,w] of Object.entries(weights(stack,(i+.5)/64,(j+.5)/64)))counts[k]+=w/4096
 return ranked(counts)
}
function ranked(v){return Object.entries(v).sort((a,b)=>b[1]-a[1])}
function findLand(k){return lib.land.find(l=>l.id===k)}
async function highlight(k,mask=false){
 let l=findLand(k);if(!l)return
 let group=await api('atlas',{id:k})
 current=l;refresh();mapTitle.textContent=l.name;meta=group
 results=meta.locations.filter(v=>v[0]===world);hitMap=new Map(results.map(v=>[K(v[1],v[2]),v]))
 for(let o of space.options)o.textContent=meta.worlds[o.value]+' ('+meta.locations.filter(v=>v[0]===o.value).length+')'
 mapCount.textContent=results.length+' matching cells / '+rows.length+' total'
 list();mapMode.value=mask?'weights':'terrain';showHits.checked=true
 if(selected)pick(...selected)
 await prepareSurface()
}
function edit(k){let l=findLand(k);if(!l)return;
 if(focus){
 resumePoint={world,focus:[...focus],selected:[...selected],view:[cx,cy,scale,angle,tilt],grass:!grassPane.hidden}
 resumeAtlas.hidden=false
 }
 mapBox.close();only.checked=false;lsearch.value='';current=l;refresh();lands.querySelector('.on')?.scrollIntoView({block:'nearest'})}
function tool(t,tip,f){let b=action(t,f);b.title=tip;return b}
async function showLayers(r,box){
 let n=++tokenCell,group=focus?rows.filter(nearRow):[r]
 let data=await api('layers',{world,indices:group.map(t=>t[6])})
 if(n!==tokenCell||!box.isConnected)return
 samples.clear()
 for(let [i,l] of data)samples.set(i,l.map(q=>q.map(([k,m,o])=>[k,bytes(m),o])))
 if(focus&&pendingPlacement){pendingPlacement=false;startCell()}
 let layers=distribution(samples.get(r[6]))
 box.replaceChildren(el('h3','',layers.length+' landscape textures'))
 if(!focus){
 const openCell=action('◈　Cell Explorer　→',()=>{cellGuide.hidden=true;inspect(r)})
 openCell.className='explore153';openCell.setAttribute('aria-describedby','cellGuide')
 openCell.onmouseenter=openCell.onfocus=()=>{
 const rect=openCell.getBoundingClientRect()
 cellGuide.hidden=false
 cellGuide.style.left=Math.max(8,rect.left-cellGuide.offsetWidth-13)+'px'
 cellGuide.style.top=Math.max(8,Math.min(innerHeight-cellGuide.offsetHeight-8,rect.top-22))+'px'
 }
 openCell.onmouseleave=openCell.onblur=()=>cellGuide.hidden=true
 box.append(openCell)
 }
 for(let [k,w] of layers){
 let l=findLand(k),b=el('div','surfaceRow')
 if(l?.q)b.append(pic(k,l.q))
 b.append(el('b','',l?.name||k),el('small','',(100*w).toFixed(1)+'% coverage · '+(plan[k]?.length??l?.n??'?')+' references'),el('small','',k+' · '+(l?.plugin||'Unavailable')))
 if(l)b.append(tool('Highlight','Highlight this LTEX in the atlas',()=>busy('Selecting texture…',()=>highlight(k))),tool('Mask','Show effective paint weight',()=>busy('Loading mask…',()=>highlight(k,true))),tool('Edit grass','Open this LTEX in the editor',()=>edit(k)))
 if(focus&&l){let toggle=tool(hiddenLayers.has(k)?'Show':'Hide','Toggle this material in live detail only',()=>{if(hiddenLayers.has(k))hiddenLayers.delete(k);else hiddenLayers.add(k);toggle.textContent=hiddenLayers.has(k)?'Show':'Hide';detailsKey='';live++;schedule()});b.append(toggle)}
 box.append(b)
 }
 box.append(el('small','','Coverage is sampled after blending. Hidden layers remain in the coverage report.'))
}
function inspect(r){
 clearTimeout(resizeTimer);resetEye();eyePitch=0;tokenCell++;samples.clear()

 if(!focus)previous=[cx,cy,scale,angle,tilt,showPlaces.checked,showCoords.checked,showHits.checked,mapMode.value]
 focus=[r[0],r[1]];mapBox.classList.add('inspect');insTools.hidden=false
 showPlaces.checked=showCoords.checked=showHits.checked=false;mapMode.value='terrain'
 incline.min=-82;incline.max=82;angle=0;tilt=Math.PI/4;incline.value=45;cx=r[0]+.5;cy=r[1]+.5;scale=.87*Math.min(stage.clientHeight,stage.clientWidth)/3
 detailsKey='';live++;mesh.material.uniforms.liveOn.value=0;orbitHeight=0;hint();Field.hidden.clear();tabView(false);showGrass.checked=true;rootPlot.checked=false
 let settings=lib.settings
 cellSpacing.value=settings.imingrasssize??20;cellLimit.value=settings.imaxgrasstypespertexure??2
 pctPlot.value=Math.min(100,settings.ftexturepctthreshold*(settings.ftexturepctthreshold<=1?100:1))
 sourcePlot.textContent=Object.entries(settings.sources||{}).map(([k,v])=>k+' · '+v).join('\n')+'\nNo object collision checks.'
 activate(...focus)
}
function leave(){
 if(!focus){stopMoving();return}
 pendingPlacement=false;clearGrass();resetEye();tabView(false);tokenCell++
 ;[cx,cy,scale,angle,tilt,showPlaces.checked,showCoords.checked,showHits.checked,mapMode.value]=previous
 incline.min=0;incline.max=64;incline.value=tilt*180/Math.PI;focus=null;hiddenLayers.clear();insTools.hidden=true;mapBox.classList.remove('inspect');detailsKey='';live++;mesh.material.uniforms.liveOn.value=0
 if(mapBox.open&&selected){pick(...selected);paint(true)}
}
backMap.onclick=leave
resolution.onchange=()=>{detailsKey='';live++;schedule()}
function sampleAt(e){
 let ray=new T.Raycaster();ray.setFromCamera({x:2*e.offsetX/stage.clientWidth-1,y:1-2*e.offsetY/stage.clientHeight},eyeCam||cam)
 let point=ray.intersectObject(mesh)[0]?.point;if(!point)return
 let x=Math.floor(point.x),y=Math.floor(point.y),s=samples.get(grid.get(K(x,y))?.[6])
 if(s)return {point,x,y,values:ranked(weights(s,point.x-x,point.y-y)).filter(v=>v[1]>0)}
}
labels.addEventListener('pointermove',e=>{
 if(!focus||e.buttons||captured())return
 let s=sampleAt(e)
 let bare=s?.values.reduce((sum,[id,w])=>sum+(Field.bare(findLand(id),cellVariant.value)?w:0),0)||0
 let status=!roadMode.checked?'Filter off':bare>+roadPct.value/100+1e-9?'Suppressed':'Allowed by filter'
 probe.textContent=s?'Bare ground '+(100*bare).toFixed(1)+'% · '+status+'\n'+'['+s.x+', '+s.y+'] · '+s.values.length+' layers\n'+s.values.map(([k,w])=>(findLand(k)?.name||k)+'  '+(100*w).toFixed(1)+'%').join('\n'):'Move over painted terrain'
})

function pick(x,y,jump=false){
 let r=grid.get(K(x,y));if(!r)return
 selected=[x,y]
 let v=hitMap.get(K(x,y)),quad=['SW','SE','NW','NE']
 let match=el('div',v?'match yes':'match',v?'Present in this cell':'Not present in this cell')
 match.append(el('small','',mapTitle.textContent))
 if(v)for(let i=0;i<2;i++){
 let parts=quad.filter((_,q)=>v[3]&(1<<(q+i*4)))
 if(parts.length)kv(match,i?'Overlay':'Base',parts.length===4?'All quadrants':parts.join(' · '))
 }
 cellText.replaceChildren(el('h3','',meta.worlds[world]+'  ·  Cell ['+x+', '+y+']'),match)
 let city=nearest(x+.5,y+.5,m=>m[5]===0),place=nearest(x+.5,y+.5,m=>m[5]!==0&&!/^Marker /.test(m[2]))
 for(let [label,item] of [['Nearest mapped city',city],['Nearest other place',place]]){
 if(!item){if(label.includes('city'))kv(cellText,label,'No city marker available');continue}
 let group=el('div','loc')
 group.append(el('small','',label),el('div','',item.description.startsWith('In ')?'Near '+item.m[2]:item.description))
 if(item.m[6]!=='Local map marker')group.append(el('small','',item.m[6]))
 cellText.append(group)
 }
 let details=el('details','tech');details.append(el('summary','','Record details'))
 if(r[3])kv(details,'Cell EditorID',r[3])
 kv(details,'Cell FormKey',r[5])
 kv(details,'Winning LAND plugin',r[4])
 let issues=overview?.issues?.[r[6]]||0
 if(issues&1)kv(details,'Missing base','Neutral undercoat')
 if(issues&2)kv(details,'Unweighted overlay','Excluded')
 if(issues&4)kv(details,'Missing DDS','Neutral substitute')
 if(!r[2])kv(details,'Terrain','Height data unavailable')
 details.append(el('small','','Distances are straight lines from the cell center. LAND is the terrain record, not the source of a grass model.'))
 let box=el('div','','Reading layers…');match.after(box)
 showLayers(r,box).catch(e=>{box.textContent=e.message;if(focus&&box.isConnected)rootReport.textContent=e.message})
 cellText.append(details);cellText.scrollTop=0
 if(jump){cx=x+.5;cy=y+.5;scale=Math.max(scale,90)}
 paint(jump)
}
function go(m){
 cx=m[0];cy=m[1];scale=50;selected=null
 let v=results.reduce((p,q)=>!p||Math.hypot(q[1]+.5-cx,q[2]+.5-cy)<Math.hypot(p[1]+.5-cx,p[2]+.5-cy)?q:p,null)
 if(v){scale=Math.min(scale,.34*Math.min(stage.clientWidth,stage.clientHeight)/(1+Math.hypot(v[1]-cx,v[2]-cy)));pick(v[1],v[2])}
 else cellText.textContent='No matching cell in this world.'
 cellText.prepend(el('small','',type(m)+' · '+m[2]+(v?'  /  Closest matching cell':'')));paint(true)
}
function list(){
 let q=cellQuery.value.toLowerCase().trim(),all=[]
 for(let m of markers)if((type(m)+' '+m[2]).toLowerCase().includes(q))all.push([icon(m)+'  '+m[2],()=>go(m),'Locate '+type(m)+' and its nearest matching cell'])
 let cells=[]
 for(let v of results){
 let s=v[1]+', '+v[2]+'   '+v[4]
 if(!s.toLowerCase().includes(q)&&!s.replaceAll(' ','').includes(q))continue
 cells.push([s,()=>pick(v[1],v[2],true),'Zoom to matching cell '+s]);if(cells.length>=160)break
 }
 let coords=q.match(/^\s*\[?(-?\d+)\s*,\s*(-?\d+)\]?$/)
 if(coords&&grid.has(K(+coords[1],+coords[2])))cells.unshift(['Go to cell '+coords[1]+', '+coords[2],()=>pick(+coords[1],+coords[2],true),'Inspect these coordinates even without a texture match'])
 cellRows.replaceChildren()
 for(let [title,l] of [['PLACES',all.slice(0,q?160:Math.max(20,markers.filter(m=>m[5]<=1).length))],['CELLS',cells]]){cellRows.append(el('small','eyebrow',title));for(let [s,fn,hint] of l){let b=action(s,fn);b.title=hint;b.className='entry';cellRows.append(b)}}
}
async function load(){
 leave()
 let id=space.value,serial=++seq;stage.classList.add('waiting')
 try{
 let r=world===id&&lastKey===info?null:await api('terrain',{world:id})
 if(serial!==seq)return
 if(r){
 rows=r.rows;grid=new Map()
 for(let v of rows){v[2]=v[2]?unpack(v[2]):null;grid.set(K(v[0],v[1]),v)}
 markers=r.places.sort((a,b)=>a[5]-b[5]||a[2].localeCompare(b[2]));world=id;lastKey=info
 }
 results=meta.locations.filter(v=>v[0]===world);hitMap=new Map(results.map(v=>[K(v[1],v[2]),v]))
 mapCount.textContent=results.length+' matching cells  /  '+rows.length+' total   ·   '+markers.length+' places · '+markers.filter(m=>m[5]===0).length+' cities · '+markers.filter(m=>m[5]===1).length+' towns   ·   '+meta.scanned+' plugins indexed'
 overview=null;run++;live++;clearTimeout(taskTimer);mesh.material.uniforms.ready.value=0;mesh.material.uniforms.liveOn.value=0
 cellQuery.value='';cellText.textContent='Click a cell or choose a landmark to find its nearest match.';list();fit();phase(4,"Preparing ground textures");await prepareSurface()
 }finally{if(serial===seq)stage.classList.remove('waiting')}
}
let phase=()=>{}
async function open(resume=false){
 if(atlasLoading.open)return
 const started=performance.now(),titles=['','Reading enabled plugins','Indexing cells and places','Loading terrain geometry','Compositing textures','Rendering the map']
 let stageNo=0,pending=false
 phase=(n,detail,done=0,total=0)=>{
 if(n<stageNo)return
 stageNo=n
 loadingTitle.textContent=n+' / 5 · '+titles[n]
 loadDetail.textContent=(total?done.toLocaleString()+' / '+total.toLocaleString()+' '+(n===1?'plugins':'cells')+' complete · ':'')+detail
 if(total){loadMeter.max=total;loadMeter.value=done}else loadMeter.removeAttribute('value')
 }
 atlasLoading.oncancel=e=>e.preventDefault()
 const tick=async()=>{
 loadTime.textContent=Math.floor((performance.now()-started)/1000)+' s'
 if(pending||stageNo===3||stageNo===5)return
 pending=true
 try{
 let r=await fetch('atlas-progress',{cache:'no-store'}),v=await r.json()
 if(atlasLoading.open&&v.step&&(v.step===stageNo||stageNo===1&&v.step===2))phase(v.step,v.detail,v.done,v.total)
 }catch{}finally{pending=false}
 }
 const timer=setInterval(tick,450)
 try{
 phase(1,'Preparing the plugin index…')
 loadTime.textContent='0 s';atlasLoading.showModal()
 await new Promise(resolve=>setTimeout(resolve,30))
 let saved=resume?resumePoint:null
 resumePoint=null;resumeAtlas.hidden=true

 meta=await api('atlas',{id:current.id})
 phase(2,meta.scanned+' plugins indexed · Matching worldspaces')
 phase(3,meta.scanned+' plugins scanned · Preparing worldspaces')
 let ids=Object.keys(meta.worlds),counts={}
 for(let [w] of meta.locations)counts[w]=(counts[w]||0)+1
 if(!ids.length)throw Error('No exterior cells found. '+meta.errors.slice(0,3).join(' / '))
 ids.sort((a,b)=>(counts[b]||0)-(counts[a]||0))
 space.replaceChildren(...ids.map(id=>new Option(meta.worlds[id]+'  ('+(counts[id]||0)+')',id)))
 if(saved&&ids.includes(saved.world))space.value=saved.world
 mapTitle.textContent=current.name;atlasLoading.close();mapBox.showModal();atlasLoading.showModal()
 init();await load()
 if(saved&&saved.world===world&&grid.has(K(...saved.focus))){
 inspect(grid.get(K(...saved.focus)))
 ;[cx,cy,scale,angle,tilt]=saved.view
 incline.value=tilt*180/Math.PI
 if(K(...saved.focus)!==K(...saved.selected))activate(...saved.selected)
 tabView(saved.grass);paint(true)
 }
 if(meta.errors.length)msg(meta.errors.join('\n'),'Partial terrain index')
 }catch(e){
 if(mapBox.open)mapBox.close()
 msg((titles[stageNo]||'Starting')+' · '+e.message,'Terrain Atlas could not open')
 }finally{
 clearInterval(timer);phase=()=>{}
 if(atlasLoading.open)atlasLoading.close()
 }
}
function redraw(){paint();clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>paint(true),110)}
function pan(dx,dy){const angle=viewAngle();cx-=dx*Math.cos(angle)/scale+dy*Math.sin(angle)/scale/Math.cos(tilt);cy-=dx*Math.sin(angle)/scale-dy*Math.cos(angle)/scale/Math.cos(tilt)}
labels.onpointerdown=e=>{
 if(e.button!==0||captured())return
 e.preventDefault();labels.focus?.({preventScroll:true});labels.setPointerCapture(e.pointerId)
 drag=[e.clientX,e.clientY,Number(e.altKey||held.has('KeyR')),0]}
labels.onlostpointercapture=()=>{drag=null}
labels.onpointermove=e=>{if(!(e.buttons&1))drag=null;if(!drag)return;let dx=e.clientX-drag[0],dy=e.clientY-drag[1];drag[0]=e.clientX;drag[1]=e.clientY;drag[3]+=Math.abs(dx)+Math.abs(dy)
 if(eyeCam){look(dx,dy);return}
 if(drag[2]||held.has('KeyR')||e.altKey){angle+=dx*Math.PI/240;tilt=Math.max(incline.min*Math.PI/180,Math.min(incline.max*Math.PI/180,tilt+dy*Math.PI/320));incline.value=tilt*180/Math.PI}else pan(dx,dy);redraw()}
labels.oncontextmenu=e=>e.preventDefault()
labels.onpointerup=e=>{
 if(e.button!==0)return;let prev=drag;drag=null;if(!prev||prev[3]>4||prev[2])return
 if(eyeCam){
 try{labels.requestPointerLock?.()?.catch(()=>hint())}catch{hint()}
 return
 }
 if(focus){
 let s=sampleAt(e);if(!s)return
 if(s.x!==selected[0]||s.y!==selected[1])activate(s.x,s.y)
 return
 }
 let found=icons.find(([l,r,h])=>e.offsetX>=l&&e.offsetX<=r&&e.offsetY>=h&&e.offsetY<h+22)
 if(found)return go(found[3])
 let ray=new T.Raycaster();ray.setFromCamera({x:2*e.offsetX/stage.clientWidth-1,y:1-2*e.offsetY/stage.clientHeight},eyeCam||cam)
 let hit=ray.intersectObject(mesh)[0];if(hit)pick(Math.floor(hit.point.x),Math.floor(hit.point.y))
}
labels.onpointercancel=()=>drag=null
labels.ondblclick=e=>{if(!focus||eyeCam)return;let s=sampleAt(e);if(s){cx=s.point.x;cy=s.point.y;scale=Math.max(scale,880);paint(true)}}
labels.onwheel=e=>{e.preventDefault();if(eyeCam){
 speed=Math.min(6,Math.max(.4,speed*Math.exp(-e.deltaY*.0015)));hint();return}
 let dx=e.offsetX-stage.clientWidth/2,dy=e.offsetY-stage.clientHeight/2;pan(-dx,-dy);scale=Math.max(focus?60:.05,Math.min(focus?6400:1200,scale*Math.exp(-e.deltaY*.0016)));pan(dx,dy);redraw()}
space.onchange=()=>busy('Loading world terrain…',load);cellQuery.oninput=list;incline.oninput=()=>{tilt=incline.value*Math.PI/180;redraw()}
hitColor.onchange=()=>{showHits.checked=true;paint()}
for(let c of [showHits,showGrid,showPlaces,showCoords,showCities,showTowns,showSites,showLight,showNormals])c.onchange=()=>paint()
mapMode.onchange=()=>{if(mapMode.selectedIndex>1)showHits.checked=true;paint();schedule()}
threshold.oninput=()=>{thresholdText.textContent=threshold.value+'%';paint()}
mapBox.onclose=()=>{cellGuide.hidden=true;leave();live++;run++;clearTimeout(taskTimer)}
hidePanel.onclick=()=>{mapBox.classList.toggle('wide');hidePanel.textContent=mapBox.classList.contains('wide')?'Show panel':'Hide panel'}

return {open,fit,zoom:f=>{scale=Math.min(focus?6400:1200,Math.max(focus?60:.05,scale*f));paint(true)}}
})()
