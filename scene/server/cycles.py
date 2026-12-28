"""Runs inside local Blender. Coordinates are the static GLB frame in Y up."""
import bpy,math,sys,json,os,time
from mathutils import Vector,Matrix
from pathlib import Path
folder=Path(sys.argv[sys.argv.index('--')+1])
job=json.loads((folder/'制作单.json').read_text('utf8'))
def status(v):
 print(v,flush=True)
 (folder/'progress.txt').write_text(v,encoding='utf8')
def rgba(s):
 def linear(i):
  a=int(s[i:i+2],16)/255
  return a/12.92 if a<=.04045 else ((a+.055)/1.055)**2.4
 return (linear(1),linear(3),linear(5),1)
def loc(p):return Vector((p[0],-p[2],p[1]))
def shader_node(tree,name,x,y,label=''):
 n=tree.nodes.new(name);n.location=(x,y)
 if label:n.label=label
 return n
def material(role):
 c=rgba(job['colors'][role])
 m=bpy.data.materials.new('STUDIO / '+role)
 m.use_nodes=True;m.diffuse_color=c
 nt=m.node_tree;nt.nodes.clear();link=nt.links.new
 out=shader_node(nt,'ShaderNodeOutputMaterial',570,150)
 bs=shader_node(nt,'ShaderNodeBsdfPrincipled',240,140,role)
 link(bs.outputs[0],out.inputs[0])
 clay=job['style']=='clay';lit=role=='light'and not clay
 metal={'rail':.57,'trim':.66,'base':.22,'black':.23,'oxide':.41,'pool':.49,'light':.08}.get(role,.06)
 rough={'trim':.31,'pool':.22,'rail':.38,'stone':.78,'oxide':.57,'black':.47}.get(role,.51)
 bs.inputs['Metallic'].default_value=0 if clay else metal
 bs.inputs['Roughness'].default_value=.78 if clay else rough
 bs.inputs['Base Color'].default_value=c
 if lit:
  bs.inputs['Emission Color'].default_value=c;bs.inputs['Emission Strength'].default_value=2.55
 elif not clay and job.get('finish',True):
  # World coordinates keep the scale of the patina independent of per-object UV islands.
  geo=shader_node(nt,'ShaderNodeNewGeometry',-1110,75,'同一格尺')
  for big in (True,False):
   y=340 if big else -100
   noise=shader_node(nt,'ShaderNodeTexNoise',-890,y,'色差'if big else '颗粒')
   noise.inputs['Scale'].default_value=(1.5 if role!='pool'else 1.9) if big else (8 if role=='pool'else 42)
   noise.inputs['Detail'].default_value=4. if big else 2.
   noise.inputs['Roughness'].default_value=.62;link(geo.outputs['Position'],noise.inputs['Vector'])
   if big:
    ramp=shader_node(nt,'ShaderNodeValToRGB',-540,y,'磨耗幅度')
    a,b=ramp.color_ramp.elements;a.position=.26;b.position=.72
    a.color=tuple(q*.70 for q in c[:3])+(1,)
    b.color=tuple(min(1.,q*1.13+.009)for q in c[:3])+(1,)
    link(noise.outputs['Fac'],ramp.inputs[0]);link(ramp.outputs['Color'],bs.inputs['Base Color'])
   else:
    bump=shader_node(nt,'ShaderNodeBump',-155,-186,'微表面')
    bump.inputs['Distance'].default_value=.042 if role=='pool'else .004
    bump.inputs['Strength'].default_value=.26 if role=='stone'else .16
    link(noise.outputs['Fac'],bump.inputs['Height']);link(bump.outputs['Normal'],bs.inputs['Normal'])
    rr=shader_node(nt,'ShaderNodeMapRange',-492,-70,'统一粗糙度')
    rr.inputs[3].default_value=max(.04,rough-.21);rr.inputs[4].default_value=rough+.14
    link(noise.outputs['Fac'],rr.inputs[0]);link(rr.outputs[0],bs.inputs['Roughness'])
 return m
status('读取白模和分件')
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
sc.render.engine='CYCLES'
sc.render.threads_mode='FIXED';sc.render.threads=6
sc.cycles.device='CPU';sc.cycles.samples=job['samples'];sc.cycles.use_denoising=True
sc.cycles.use_adaptive_sampling=True;sc.cycles.max_bounces=4;sc.cycles.diffuse_bounces=2;sc.cycles.glossy_bounces=2
sc.cycles.sample_clamp_indirect=4.
sc.render.resolution_x=job['width'];sc.render.resolution_y=job['height'];sc.render.resolution_percentage=100
sc.render.image_settings.file_format='PNG';sc.render.image_settings.color_mode='RGBA'
sc.render.film_transparent=bool(job.get('alpha',False))
sc.render.filepath=str(folder/'统一渲染.png')
sc.view_settings.view_transform='AgX'
sc.view_settings.exposure=-1.26
if 'AgX - Medium High Contrast' in [e.name for e in bpy.types.ColorManagedViewSettings.bl_rna.properties['look'].enum_items]:sc.view_settings.look='AgX - Medium High Contrast'
try:sc.view_settings.look='AgX - Medium High Contrast'
except (TypeError,ValueError):pass
bpy.ops.import_scene.gltf(filepath=str(folder/'搭景.glb'),import_pack_images=True)
status('建立统一材质、灯光和相机')
surface={k:material(k)for k in job['colors']if k!='bg'}
def resolveMaterial(role):
 if role.startswith('surface_') and job['style']!='clay':
  key=role.split('_')[1]
  palette={'orange':'oxide','honey':'trim','iron':'rail','mint':'light','teal':'pool','rubber':'black'}
  role=palette.get(key,key)
 return surface.get(role,surface['base'])
seen=set()
for ob in list(sc.objects):
 if ob.type!='MESH' or ob.data in seen:continue
 seen.add(ob.data)
 if not ob.data.materials:ob.data.materials.append(surface['base'])
 for j,old in enumerate(ob.data.materials):
  role=old.name.split('.')[0].replace('BM_','')if old else'base'
  ob.data.materials[j]=resolveMaterial(role)
assert seen,'no meshes'
cam=job['camera'];target=loc(cam['target'])
rad=max(.35,job['radius'])
cd=bpy.data.cameras.new('场景机位')
co=bpy.data.objects.new('场景机位',cd);sc.collection.objects.link(co)
mat=Matrix([cam['world'][i:i+4]for i in range(0,16,4)]).transposed()
co.matrix_world=Matrix.Rotation(math.pi*.5,4,'X')@mat
cd.clip_start=.004;cd.clip_end=5000
if cam['type']=='ortho':
 cd.type='ORTHO';cd.sensor_fit='HORIZONTAL';cd.ortho_scale=cam['span']*job['width']/job['height']
else:
 cd.type='PERSP';cd.sensor_fit='VERTICAL';cd.lens=cd.sensor_height/(2*math.tan(math.radians(cam['fov'])/2))
sc.camera=co
world=bpy.data.worlds.new('环境');sc.world=world;world.use_nodes=True
nt=world.node_tree;nt.nodes.clear();link=nt.links.new
out=shader_node(nt,'ShaderNodeOutputWorld',500,60)
bg=shader_node(nt,'ShaderNodeBackground',-180,80)
bg.inputs[0].default_value=(.46,.54,.66,1.);bg.inputs[1].default_value=.59
vis=shader_node(nt,'ShaderNodeBackground',-180,-125)
vis.inputs[0].default_value=rgba(job['colors']['bg'])
path=shader_node(nt,'ShaderNodeLightPath',-195,440)
mix=shader_node(nt,'ShaderNodeMixShader',225,80)
link(path.outputs['Is Camera Ray'],mix.inputs[0]);link(bg.outputs[0],mix.inputs[1]);link(vis.outputs[0],mix.inputs[2]);link(mix.outputs[0],out.inputs['Surface'])
def area(label,delta,height,width,power,color):
 a=math.radians(job['azimuth']+delta)
 lt=bpy.data.lights.new(label,'AREA');lt.shape='DISK';lt.size=width*rad
 lt.energy=power*rad**2*job['power'];lt.color=color
 obj=bpy.data.objects.new(label,lt);sc.collection.objects.link(obj)
 obj.location=target+loc((math.sin(a)*rad*1.45,height*rad,math.cos(a)*rad*1.45))
 obj.rotation_euler=(target-obj.location).to_track_quat('-Z','Y').to_euler()
area('主光',0,2.05,1.14,232,(1.,.902,.77))
area('填光',116,.86,2.4,56,(.59,.78,1.))
area('轮廓光',215,1.2,.91,165,(.74,.9,1.))
sc['工坊工程']=str(folder/'编辑工程.battlemap.json');sc['材质方案']=str(job['style'])
sc.render.filepath='//统一渲染.png'
bpy.context.view_layer.update()
for s in bpy.context.screen.areas if bpy.context.screen else []:
 if s.type=='VIEW_3D':
  s.spaces.active.region_3d.view_perspective='CAMERA'
  s.spaces.active.overlay.show_overlays=False
  s.spaces.active.shading.color_type='MATERIAL'
bpy.ops.wm.save_as_mainfile(filepath=str(folder/'场景.blend'),compress=True)
status('Cycles 离线出图 · '+str(job['samples'])+' 次采样')
bpy.ops.render.render(write_still=True)
assert (folder/'统一渲染.png').is_file()
status('渲染完成')
