"""A single resumable status per branch/operation. No application text in the progress log."""
from common import *

def init(c):
    c.execute("""create table if not exists jobs(
      project text,node text,scope text,token text,state text,stage text,error text,attempt int,
      started text,at text,basis text,details text,answer text,
      primary key(project,node,scope))""")

def restart(c):
    # Called only by the HTTP server, after binding the listening port.
    c.execute("update jobs set state='failed',error=?,at=? where state='running'",
              ('服务已重启，本次未完成。可在原处重试。',now()))

def visible(row,answer=False):
    if not row:return None
    j={k:row[k] for k in ('scope','state','stage','error','attempt','started','at')}
    j['steps']=json.loads(row['details'])
    if answer and row['answer']:j['result']=json.loads(row['answer'])
    return j

def rows(c,p,n):
    return {r['scope']:visible(r,True) for r in c.execute(
        'select * from jobs where project=? and node=?',(p['id'],n['id']))
        if r['scope']!='coach' or r['basis']==n['epoch']}

class Job:
    def __init__(self,store,c,p,n,scope,stage):
        self.tx=store.tx;self.token=uid('j')
        self.where=(p['id'],n['id'],scope)
        old=c.execute("select * from jobs where project=? and node=? and scope=?",self.where).fetchone()
        need(not old or old['state']!='running','该项正在处理，回到原处即可查看进度。',409)
        at=now()
        self.notes=[stage]
        c.execute('insert or replace into jobs values(?,?,?,?,?,?,?,?,?,?,?,?,?)',
            (*self.where,self.token,'running',stage,'',1+(old['attempt'] if old else 0),at,at,n['epoch'],dump(self.notes),''))
    def save(self,c,status,stage,error='',answer=None):
        if self.notes[-1]!=stage:self.notes.append(stage)
        cur=c.execute("""update jobs set state=?,stage=?,error=?,at=?,details=?,answer=?
          where project=? and node=? and scope=? and token=? and state='running'""",
          (status,stage,error[:250],now(),dump(self.notes[-16:]),dump(answer) if answer else '',*self.where,self.token))
        need(cur.rowcount==1,'本次任务已失效，请重新查看进度。',409)
    def step(self,text):
        with self.tx(True) as c:self.save(c,'running',text)
    def fail(self,exc):
        msg=str(exc) if isinstance(exc,Problem) else '本机处理未完成，请核对服务与文件后重试。'
        with self.tx(True) as c:self.save(c,'failed',self.notes[-1],msg)

