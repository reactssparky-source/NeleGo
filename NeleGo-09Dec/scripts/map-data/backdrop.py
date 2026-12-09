"""Low-detail contextual land, water, roads and labels for tile outages."""
import osmium as o, json, math, gzip
from pathlib import Path
paths=[]
def simplify(points,tol):
 if len(points)<3: return points
 x,y=points[0];dx,dy=points[-1][0]-x,points[-1][1]-y
 k=dx*dx+dy*dy
 best,index=tol*tol,0
 for i,(a,b) in enumerate(points[1:-1],1):
  a-=x;b-=y
  t=min(1,max(0,(a*dx+b*dy)/k)) if k else 0
  d=(a-t*dx)**2+(b-t*dy)**2
  if d>best:best,index=d,i
 if not index:return [points[0],points[-1]]
 return simplify(points[:index+1],tol)[:-1]+simplify(points[index:],tol)
for f in o.FileProcessor("karnataka.osm.pbf",o.osm.NODE|o.osm.WAY).with_locations().with_filter(o.filter.KeyFilter("highway","natural","waterway","landuse","leisure")):
 if not f.is_way():continue
 d=dict(f.tags);h=d.get('highway');kind=None
 if h in ('trunk','primary','motorway','secondary'):kind='major' if h!='secondary' else 'road'
 elif d.get('waterway')=='river':kind='river'
 elif f.is_closed():
  if d.get('natural')=='water' or d.get('landuse')=='reservoir':kind='lake'
  elif d.get('natural') in ('wood','scrub') or d.get('landuse')=='forest' or d.get('leisure') in ('garden','park'):kind='green'
 if not kind:continue
 coords=[(round(n.location.lat,5),round(n.location.lon,5)) for n in f.nodes if n.location.valid()]
 if len(coords)<2:continue
 y,x=zip(*coords)
 s,w,n,e=min(y),min(x),max(y),max(x)
 if kind in ('green','lake') and max(n-s,e-w)<.002:continue
 pts=simplify(coords,.00055 if kind in ('major','road') else .00027)
 if kind in ('green','lake') and len(pts)<4:continue
 paths.append([s,w,n,e,kind,pts])
labels=[[p["latitude"],p["longitude"],p["name"],p["category"]] for p in json.loads(Path('atlas-towns.json').read_text())]
labels.sort(key=lambda p:['city','town','suburb','village','neighbourhood'].index(p[-1]))
with gzip.open('atlas-background.json.gz','wt',encoding='utf-8') as f:json.dump(dict(paths=paths,labels=labels),f,ensure_ascii=False,separators=(',',':'))
print(len(paths),len(labels))

