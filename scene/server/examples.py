"""Build local previews from code-generated geometry, never from the user's files."""
from catalog import APP, obj_icon
from PIL import Image, ImageDraw
import shutil


def prepare():
    dist = APP / 'dist'
    folder = dist / 'kit'
    folder.mkdir(exist_ok=True)
    if not (dist/'library/library.json').is_file():
        raise SystemExit('请先在 scene 目录执行 npm ci 和 npm run build')
    for src in (dist / 'library').glob('*.obj'):
        target = src.with_suffix('.png')
        if not target.exists() or src.stat().st_mtime > target.stat().st_mtime:
            obj_icon(src).resize((208, 208)).save(target)
        shutil.copyfile(target, folder / target.name)
    for i, key in enumerate('deck mast beacon box crate drum rail sphere mast column portal tube pipe box wall box pad cone hex'.split()):
        shutil.copyfile(folder / (key+'.png'), folder / ('s_'+str(i)+'.png'))
    for name, key in zip('quay single port harbor tower rig empty legacy'.split(), 'bridge deck portal mast column tube plate box'.split()):
        shutil.copyfile(folder / (key+'.png'), folder / ('example-'+name+'.png'))
    canvas = Image.new('RGB', (960, 600), '#d2e1df')
    pen = ImageDraw.Draw(canvas)
    for x in range(0,960,40):
        pen.line((x,0,x,600),fill='#aec7c6')
    for y in range(0,600,40):
        pen.line((0,y,960,y),fill='#aec7c6')
    canvas.save(dist / 'quay.png')
    canvas=Image.new('RGB',(900,680),'white')
    pen=ImageDraw.Draw(canvas)
    pen.polygon([(120,330),(360,260),(420,80),(480,80),(540,260),(780,330),(540,400),(480,580),(420,580),(360,400)],fill='#25405a')
    pen.ellipse((375,255,525,405), fill='#91d4cc')
    canvas.save(dist / 'shape.png')
