"""Run inside Blender. Make a separate usable edition only if the missing file serves the world alone."""
import bpy,sys,json,hashlib,math
from pathlib import Path
dst=Path(sys.argv[-1]).resolve()
source=dst/'original.blend';adapted=dst/'source.blend'
def load(f):
    bpy.ops.wm.open_mainfile(filepath=str(f),load_ui=False,use_scripts=False)
    assert not bpy.context.preferences.filepaths.use_scripts_auto_execute and not bpy.data.libraries
def fingerprint():
    h=hashlib.sha256()
    for ob in sorted(bpy.data.objects,key=lambda o:o.name):
        if ob.type!='MESH':continue
        h.update(repr((ob.name,[tuple(v) for v in ob.matrix_world],[(m.material.name if m.material else '') for m in ob.material_slots])).encode())
        for v in ob.data.vertices:h.update(repr(tuple(v.co)).encode())
        for f in ob.data.polygons:h.update(repr((tuple(f.vertices),f.material_index)).encode())
    return h.hexdigest()
def validate_maps():
    maps={}
    for m in bpy.data.materials:
        if not m.node_tree:continue
        for node in m.node_tree.nodes:
            img=getattr(node,'image',None)
            if not img:continue
            assert img.source=='FILE'
            if not img.packed_file:
                file=Path(bpy.path.abspath(img.filepath)).resolve()
                assert file.is_relative_to(dst) and file.is_file()
            assert img.size[0]>0 and img.size[1]>0 and len(img.pixels)>0 and math.isfinite(img.pixels[0])
            maps[img.name]=(tuple(img.size),img.colorspace_settings.name)
    assert maps
    return maps
load(source)
before=fingerprint();maps=validate_maps()
missing=[]
for img in bpy.data.images:
    if img.source!='FILE' or img.packed_file or not img.filepath:continue
    p=Path(bpy.path.abspath(img.filepath)).resolve()
    if p.is_relative_to(dst) and p.is_file():continue
    owners=bpy.data.user_map(subset=[img])[img]
    assert owners and all(isinstance(o,bpy.types.World) for o in owners),'missing dependency is not exclusively used for world lighting'
    nodes=[n for o in owners for n in o.node_tree.nodes if getattr(n,'image',None)==img]
    assert nodes and len(nodes)==img.users and all(n.type=='TEX_ENVIRONMENT' for n in nodes)
    missing.append((img,nodes))
assert missing,'no isolated world issue'
notes=[]
for img,nodes in missing:
    notes.append(img.name)
    for n in nodes:
        tree=n.id_data
        targets=[l.to_socket for l in n.outputs['Color'].links]
        for target in targets:
            assert target.type=='RGBA'
            target.default_value=(.45,.45,.45,1.)
        tree.nodes.remove(n)
    assert img.users==0
    bpy.data.images.remove(img)
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(adapted),compress=True,check_existing=False)
load(adapted)
assert before==fingerprint() and maps==validate_maps()
for im in bpy.data.images:
    if im.source=='FILE' and not im.packed_file and im.filepath:
        actual=Path(bpy.path.abspath(im.filepath)).resolve()
        assert actual.is_relative_to(dst) and actual.is_file()
result={'missing_world':notes,'method':'仅在可用副本改为中性环境光，未还原原始环境贴图','preserved_mesh_signature':before,'maps':maps}
(dst/'world-review.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),'utf8')
print('LOCAL_WORLD_CHECK',len(notes),len(maps),before)

