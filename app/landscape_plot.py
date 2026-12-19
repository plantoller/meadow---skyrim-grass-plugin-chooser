"""Only bake the footprint of the selected preview. LAND rows start in the south."""
from surfaces import *
def plot(atlas,w,x,y,width):
    check(width in (10,20,30,512/70,1536/70,2560/70,4096/70) and w in atlas.paint,'Invalid plot')
    side=1024
    extent=width*70/4096
    west=x-extent/2;south=y-extent/2
    surface=atlas.surface
    rgb=Image.new('RGB',(side,side),'#495451')
    absent=set();issues=[];found=0
    @lru_cache(maxsize=6)
    def tile(k):
        try:return surface.texture(k,0,2048)
        except Exception as e:absent.add(str(e));return None
    for cx,cy,qs,vc in atlas.paint[w]:
        if cx+1<=west or cx>=west+extent or cy+1<=south or cy>=south+extent:continue
        for q,layers in enumerate(qs):
            a=cx+.5*(q%2);b=cy+.5*(q//2)
            if a+.5<=west or a>=west+extent or b+.5<=south or b>=south+extent:continue
            found+=1
            def limit(t):return max(0,min(side,round(side*t/extent)))
            l,r=limit(a-west),limit(a+.5-west);d,t=limit(b-south),limit(b+.5-south)
            if l>=r or d>=t:continue
            size=(r-l,t-d)
            ox=west+l*extent/side;oy=south+d*extent/side
            def sample(im,x0,y0,factor):
                step=factor*extent/side
                return im.transform(size,Image.Transform.AFFINE,(step,0,x0,0,step,y0),Image.Resampling.BILINEAR)
            color=Image.new('RGB',size,'#495451')
            if not layers or layers[0][0]!=-1:issues.append('No explicit base layer')
            for order,k,mask in layers:
                if order>=0 and not mask:continue
                im=tile(k)
                if im is None:continue
                base=sample(im,(ox-2*(cx//2))*1024,(oy-2*(cy//2))*1024,1024)
                alpha=None if order<0 else sample(Image.frombytes('L',(17,17),mask),(ox-a)*32+.5,(oy-b)*32+.5,32)
                color.paste(base,(0,0),alpha)
            if vc:
                shade=sample(Image.frombytes('RGB',(33,33),vc),(ox-cx)*32+.5,(oy-cy)*32+.5,32)
                color=Image.blend(color,ImageChops.multiply(color,shade),.4)
            rgb.paste(color,(l,d))
    check(found,'No LAND under this plot')
    return dict(image=rgba(rgb.transpose(Image.Transpose.FLIP_TOP_BOTTOM)),warnings=sorted(absent|set(issues)))

def payload(atlas,w,indices,plan):
    from library import params
    import zlib
    check(w in atlas.paint and 0<len(indices)<=9,'Invalid cell selection')
    lib=atlas.lib;keys={'skyrim.esm|000C16'};cells=[]
    for i in indices:
        check(0<=i<len(atlas.paint[w]),'Invalid LAND')
        x,y,stack,tint=atlas.paint[w][i];layers=[]
        for quad in stack:
            q=[]
            for order,k,m in quad:
                if k:keys.add(k)
                q.append([k,order,encode(zlib.decompress(m.raw)) if m else ''])
            layers.append(q)
        cells.append(dict(x=x,y=y,layers=layers,tint=encode(tint),water=atlas.relief[w][i][7],noGrass=w in atlas.nograss))
    grasses={};notices=[]
    def resolve(ids):
        result=[]
        for g in ids:
            r=lib.gr.get(g)
            if not r or r.id not in lib.winners:
                notices.append('Unresolved grass in this cell');continue
            winner=lib.winners[r.id];result.append(winner)
            if winner in grasses:continue
            rec=lib.gr[winner];data=params(rec);path=s(rec.get('MODL'))
            try:
                if not data or not path:raise ValueError('Incomplete GRAS')
                lib.asset(None,norm(path,'meshes'))
            except Exception as e:
                data={'skip':True};notices.append(rec.name+' · '+str(e))
            grasses[winner]=data
        return result
    refs={k:resolve(lib.final.get(k,[])) for k in keys}
    changes={k:resolve(plan[k]) for k in keys if k in plan}
    return dict(cells=cells,refs=refs,changes=changes,grasses=grasses,notices=list(dict.fromkeys(notices)))
