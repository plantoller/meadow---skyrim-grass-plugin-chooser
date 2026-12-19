from records import *
import re,math
class Cursor:
    def __init__(self,b,i=0):self.b=b; self.i=i
    def take(self,n):
        i=self.i; self.i+=n; check(self.i<=len(self.b),'NIF truncated');return self.b[i:self.i]
    def num(self,n=4):return int.from_bytes(self.take(n),'little')
    def string(self,n=4):return self.take(self.num(n))
class Mesh:
    def __init__(self,b):
        c=Cursor(b,b.index(b'\n')+1)
        check(c.num()==0x14020007 and c.num(1)==1 and c.num()==12,'Not a Skyrim NIF')
        n=c.num();self.version=c.num();check(n<50000,'Invalid block count');check(self.version in (83,100),f'Unsupported Bethesda stream {self.version}. Expected 83 or 100.')
        for _ in range(3):c.string(1)
        types=[c.string().decode() for _ in range(c.num(2))]
        self.types=[types[c.num(2)] for _ in range(n)]
        self.off=c.i; sizes=[c.num() for _ in range(n)]
        ns=c.num();c.num()
        for _ in range(ns):c.string()
        c.take(c.num()*4)
        self.head=b[:c.i];self.blocks=[c.take(l) for l in sizes];self.tail=b[c.i:]
        self.empty=[];self.sets={};self.parent={};self.tr={}
        for i,(t,d) in enumerate(zip(self.types,self.blocks)):
            if t=='BSShaderTextureSet':
                x=Cursor(d); a=[s(x.string()) for _ in range(x.num())]
                for slot,q in enumerate(a):
                    if slot and q.strip().lower().replace(chr(92),'/').strip('/') in ('textures/.dds','.dds'):
                        self.empty.append((slot,q));a[slot]=''
                check(x.i==len(d),'Invalid texture block');self.sets[i]=a
            elif t in ('NiNode','BSFadeNode','BSLeafAnimNode','BSOrderedNode','BSMultiBoundNode','NiTriShape','NiTriStrips','BSTriShape','BSLODTriShape'):
                j=16+4*u(d,4);self.tr[i]=unpack_from('<13f',d,j)
                if t.endswith('Node'):
                    j+=56
                    for h in range(u(d,j)):self.parent[u(d,j+4+4*h)]=i
            elif t.endswith('Shape') or t.endswith('Strips') or t.endswith('Node') or t=='BSEffectShaderProperty':
                raise ValueError('Unsupported mesh block '+t)
        self.paths=list(dict.fromkeys(q for a in self.sets.values() for q in a if q))
        check(self.paths,'Missing BSShaderTextureSet')
    def rewrite(self,paths):
        a=self.blocks.copy()
        for i,tex in self.sets.items():
            d=p(len(tex))
            for q in tex:
                b=paths[q].encode() if q else b'';d+=p(len(b))+b
            a[i]=d
        h=bytearray(self.head)
        for i,d in enumerate(a):h[self.off+i*4:self.off+i*4+4]=p(len(d))
        out=bytes(h)+b''.join(a)+self.tail
        check(set(Mesh(out).paths)==set(paths.values()),'Mesh path verification failed')
        check(out.lower().count(b'.dds')==sum(bool(q) for tex in self.sets.values() for q in tex),'Additional texture references detected')
        return out
    def point(self,i,v):
        seen=set()
        while i in self.tr:
            check(i not in seen,'Cyclic scene graph');seen.add(i)
            m=self.tr[i];v=[m[k]+m[12]*sum(v[j]*m[3+3*k+j] for j in range(3)) for k in range(3)]
            i=self.parent.get(i)
        return v
    def legacy(self,i,t,d):
        j=72+4*u(d,4)
        idx,skin,n=unpack_from('<3I',d,j)
        check(skin==0xffffffff,'Skinned NiGeometry is unsupported')
        sh,alpha=unpack_from('<II',d,j+17+8*n)
        check(self.types[idx]==t+'Data' and self.types[sh]=='BSLightingShaderProperty','Unsupported legacy geometry or material')
        c=Cursor(self.blocks[idx],4);nv=c.num(2);c.take(2)
        check(nv and c.num(1),'Missing legacy vertex data')
        pos=c.take(nv*12);flags=c.num(2);c.take(4)
        if c.num(1):c.take(nv*(36 if flags&4096 else 12))
        c.take(16)
        if c.num(1):c.take(16*nv)
        check(flags&1,'No UV channel')
        uv=c.take(nv*8);c.take(6);nt=c.num(2)
        if t=='NiTriShape':
            check(c.num()==nt*3 and c.num(1),'Missing triangle list')
            tri=unpack_from('<%dH'%(nt*3),c.take(nt*6))
        else:
            lengths=[c.num(2) for _ in range(c.num(2))]
            check(c.num(1),'Missing strip data');tri=[]
            for length in lengths:
                strip=[c.num(2) for _ in range(length)]
                for k in range(length-2):
                    a,b,z=strip[k:k+3]
                    if len({a,b,z})==3:tri.extend((b,a,z) if k%2 else (a,b,z))
        prop=self.blocks[sh];off=24+4*u(prop,8)
        x,y,sx,sy=unpack_from('<4f',prop,off)
        if not sx and not sy:x,y,sx,sy=0,0,1,1
        tex=self.sets[u(prop,off+16)][0]
        v=[]
        for h in range(nv):
            a,b=unpack_from('<ff',uv,8*h)
            v.extend(self.point(i,unpack_from('<fff',pos,12*h))+[a*sx+x,b*sy+y])
        check(tex and tri and max(tri)<nv and all(map(math.isfinite,v)),'Invalid legacy mesh')
        return dict(v=v,f=tri,tex=tex,cut=self.blocks[alpha][-1]/255 if alpha!=0xffffffff else .32)
    def shapes(self):
        result=[]
        for i,(t,d) in enumerate(zip(self.types,self.blocks)):
            if t in ('NiTriShape','NiTriStrips'):result.append(self.legacy(i,t,d));continue
            if t not in ('BSTriShape','BSLODTriShape'):continue
            j=72+4*u(d,4)+16
            skin,sh,alpha,desc,nt,nv,size=unpack_from('<IIIQHHI',d,j); j+=28
            stride=(desc&15)*4;uv=((desc>>8)&15)*4
            check(skin==0xffffffff and 16<=uv<=stride-4 and size==nv*stride+nt*6 and nv*nt>0,'Unsupported skin, empty mesh or vertex layout')
            check(self.types[sh]=='BSLightingShaderProperty','Unsupported shader')
            prop=self.blocks[sh];off=24+4*u(prop,8)
            x,y,sx,sy=unpack_from('<4f',prop,off)
            # Some grass shaders store zero scales but retain valid vertex UVs.
            if sx==0 and sy==0:x,y,sx,sy=0,0,1,1
            tex=self.sets[u(prop,off+16)][0];check(tex,'Missing diffuse texture')
            verts=[]
            for h in range(nv):
                v=self.point(i,unpack_from('<fff',d,j));a,b=unpack_from('<ee',d,j+uv)
                verts.extend(v+[a*sx+x,b*sy+y]);j+=stride
            tri=unpack_from('<%dH'%(nt*3),d,j)
            check(max(tri)<nv and all(map(math.isfinite,verts)),'Invalid mesh data')
            result.append(dict(v=verts,f=tri,tex=tex,cut=self.blocks[alpha][-1]/255 if alpha!=0xffffffff else .32))
        check(result,'No supported triangle geometry');return result
