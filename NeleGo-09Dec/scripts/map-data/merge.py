"""Merge by source ID, retaining any previously curated category."""
from pathlib import Path
import json, collections
target=Path(__file__).resolve().parents[2]/'backend/data/osm-places.json'
entries={p['id']:p for p in json.loads(target.read_text(encoding='utf8'))}
for file in ['atlas-services.json','atlas-towns.json']:
    points=json.loads(Path(file).read_text(encoding='utf8'))
    before=len(entries)
    for p in points:
        entries.setdefault(p['id'],p)
    print(file,len(entries)-before)
target.write_text('[\n'+',\n'.join(json.dumps(p,ensure_ascii=False,separators=(',',':')) for p in entries.values())+'\n]\n',encoding='utf8')
print(len(entries),collections.Counter(p['category'] for p in entries.values()))

