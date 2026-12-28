"""Bibliography and mechanism index. A shareable build excludes local page text."""
from common import *
from contextlib import closing

def build(path, private=None):
    entries=load(ROOT/'catalog/papers.json')
    fn=Path(path); tmp=fn.with_name(fn.name+'.'+uid())
    anchors=set()
    with closing(database(tmp)) as c:
        c.executescript("""
        create table papers(id text primary key,title text,authors text,year int,topic text,citation text,url text unique,index_url text,recorded text,short text,sha256 text,pages int,text_indexed int);
        create table principles(stage text primary key,paper text references papers(id),page int,title text,finding text,application text,limitation text,anchor text);
        create table pages(paper text references papers(id),page int,body text,primary key(paper,page));
        create virtual table text_fts using fts5(paper unindexed,page unindexed,body,tokenize='unicode61 remove_diacritics 2');
        create view evidence as select s.*,p.authors,p.year,p.title paper_title,p.url||'#page='||s.page link from principles s join papers p on s.paper=p.id;
        """)
        for r in entries:
            slug=r['id']; pages=[]
            if private and r.get('sha256'):
                pdf=Path(private)/(slug+'.pdf')
                if pdf.is_file():
                    need(digest(pdf.read_bytes())==r['sha256'],'PDF 校验失败 '+slug)
                    doc=load(pdf.with_suffix('.json'))
                    pages=doc['pages']
                    need(doc['sha256']==r['sha256'] and len(pages)==r['pages'] and doc['url']==r['url'],'页索引不匹配 '+slug)
            c.execute('insert into papers values(?,?,?,?,?,?,?,?,?,?,?,?,?)',
                      (slug,r['title'],r['authors'],r['year'],r['topic'],r['citation'],r['url'],r['indexURL'],r['recorded'],r.get('short',''),r.get('sha256',''),r.get('pages',0),int(bool(pages))))
            for s in r['notes']:
                need(s['stage'] not in anchors and 1<=s['page']<=r['pages'],'页码或行为标识错误')
                anchors.add(s['stage'])
                if pages: need(clean(s['anchor']) in clean(pages[s['page']-1]),'原文对照失败 '+slug)
                c.execute('insert into principles values(?,?,?,?,?,?,?,?)',(s['stage'],slug,s['page'],s['title'],s['finding'],s['application'],s['limit'],s['anchor']))
            for n,t in enumerate(pages,1):
                c.execute('insert into pages values(?,?,?)',(slug,n,t))
                c.execute('insert into text_fts values(?,?,?)',(slug,n,t))
        c.execute('pragma user_version=1')
        c.commit()
        need(c.execute('pragma integrity_check').fetchone()[0]=='ok','论文库校验失败')
    os.replace(tmp,fn)
    return stats(fn)
def stats(path):
    with closing(read_db(path)) as c:
        return dict(total=c.execute('select count(*) from papers').fetchone()[0],
          checked=c.execute("select count(*) from papers where sha256<>''").fetchone()[0],
          indexed=c.execute('select sum(text_indexed) from papers').fetchone()[0],
          pages=c.execute('select count(*) from pages').fetchone()[0],
          notes=c.execute('select count(*) from principles').fetchone()[0])
def find(path,q=''):
    q=clean(q)
    with closing(read_db(path)) as c:
        items=many(c,'select * from papers order by length(short)>0 desc,year asc')
        notes=many(c,'select * from evidence order by page')
        hits={}
        words=re.findall(r'[a-z0-9]{2,}',q)[:8]
        if words:
            for row in c.execute('select paper,page from text_fts where text_fts match ? order by rank',(' AND '.join('"'+w+'"' for w in words),)):
                hits.setdefault(row[0],[]).append(int(row[1]))
        result=[]
        for item in items:
            item['notes']=[n for n in notes if n['paper']==item['id']]
            search=clean(' '.join(str(x) for x in item.values()))
            item['hits']=hits.get(item['id'],[])
            if not q or (all(w in search for w in q.split()) or item['hits']): result.append(item)
        return result
def as_records(path):
    for p in find(path):
        terms=[p['topic'],p['authors'],str(p['year']),p['short']]+[s['title'] for s in p['notes']]
        yield record(id='paper:'+p['id'],name=p['short'] or p['title'],origin=p['citation'],tags=terms,roles=['参考'],source='论文库',
                     body=p['title']+'\n'+'\n'.join(s['application'] for s in p['notes']),url=p['url'],rights='书目与本地研读笔记',access='仅线索',
                     proof='有原文页码' if p['short'] else '待核书目',stamp=p['sha256'])
def ris(path):
    rows=[]
    for p in find(path):
        rows+=['TY  - GEN','ID  - '+p['id'],'TI  - '+p['title']]
        authors=re.split(r'\s*(?:,?\s*&|(?<=\.),)\s*',p['authors'])
        rows+=['AU  - '+s.strip(' ,') for s in authors if s.strip(' ,')]
        rows+=['PY  - '+str(p['year']),'UR  - '+p['url'],'KW  - '+p['topic'],'N1  - '+p['citation']]
        for n in p['notes']: rows.append('N1  - PDF p.'+str(n['page'])+' '+n['finding']+' 本机应用建议：'+n['application']+' 限制：'+n['limitation'])
        rows+=['ER  - ','']
    return '\r\n'.join(rows)
if __name__=='__main__':
    import argparse
    ap=argparse.ArgumentParser();ap.add_argument('output');ap.add_argument('--library')
    o=ap.parse_args(); print(build(o.output,o.library))
    Path(o.output).with_suffix('.ris').write_text(ris(o.output),'utf8')

