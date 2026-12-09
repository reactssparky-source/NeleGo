"""Select named localities for typeahead and offline map labels."""
import osmium as o, json
from pathlib import Path
points=[]
for f in o.FileProcessor("karnataka.osm.pbf",o.osm.NODE).with_filter(o.filter.KeyFilter("place")):
 d=dict(f.tags)
 c=d.get('place')
 if c not in ('city','town','village','suburb','neighbourhood'):continue
 name=d.get('name:en') or d.get('name') or d.get('name:kn')
 if name and 11.4<=f.location.lat<=18.6 and 74<=f.location.lon<=78.7:
  points.append(dict(id='node/'+str(f.id),name=name,category=c,latitude=f.location.lat,longitude=f.location.lon))
Path('atlas-towns.json').write_text(json.dumps(points,ensure_ascii=False,separators=(',',':')))
print(len(points))
