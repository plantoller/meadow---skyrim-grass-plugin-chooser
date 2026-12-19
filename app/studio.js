const $=id=>document.getElementById(id),el=(t,c='',s='')=>{let a=document.createElement(t);a.className=c;a.textContent=s;return a}
let lib,plan={},current,G={},cfg={},sources=[],extraList=[],info,dirty=false
function msg(s,t='Meadow',ask=false){nt.textContent=t;message.textContent=s;notice.showModal()}
async function api(a,x={}){
 for(let attempt=0;;attempt++){
 let r,body
 try{r=await fetch(a,{method:'POST',body:JSON.stringify(x)});body=await r.text()}
 catch(e){
 if(a==='model'&&!attempt){await new Promise(done=>setTimeout(done,500));continue}
 throw Error('Could not reach Meadow ('+a+') · '+e.message+'. Copy the local address from the Meadow console.')}
 if(!r.ok)throw Error(body)
 return JSON.parse(body)
 }
}
async function busy(s,fn){if($('status').textContent)return;$('status').textContent=s;try{await fn()}catch(e){msg(e.message,'Could not complete request')}finally{$('status').textContent=''}}
function fill(o){choose.hidden=true;for(let i of ['data','mods','out'])if(o[i])$(i).value=o[i]
 game.value=o.game||data.value.replace(/[\\/]data$/i,'')
 detInfo.textContent=(o.instance?'Instance '+o.instance+' · ':'')+'Verify your paths and active profile.'}
 data.onchange=()=>game.value=data.value.replace(/[\\/]data$/i,'')
api('settings').then(fill)
for(const id of ['game','data','mods','profile','out'])$(id).oninput=()=>choose.hidden=true
function providers(){
 plugins.replaceChildren()
 const query=providerQuery.value.trim().toLowerCase()
 for(const m of info.list){
 if(!(m.name+' '+m.mod).toLowerCase().includes(query))continue
 const row=el('div','provider')
 for(const value of [m.name,m.mod,m.g,m.l])row.append(el('span','',String(value)))
 plugins.append(row)
 }
 if(!plugins.children.length)plugins.textContent='No matching providers.'
}
function scan(){return busy('Reading plugins…',async()=>{
 choose.hidden=true
 const readPaths=()=>Object.fromEntries(['data','mods','profile','out'].map(i=>[i,$(i).value.trim().replace(/^"|"$/g,'')]))
 cfg=readPaths()
 if(!cfg.profile)throw Error('Enter the full profile folder path, for example D:\\MO2\\profiles\\Main.')
 info=await api('scan',cfg)
 if(JSON.stringify(cfg)!==JSON.stringify(readPaths()))throw Error('Paths changed during the scan. Scan again to use the new paths.')
 warnPanel.hidden=!info.warnings.length;warnPanel.open=true;warnTitle.textContent='Skipped '+info.warnings.length+' records. Review before exporting.';warnBody.textContent=info.warnings.join('\n')
 scanTitle.textContent='Scan results'
 profileTag.textContent=cfg.profile.split(/[\\/]/).pop()+' · '+info.all.length+' plugins'
 scanStats.replaceChildren()
 for(const [title,num] of [['Enabled plugins',info.all.length],['Providers',info.list.length],['GRAS records',info.list.reduce((n,m)=>n+m.g,0)],['LTEX records',info.list.reduce((n,m)=>n+m.l,0)]]){
 const tile=el('div');tile.append(el('b','',num.toLocaleString()),el('small','',title));scanStats.append(tile)
 }
 providerQuery.value='';providers();choose.hidden=false
 choose.scrollIntoView()
})}
function enter(){return busy('Indexing grass…',async()=>{
 sources=[]
 lib=await api('select',{sources,extra:extraList});G=Object.fromEntries(lib.grass.map(g=>[g.id,g]))
 if(!lib.land.length||!lib.grass.length)throw Error('No landscape or grass records were found.')
 indexGrass();plan={};espName.value='MeadowGrass.esp'
 for(let [k,gs] of Object.entries(plan))if(!lib.land.some(l=>l.id===k)||gs.some(g=>!G[g]))throw Error('Invalid selection '+k)
 current=lib.land.find(x=>x.cols.length>1&&x.n)||lib.land[0];filter.replaceChildren(new Option('All plugins',''),...[...new Set(lib.grass.map(g=>g.plugin))].map(x=>new Option(x,x)))
 setup.hidden=true;work.hidden=atlasLaunch.hidden=buildBtn.hidden=false;refresh()

})}
function pic(id,title){let a=el('img');a.alt='Inspect';a.onerror=()=>{a.title='Preview unavailable. Click to inspect.'};a.loading='lazy';a.src='thumb?'+encodeURIComponent(id);a.onclick=e=>{e.stopPropagation();large.src='img?'+encodeURIComponent(id);caption.textContent=title;zoomPic.showModal()};return a}
function landList(){
 lands.replaceChildren()
 for(let l of lib.land){if(only.checked&&l.cols.length<2)continue
 let effective=plan[l.id]??l.cols.at(-1).gs
 if(hasGrass.checked&&!effective.some(id=>G[id]?.winner)&&!(l===current&&plan[l.id]))continue
 if(!(l.name+l.id+l.q).toLowerCase().includes(lsearch.value.toLowerCase()))continue
 let a=el('button','entry'+(l===current?' on':'')),b=el('span','',(plan[l.id]?'● ':'')+l.name)
 b.append(el('small','',l.id+' · '+l.cols.length+' versions / '+effective.length+' grass'));if(l.q)a.append(pic(l.id,l.q));a.title='Inspect overrides and grass for '+l.name;a.append(b);a.onclick=()=>{current=l;refresh()};lands.append(a)}
}
let groups15=new Map()
function indexGrass(){
 groups15.clear()
 for(const g of lib.grass){
  if(!groups15.has(g.form))groups15.set(g.form,[])
  groups15.get(g.form).push(g)
 }
 conflictFilters.hidden=![...groups15.values()].some(a=>a.length>1)
}
function statusMatch(g){
 const conflict=groups15.get(g.form).length>1,win=g.id===g.winner
 switch(grassStatus.value){
 case 'all':return true
 case 'conflict':return conflict
 case 'won':return conflict&&win
 case 'lost':return conflict&&!win
 case 'single':return !conflict&&win
 default:return win
 }
}
function effectiveForms(l){
 const col=l.cols.at(-1)
 if(col.deleted)return []
 return plan[l.id]?plan[l.id].map(id=>G[id]?.form):col.links||col.gs.map(id=>G[id]?.form)
}
function usageMap(){
 const uses=new Map()
 for(const l of lib.land)for(const key of new Set(effectiveForms(l)))if(key)uses.set(key,(uses.get(key)||0)+1)
 return uses
}
function openBrush(l,form){
 versions.close()
 if(only.checked&&l.cols.length<2)only.checked=false
 if(!(l.name+l.id+l.q).toLowerCase().includes(lsearch.value.toLowerCase()))lsearch.value=''
 const ids=plan[l.id]??l.cols.at(-1).gs
 if(!ids.some(id=>G[id]?.winner))hasGrass.checked=false
 current=l;mode='history';refresh()
 const activeRow=lands.querySelector('.entry.on')
 activeRow?.focus({preventScroll:true})
 activeRow?.scrollIntoView({block:'nearest'})
 let first
 ids.forEach((id,i)=>{
  if(G[id]?.form!==form)return
  const row=chosen.children[i]
  if(row){row.classList.add('fromDetails');first??=row}
 })
 first?.scrollIntoView({block:'nearest'})
}
function listBrushes(form){
 const rows=[]
 let total=0
 for(const l of lib.land){
  const n=effectiveForms(l).filter(key=>key===form).length
  if(n){rows.push({l,n});total+=n}
 }
 rows.sort((a,b)=>a.l.name.localeCompare(b.l.name)||a.l.id.localeCompare(b.l.id))
 brushSummary.textContent='Referenced by · '+rows.length+' landscape texture'+(rows.length===1?'':'s')+' · '+total+' reference'+(total===1?'':'s')
 brushList.replaceChildren()
 if(!rows.length)brushList.append(el('p','','No current landscape texture references this grass.'))
 for(const {l,n} of rows){
  const button=action('',()=>openBrush(l,form))
  button.className='brushLink';button.title='Open '+l.name+' in the patch editor'
  const label=el('span','grow',l.name)
  label.append(el('small','',l.id+' · '+(l.plugin||l.cols.at(-1).plugin||'')+(plan[l.id]?' · Edited':'')))
  button.append(label,el('b','','×'+n),el('span','','Edit →'))
  brushList.append(button)
 }
 brushPanel.open=true;brushList.scrollTop=0
}
function cards(){
 const uses=usageMap()
 statusInfo.textContent=({active:'One effective version per FormID, whether referenced or not.',all:'Every loaded version, including superseded records.',won:'The last version of each conflicting FormID.',lost:'Earlier versions replaced by a higher-priority plugin.',conflict:'Both sides of each conflict.',single:'Grass records with no competing version.'})[grassStatus.value]||''
 
 const panel=$('cards'),y=panel.scrollTop
 panel.replaceChildren()
 const rows=lib.grass.filter(g=>statusMatch(g)&&(!grassUsage.value||grassUsage.value==="any"||uses.has(g.form)===(grassUsage.value==="used"))&&(!filter.value||g.plugin===filter.value)&&(g.name+g.plugin+g.q+g.form).toLowerCase().includes(search.value.toLowerCase()))
 total.textContent='Grass · '+rows.length+' / '+lib.grass.length
 for(const g of rows){
  const versions15=groups15.get(g.form),winning=g.id===g.winner
  const on=plan[current.id]?.includes(g.winner),a=el('div','tile'+(on?' on':'')),im=pic(g.id)
  const bt=action(!g.winner?'Deleted':!winning?'Add winning version':on?'＋ Add again':'＋ Add to patch',()=>toggle(g.winner))
  bt.disabled=!g.winner;bt.title=g.winner?'Use '+G[g.winner].plugin+' for this FormID':'No active winner'
  im.onclick=()=>showModel(g);a.title=g.q+' · '+g.form
  a.append(im,el('b','',g.name),el('small','',g.plugin))
  const b=action('Record Details',()=>compareGrass(g))
  b.title='View this GRAS record and compare any override versions'
  const count=uses.get(g.form)||0
  a.append(el('small','',count?count+' LTEX · '+g.form:'Unreferenced · '+g.form))
  if(versions15.length>1)a.append(el('small',winning?'plus15':'minus15',(winning?'Winning':'Overridden')+' · '+versions15.length+' versions'))
  a.append(b)
  a.append(bt);panel.append(a)
 }
 panel.scrollTop=y
}
async function compareGrass(g){
 const all=groups15.get(g.form)
 recordTitle.textContent='Record Details · '+g.name
 compareNote.hidden=all.length===1
 listBrushes(g.form)
 formName.textContent=g.form+' · '+(G[g.winner]?.plugin||'No active winner')
 const table=el('table')
 compareTable.replaceChildren(table);versions.showModal();versions.scrollTop=0
 function row(name,values,mark=true){
  let tr=el('tr',mark&&new Set(values).size>1?'different15':'')
  tr.append(el('th','',name))
  for(const v of values){let td=el('td');td.append(v);tr.append(td)}
  table.append(tr);return tr
 }
 row('Plugin',all.map(v=>v.plugin),false)
 row('Status',all.map(v=>v.id===v.winner?'Winning':'Overridden'),false)
 row('Inspect',all.map(v=>{
  const b=action('View 3D model',()=>showModel(v));b.title='Inspect this version and its source assets'
  const box=el('div','thumb15'),image=pic(v.id,v.name)
  image.onclick=b.onclick;box.append(image,b);return box
 }),false)
 row('Editor ID',all.map(v=>v.name))
 row('Model',all.map(v=>v.q))
 const tex=row('Textures',all.map(()=> 'Reading…'))
 for(const [k,label] of Object.entries({density:'Density',low:'Minimum slope',high:'Maximum slope',position:'Position range',height:'Height range',color:'Color range',wave:'Wave period',water:'Water distance',rule:'Water rule',flags:'Flags'})){
  row(label,all.map(v=>String(v.params?.[k]??'—')))
 }
 try{
  const data=await api('versions',{form:g.form})
  const paths=all.map(v=>data.find(t=>t.id===v.id)?.paths.join('\n')||'—')
  if(new Set(paths).size>1)tex.className='different15'
  paths.forEach((q,i)=>tex.cells[i+1].textContent=q)
 }catch(e){tex.cells[1].textContent=e.message}
}
let mode='history',oldKey=''
function tab(t){
 mode=t;historyPane.hidden=t!=='history';pool.hidden=t==='history'
 historyBtn.classList.toggle('on',t==='history');poolBtn.classList.toggle('on',t!=='history')
 if(t==='history')compare();else cards()
}
function action(label,fn){let b=el('button','',label);b.onclick=fn;return b}
const addedRows=new Map()
function adopt(col,merge){
 if(col.gs.some(x=>!G[x]?.winner))return msg('Some entries could not be resolved. Add available grass individually.')
 change([...(merge?(plan[current.id]||[]):[]),...col.gs], [...(merge?(addedRows.get(current.id)||[]):[]),...col.gs.map((_,j)=>current.cols.indexOf(col)+"/"+j)])
}
function compare(){
 let x=historyPane.scrollLeft,y=historyPane.scrollTop
 historyPane.replaceChildren()
 for(let [i,c] of current.cols.entries()){
 let win=i===current.cols.length-1,col=el('div','col'+(win?' winner':'')),h=el('div','head')
 h.append(el('b','', '#'+c.rank+' '+(c.deleted?'Deleted':win?'Winning':'Overridden')),el('div','',c.plugin),el('small','',c.gs.length+' grass records'))
 let buttons=el('div','row')
 if(!c.deleted){buttons.append(action('Replace',()=>adopt(c,false)),action('Merge',()=>adopt(c,true)))}
 h.append(buttons);col.append(h)
 if(!c.gs.length)col.append(el('p','','No grass in this version'))
 for(let [j,id] of c.gs.entries()){
 let g=G[id],box=el('div','slot')
 if(!g){box.append(el('small','warn','Unresolved '+c.links[j]));col.append(box);continue}
 if(!g.winner){box.append(el('small','warn','Deleted GRAS · '+g.name));col.append(box);continue}
 g=G[g.winner];id=g.id;let im=pic(id,g.name);im.onclick=()=>showModel(g,true)
 let v=el('div','grow'),b=action(g.name,()=>showModel(g));b.className='link'
 v.append(b,el('small','',g.plugin),el('small','',c.links[j].split('|').pop()))
 let source=i+"/"+j,added=addedRows.get(current.id)?.includes(source)
 let add=action('＋',()=>toggle(id,source));add.title=added?'Add another reference':'Add to this texture patch list';if(added)add.className='on'
 box.append(im,v,add);col.append(box)
 }
 historyPane.append(col)
 }
 historyPane.scrollLeft=oldKey===current.id?x:historyPane.scrollWidth
 historyPane.scrollTop=oldKey===current.id?y:0;oldKey=current.id
}
function refresh(){
 let y=lands.scrollTop;landList();lands.scrollTop=y;tab(mode)
 let a=plan[current.id]
 active.replaceChildren(el('h3','',current.name),el('small','', 'Winner · '+current.plugin+' / '+current.n+' grass records'),el('small','', 'Baseline · '+(current.base||'Unavailable')),el('small','',current.q))
 if(current.third.length)active.append(el('small','warn','Third-party references · '+current.third.join(', ')))
 count.textContent=a?'Custom · '+a.length+' grasses':'Winning list · Adding one item starts a new list.'
 chosen.replaceChildren()
 for(let [ix,id] of (a||current.cols.at(-1).gs).entries()){
 let g=G[id];if(!g){chosen.append(el('small','warn','Unresolved reference'));continue}
 g=G[g.winner]||g;let row=el('div','row'),b=action(g.name,()=>showModel(g,true)),im=pic(g.id)
 im.onclick=()=>showModel(g,true);b.className='grow link';b.append(el('small','',G[g.winner]?.plugin||'Unavailable'))
 row.append(im,b,action('＋',()=>toggle(id)));row.append(action('×',()=>removeAt(ix)));chosen.append(row)}
 summary.textContent=Object.keys(plan).length+' textures edited · '+new Set(Object.values(plan).flat()).size+' unique grasses'
}
function removeAt(ix){
 const a=plan[current.id]??current.cols.at(-1).gs
 change(a.filter((_,j)=>j!==ix),(addedRows.get(current.id)||a.map(()=>null)).filter((_,j)=>j!==ix))
}
function change(a,rows=a.map(()=>null)){
 addedRows.set(current.id,rows);plan[current.id]=a.map(id=>G[id]?.winner||id);dirty=true;refresh()
}
function restore(){addedRows.delete(current.id);delete plan[current.id];dirty=true;refresh()}
function toggle(g,source=null){
 const a=plan[current.id]||[],rows=addedRows.get(current.id)||a.map(()=>null)
 change([...a,g],[...rows,source])
}
let serial=0
preview.onclose=()=>{serial++;clean()}
async function showModel(g,live=false){
 let n=++serial;previewTitle.textContent=g.name;detail.textContent=g.q;textures.replaceChildren();err.textContent='Loading mesh…';if(!preview.open)preview.showModal()
 try{let m=await api('model',{id:g.id,live}),images={}
 if(n!==serial)return
 detail.textContent=g.q+' · '+m.src+' · BS '+m.version
 let errors=(m.empty||[]).map(([i,q])=>'Ignored placeholder in slot '+i+' · '+q);for(let [q,id] of Object.entries(m.tex)){
 let entry=m.images[id]
 if(entry.error){errors.push(q+' · '+entry.error);continue}
 let im=el('img');im.src='data:image/png;base64,'+entry.png
 im.onclick=()=>{large.src=im.src;caption.textContent=q;zoomPic.showModal()}
 try{await im.decode()}catch(e){errors.push('Image decode failed '+q);continue}
 if(n!==serial)return;images[id]=im
 textures.append(im,el('small','',q+' · '+entry.origin))}
 if(m.error)errors.push(m.error);else if(m.shapes.every(s=>images[s.tex]))render(m.shapes,images);err.textContent=errors.join('\n')
 }catch(e){if(n===serial){err.textContent=g.plugin+' · '+g.q+'\n'+e.message;err.append(action('Retry preview',()=>showModel(g,live)))}}
}
function tally(ids){
 let result=new Map()
 for(const id of ids){
  const key=G[id]?.form||id
  result.set(key,(result.get(key)||0)+1)
 }
 return result
}
function review(){
 const entries=Object.entries(plan),ids=Object.values(plan).flat(),n=entries.length
 totals.replaceChildren()
 for(const [label,v] of [['Modified Landscape Textures',n],['Grass References',ids.length],['Unique Grass Types',tally(ids).size]]){
  const card=el('div');card.append(el('b','',v.toLocaleString()),el('span','',label));totals.append(card)
 }
 reviewBox.open=false;changeList.replaceChildren()
 for(const [id,list] of entries){
  const l=lib.land.find(t=>t.id===id),col=l.cols.at(-1),original=col.links||col.gs
  const d=el('details'),s=el('summary','',l.name+' · '+original.length+' → '+list.length)
  d.append(s,el('small','',id+' · Original → Modified'))
  const before=tally(original),after=tally(list)
  let changed=false
  for(const key of new Set([...before.keys(),...after.keys()])){
   const a=before.get(key)||0,b=after.get(key)||0
   if(a===b)continue
   const g=groups15.get(key)?.at(-1)
   d.append(el('div',b>a?'plus15':'minus15',(b>a?'+':'−')+Math.abs(b-a)+'  '+(g?.name||key)+' · '+a+' → '+b+' · '+key));changed=true
  }
  if(!changed)d.append(el('small','','Reference counts are unchanged.'))
  changeList.append(d)
 }
 destLabel.value=cfg.out;doExport.disabled=!n
 issues.textContent=(!n?'Edit a Landscape Texture first. ':'')+(info.warnings.length?'Some records were skipped during scan. Review warnings before export.':'')
 optionsBox.showModal();optionsBox.scrollTop=0
}
let dirEpoch=0,chosenPath=''
async function listDirs(path){
 const epoch=++dirEpoch
 folderPath.value=path;chosenPath='';chooseDir.disabled=upDir.disabled=true
 dirItems.replaceChildren();dirMessage.textContent='Reading folders…'
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),8000)
 try{
  const response=await fetch('browse',{method:'POST',body:JSON.stringify({path}),signal:controller.signal})
  if(!response.ok)throw Error(await response.text())
  const result=await response.json()
  if(epoch!==dirEpoch)return
  folderPath.value=chosenPath=result.path
  chooseDir.disabled=upDir.disabled=!chosenPath
  upDir.onclick=()=>listDirs(result.parent)
  dirMessage.textContent=result.path?result.folders.length+' subfolders · Select this folder or open another.':'Select a drive.'
  for(const name of result.folders){
   const next=result.path?result.path.replace(/[\\/]+$/,'')+String.fromCharCode(92)+name:name
   const button=action('▸  '+name,()=>listDirs(next));button.title='Open '+next;dirItems.append(button)
  }
  dirItems.scrollTop=0
 }catch(e){if(epoch===dirEpoch)dirMessage.textContent=(e.name==='AbortError'?'Folder request timed out.':e.message)+' Choose Drives or enter another path.'}
 finally{clearTimeout(timer)}
}
browseOut.onclick=()=>{directoryBox.showModal();listDirs('')}
drivesBtn.onclick=()=>listDirs('')
goDir.onclick=()=>listDirs(folderPath.value.trim())
folderPath.onkeydown=e=>{if(e.key==='Enter')goDir.onclick()}
folderPath.oninput=()=>{dirEpoch++;chooseDir.disabled=true}
chooseDir.onclick=()=>{if(chosenPath){destLabel.value=chosenPath;directoryBox.close()}}
directoryBox.onclose=()=>{dirEpoch++}
async function output(){
 if(doExport.disabled)return
 const snapshot=JSON.stringify(plan),path=destLabel.value.trim()
 if(!path){issues.textContent='Choose an output directory.';return}
 doExport.disabled=true;doExport.textContent='Verifying…'
 try{
  const r=await api('export',{plan,out:path,filename:espName.value})
  cfg.out=path;$('out').value=path
  if(snapshot===JSON.stringify(plan))dirty=false
  optionsBox.close()
  msg(r.folder+'\nMasters · '+r.masters.join(', ')+'\nKeep all original grass mods enabled.',r.filename+' · ESL flag verified · '+r.lands+' LTEX')
 }catch(e){issues.textContent=e.message;issues.scrollIntoView({block:'nearest'})}
 finally{doExport.disabled=false;doExport.textContent='Export Patch'}
}
window.onbeforeunload=e=>{if(dirty){e.preventDefault();e.returnValue=''}}
async function quit(){if(dirty&&!confirm('Discard changes and quit?'))return;dirty=false;await api('exit');document.body.textContent='Meadow has stopped. You may close this tab.'}
const tips={'Close':'Close this panel','Cancel':'Return to the editor without exporting','Replace':'Replace the patch list with this entire column','Merge':'Append all entries in this column including repeated references','Retry preview':'Reload this mesh and its associated textures','＋':'Add this grass to the patch list','×':'Remove this grass from the patch list','✓ Remove':'Remove this grass from the patch list','＋ Add to patch':'Add this grass to the selected landscape texture'}
function describeButtons(root){
 for(let b of root.querySelectorAll('button:not([title]):not(.guide):not(.explore153)')){
 let t=b.textContent.trim()
 b.title=tips[t]||(b.classList.contains('link')?'Inspect the 3D mesh and its texture slots':'Inspect '+t)
 b.setAttribute('aria-label',t.length<=1?b.title:t)
 }}
describeButtons(document)
new MutationObserver(()=>describeButtons(document)).observe(document.body,{childList:true,subtree:true})

for(const button of document.querySelectorAll('.guide')){
 const tip=$('help'+button.dataset.help)
 let timer
 function show(){
  clearTimeout(timer)
  for(const other of document.querySelectorAll('.helpCard'))other.hidden=other!==tip
  const rect=button.getBoundingClientRect()
  tip.style.left=Math.max(8,Math.min(rect.left,innerWidth-tip.offsetWidth-12))+'px'
  tip.style.top=rect.bottom+7+'px'
 }
 function hide(){timer=setTimeout(()=>tip.hidden=true,160)}
 button.onmouseenter=button.onfocus=show
 if(button!==atlasLaunch)button.onclick=show
 button.onmouseleave=button.onblur=tip.onmouseleave=hide
 tip.onmouseenter=()=>clearTimeout(timer)
 button.onkeydown=e=>{if(e.key==='Escape')tip.hidden=true}
}

function launchAtlas(resume=false){
 $('help4').hidden=true
 try{ return AtlasUI.open(resume) }
 catch(e){msg(e.message,'Terrain Atlas could not start')}
}
