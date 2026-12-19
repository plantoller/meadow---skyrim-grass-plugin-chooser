"""Infer cartographic categories without mapping elevation to climate."""
import math,re
from collections import defaultdict
CAPITALS=['Riften','Windhelm','Whiterun','Solitude','Markarth','Winterhold','Morthal','Falkreath','Dawnstar']
TOWNS=['Riverwood','Helgen','Ivarstead','Rorikstead','Dragon Bridge','Karthwasten','Shor’s Stone','Kynesgrove','Skaal Village','Tel Mithryn','Kynes Rest','Darkwater Crossing']
def slug(t):return re.sub('[^a-z0-9]','',t.lower())
def exact(t):
    k=slug(t)
    for n in CAPITALS+TOWNS+['Raven Rock']:
        if k in {slug(n),slug(n)+'mapmarker',slug(n)+'marker','mapmarker'+slug(n),slug(n)+'world',slug(n)+'worldspace'}:return n
    return ''
def index_places(a):
    exterior=next((w for w,n in a.world.items() if slug(n)=='tamriel'),'skyrim.esm|00003C')
    cells={w:{(r[0],r[1]) for r in rows} for w,rows in a.relief.items()}
    def inside(w,x,y):
        return (math.floor(x),math.floor(y)) in cells.get(w,())
    existing=defaultdict(set);byworld=defaultdict(list)
    def add(w,x,y,label,num,source,city=False):
        canonical=exact(label)
        label=canonical or label
        major=city or label in CAPITALS or label=='Raven Rock'
        tier=0 if major else 1 if label in TOWNS or num==2 else 2 if num in (3,54,56) else 3
        if tier<=1 and slug(label) in existing[w]:return
        existing[w].add(slug(label))
        a.places[w].append([x,y,label,major,num,tier,source])
    for w,x,y,name,city,num in a.markers.values():
        add(w,x,y,name,num,'Local map marker',city)
        byworld[w].append((x,y,name,city,num))
    # Exterior-side teleport doors provide a real parent coordinate for separate city maps.
    doors=defaultdict(list)
    for w,x,y,target in a.doors.values():
        if target in a.doors:
            child=a.doors[target][0]
            if child!=w:doors[(w,child)].append((x,y))
    for w,n in a.world.items():
        if w==exterior:continue
        city=exact(n)
        parent,flags,identity=a.parents.get(w,(None,0,True))
        if not parent and city in CAPITALS:parent=exterior
        if parent not in cells:continue
        candidates=[m for m in byworld[w] if m[3] or exact(m[2]) in CAPITALS+TOWNS]
        if not city:city=next((exact(m[2]) for m in candidates if exact(m[2]) in CAPITALS),'')
        gates=[p for p in doors[parent,w] if inside(parent,*p)]
        for x,y,label,major,num in candidates:
            if not identity or not inside(parent,x,y):continue
            if not (flags&5 or (city and exact(label)==city)):continue
            if gates and min(math.hypot(x-i,y-j) for i,j in gates)>6:continue
            add(parent,x,y,label,num,'Shared map · '+n,major)
        if not city or slug(city) in existing[parent]:continue
        if gates:
            x,y=min(gates,key=lambda p:sum(math.dist(p,q) for q in gates))
            add(parent,x,y,city,1 if city in CAPITALS else 2,'Approximate · exterior gate to '+n)
        elif identity and flags&5 and w in cells:
            shared=sorted(cells[w]&cells[parent])
            if shared:
                x=sum(i+.5 for i,j in shared)/len(shared);y=sum(j+.5 for i,j in shared)/len(shared)
                add(parent,x,y,city,1 if city in CAPITALS else 2,'Approximate · shared city cells')
