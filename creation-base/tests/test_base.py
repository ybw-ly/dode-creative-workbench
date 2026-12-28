"""Run with python -I -B -X utf8 tests/test_base.py. No production project writes or Internet."""
from pathlib import Path
import sys,unittest,tempfile,threading,urllib.request,urllib.error,json,sqlite3,shutil,os
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from common import *
from app import Store
import matcher,ledger,evidence,intake,sources,run
from contextlib import closing
from concurrent.futures import ThreadPoolExecutor
FOUR=load(Path(__file__).with_name('fourth.json'))
ITEM=dict(name='说明牌',body='完整文本和本地约定',origin='测试工作组',rights='本人自编',proof='实测尺寸',attrs={'width':'670'})
class Base(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.store=Store(Path(self.tmp.name)/'db')
        self.api=self.store.api;self.get=lambda url,**d:self.api('GET','/'+url,d)
        self.post=lambda url,**d:self.api('POST','/'+url,d)
        self.post('profile',**FOUR)
        self.create('exhibit',FOUR['profile']['example'])
    def create(self,k,idea):
        self.d=self.post('new',profile=k,idea=idea)
        self.pid=self.d['project']['id'];self.root=self.d['node']['id']
    def envelope(self):
        return dict(project=self.pid,node=self.d['node']['id'],rev=self.d['project']['rev'])
    def go(self,action,**kw):
        self.d=self.post('command',**{**self.envelope(),**kw,'action':action})
        return self.d['node']
    def results(self,**params):return self.get('search',**self.envelope(),**{'role':'素材',**params})
    def at(self,id_):self.d=self.get('project',project=self.pid,node=id_)
    def use(self,action='trial',i=0):
        r=self.results()['items'][i]['resource'];self.go(action,id=r['id'],version=r['version']);return r
    def gap(self):
        self.g=self.go('gap',why='本次要求仍缺少证据')['gaps'][-1]
        return self.g['id']
    def req(self,g):return self.get('ticket',**self.envelope(),gap=g)
    def stage(self,g):
        r=self.go('stage',gap=g,bundle=intake.safe_bundle(self.req(g),ITEM))
        return next(t['pending'] for t in r['gaps'] if t['id']==g)
    def approve(self,g,r):return self.go('approve',gap=g,version=r['version'],review=True,why='核对测试来源和宽度')
    def test_01_fourth_profile_requires_no_code(self):
        self.assertEqual(len(self.get('start')['profiles']),4)
        self.assertEqual(self.results()['count'],3)
        self.assertEqual(self.d['guide']['parts'],['说明牌','桌面'])
        self.use();self.go('adopt',why='整台可用');self.go('lock')
        self.go('split',parts=self.d['guide']['parts'])
        # One sign and a counter whose description only mentions a sign.
        self.assertEqual(self.results()['groups']['ready'],1)
        self.assertEqual(self.results()['groups']['reference'],1)
        self.use();self.go('adjust',patch='换成双语');self.go('adopt',why='文字可见')
        data=self.get('weave',project=self.pid)
        self.assertEqual(len(data['items']),2)
        self.assertTrue(any('换成双语' in x['body'] for x in data['items']))
    def test_02_invalid_profile_rollback(self):
        with self.assertRaises(Problem):self.post('profile',profile={**FOUR['profile'],'id':'item'},resources=[ITEM,dict(ITEM,attrs={'unavailable':'x'})])
        self.assertNotIn('item',[r['id']for r in self.get('start')['profiles']])
        with self.assertRaises(Problem):self.post('profile',**FOUR)
    def test_03_unknown_never_receives_credit(self):
        self.go('edit',criteria={'stock':{'value':'木板','mode':'prefer','weight':3},'width':{'value':'900','mode':'prefer','weight':1}})
        res=self.results()['items'];a=next(r for r in res if not r['resource']['attrs'].get('width'))
        self.assertEqual((a['earned'],a['known'],a['total']),(3,3,4))
        b=next(r for r in res if r['resource']['name']=='宽款迎宾台')
        self.assertEqual((b['earned'],b['known'],b['total']),(3,4,4))
    def test_04_hard_filter_precedes_score(self):
        self.go('edit',criteria={'width':{'mode':'must','value':'1000','op':'le'},'stock':{'mode':'prefer','value':'木板','weight':9}})
        r=self.results()['items'];self.assertEqual([i['status'] for i in r],['ready','verify','conflict'])
        self.use(i=2)
        with self.assertRaises(Problem):self.go('adopt',why='强行采用')
        with self.assertRaises(Problem):self.go('adjust',attributes={'width':'900'})
        self.go('adjust',attributes={'width':'890'},proof='窄版另测')
        n=self.go('adopt',why='以本机改版为准')
        self.assertEqual(n['choice']['resource']['attrs']['width'],'1300')
    def test_05_unknown_any_distinct(self):
        self.go('edit',criteria={'width':{'mode':'unknown'},'stock':{'mode':'any'}})
        self.assertNotEqual(*[x['mode'] for x in self.d['node']['criteria'].values()])
        self.assertFalse(any(i['checks'] for i in self.results()['items']))
    def test_06_lock_and_sibling_undo(self):
        self.use();self.go('adopt',why='保留整体');self.go('lock')
        with self.assertRaises(Problem):self.go('edit',query='别的')
        sub=self.go('split',parts=['说明牌','桌面'])
        self.use();self.go('adopt',why='A')
        b=next(r['id'] for r in self.d['tree'] if r['name']=='桌面')
        self.at(b);self.go('edit',query='保留这次修改')
        self.at(sub['id']);self.go('undo')
        self.assertFalse(self.d['node']['choice'])
        self.at(b);self.assertEqual(self.d['node']['query'],'保留这次修改')
        self.at(self.root);self.assertTrue(self.d['node']['locked'])
    def test_07_negative_feedback_restored(self):
        r=self.use('pin')
        self.go('decline',id=r['id'],version=r['version'],why='不符')
        self.assertEqual(self.results()['groups']['rejected'],1)
        with self.assertRaises(Problem):self.go('trial',id=r['id'],version=r['version'])
        self.go('restore',id=r['id']);self.assertEqual(self.results()['groups']['rejected'],0)
        self.go('edit',query='没有候选');self.assertEqual(len(self.d['pins']),1)
    def test_08_duplicate_command_and_race(self):
        old=dict(self.envelope(),action='edit',query='说明牌',token='same')
        a=self.post('command',**old);b=self.post('command',**old)
        self.assertEqual(a['project']['rev'],b['project']['rev'])
        with self.assertRaises(Problem):self.post('command',**{**old,'query':'新'})
        nextrev=a['project']['rev']
        def change(k):
            try:self.post('command',**{**old,'rev':nextrev,'query':k,'token':k});return 200
            except Problem as e:return e.status
        with ThreadPoolExecutor(2) as pool:self.assertEqual(sorted(pool.map(change,['A','B'])),[200,409])
    def test_09_old_receipt_and_undo_criteria(self):
        g=self.gap();r=intake.safe_bundle(self.req(g),ITEM)
        self.go('edit',query='新要求')
        with self.assertRaises(Problem):self.go('stage',gap=g,bundle=r)
        self.go('undo');self.go('stage',gap=g,bundle=r)
    def test_10_wrong_target_or_digest(self):
        g=self.gap();a=intake.safe_bundle(self.req(g),ITEM)
        for k in ('sha256','node','project','request','basis'):
            with self.assertRaises(Problem):self.go('stage',gap=g,bundle={**a,k:'other'})
        self.assertEqual(self.d['project']['rev'],2)
    def test_11_closed_reopen_undo(self):
        g=self.gap();r=self.stage(g)
        with self.assertRaises(Problem):self.go('approve',gap=g,version='wrong',review=True,why='签收')
        self.approve(g,r);self.assertIsNone(self.d['node']['trial'])
        self.go('returned',gap=g);n=self.go('adopt',why='确认')
        self.assertEqual(n['gaps'][0]['state'],'closed')
        self.assertEqual(self.go('undo')['gaps'][0]['state'],'trial')
        self.assertEqual(self.go('undo')['gaps'][0]['state'],'returned')
        self.go('returned',gap=g);self.go('adopt',why='确认');self.go('reopen',gap=g,why='改用途')
        self.assertEqual(self.d['node']['choice']['resource']['name'],ITEM['name'])
    def test_12_reject_rights_and_missing_proof(self):
        g=self.gap()
        for r in [dict(ITEM,rights='待核'),dict(ITEM,body=''),dict(ITEM,origin=''),dict(ITEM,proof=''),dict(ITEM,url='file:///tmp')]:
            with self.assertRaises(Problem):self.go('stage',gap=g,resource=r)
        self.stage(g);self.go('reject',gap=g,why='改版')
        with self.assertRaises(Problem):self.stage(g)
    def test_13_dedup_and_persistence(self):
        for i in range(2):
            self.create('exhibit','找一张说明牌')
            g=self.gap();r=self.stage(g);self.approve(g,r)
        state=Store(self.store.base)
        with state.tx() as c:self.assertEqual(c.execute('select count(*) from entries where id=?',(r['id'],)).fetchone()[0],1)
        self.assertEqual(state.api('GET','/project',self.envelope())['node']['gaps'][0]['state'],'returned')
    def test_14_intake_hard_conflict_not_added(self):
        self.go('edit',criteria={'width':{'mode':'must','value':'500','op':'le'}})
        g=self.gap();r=self.stage(g)
        with self.assertRaises(Problem):self.approve(g,r)
        with self.assertRaises(Problem):self.get('resource',id=r['id'])
    def test_15_no_cross_scope_or_lead_adoption(self):
        with self.store.tx() as c:
            for id_ in ['seed:port','paper:dode']:
                r=matcher.current(c,id_)
                with self.assertRaises(Problem):self.go('trial',id=id_,version=r['version'])
    def test_16_anchored_notes_and_personal_notes(self):
        papers=self.get('papers')
        self.assertEqual(len(papers),38);self.assertEqual(sum(len(x['notes']) for x in papers),12)
        self.assertEqual(sum(x['pages'] for x in papers),93)
        self.post('note',paper='dode',text='实际使用反例')
        self.assertTrue(any(r['mine']=='实际使用反例' for r in self.get('papers',q='DODE')))
        self.assertEqual(evidence.ris(self.store.bib).count('TY  - '),38)
    def test_17_boundary_match(self):
        idx=matcher.new_index(record(id='tool',name='bagpiper'))
        self.assertFalse(matcher.find_terms([('pipe',4)],idx)[0])
        self.assertTrue(matcher.find_terms([('pipe',4)],matcher.new_index(record(id='tube',name='pipe-fitting')))[0])
    def test_18_imported_source_operability(self):
        for k in ['code','writing']:
            pf=self.get('template',id=k);self.create(k,pf['example'])
            self.use();self.go('adopt',why='本地证据')
            item=self.get('weave',project=self.pid)['items'][0]
            self.assertTrue(item['enabled'] and item['desk']==pf['desk'] and 0<len(item['body'])<=100000)
    def test_19_handoff_origin_and_state(self):
        self.store.hosts={'http://127.0.0.1:5179':['canvas']}
        self.use()
        d=dict(self.envelope(),desk='canvas',origin='http://127.0.0.1:5179')
        with self.assertRaises(Problem):self.post('offer',**{**d,'origin':'https://example.org'})
        r=self.post('offer',**d)
        ack=dict(id=r['id'],origin=d['origin'],desk='canvas',note='收到')
        with self.assertRaises(Problem):self.post('ack',**ack,state='undone')
        for st in ['applied','undone']:self.post('ack',**ack,state=st)
        with self.assertRaises(Problem):self.post('ack',**ack,state='applied')
        self.assertEqual([x['state'] for x in self.get('project',**self.envelope())['receipts']],['undone','applied','offered'])
    def test_20_local_http_rejects_cross_origin(self):
        srv=run.server(self.store,0);thread=threading.Thread(target=srv.serve_forever,daemon=True);thread.start()
        try:
            start='http://127.0.0.1:'+str(srv.server_port)
            channel=urllib.request.build_opener(urllib.request.ProxyHandler({}))
            for x in [{'Host':'example.org'},{'Origin':'https://example.org'},{}]:
                with self.assertRaises(urllib.error.HTTPError) as ctx:
                    channel.open(urllib.request.Request(start+'/api/new',data=b'',headers=x),timeout=3)
                self.assertEqual(ctx.exception.code,403)
            with channel.open(start+'/api/health') as r:self.assertEqual(json.load(r)['app'],'creation-base')
            with self.assertRaises(urllib.error.HTTPError):channel.open(start+'/data/state.sqlite')
        finally:srv.shutdown();srv.server_close()
    def test_21_offline_source_does_not_delete_snapshot(self):
        missing=self.store.base/'discovery.json';conf=self.store.config
        missing.write_text(dump({'box':{'name':'展具'}}),'utf8')
        conf.write_text(dump([dict(kind='polyhaven',name='隔离样本',scope='exhibit',stream='leads',path=str(missing))]),'utf8')
        self.store.refresh('隔离样本')
        missing.write_text('','utf8')
        rep=self.store.refresh('隔离样本')
        self.assertTrue(rep[0][2].startswith('沿用快照'))
        self.assertEqual(self.get('search',stream='leads',q='展具')['count'],1)
    def test_22_only_curated_pattern_reenters_catalog(self):
        self.use();self.go('adopt',why='可用')
        with self.assertRaises(Problem):self.go('publish',resource=ITEM,review=False)
        self.go('publish',resource=ITEM,review=True)
        with self.assertRaises(Problem):self.go('publish',resource=ITEM,review=True)
        self.assertEqual(self.get('search',q='说明牌',source='经验整理')['count'],1)
    def test_23_desks_snapshot_protects_old_choice(self):
        self.use();self.go('adopt',why='合适')
        self.go('edit',query='另一种')
        self.assertTrue(self.d['choice']['stale'])
        with self.assertRaises(Problem):self.go('publish',resource=ITEM,review=True)
        self.go('undo');self.assertFalse(self.d['choice']['stale'])
    def test_24_backups_and_integrity(self):
        for f in [self.store.db,self.store.bib]:
            with closing(read_db(f)) as c:
                self.assertEqual(c.execute('pragma integrity_check').fetchone()[0],'ok')
                self.assertEqual(list(c.execute('pragma foreign_key_check')),[])
    def test_25_trusted_feed_filters_downloads_and_stages(self):
        import http.server
        files={};access=[]
        class Mock(http.server.BaseHTTPRequestHandler):
            def log_message(self,*args):pass
            def do_GET(self):
                access.append(self.path)
                raw=files[self.path]
                self.send_response(200);self.send_header('Content-Length',str(len(raw)))
                self.end_headers();self.wfile.write(raw)
        s=http.server.ThreadingHTTPServer(('127.0.0.1',0),Mock)
        root='http://127.0.0.1:'+str(s.server_port)
        g=self.gap()
        p=ledger.get
        with self.store.tx() as c:doc=ledger.get(c,self.pid)
        n=ledger.node(doc,self.root)
        src=dict(ITEM,name='小型迎宾台')
        url=root+'/component';raw=dump(src).encode()
        row=dict(sha256=digest(raw),url=url,name=src['name'],scope='exhibit',rights=src['rights'])
        feed=dict(format='creation-feed-1',items=[dict(row,scope='other',url=root+'/foreign'),dict(row,rights='未知',url=root+'/unknown'),row])
        files['/manifest']=dump(feed).encode();files['/component']=raw
        provider=dict(name='登记测试源',url=root+'/manifest',sha256=digest(files['/manifest']),files={url:digest(raw)},rights=['本人自编'])
        x=n['gaps'][0]
        threading.Thread(target=s.serve_forever,daemon=True).start()
        try:
            with self.assertRaises(Problem):intake.collect(doc,n,x,provider)
            self.assertFalse(access)
            with self.assertRaises(Problem):intake.collect(doc,n,x,{**provider,'sha256':'a'*64},True)
            intake.collect(doc,n,x,provider,True)
            self.assertEqual(access,['/manifest','/manifest','/component'])
            self.assertEqual(x['state'],'staged')
            self.assertFalse(n['trial'] or n['choice'])
        finally:s.shutdown();s.server_close()
    def test_26_lead_only_is_not_stock(self):
        r=record(name='导览台',id='indexed',access='仅线索',source='测试',roles=['素材'])
        with self.store.tx(True) as c:sources.write(c,r,'leads')
        self.assertEqual(self.results(stream='leads')['count'],1)
        with self.assertRaises(Problem):self.go('trial',id='indexed',version=r['version'])
        self.assertEqual(self.results()['count'],3)
    def test_27_boundary_and_scope_of_access(self):
        with self.assertRaises(Problem):self.get('search',scope='../data')
        with self.assertRaises(Problem):self.post('new',profile='missing',idea='未安装')
        with self.assertRaises(Problem):self.go('edit',criteria={'width':dict(mode='must',op='le',value='10cm')})
        with self.assertRaises(Problem):self.post('suggest',**self.envelope())
        self.assertEqual(self.d['project']['rev'],1)
    def test_28_multiple_projects_independent(self):
        start=self.envelope();self.create('writing','调查开场')
        with self.assertRaises(Problem):self.post('command',project=self.pid,node=start['node'],rev=1,action='lock')
        self.assertFalse(self.get('project',**start)['node']['locked'])
    def test_29_only_retry_explicit_preinference_queue_refusal(self):
        from unittest.mock import patch
        import io,app
        def refusal(msg=b'cpu model slot wait timeout'):
            return urllib.error.HTTPError("http://127.0.0.1:11434",503,'busy',{},io.BytesIO(msg))
        with patch('app.urllib.request.build_opener') as op,patch('app.time.sleep') as sleep:
            poll=op.return_value.open
            poll.side_effect=[refusal(),io.BytesIO(b'{"ok":true}')]
            self.assertEqual(app._local_reply('test'),{'ok':True});sleep.assert_called_once_with(2)
            poll.reset_mock();poll.side_effect=[refusal(b'another problem')]
            with self.assertRaises(urllib.error.HTTPError):app._local_reply('test')
            self.assertEqual(poll.call_count,1)
            poll.reset_mock();poll.side_effect=[refusal(),refusal(),refusal()]
            with self.assertRaises(Problem) as cm:app._local_reply('test')
            self.assertEqual(cm.exception.status,503);self.assertEqual(poll.call_count,3)
    def test_30_multiple_rollouts_on_isolated_copies(self):
        import restore_hosts as rr
        root=Path(self.tmp.name)
        def write(name,s):
            p=root/name;p.write_text(s,'utf8');return p
        a,b,c=[write(z,z) for z in 'abc'];actual=write('tool.js','c')
        def pair(before,after):
            d=dict(backup=str(before),target=str(actual),old=rr.hash_of(before),new=rr.hash_of(after))
            return write(before.name+'.json',dump({'files':[d]}))
        seq=[pair(a,b),pair(b,c)]
        self.assertEqual(rr.restore(seq,False,False),(2,0));self.assertEqual(actual.read_text(),'c')
        write('tool.js','user change')
        self.assertEqual(rr.restore(seq,True,False),(0,1));self.assertEqual(actual.read_text(),'user change')
        write('tool.js','c');write('a','corrupt')
        with self.assertRaises(ValueError):rr.restore(seq,True,False)
        self.assertEqual(actual.read_text(),'c')
        write('a','a')
        self.assertEqual(rr.restore(seq,True,False),(2,0));self.assertEqual(actual.read_text(),'a')
    def offer_for_test(self):
        self.store.hosts={'http://127.0.0.1:5179':['canvas']}
        self.use()
        d=dict(self.envelope(),desk='canvas',origin='http://127.0.0.1:5179',target='甲项目 · 第一页')
        r=self.post('offer',**d)
        return dict(id=r['id'],origin=d['origin'],desk='canvas',note='收到')
    def test_31_export_has_a_separate_meaning(self):
        x=self.offer_for_test()
        for state in ['applied','exported','saved','undone']:
            self.post('ack',**x,state=state)
            self.post('ack',**x,state=state)
        self.at(self.root)
        self.assertEqual(len(self.d['receipts']),5)
        self.assertEqual(self.d['destinations']['trial'][0]['target'],'甲项目 · 第一页')
        self.go('adopt',why='保留独立副本')
        self.assertEqual(self.d['destinations']['choice'][0]['state'],'undone')
        with self.assertRaises(Problem):self.post('ack',**x,state='saved')
    def test_32_different_patch_does_not_inherit_a_receipt(self):
        x=self.offer_for_test()
        self.post('ack',**x,state='saved');self.at(self.root)
        self.assertTrue(self.d['destinations']['trial'])
        self.go('adjust',patch='改成本地新版本')
        self.assertFalse(self.d['destinations']['trial'])
        self.go('adjust',patch='')
        self.assertTrue(self.d['destinations']['trial'])
        self.go('cancel',why='重新选同一件');self.use()
        self.assertFalse(self.d['destinations']['trial'])
    def test_33_state_compatibility_with_v1(self):
        x=self.offer_for_test()
        self.post('ack',**x,state='applied')
        with self.store.tx(True) as c:
            for name in ['transfer_meta','jobs']:c.execute('drop table '+name)
        store=Store(self.store.base)
        state=store.api('GET','/project',self.envelope())
        self.assertEqual(state['node'],self.d['node'])
        self.assertEqual(state['receipts'][0]['state'],'applied')
        self.assertFalse(state['destinations']['trial'])
        self.assertEqual(state['jobs'],{})
    def test_34_resume_failed_acquisition(self):
        from unittest.mock import patch
        g=self.gap();d=dict(self.envelope(),gap=g)
        def fail(p,n,g,step):
            step('从缓存核对文件');raise Problem('校验失败',422)
        with patch.object(self.store.collector,'acquire',fail):
            for i in [1,2]:
                with self.assertRaises(Problem):self.post('acquire',**d)
                job=self.get('progress',**d)['jobs'][g]
                self.assertEqual((job['attempt'],job['state'],job['error'],job['stage']),(i,'failed','校验失败','从缓存核对文件'))
                self.assertEqual(self.get('inbox')[0]['job'],job)
                self.assertEqual(len(self.get('inbox')),1)
        self.assertEqual(self.get('project',**d)['project']['rev'],d['rev'])
    def test_35_interrupt_and_duplicate_requests(self):
        import jobs
        with self.store.tx(True) as c:
            p=ledger.get(c,self.pid);n=ledger.node(p,self.root)
            j=jobs.Job(self.store,c,p,n,'coach','等待本机')
        with self.assertRaises(Problem):self.post('suggest',**self.envelope())
        self.assertEqual(self.get('progress',**self.envelope())['jobs']['coach']['attempt'],1)
        with self.store.tx(True) as c:jobs.restart(c)
        self.assertEqual(self.get('progress',**self.envelope())['jobs']['coach']['state'],'failed')
        with self.assertRaises(Problem):j.step('过期响应')
    def test_36_delayed_coach_does_not_change_requirements(self):
        import jobs
        with self.store.tx(True) as c:
            p=ledger.get(c,self.pid);n=ledger.node(p,self.root)
            j=jobs.Job(self.store,c,p,n,'coach','排队')
        self.go('edit',query='展馆新条件')
        with self.store.tx(True) as c:j.save(c,'ready','迟到',answer={'tip':'旧建议'})
        self.assertEqual(self.get('progress',**self.envelope())['jobs'],{})
        self.assertEqual(self.get('project',**self.envelope())['node']['query'],'展馆新条件')
    def test_37_reload_and_same_project_id(self):
        from unittest.mock import patch
        d=self.envelope();out={'tip':'核对展台','term':'展台','parts':['说明牌'],'epoch':self.d['node']['epoch'],'project':self.pid,'node':self.root}
        with patch('app.suggest',return_value=out) as fn:
            self.post('suggest',**d)
            for i in range(2):
                state=self.get('project',**d)
                self.assertEqual(state['jobs']['coach']['result'],out)
                self.assertEqual(state['project']['rev'],d['rev'])
            self.assertEqual(fn.call_count,1)
    def test_38_late_collection_never_overwrites_the_next_version(self):
        from unittest.mock import patch
        g=self.gap();d=dict(self.envelope(),gap=g)
        def late(p,n,t,step):
            step('检查模型')
            self.go('withdraw',gap=g,why='需求已撤回')
            return {},{}
        with patch.object(self.store.collector,'acquire',late):
            with self.assertRaises(Problem):self.post('acquire',**d)
        p=self.get('project',**d)
        self.assertEqual(p['node']['gaps'][0]['state'],'withdrawn')
        self.assertEqual(p['jobs'][g]['state'],'failed')
    def test_39_cross_desk_and_expired(self):
        x=self.offer_for_test()
        self.store.hosts[x['origin']].append('code')
        with self.assertRaises(Problem):self.post('ack',**{**x,'desk':'code'},state='saved')
        with self.store.tx(True) as c:c.execute("update transfers set expires='2000-01-01'")
        with self.assertRaises(Problem):self.post('ack',**x,state='saved')
        self.assertEqual(self.get('project',**self.envelope())['destinations']['trial'][0]['state'],'expired')
    def test_40_tools_are_not_models(self):
        for profile,term in [('scene','卷帘门'),('writing','悬疑开场'),('code','配置读取')]:
            self.create(profile,term)
            found=self.results(role='工具',q=term)
            self.assertGreaterEqual(found['count'],1)
            self.assertTrue(all('素材' not in x['resource']['roles'] for x in found['items'] if x['resource']['id'].startswith('bench:')))
        self.create('scene','卷帘门')
        self.assertEqual(self.results(q='卷帘门')['count'],0)

    def test_41_catalog_return_is_bound_to_version_and_gap(self):
        self.create('scene','舱门')
        g=self.gap()
        r=record(id='model:demo',scope='scene',name='推拉门',rights='程序示例',proof='静态模型')
        with self.store.tx(True) as c:sources.write(c,r)
        def stage(version):
            return self.go('stage',gap=g,catalogId=r['id'],version=version)
        with self.assertRaises(Problem):stage('invalid')
        stage(r['version'])
        self.go('reject',gap=g,why='需要新版')
        with self.assertRaises(Problem):stage(r['version'])
        r=record(**{**r,'stamp':'v2'})
        with self.store.tx(True) as c:sources.write(c,r)
        stage(r['version'])
        with self.store.tx(True) as c:sources.write(c,record(**{**r,'name':'新版推拉门'}))
        with self.assertRaises(Problem):self.go('approve',gap=g,review=True,why='核验',version=r['version'])
        with self.store.tx(True) as c:c.execute('delete from entries where id=?',(r['id'],))
        with self.assertRaises(Problem):self.go('approve',gap=g,review=True,why='核验',version=r['version'])

if __name__=='__main__':unittest.main(verbosity=2)
