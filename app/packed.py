"""Conservative per-shape detection of vertically packed grass atlas regions."""
from io import BytesIO
from PIL import Image

def adjust(shapes, png):
    with Image.open(BytesIO(png)) as source:
        original_height=source.height;source.thumbnail((512,512),Image.Resampling.NEAREST)
        im=source.convert('RGBA')
    for shape in shapes:
        v=shape['v']
        if not v: continue
        lo,hi=min(v[3::5]),max(v[3::5])
        if not (0<=lo<hi<=1 and 0<=min(v[4::5])<.15 and .85<max(v[4::5])<=1):continue
        left,right=round(lo*im.width),round(hi*im.width)
        if right-left<4:continue
        def sample(y):
            return list(im.crop((left,y,right,y+im.height//2)).resize((48,64),Image.Resampling.NEAREST).getdata())
        top,bottom=sample(0),sample(im.height//2)
        def normal(p):
            r,g,b,a=p
            return 55<r<205 and 55<g<205 and b>190 and b>max(r,g)+30
        if sum(map(normal,bottom))<.82*len(bottom):continue
        if sum(map(normal,top))>.1*len(top):continue
        if sum(p[3]>127 for p in top)<12 or not any(p[3]<32 for p in top):continue
        # Keep the lower edge inside the diffuse region at base resolution.
        for j in range(4,len(v),5):v[j]=min(.5-0.5/original_height,v[j]*.5)
        shape['packedDiffuse']=True
