from records import *
from mesh import Mesh
from packed import adjust
from pathlib import Path
import base64,re,io,lz4.frame,lz4.block,hashlib,json,datetime,shutil,tempfile,os
from PIL import Image
from functools import lru_cache

class MissingAsset(ValueError):pass

def lines(f):
    return [q.strip() for q in f.read_text(encoding='utf-8-sig').splitlines() if q.strip() and not q.startswith('#')]
def norm(q,kind):
    q=q.replace('\\','/').strip('/').lower()
    check(':' not in q and not set(q.split('/'))&{'..','.'},'Invalid path '+q)
    return q if q.startswith(kind+'/') else kind+'/'+q
def digest(b):return hashlib.sha256(b).hexdigest()[:20]
class Archive:
    def __init__(self,path):
        self.path=path;self.items=None
    def load(self):
        idx={}
        with self.path.open('rb') as f:
            magic,v,off,flags,nd,nf,_,nl,_=unpack_from('<4s8I',f.read(36))
            check(magic==b'BSA\0' and v in (104,105) and flags&3==3 and nd<1000000,'Unsupported BSA '+self.path.name)
            self.ver=v; self.flags=flags
            f.seek(off); counts=[u(f.read(24 if v==105 else 16),8) for _ in range(nd)]
            files=[]
            for count in counts:
                folder=s(f.read(f.read(1)[0])).replace('\\','/').lower()
                for _ in range(count):
                    size,pos=unpack_from('<II',f.read(16),8);files.append((folder,size,pos))
            names=f.read(nl).split(b'\0')
            check(len(files)==nf and len(names)>=nf,'BSA damaged file table')
            for name,(folder,size,pos) in zip(names,files):
                if name.lower().endswith((b'.dds',b'.nif',b'.strings')):idx[folder+'/'+s(name).lower()]=(size,pos)
        self.items=idx
    def get(self,q):
        if self.items is None:self.load()
        if q not in self.items:return
        n,pos=self.items[q]
        with self.path.open('rb') as f:
            f.seek(pos);b=f.read(n&0x3fffffff)
        if self.flags&256:b=b[1+b[0]:]
        if bool(n&0x40000000)!=bool(self.flags&4):
            size=u(b);check(size<536870912,'BSA file too large')
            raw=b[4:]
            if self.ver==104:b=zlib.decompress(raw)
            elif raw.startswith(bytes.fromhex('04224d18')):b=lz4.frame.decompress(raw)
            else:b=lz4.block.decompress(raw,uncompressed_size=size)
            check(len(b)==size,'BSA decompression failed')
        return b

class Library:
    def __init__(self,cfg):
        self.cfg=cfg;self.data,mods,profile=[Path(cfg[x].strip().strip('"')) for x in ['data','mods','profile']]
        check(all(x.is_dir() for x in (self.data,mods,profile)),'Select valid Data, mods and profile folders.')
        check((profile/'plugins.txt').is_file() and (profile/'modlist.txt').is_file(),'Active profile must be a folder containing plugins.txt and modlist.txt.')
        self.protected=[self.data.parent,mods,profile,mods.parent/'overwrite',mods.parent/'profiles',Path(__file__).resolve().parent]
        if profile.parent.name.lower() in ('profiles','profile'):self.protected.append(profile.parent)
        roots=[mods/q[1:] for q in lines(profile/'modlist.txt') if q.startswith('+')]
        self.roots=[d for d in roots if d.is_dir()]+[self.data]
        self.protected.extend(self.roots)
        if mods.parent.name:
            from locate import detect
            for nearby in (mods,Path(__file__).resolve().parent):
                config=detect(nearby,{})
                self.protected.extend(Path(config[k]) for k in ('game','mods','profilesRoot','overwriteRoot') if config.get(k))
        self.arch={};plugins={}; self.info=[];self.rs={};self.warn=[]
        for d in self.roots:
            self.arch[d]=[]
            for f in d.iterdir():
                if f.suffix.lower() in ('.esm','.esl','.esp'):plugins.setdefault(f.name.lower(),f)
                if f.suffix.lower()=='.bsa':self.arch[d].append(Archive(f))
        active=[q[1:].lower() for q in lines(profile/'plugins.txt') if q.startswith('*')]
        official=['skyrim.esm','update.esm','dawnguard.esm','hearthfires.esm','dragonborn.esm']
        cc=self.data.parent/'Skyrim.ccc'
        if cc.exists():official+=[q.lower() for q in lines(cc)]
        order=lines(profile/'loadorder.txt') if (profile/'loadorder.txt').exists() else []
        names=list(dict.fromkeys([m for m in official if m in plugins]+[q.lower() for q in order if q.lower() in active]+active))
        check(not set(names)&{'gpc.esp','meadowgrass.esp'},'Disable previous MeadowGrass.esp or GPC.esp before scanning')
        self.official=set(official);self.names=names;self.plugins=plugins
        for m in names:
            check(m in plugins,'Active plugin not found '+m+', Check the profile or launch via MO2')
            f=plugins[m]
            try:deps,rs=read(f,self.warn)
            except Exception as e:raise ValueError(f.name+' • '+str(e)) from e
            self.rs[m]=(deps,rs)
            ng=sum(r.tag=='GRAS' for r in rs); nl=sum(r.tag=='LTEX' for r in rs)
            if ng or nl:self.info.append(dict(id=m,name=f.name,mod=f.parent.name,g=ng,l=nl,base=m in official))
        check('skyrim.esm'in self.rs,'Missing Skyrim.esm')
        self.bsa=[]
        for d in self.roots:
            for a in self.arch[d]:
                stem=a.path.stem.lower()
                rank=max((i for i,m in enumerate(names) if stem==m[:-4] or stem.startswith(m[:-4]+' - ')),default=-1)
                if rank>=0:self.bsa.append((rank,a))
        self.bsa.sort(key=lambda x:-x[0])
        seen=set();unique=[]
        for rank,a in self.bsa:
            if a.path.name.lower() not in seen:
                unique.append((rank,a));seen.add(a.path.name.lower())
        self.bsa=unique
    def select(self,sources,extra):
        self.sources=set(sources);self.extra=set()
        check(not self.extra.intersection(self.official),'Official masters cannot be excluded')
        self.winners={}
        self.gr={};self.land={};self.tx={};self.images={};self.order=[];hist={};available={};columns={}
        for rank,(m,(names,rs)) in enumerate(self.rs.items()):
            if m not in self.extra:self.order.append(names[-1])
            for r in rs:
                if r.tag=='GRAS':
                    if r.flags&32:available.pop(r.id,None)
                    else:
                        k=m+'@'+r.id
                        self.gr[k]=r;available[r.id]=k
                if r.tag=='TXST':
                    if r.flags&32:self.tx.pop(r.id,None)
                    else:self.tx[r.id]=r
            for r in rs:
                if r.tag!='LTEX':continue
                hist.setdefault(r.id,[]).append(r)
                links=r.links('GNAM')
                columns.setdefault(r.id,[]).append(dict(plugin=r.plugin,rank=rank,deleted=bool(r.flags&32),links=links,gs=[available.get(x) for x in links]))
                if m not in self.extra:
                    if r.flags&32:self.land.pop(r.id,None)
                    else:self.land[r.id]=r
        self.winners=available
        lands=[];self.final={};self.atlas=None
        for k,h in hist.items():
            r=h[-1];cols=columns[k];base=self.land.get(k)
            if r.flags&32:self.land.pop(k,None);base=None
            tex=self.tx.get(next(iter(r.links('TNAM')),None))
            q=s(tex.get('TX00')) if tex else ''
            if q:self.images[k]=(None,norm(q,'textures'))
            for col in cols:
                col['gs']=[g or available.get(x) for g,x in zip(col['gs'],col['links'])]
            cols[-1]['gs']=[available.get(x) for x in cols[-1]['links']]
            if not cols[-1]['deleted']:self.final[k]=list(cols[-1]["gs"])
            required={owner(k)}
            if base:
                for t in ['TNAM','MNAM']:required.update(owner(x) for x in base.links(t) if x)
            third=sorted(required-self.official)
            lands.append(dict(id=k,name=r.name,q=q,plugin=r.plugin,n=len(cols[-1]['gs']),cols=cols,
                base=base.plugin if base else '',third=third))
        return dict(settings=grass_settings(self),land=lands,grass=[dict(id=k,name=r.name,plugin=r.plugin,q=s(r.get('MODL')),winner=available.get(r.id),form=r.id,params=params(r)) for k,r in self.gr.items()])
    @lru_cache(maxsize=8192)
    def loose(self,q):
        # Data under USVFS is authoritative for loose-file fallback.
        return next((d for d in [self.data]+self.roots[:-1] if (d/q).is_file()),None)
    def asset(self,d,q):
        local=d and d!=self.data
        if local and (d/q).is_file():return (d/q).read_bytes(),d.name
        def inside(a):
            try:return a.get(q)
            except Exception as e:raise ValueError(str(a.path)+' → '+q+' • '+str(e)) from e
        if local:
            for a in self.arch[d]:
                b=inside(a)
                if b is not None:return b,d.name+'/'+a.path.name
        root=self.loose(q)
        if root and (root/q).is_file():
            return (root/q).read_bytes(),('MO2 / Data' if root==self.data else root.name)+' (fallback)'
        for _,a in self.bsa:
            if local and a.path.parent==d:continue
            b=inside(a)
            if b is not None:return b,a.path.name+' (fallback)'
        raise MissingAsset('Missing asset '+q+'; checked source, virtual Data, active mods and associated archives')
    def model(self,k,live=False):
        r=self.gr[k];d=None if live else self.plugins[r.plugin.lower()].parent
        b,src=self.asset(d,norm(s(r.get('MODL')),'meshes'))
        try:return Mesh(b),d,src
        except Exception as e:raise ValueError(src+' / '+s(r.get('MODL'))+' • '+str(e)) from e
    def view(self,k,full,live=False):
        m,d,src=self.model(k,live);sh=[];error=''
        if full:
            try:sh=m.shapes()
            except Exception as e:error=str(e)
        tex={}
        for q in m.paths:
            h=digest((str(live)+k+'|'+q).encode()); self.images[h]=(d,norm(q,'textures'));tex[q]=h
        for a in sh:a['tex']=tex[a['tex']]
        return dict(version=m.version,empty=m.empty,shapes=sh,tex=tex,src=src,error=error)
    def preview(self,k,live=False):
        data=self.view(k,True,live);data['images']={}
        for q,i in data['tex'].items():
            try:
                png,origin=self.image(i,True)
                used=[a for a in data['shapes'] if a['tex']==i]
                if used:adjust(used,png)
                data['images'][i]={'png':base64.b64encode(png).decode('ascii'),'origin':origin}
            except Exception as e:
                data['images'][i]={'error':str(e)}
        return data
    @lru_cache(maxsize=384)
    def thumbnail(self,k):
        return self.image(k,False)
    def image(self,k,big):
        if k in self.gr:k=next(iter(self.view(k,False)['tex'].values()))
        b,src=self.asset(*self.images[k])
        try:
            with Image.open(io.BytesIO(b)) as im:
                im.thumbnail((4096,4096) if big else (220,160))
                f=io.BytesIO();im.convert('RGBA').save(f,'PNG',compress_level=2);return f.getvalue(),src
        except Exception as e:raise ValueError('DDS decode failed '+self.images[k][1]+' · '+src+' · '+str(e)) from e
    def export(self,plan,base,filename='MeadowGrass.esp'):
        filename=filename.strip()
        if not filename.lower().endswith('.esp'):filename+='.esp'
        stem=filename[:-4]
        check(re.fullmatch(r'[A-Za-z0-9_][A-Za-z0-9 _.-]{0,78}',stem) and stem[-1] not in '. ' and not re.fullmatch('CON|PRN|AUX|NUL|COM[0-9]|LPT[0-9]',stem.split('.')[0].upper()),'Use a valid ASCII plugin name.')
        check(filename.lower() not in self.plugins,'An installed plugin already has this name. Rename it or disable the previous output.')
        check(plan,'No edited LTEX records')
        for k,gs in plan.items():
            check(k in self.land,'Missing winning LTEX '+k)
            for g in gs:check(g in self.gr and self.gr[g].id in self.winners,'Unavailable GRAS '+str(g))
        plan={k:[self.winners[self.gr[g].id] for g in gs] for k,gs in plan.items()}
        parent=Path(base.strip().strip('"'))
        check(parent.is_absolute() and parent.parent!=parent,'Choose a dedicated output directory.')
        check('..' not in parent.parts,'Use an absolute path without parent traversal.')
        if os.name=='nt':
            check(len(parent.drive)==2 and all(not any(c in part for c in ':*?"<>|') and part.rstrip(' .')==part for part in parent.parts[1:]),'Choose a local folder without device names or alternate streams.')
        def validate():
            resolved=parent.resolve()
            for source in self.protected:
                check(not resolved.is_relative_to(source.resolve()) and not parent.is_relative_to(source),'Choose a dedicated output folder outside the game, mods, profiles, Overwrite and Meadow.')
            for part in [parent,*parent.parents]:
                check(not part.is_symlink() and not getattr(part,'is_junction',lambda:False)(),'Choose an output path without symbolic links or junctions.')
                check(not any((part/name).is_file() for name in ('plugins.txt','modlist.txt','SkyrimSE.exe','Skyrim.esm')),'This path contains game or profile files.')
            check(not (parent/'ModOrganizer.ini').exists(),'Choose a separate output directory.')
            if parent.exists():
                check(parent.is_dir() and all(f.is_file() and f.suffix.lower()=='.esp' and not f.is_symlink() for f in parent.iterdir()),'Choose an empty output folder or one containing only ESP files.')
        validate()
        dest=parent/filename
        check(not dest.exists(),'Choose another filename. Existing files cannot be replaced.')
        masters,blob=build(dest,self.land,self.gr,plan,self.order)
        parent.mkdir(parents=True,exist_ok=True)
        validate()
        with dest.open('xb') as stream:
            check(stream.write(blob)==len(blob),'Incomplete export. Do not install this file.')
        return dict(filename=filename,lands=len(plan),folder=str(parent),masters=masters)

def params(r):
    import math
    d=r.get('DATA')
    if len(d)<29:return None
    v=unpack_from('<4f',d,12)
    if not all(map(math.isfinite,v)):return None
    return dict(density=d[0],low=d[1],high=d[2],water=unpack_from('<H',d,4)[0],rule=u(d,8),position=v[0],height=v[1],color=v[2],wave=v[3],flags=d[28])

def grass_settings(lib):
    cfg={'imingrasssize':20,'imaxgrasstypespertexure':2,'ftexturepctthreshold':0.0}
    profile=Path(lib.cfg['profile'])
    if not (profile/'Skyrim.ini').exists():profile=Path.home()/'Documents'/'My Games'/'Skyrim Special Edition'
    paths=[profile/'Skyrim.ini',profile/'SkyrimCustom.ini']
    for m in lib.names:
        src=lib.plugins[m].with_suffix('.ini');virtual=lib.data/src.name
        paths.append(virtual if virtual.is_file() else src)
    used=[];sources={}
    for f in paths:
        try:
            b=f.read_bytes();text=b.decode('utf16' if b.startswith(b'\xff\xfe') else 'utf-8-sig',errors='replace')
        except OSError:continue
        grass=False;seen=set()
        for line in text.splitlines():
            line=line.split(';')[0].strip().lower()
            if line.startswith('['):grass=line=='[grass]'
            k,_,v=line.partition('=');k=k.strip()
            if grass and k in cfg and k not in seen:
                seen.add(k)
                try:
                    x=float(v)
                    if 0<=x<=65535:cfg[k]=x;used.append(k);sources[k]=str(f)
                except ValueError:pass
    scale=1.0;control=None;notes=[]
    # Only consume active loose files. Respect the MO2 virtual Data winner first.
    for rel in ('SKSE/Plugins/GrassControl.ini','SKSE/Plugins/GrassControl.toml','NetScriptFramework/Plugins/GrassControl.config.txt'):
        control=next((d/rel for d in [lib.data]+lib.roots if (d/rel).is_file()),None)
        if control:break
    if control:
        try:
            b=control.read_bytes()
            for raw in b.decode('utf16' if b.startswith(b'\xff\xfe') else 'utf-8-sig',errors='replace').splitlines():
                name,sep,val=raw.split('#')[0].split(';')[0].partition('=')
                if not sep:continue
                name=re.sub('[^a-z]','',name.lower());val=val.strip().strip('"')
                if name in ('raycastenabled','superdensegrass','usegrasscache','onlyloadfromcache') and val.lower() in ('1','true'):notes.append(name)
                try:v=float(val)
                except ValueError:continue
                if name=='overwritemingrasssize' and 0<=v<=65535:
                    cfg['imingrasssize']=int(v);sources['imingrasssize']=str(control)
                if name=='ensuremaxgrasstypessetting' and cfg['imaxgrasstypespertexure']<v<=255:
                    cfg['imaxgrasstypespertexure']=int(v);sources['imaxgrasstypespertexure']=str(control)
                if name=='globalgrassscale' and 0<v<=100:scale=v
        except OSError:notes.append('Unreadable GrassControl file')
    return dict(cfg,read=sorted(set(used)),sources=sources,scale=scale,control=str(control or ''),notes=notes)

