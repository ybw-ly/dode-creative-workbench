"""Insert an offline RSS fixture into the throwaway database owned by start.py."""
from pathlib import Path
import os,sys,json,urllib.request
from contextlib import closing

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'radar/server'))
import common,db,ingest
opener=urllib.request.build_opener(urllib.request.ProxyHandler({}))

def read(service,path):
    with opener.open('http://127.0.0.1:'+os.environ[service]+path,timeout=10) as r:
        return json.load(r)

def post(route,data):
    req=urllib.request.Request('http://127.0.0.1:'+os.environ['BASE_PORT']+'/api/'+route,
            data=json.dumps(data).encode(),headers={'Content-Type':'application/json','X-Creation-Base':'1'})
    with opener.open(req,timeout=40) as response:
        return json.load(response)

def main():
    path=Path(os.environ['FRONTIER_DB'])
    assert path.name=='test.db' and path.parent==Path(os.environ['PILOT_DATA']).parent
    feed=common.load_sources()[0]
    rss='<rss version="2.0"><channel><title>demo</title><item><title>舱门 Airlock Door 滑轨与推拉门</title><link>https://example.org/demo-door</link><description>示例</description></item></channel></rss>'
    with closing(db.connect(path)) as conn, conn:
        items=ingest.parse_feed(rss.encode(),feed)
        assert len(items)==1 and db.upsert_item(conn,feed,items[0])
    assert read('FRONTIER_PORT','/api/articles?q=Airlock')['total']==1
    assert read('BASE_PORT','/api/search?scope=scene&q=Airlock')['count']>=1
    report=post('sync-local',{})
    assert any(name=='前沿雷达' and count==1 for name,count,_ in report)
    assert read('BASE_PORT','/api/search?stream=leads&q=Airlock')['count']==1
    items=read('BASE_PORT','/api/search?scope=scene&q=Airlock')['items']
    model=next(item['resource'] for item in items if item['resource']['id'].startswith('model:'))
    draft=post('craft',dict(action='open',id=model['id'],version=model['version']))
    assert draft['meta']['bytes']>0
    with opener.open('http://127.0.0.1:'+os.environ['BASE_PORT']+'/api/thumb?id='+model['id']) as image:
        assert image.headers.get_content_type()=='image/webp'
    print('OK · RSS 入库、雷达搜索、底座同步、模型缩略图与加工预览',flush=True)
if __name__=='__main__':
    main()
