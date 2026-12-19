"""Narrow Skyrim SE plugin reader/writer. All internal links use owner + local ID."""
from struct import pack,unpack_from
import zlib,io
from dataclasses import dataclass

def check(ok,msg):
    if not ok: raise ValueError(msg)
def u(b,o=0):return unpack_from('<I',b,o)[0]
def p(i):return pack('<I',i)
def s(b):return b.rstrip(b'\0').decode('cp1252',errors='replace')
def z(t):return t.encode('cp1252')+b'\0'
def sub(tag,b):return tag.encode()+pack('<H',len(b))+b
def fields(b):
    a=[]; i=0
    while i<len(b):
        t,n=unpack_from('<4sH',b,i); i+=6
        if t==b'XXXX':
            n=u(b,i); t=b[i+4:i+8]; i+=10
        check(i+n<=len(b),'Truncated subrecord')
        a.append((t.decode(),b[i:i+n])); i+=n
    return a
def key(i,names):
    if not i:return ''
    check(i>>24<len(names),'Invalid master index')
    return names[i>>24].lower()+'|%06X'%(i&0xffffff)
def owner(k):return k.split('|')[0]
@dataclass
class Rec:
    tag:str
    id:str
    names:list
    flags:int
    data:list
    ver:int=44
    stamp:bytes=bytes(8)
    @property
    def plugin(self):return self.names[-1]
    @property
    def name(self):return s(self.get('EDID')) or self.id
    def get(self,t):return next((b for a,b in self.data if a==t),b'')
    def links(self,t):return [key(u(b),self.names) for a,b in self.data if a==t]
def read(path,warnings=None,blob=None):
    rs=[]
    with (path.open('rb') if blob is None else io.BytesIO(blob)) as f:
        h=f.read(24); check(h[:4]==b'TES4','Not a TES4 plugin '+path.name)
        names=[s(b) for t,b in fields(f.read(u(h,4))) if t=='MAST']+[path.name]
        while h:=f.read(24):
            end=f.tell()+u(h,4)-24
            check(h[:4]==b'GRUP' and end>=f.tell(),'Invalid group header '+path.name)
            if h[8:12] not in (b'LTEX',b'GRAS',b'TXST'): f.seek(end); continue
            while f.tell()<end:
                h=f.read(24); tag=h[:4].decode()
                check(h[:4]!=b'GRUP','Nested record groups are unsupported')
                size,flags,i=unpack_from('<III',h,4)
                b=f.read(size)
                if flags&0x40000:b=zlib.decompress(b[4:])
                fields0=fields(b)
                bad=[x for x in [i]+[u(d) for t,d in fields0 if tag=='LTEX' and t in ('GNAM','TNAM','MNAM')] if x>>24>=len(names)]
                if bad:
                    if warnings is None:raise ValueError('Invalid master index '+hex(bad[0]))
                    warnings.append(f'{path.name} · {tag} {i:08X} · invalid reference {bad[0]:08X}, Master count {len(names)-1}, record skipped')
                    continue
                rs.append(Rec(tag,key(i,names),names,flags,fields0,unpack_from('<H',h,20)[0],h[16:24]))
            check(f.tell()==end,'Invalid group size')
    return names,rs
def record(t,i,b,flags=0,v=44):
    return pack('<4sIIIIHH',t.encode(),len(b),flags,i,0,v,0)+b
def group(t,b):return b'GRUP'+p(len(b)+24)+t.encode()+bytes(12)+b
def header(masters,count,nextid):
    b=sub('HEDR',pack('<fII',1.7,count,nextid))+sub('CNAM',z('Meadow / GPC'))
    for m in masters:b+=sub('MAST',z(m))+sub('DATA',bytes(8))
    return record('TES4',0,b)
def build(path,lands,grasses,plan,order):
    required={'skyrim.esm'}
    for k,gs in plan.items():
        required.add(owner(k))
        required.update(owner(grasses[g].id) for g in gs)
        for t in ('TNAM','MNAM'):
            required.update(owner(x) for x in lands[k].links(t) if x)
    masters=[m for m in order if m.lower() in required]
    check(len(masters)==len(required) and len(masters)<254,'Missing or excessive masters '+str(required))
    idx={m.lower():i for i,m in enumerate(masters)}
    def fid(k):return idx[owner(k)]<<24|int(k.split('|')[1],16) if k else 0
    lb=bytearray()
    for k,gs in sorted(plan.items()):
        r=lands[k]; b=bytearray()
        refs=b''.join(sub('GNAM',p(fid(grasses[g].id))) for g in gs)
        for t,d in r.data:
            check(t in ('EDID','TNAM','MNAM','HNAM','SNAM','GNAM','INAM'),'Unsupported LTEX field '+t)
            if t in ('GNAM','INAM'):b.extend(refs);refs=b''
            if t=='GNAM':continue
            if t in ('TNAM','MNAM'):d=p(fid(key(u(d),r.names)))
            b.extend(sub(t,d))
        b.extend(refs)
        if r.flags&0x40000:b=p(len(b))+zlib.compress(b)
        lb.extend(pack('<4sIII',b'LTEX',len(b),r.flags,fid(k))+r.stamp+b)
    h=bytearray(header(masters,len(plan)+1,2048));h[8:12]=p(0x200)
    blob=bytes(h)+group('LTEX',bytes(lb))
    names,out=read(path,blob=blob)
    check(names[:-1]==masters and len(out)==len(plan) and u(blob,8)==512,'Plugin verification failed')
    def other(r):
        return (r.flags,r.stamp,[(t,key(u(d),r.names) if t in ('TNAM','MNAM') else d) for t,d in r.data if t!='GNAM'])
    for r in out:
        check(r.tag=='LTEX' and other(r)==other(lands[r.id]),'Winning LTEX mismatch')
        check(r.links('GNAM')==[grasses[g].id for g in plan[r.id]],'Grass list mismatch')
    return masters,blob
