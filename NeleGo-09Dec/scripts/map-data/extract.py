import osmium as o,collections, json,re,struct,math,sys
from pathlib import Path
count=collections.Counter()
out=[]
def category(d):
 a=d.get('amenity');shop=d.get('shop');health=d.get('healthcare')
 if a in ('hospital','clinic','doctors','pharmacy','dentist'):return {'doctors':'clinic','dentist':'dental'}.get(a,a)
 if health in ('hospital','clinic','doctor','pharmacy','centre','dentist','health_centre','nurse'):return {'doctor':'clinic','centre':'clinic','nurse':'clinic','health_centre':'clinic','dentist':'dental'}.get(health,health)
 if a in ('toilets','drinking_water','parking','bus_station','police','bank','post_office','taxi'):return a.replace('_','-')
 if a=='marketplace':return 'market'
 if shop in ('supermarket','convenience','grocery','general','greengrocer','department_store','dairy','food','organic','wholesale','fruit','vegetables'):return 'grocery'
 if shop=='bakery':return 'bakery'
 if shop in ('chemist','medical_supply'):return 'medical-store'
 if a in ('charging_station','bicycle_parking'):return a.replace('_','-')
 if d.get('highway')=='bus_stop' or d.get('public_transport')=='platform' and d.get('bus')=='yes':return 'bus-stop'
 if d.get('railway') in ('station','halt'):return 'rail'
 if d.get('tourism')=='information' and d.get('information')=='office':return 'information'
def take(f,d,c):
 name=' '.join((d.get('name:en') or d.get('name') or d.get('name:kn') or d.get('brand') or '').split())[:170]
 if f.is_node():lat,lng=f.location.lat,f.location.lon
 else:
  coords=[(n.location.lat,n.location.lon) for n in f.nodes if n.location.valid()]
  if not coords:return
  lat,lng=[(min(v)+max(v))/2 for v in zip(*coords)]
 if not (11.4<=lat<=18.6 and 74<=lng<=78.7):return
 count[c]+=1
 out.append(dict(id=('node/' if f.is_node() else 'way/')+str(f.id),name=name or None,category=c,latitude=round(lat,7),longitude=round(lng,7)))
speed={'motorway':90,'trunk':72,'primary':58,'secondary':50,'tertiary':43,'motorway_link':44,'trunk_link':36,'primary_link':32,'secondary_link':30,'tertiary_link':27,'unclassified':32,'residential':24,'living_street':12,'service':12,'road':22}
roads=nodes=0
hdr=struct.Struct('<IBB');pt=struct.Struct('<Qii')
with open('atlas-ways.raw','wb',buffering=1024*1024) as dst:
 for f in o.FileProcessor('karnataka.osm.pbf',o.osm.NODE|o.osm.WAY).with_locations().with_filter(o.filter.KeyFilter('highway','shop','amenity','railway','healthcare','public_transport','tourism')):
  d=dict(f.tags)
  if d.get('disused')=='yes' or d.get('abandoned')=='yes' or d.get('construction') or d.get('demolished')=='yes':continue
  if d.get('access') not in ('private','no','military','customers'):
   c=category(d)
   if c:take(f,d,c)
  h=d.get('highway')
  if not f.is_way() or h not in speed or d.get('area')=='yes' or d.get('service') in ('driveway','emergency_access','drive-through') or len(f.nodes)<2:continue
  access=next((d[k] for k in ['motorcar','motor_vehicle','vehicle','access'] if d.get(k)),'yes')
  if access not in ('yes','permissive','destination','designated','official','public','customers','discouraged'):continue
  flag=d.get('oneway','yes' if h in ('motorway','motorway_link') or d.get('junction') in ('circular','roundabout') else 'no')
  if flag in ('reversible','alternating'):continue
  km=speed[h]
  if d.get('surface') in ('gravel','dirt','unpaved','mud','sand','ground','compacted','earth'):km=min(km,16)
  if d.get('maxspeed','').isdigit():km=max(5,min(km,int(d['maxspeed'])))
  if access in ('customers','destination','discouraged'):km=min(km,12)
  points=[]
  for n in f.nodes:
   l=n.location
   if not l.valid():points=[];break
   points.append(pt.pack(n.ref,l.y,l.x))
  if not points:continue
  if flag in ('-1','reverse'):points.reverse()
  dst.write(hdr.pack(len(points),km,int(flag in ('yes','1','true','-1','reverse'))))
  dst.write(b''.join(points))
  roads+=1;nodes+=len(points)
  if roads%150000==0:print(roads,nodes,len(out),flush=True)
print(roads,nodes,count,flush=True)
Path('atlas-services.json').write_text(json.dumps(out,separators=(',',':'),ensure_ascii=False))

