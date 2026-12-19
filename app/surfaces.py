"""LAND paint layers. Packed tiles are stored south row first, like LAND."""
from records import key,u,s,check
from struct import unpack_from
from library import norm
from PIL import Image,ImageChops
from pathlib import Path
from functools import lru_cache
import hashlib,io,math,base64,os,tempfile

import zlib
class PaintMask(bytes):
    pass

def parse(a,names):
    stack=[[] for _ in range(4)]; pending=None;vc=b''
    for tag,v in a:
        if tag=='VCLR' and len(v)>=3267:vc=v[:3267]
        if tag in ('BTXT','ATXT'):
            pending=None
            if len(v)<5 or v[4]>3:continue
            raw=u(v)
            k=key(raw,names) if raw and raw>>24<len(names) else ''
            q=v[4]
            if tag=='BTXT':stack[q].append([-1,k,None])
            else:
                pending=[unpack_from('<H',v,6)[0] if len(v)>=8 else 0,k,b'']
                stack[q].append(pending)
        elif tag=='VTXT' and pending is not None:
            mask=bytearray(289);rawmask=bytearray(1156)
            for j in range(0,len(v)-7,8):
                pos,opacity=unpack_from('<Hxxf',v,j)
                if pos<289 and math.isfinite(opacity):
                    rawmask[pos*4:pos*4+4]=v[j+4:j+8]
                    mask[pos]=round(255*min(1,max(0,opacity*.01 if opacity>1 else opacity)))
            pending[2]=PaintMask(mask);pending[2].raw=zlib.compress(rawmask,1);pending=None
    for layers in stack:layers.sort(key=lambda r:r[0])
    return stack,vc

def encode(b):return base64.b64encode(b).decode('ascii')
def rgba(img):
    f=io.BytesIO();img.save(f,'PNG',compress_level=2);return encode(f.getvalue())

class Surfaces:
    def __init__(self,atlas):
        self.report=getattr(atlas,'report',lambda *args:None);self.lib=atlas.lib;self.stacks=atlas.paint
        self.map={};self.paths={};self.fail={};self.sources={}
        for m,(names,rs) in self.lib.rs.items():
            for r in rs:
                if r.tag=='LTEX':
                    if r.flags&32:self.map.pop(r.id,None)
                    else:self.map[r.id]=r
        for k,r in self.map.items():
            tx=self.lib.tx.get(next(iter(r.links('TNAM')),None))
            self.paths[k]=[s(tx.get(t)) if tx else '' for t in ('TX00','TX01')]
        self.texture=lru_cache(maxsize=8)(self.texture)
        self.small=lru_cache(maxsize=512)(self._small)
        self.tile=lru_cache(maxsize=1)(self._tile)
    def texture(self,k,channel,size):
        path=self.paths.get(k,['',''])[channel]
        if not path:raise ValueError('No TXST path for '+(k or 'default terrain'))
        raw,origin=self.lib.asset(None,norm(path,'textures'))
        self.sources[k,channel]=origin
        with Image.open(io.BytesIO(raw)) as im:
            im.thumbnail((size,size),Image.Resampling.BILINEAR)
            out=im.convert('RGB').resize((size,size),Image.Resampling.BILINEAR).transpose(Image.Transpose.FLIP_TOP_BOTTOM)
        return out
    def _small(self,k):
        try:return self.texture(k,0,64)
        except Exception as e:self.fail[k]=str(e);return None
    def _tile(self,w,selected):
        cells=self.stacks[w];count=len(cells)
        side=32 if count<=16384 else 16 if count<=65536 else 8
        cols=min(4096//side,max(1,math.ceil(math.sqrt(count))))
        dims=(cols*side,math.ceil(count/cols)*side)
        check(dims[1]<=8192,'Too many cells for the overview atlas')
        image=Image.new('RGBA',dims);shade=Image.new('RGB',dims,'#ffffff')
        n=side//2;neutral=Image.new('RGB',(n,n),(76,85,95))
        missing=set();absent=unweighted=0;issues={}
        @lru_cache(maxsize=4096)
        def patch(k,px,py):
            im=self.small(k)
            if im is None:return neutral
            t=im.crop((px*16,py*16,px*16+16,py*16+16))
            return t if n==16 else t.resize((n,n),Image.Resampling.BILINEAR)
        for i,(x,y,stack,vc) in enumerate(cells):
            if not i%16:self.report(4,i,count,'Blending ground textures')
            left=i%cols*side;bottom=i//cols*side
            if vc:
                tint=Image.frombytes('RGB',(33,33),vc).resize((side,side),Image.Resampling.BILINEAR)
                shade.paste(tint,(left,bottom))
            for q,layers in enumerate(stack):
                dx=q%2;dy=q//2
                if not layers or layers[0][0]!=-1 or not layers[0][1]:
                    absent+=1;issues[i]=issues.get(i,0)|1
                color=neutral.copy();weight=Image.new('L',(n,n),0)
                for order,k,v in layers:
                    if not k:continue
                    if order>=0 and not v:
                        unweighted+=1;issues[i]=issues.get(i,0)|2;continue
                    tex=patch(k,2*(x%2)+dx,2*(y%2)+dy)
                    if tex is neutral:
                        missing.add(k);issues[i]=issues.get(i,0)|4
                    alpha=None if order<0 else Image.frombytes('L',(17,17),v).resize((n,n),Image.Resampling.BILINEAR,box=(.5,.5,16.5,16.5))
                    color.paste(tex,(0,0),alpha)
                    weight.paste(255 if k==selected else 0,(0,0,n,n),alpha)
                color.putalpha(weight);image.paste(color,(left+dx*n,bottom+dy*n))
        return dict(side=side,cols=cols,width=dims[0],height=dims[1],pixels=encode(image.tobytes()),tint=rgba(shade),
            absent=absent,unweighted=unweighted,issues=issues,missing=[self.fail.get(k,k) for k in sorted(missing)])
    def detail(self,w,indices,all_layers=False):
        check(len(indices)<=512,'Too many detail requests')
        result=[]
        for i in indices:
            x,y,stack,vc=self.stacks[w][i]
            result.append([i,[[[k,encode(v) if v else '',order] for order,k,v in layers if k and (all_layers or order<0 or v)] for layers in stack]])
        return result
    def material(self,k,size,crop=None):
        check(size in (512,1024,2048) and k in self.paths,'Invalid landscape material')
        def channel(i):
            if not crop:return self.texture(k,i,size)
            x,y=[(int(j)%2)*size for j in crop]
            return self.texture(k,i,size*2).crop((x,y,x+size,y+size))
        rgb=channel(0)
        normal=None
        if self.paths[k][1]:
            try:normal=channel(1)
            except Exception:pass
        return dict(rgb=rgba(rgb),normal=rgba(normal) if normal else '',source=self.sources.get((k,0),''),paths=self.paths[k])
