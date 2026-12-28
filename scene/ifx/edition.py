from bones import *
import catalog,units,flat
ALIASES={}
NOTES={}
@lru_cache(None)
def proofData(code):
 r=read(cache/code/'parts.json');d=cache/code;f=r['ref']
 pics={k:asURI(load(d/(k+'.png')),680 if k=='page'else 468 if k=='crop'else 328,84)for k in ['page','crop','sal','ink','mix']}
 title=ALIASES.get(code,['图 '+str(f['seq'])+' · '+('手选'if f.get('manual')else'取形 '+f['oid'].rsplit('-',1)[-1])]+['主体']+['提取件 '+str(i+1)for i in range(len(r['cuts']))])
 obj={k:r[k] for k in ['schema','mask','cuts','total','residual']}
 info=dict(f);info['format']=FILES[f['n']]['kind']
 if code not in ALIASES:info.pop('seconds',None)
 obj.update(ref=info,pics=pics,name=title[0],note=NOTES.get(code,'新提取件。检查文字和底纹，确认接口后再用。'),pieces=[])
 for idx,p in enumerate(r['pieces']):
  q={k:p[k]for k in ['part','box','ports','pts','lines','radius','pixels','code']}
  q.update(name=title[idx] if idx<len(title) else '分件 '+str(idx))
  obj['pieces'].append(q)
 return obj
def compact(d):return json.dumps(d,ensure_ascii=False,separators=(',',':'),allow_nan=False)
def package(name,o,focus='',freeze=None):
 o=copy.deepcopy(o);data=o['ifx']
 used=list(dict.fromkeys(s['source']['asset']for l in o['layers']for s in l['shapes']if 'source'in s))
 data.update(records=[proofData(k)for k in used],finish='hull',weather=.74,focus=focus,batch='local')
 if freeze is not None:data['mode']=freeze
 return packShape(name,check(o))
def options(k):
 r=read(cache/k/'parts.json');ref=proofData(k)
 title=ref['name'];b=Build(k.lower(),'取形 · '+title,'按原切口重装','partition')
 kit=buildUnit(r)
 for s,p in zip(kit['layers'][0]['shapes'],ref['pieces'][1:]):s['name']=title+' · '+p['name']
 kit['ifx']['title']='原位 · '+title
 yield k,package('IFX '+k+' · 原位'+title,kit,kit['layers'][0]['shapes'][1 if r['cuts']else 0]['id'])
 for p in ref['pieces'][1:]:
  b=Build(k.lower()+'p'+str(p['part']),p['name'],'单件取形，核对暗边和插接方向。','single')
  _,_,w,h=p['box']
  s=b.put(None,0,p['code'],p['name'],(0,0),(w,h))
  yield p['code'],package('IFX '+p['code']+' · '+p['name'],b.art(670),s['id'])
