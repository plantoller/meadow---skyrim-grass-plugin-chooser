"""Read-only exterior world index. Parse LAND only within world groups."""
from records import *
from geography import index_places
from surfaces import Surfaces,parse
from pathlib import Path
import base64,math
from collections import defaultdict
class Atlas:
    def __init__(self,lib,report=lambda *args:None):
        self.report=report
        self.lib=lib;self.tables={};self.relief=defaultdict(list);self.count=0;self.warnings=[]
        self.dry=set();self.nograss=set();self.defaults={};self.water={};self.doors={};self.parents={};self.paint=defaultdict(list)
        self.markers={};self.world={};self.cells={};self.rows={};self.by=defaultdict(list);self.grid=defaultdict(list)
        for i,(m,(names,_)) in enumerate(lib.rs.items()):
            report(1,i,len(lib.rs),lib.plugins[m].name)
            path=lib.plugins[m]
            try:
                with path.open('rb') as f:
                    self.localized=bool(u(f.read(24),8)&128);f.seek(0)
                    self.scan(f,path.stat().st_size,names,None,None,0)
                    self.count+=1
            except Exception as e:self.warnings.append(path.name+" / "+str(e))
        for i,(w,c,h,layers,src,paint) in enumerate(self.rows.values()):
            if not i%64:report(2,i,len(self.rows),"Resolving landscape layers")
            if c not in self.cells:continue
            x,y,name=self.cells[c]
            parent=w;visited=set()
            while parent in self.parents and parent not in visited and self.parents[parent][1]&1:
                visited.add(parent);parent=self.parents[parent][0]
            if not h:h=pack('<f',self.defaults.get(parent,-2048)/8)+bytes(1089)
            level=-3.4028234663852886e38 if c in self.dry else self.water.get(c,self.water.get(parent,0))
            self.grid[w].append([x,y,round(unpack_from('<f',h)[0]*8) if h else None])
            cover=len(self.paint[w])
            self.paint[w].append((x,y,*paint))
            self.relief[w].append([x,y,base64.b64encode(h).decode() if h else '',name,src,c,cover,level])
            for k,mask in layers.items():self.by[k].append([w,x,y,mask,name,src,c])
        self.places=defaultdict(list)
        report(2,0,0,"Locating cities and landmarks")
        index_places(self)
        self.doors.clear()
        self.rows.clear();self.tables.clear();self.surface=Surfaces(self)
    def lookup(self,plugin,sid):
        if plugin not in self.tables:
            table={}
            for lang in ['english','en']:
                q='strings/'+Path(plugin).stem.lower()+'_'+lang+'.strings'
                try:
                    file=self.lib.loose(q)
                    if file:b=(file/q).read_bytes()
                    else:
                        b=None
                        for _,arc in self.lib.bsa:
                            if not arc.path.stem.lower().startswith(Path(plugin).stem.lower()):continue
                            b=arc.get(q)
                            if b:break
                    if not b:continue
                    n=u(b);start=8+8*n
                    if start>len(b):continue
                    for i in range(8,start,8):
                        k,o=unpack_from('<II',b,i);end=b.find(bytes(1),start+o)
                        if end>start+o:table[k]=b[start+o:end].decode('utf8','replace')
                    break
                except Exception:continue
            self.tables[plugin]=table
        return self.tables[plugin].get(sid,'')
    def catalog(self,k):
        labels={w:self.world.get(w,w) for w in self.relief}
        return dict(worlds=labels,locations=self.by.get(k,[]),scanned=self.count,errors=self.warnings)
    def terrain(self,w):
        return dict(rows=self.relief.get(w,[]),places=self.places.get(w,[]))
    def scan(self,f,end,names,w,c,depth):
        check(depth<15,'Invalid nesting')
        while f.tell()<end:
            h=f.read(24);check(len(h)==24,'Truncated record header')
            t=h[:4];n=u(h,4)
            if t==b'GRUP':
                j=f.tell()+n-24;kind=u(h,12)
                check(f.tell()<=j<=end,'Invalid group')
                if kind==0 and h[8:12]!=b'WRLD' or kind in (7,10):f.seek(j);continue
                if kind in (1,6,9) and u(h,8)>>24>=len(names):f.seek(j);continue
                ww=key(u(h,8),names) if kind==1 else w
                cc=key(u(h,8),names) if kind in (6,9) else c
                self.scan(f,j,names,ww,cc,depth+1);continue
            if t not in (b'WRLD',b'CELL',b'LAND',b'REFR') or u(h,12)>>24>=len(names):f.seek(n,1);continue
            flags=u(h,8);rid=key(u(h,12),names)
            if flags&0x1000 or (flags&0x4000 and t in (b'CELL',b'WRLD')):f.seek(n,1);continue
            if t==b'REFR':self.doors.pop(rid,None)
            if flags&32:
                {b'REFR':self.markers,b'LAND':self.rows,b'WRLD':self.world,b'CELL':self.cells}[t].pop(rid,None)
                if t==b'LAND' and c:self.rows.pop(c,None)
                f.seek(n,1);continue
            b=f.read(n)
            if flags&0x40000:b=zlib.decompress(b[4:])
            if t==b'REFR':
                if b'XTEL' in b and w:
                    parts=dict(fields(b))
                    if len(parts.get('XTEL',b''))>=4 and len(parts.get('DATA',b''))>=8:
                        dest=u(parts['XTEL']);dx,dy=unpack_from('<ff',parts['DATA'])
                        if dest and dest>>24<len(names) and abs(dx)<5e7 and abs(dy)<5e7:
                            self.doors[rid]=(w,dx/4096,dy/4096,key(dest,names))
                if b'XMRK' not in b or not w:
                    self.markers.pop(rid,None);continue
                d=dict(fields(b))
                if 'XMRK' not in d or len(d.get('DATA',b''))<8:continue
                x,y=unpack_from('<ff',d['DATA'])
                if not (-5e7<x<5e7 and -5e7<y<5e7):continue
                num=(d.get('TNAM') or bytes(1))[0]
                label=s(d.get('EDID',b''))
                full=d.get('FULL',b'')
                if self.localized and len(full)==4:label=self.lookup(names[-1],u(full)) or label
                elif full.endswith(bytes(1)):
                    label=full[:-1].decode('utf8',errors='replace')
                if 35<=num<=52:
                    label=['Riften','Windhelm','Whiterun','Solitude','Markarth','Winterhold','Morthal','Falkreath','Dawnstar'][(num-35)//2]
                    if num%2:label+=' Castle'
                elif num==54:label='Raven Rock'
                if not label:label=self.markers.get(rid,(0,0,0,''))[3] or ('Marker '+rid.split('|')[-1])
                self.markers[rid]=(w,x/4096,y/4096,label,num in (1,54) or (36<=num<=52 and num%2==0),num)
                continue
            a=fields(b)
            if t==b'LAND' and c and w:
                height=None;layers={}
                lf=(dict(a).get('DATA') or bytes(1))[0]
                a=[(k,v) for k,v in a if (k!='VHGT' or lf&1) and (k!='VCLR' or lf&2)]
                for tag,v in a:
                    if tag=='VHGT' and len(v)>=1093 and math.isfinite(unpack_from('<f',v)[0]):height=v[:1093]
                    if tag in ('ATXT','BTXT') and len(v)>=5 and v[4]<4 and u(v)>>24<len(names) and u(v) not in (0,0xffffffff):
                        k=key(u(v),names)
                        layers[k]=layers.get(k,0)|(1<<(v[4]+(4 if tag=='ATXT' else 0)))
                self.rows[c]=(w,c,height,layers,names[-1],parse(a,names))
            elif t!=b'LAND':
                d=dict(a);label=s(d.get('EDID',b''))
                water=d.get('DNAM',b'')[4:8] if t==b'WRLD' else d.get('XCLW',b'')
                self.water.pop(rid,None)
                if len(water)==4:
                    level=unpack_from('<f',water)[0]
                    if math.isfinite(level) and abs(level)<2**31:self.water[rid]=math.copysign(math.floor(abs(level)+.5),level) if t==b'CELL' else level
                bits=(d.get('DATA') or bytes(1))[0]
                if t==b'CELL':
                    (self.dry.discard if bits&2 and not bits&1 else self.dry.add)(rid)
                if t==b'WRLD':
                    (self.nograss.add if bits&128 else self.nograss.discard)(rid)
                    default=unpack_from('<f',d['DNAM'])[0] if len(d.get('DNAM',b''))>=4 else -2048
                    self.defaults[rid]=default if math.isfinite(default) else -2048
                if t==b'WRLD':
                    if label:self.world[rid]=label
                    if len(d.get('WNAM',b''))==4 and u(d['WNAM'])>>24<len(names):
                        shift=unpack_from('<3f',d['ONAM']) if len(d.get('ONAM',b''))>=12 else (1,0,0)
                        self.parents[rid]=(key(u(d['WNAM']),names),(d.get('PNAM') or bytes(1))[0],shift[0] in (0,1) and shift[1:]==(0,0))
                    else:self.parents.pop(rid,None)
                elif 'XCLC' in d:self.cells[rid]=(*unpack_from('<ii',d['XCLC']),label)
    def result(self,k):
        locations=self.by.get(k,[])
        groups={w:self.world.get(w,w) for w,*_ in locations}
        return dict(places={w:self.places[w] for w in groups},worlds=groups,locations=locations,grid={w:self.grid[w] for w in groups})
