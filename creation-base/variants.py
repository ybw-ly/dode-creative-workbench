"""Build a single placement from an unambiguous, verified sibling-material set. Keep all original options."""
from common import *
import subprocess,shutil
def placement(job,row,src,proof,tool):
    from shicang import render
    from shicang.model import validate
    from shicang.storage import sha
    from PIL import Image,ImageStat
    sid=row['id'];dest=job/'placements'/sid
    if (dest/'check.json').is_file():
        saved=load(dest/'check.json')
        need(saved['variant']['format']['hash']==proof['sha256'] and sha(dest/'model.glb')==saved['sha256'] and sha(dest/'source.blend')==saved['native_sha256'] and sha(dest/'preview.png')==saved['preview_sha256'],'派生件版本不一致，未复用')
        return dest,saved
    work=job/('edition-'+uid())/sid;work.mkdir(parents=True)
    cmd=[tool['node'],str(ROOT/'asset-tools/variant.cjs'),str(src/'model.glb'),str(work/'model.glb'),row['slug']]
    res=subprocess.run(cmd,capture_output=True,timeout=70,cwd=work,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
    need(not res.returncode,'模型未通过 glTF 结构或子件一致性验证',422)
    status=json.loads(res.stdout)
    need(status['format']['hash']==proof['sha256'],'原件与结构检查不一致')
    if not status['split']:return src,dict(proof,variant=status)
    for k in ('LICENSE.md','meta.json','source.blend','original.blend','world-review.json'):
        if (src/k).is_file():shutil.copy2(src/k,work/k)
    if (src/'textures').exists():shutil.copytree(src/'textures',work/'textures')
    shutil.copy2(src/'model.glb',work/'variants.glb')
    shutil.copy2(src/'preview.png',work/'variants.png')
    meta=load(work/'meta.json')
    cmd=[str(render.BLENDER),'--background','--factory-startup','--offline-mode','--disable-autoexec','--threads','2',
         '--python-exit-code','17','--python',str(Path(render.__file__).parent/'preview_blender.py'),'--',str(work)]
    res=subprocess.run(cmd,cwd=work,timeout=240,capture_output=True,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0),env={**os.environ,'TEMP':str(job/'tmp'),'TMP':str(job/'tmp')})
    output=(res.stdout+b'\n'+res.stderr).decode('utf8','replace')
    (job/'evidence'/(sid+'-placement.log')).write_text(output,'utf8')
    need(res.returncode==0 and 'LOCAL_ASSET_CHECK ' in output,'单件预览复核失败',422)
    verify=json.loads(next(t.split('LOCAL_ASSET_CHECK ',1)[1] for t in output.splitlines() if t.startswith('LOCAL_ASSET_CHECK ')))
    checked=validate(work/'model.glb',row)
    need(checked['sha256']==status['derived']['hash'] and checked['meshes']==1 and sha(work/'source.blend')==proof['native_sha256'],'派生网格复核失败',422)
    with Image.open(work/'preview.png') as im:
        need(im.size==(480,480) and max(ImageStat.Stat(im.convert('RGB')).stddev)>2,'单件预览未通过')
    checked={**proof,**checked,'variant':status,'preview_sha256':sha(work/'preview.png'),'blender':verify}
    meta.update(acquisition_sha256=checked['sha256'],original_bundle=proof['sha256'],primary=status['primary'])
    (work/'check.json').write_text(dump(checked),'utf8');(work/'meta.json').write_text(dump(meta),'utf8')
    dest.parent.mkdir(exist_ok=True,parents=True);work.rename(dest)
    return dest,checked

