"""Recovery adapter. Keep the provider file intact and run the original preview validator against the derived copy."""
from common import *
import subprocess,shutil
def restore(job,row,net):
    from shicang import render
    from shicang.model import validate
    from shicang.storage import Problem as Failed, sha
    from PIL import Image,ImageStat
    sid=row['id'];orig=job/'assets'/sid
    need(row['fmt']=='poly' and (orig/'source.blend').exists() and (orig/'model.glb').exists(),'原件不完整，不能生成可用副本',422)
    cached=net.root/sid/'native'/'source.blend'
    need(sha(cached)==sha(orig/'source.blend'),'发行方原件与暂存件不一致',422)
    dest=job/'derived'/sid
    if (dest/'check.json').exists():
        proof=load(dest/'check.json')
        need(all(sha(dest/k)==proof[v] for k,v in {'source.blend':'native_sha256','model.glb':'sha256','preview.png':'preview_sha256','original.blend':'original_sha256'}.items()),'已有派生件校验不一致')
        return proof,dest
    work=job/('inspect-'+uid())/sid
    work.mkdir(parents=True)
    for f in ['model.glb','LICENSE.md']:shutil.copyfile(orig/f,work/f)
    shutil.copyfile(cached,work/'original.blend')
    shutil.copytree(orig/'textures',work/'textures')
    before=validate(work/'model.glb',row)
    def run(script,part):
        cmd=[str(render.BLENDER),'--background','--factory-startup','--offline-mode','--disable-autoexec','--threads','2',
             '--python-exit-code','17','--python',str(script),'--',str(work)]
        res=subprocess.run(cmd,cwd=work,timeout=240,capture_output=True,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0),
          env={**os.environ,'TEMP':str(job/'tmp'),'TMP':str(job/'tmp')})
        output=(res.stdout+b'\n'+res.stderr).decode('utf8','replace')
        (job/'evidence'/(sid+'-'+part+'.log')).write_text(output,'utf8')
        if res.returncode:raise Failed('未通过原生依赖检查，保留为待审线索')
        return output
    run(ROOT/'local_world.py','world')
    raw=run(Path(render.__file__).parent/'preview_blender.py','derived')
    verified=json.loads(next(x.split('LOCAL_ASSET_CHECK ',1)[1]for x in raw.splitlines() if x.startswith('LOCAL_ASSET_CHECK ')))
    need(verified.get('native_meshes') and not verified.get('native_libraries'),'可编辑工程未通过交叉检查',422)
    with Image.open(work/'preview.png') as im:
        need(im.size==(480,480) and max(ImageStat.Stat(im.convert('RGB')).stddev)>2,'预览没有可辨内容')
    need(before==validate(work/'model.glb',row) and sha(work/'original.blend')==sha(cached),'模型或原生件变化，拒收')
    world=load(work/'world-review.json')
    proof={**before,'blender':verified,'preview_sha256':sha(work/'preview.png'),'original_sha256':sha(cached),
       'native_sha256':sha(work/'source.blend'),'world':world}
    meta=dict(provider_id=sid,name=row['title'],cn=row['cn'],series=row['provider'],author=row['author'],license=row['license'],source=row['source'],
        desc='保留发行原件 original.blend。可用副本 source.blend 仅调整缺失环境贴图的世界背景。',source_file=row['url'],
        tags=[row['topic'],row['provider'],'静态道具','环境光待复核'],acquisition_sha256=before['sha256'])
    for k,x in [('check.json',proof),('meta.json',meta)]: (work/k).write_text(dump(x),'utf8')
    dest.parent.mkdir(exist_ok=True,parents=True);work.rename(dest)
    return proof,dest

