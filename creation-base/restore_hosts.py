"""Restore only changed host files that still match the recorded deployed version."""
from pathlib import Path
import argparse,json,hashlib,shutil,os,uuid
ROOT=Path(__file__).resolve().parent
def hash_of(p):return hashlib.sha256(p.read_bytes()).hexdigest() if p.is_file() else None
def restore(index,confirm=False,verbose=True):
    """A list of manifests is replayed newest first. A dry run projects each change."""
    items=list(index) if isinstance(index,(list,tuple)) else [index]
    if not items:raise ValueError('未发现本机接入备份')
    rows=[r for f in items for r in json.loads(Path(f).read_text('utf8'))['files']]
    undone=0;skipped=0;shadow={};guard=set();plan=[]
    for r in reversed(rows):
        dest=Path(r['target']);source=Path(r['backup']) if r.get('backup') else None
        if dest in guard:continue
        current=shadow[dest] if dest in shadow else hash_of(dest)
        if current!=r['new']:
            if current!=r['old']:
                guard.add(dest);skipped+=1
                if verbose:print('保持用户新版本',dest)
            continue
        if source:
            if hash_of(source)!=r['old']:raise ValueError('备份摘要不符 '+str(source))
            shadow[dest]=r['old']
            plan.append((dest,source,r))
            undone+=1
        elif verbose:
            print('保留不再被引用的独立文件',dest.name)
    for dest,source,r in plan:
        if verbose:print('还原' if confirm else '可还原',dest)
        if confirm:
            if hash_of(dest)!=r['new']:raise ValueError('文件已在检查期间改变 '+str(dest))
            t=dest.with_name(dest.name+'.recover-'+uuid.uuid4().hex)
            shutil.copy2(source,t)
            if hash_of(t)!=r['old']:raise ValueError('备份已改变 '+str(source))
            os.replace(t,dest)
            if hash_of(dest)!=r['old']:raise ValueError('恢复后校验失败')
    if verbose:print('可还原步骤',undone,'对应原文件',len(shadow),'跳过已变动文件',skipped)
    return undone,skipped
if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('manifest',type=Path,nargs='?')
    p.add_argument('--restore',action='store_true',help='执行还原，不带此参数只检查')
    args=p.parse_args();m=args.manifest or sorted((ROOT/'backups').glob('*/manifest.json'))
    restore(m,args.restore)

