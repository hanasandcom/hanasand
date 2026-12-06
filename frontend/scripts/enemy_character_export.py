"""Scene setup, review rendering, and export for enemy models."""
import os
import bpy
from mathutils import Vector
from enemy_character_shared import (
    CREATED, MATS, OUT, PREVIEWS, ROOT, SOURCE, setup_materials,
)

def make_camera_and_light(bounds):
    center=Vector(((bounds[0][0]+bounds[1][0])/2,(bounds[0][1]+bounds[1][1])/2,(bounds[0][2]+bounds[1][2])/2))
    span=max(bounds[1][0]-bounds[0][0],bounds[1][1]-bounds[0][1],bounds[1][2]-bounds[0][2])
    bpy.ops.object.camera_add(location=(center.x+span*.36,center.y+span*.72,center.z+span*2.35)); cam=bpy.context.object
    direction=(Vector(center)-cam.location).normalized(); world_up=Vector((0,1,0))
    right=direction.cross(world_up).normalized(); camera_up=right.cross(direction).normalized()
    from mathutils import Matrix
    cam.rotation_mode='QUATERNION'; cam.rotation_quaternion=Matrix((right,camera_up,-direction)).transposed().to_quaternion()
    cam.data.type='ORTHO'; cam.data.ortho_scale=max(bounds[1][0]-bounds[0][0],bounds[1][1]-bounds[0][1])*1.08
    bpy.context.scene.camera=cam
    for name,loc,power,size in [('Key',(-4,7,6),1800,4),('Rim',(3,5,-4),2100,3),('Fill',(4,2,5),900,2)]:
        bpy.ops.object.light_add(type='AREA',location=loc); l=bpy.context.object; l.name=name; l.data.energy=power; l.data.shape='DISK'; l.data.size=size; l.rotation_euler=(Vector(center)-l.location).to_track_quat('-Z','Y').to_euler()

def render_review_views(slug,bounds):
    scene=bpy.context.scene; cam=scene.camera
    center=Vector(((bounds[0][0]+bounds[1][0])/2,(bounds[0][1]+bounds[1][1])/2,(bounds[0][2]+bounds[1][2])/2))
    width=max(bounds[1][0]-bounds[0][0],bounds[1][1]-bounds[0][1]); height=bounds[1][1]-bounds[0][1]
    face_y=bounds[0][1]+height*.84; feet_y=bounds[0][1]+height*.13
    horizontal=(bounds[1][2]-bounds[0][2]) > height*1.25
    if horizontal:
        views=[
            ('front',center+Vector((0,0,width*2.2)),center,width*1.25),
            ('side',center+Vector((width*2.2,0,0)),center,max(height,width*.95)*1.5),
            ('face-detail',Vector((center.x,center.y+.16,center.z+width*.72)),Vector((center.x,center.y,center.z+.50)),max(width*.24,.85)),
            ('feet-detail',Vector((center.x+.10,feet_y,center.z+width*.50)),Vector((center.x,feet_y,center.z)),max(width*.28,.95)),
        ]
    else:
        views=[
        ('front',center+Vector((0,0,width*2.2)),center,width*1.2),
        ('side',center+Vector((width*2.2,0,0)),center,max(height,width*.65)*1.25),
        ('face-detail',Vector((center.x+.08,face_y,center.z+width*.78)),Vector((center.x,face_y,center.z)),max(width*.24,.85)),
        ('feet-detail',Vector((center.x+.12,feet_y,center.z+width*.56)),Vector((center.x,feet_y,center.z)),max(width*.28,.95)),
        ]
    old_location=cam.location.copy(); old_rotation=cam.rotation_quaternion.copy(); old_mode=cam.rotation_mode; old_scale=cam.data.ortho_scale
    for label,eye,target,scale in views:
        cam.location=eye; cam.rotation_mode='QUATERNION'; cam.rotation_quaternion=(target-eye).to_track_quat('-Z','Y'); cam.data.ortho_scale=scale; scene.camera=cam
        if horizontal and label == 'side':
            # A ground creature's long Z axis must stay horizontal in this
            # side profile; use an explicit camera basis to avoid roll from
            # an underconstrained track quaternion.
            direction=(Vector(target)-cam.location).normalized(); world_up=Vector((0,1,0))
            right=direction.cross(world_up).normalized(); camera_up=right.cross(direction).normalized()
            from mathutils import Matrix
            cam.rotation_quaternion=Matrix((right,camera_up,-direction)).transposed().to_quaternion()
        scene.render.filepath=os.path.join(PREVIEWS,f'{slug}-{label}.png')
        bpy.ops.render.render(write_still=True)
    cam.location=old_location; cam.rotation_mode=old_mode; cam.rotation_quaternion=old_rotation; cam.data.ortho_scale=old_scale

def finish_meshes(bounds):
    from enemy_character_shared import SINGLE_REVIEW
    # Smart UVs and applied normals are part of the common export contract.
    for ob in [o for o in bpy.context.scene.objects if o.type=='MESH']:
        bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active=ob
        bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(island_margin=.012); bpy.ops.object.mode_set(mode='OBJECT'); ob.select_set(False)
        for p in ob.data.polygons: p.use_smooth=True
    # Artifacts render in a neutral slate studio with transparent background.
    scene=bpy.context.scene; scene.render.engine='CYCLES'; scene.cycles.samples=24
    scene.render.resolution_x=1024; scene.render.resolution_y=1024; scene.render.resolution_percentage=100
    if SINGLE_REVIEW:
        # A fast authored review pass keeps the large roster inspectable. The
        # editable scene retains full materials and can be rendered at final quality.
        scene.cycles.samples=20
        scene.render.resolution_x=768; scene.render.resolution_y=768
    scene.render.image_settings.file_format='PNG'; scene.render.film_transparent=True
    scene.world.color=(.08,.08,.08); scene.view_settings.view_transform='AgX'

def merge_character_meshes(meshes, slug):
    # Many fine details are modeled as separate Blender objects. Merge by
    # material for runtime so each character has only a small handful of draws.
    groups={}
    for ob in meshes:
        key=ob.data.materials[0].name if ob.data.materials else 'Default'
        groups.setdefault(key, []).append(ob)
    merged=[]
    for material_name, objects in groups.items():
        bpy.ops.object.select_all(action='DESELECT')
        for ob in objects: ob.select_set(True)
        bpy.context.view_layer.objects.active=objects[0]
        if len(objects)>1: bpy.ops.object.join()
        ob=bpy.context.object; ob.name=slug+'_'+material_name.replace(' ','_')
        merged.append(ob)
    return merged

def build_one(slug,name,builder,features):
    import enemy_character_shared as pipeline
    bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
    for datablocks in (bpy.data.meshes,bpy.data.curves,bpy.data.materials,bpy.data.cameras,bpy.data.lights,bpy.data.images,bpy.data.textures):
        for block in list(datablocks):
            if block.users==0: datablocks.remove(block)
    pipeline.MATS.clear(); pipeline.CREATED.clear(); setup_materials()
    for material_name,color in pipeline.PALETTE_OVERRIDES.items():
        if material_name in pipeline.MATS:
            pipeline.MATS[material_name]['surface_color']=list(color)
            pipeline.MATS[material_name].diffuse_color=(*color,1)
    bounds=builder()
    # Create the shared render camera after the character and keep camera/lights
    # out of the exported character selection.
    finish_meshes(bounds); make_camera_and_light(bounds)
    meshes=[o for o in bpy.context.scene.objects if o.type=='MESH']
    for o in bpy.context.scene.objects: o.select_set(False)
    for o in meshes: o.select_set(True)
    bpy.context.view_layer.objects.active=meshes[0]
    blend_path=os.path.join(SOURCE,slug,slug+'.blend'); os.makedirs(os.path.dirname(blend_path),exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    # Keep list/catalog thumbnails transparent, like the building thumbnails.
    # A giant floor plane made otherwise transparent renders look like opaque
    # gray tiles and hid the shared studio background in the site UI.
    for o in bpy.context.scene.objects: o.select_set(False)
    for o in bpy.context.scene.objects:
        if o.type in {'MESH','CAMERA','LIGHT'}: o.select_set(True)
    bpy.context.scene.render.filepath=os.path.join(PREVIEWS,slug+'.png')
    bpy.ops.render.render(write_still=True)
    if not pipeline.SINGLE_REVIEW:
        render_review_views(slug,bounds)
    # Export a merged runtime copy while the editable .blend keeps every part.
    runtime_meshes=merge_character_meshes(meshes,slug)
    for o in bpy.context.scene.objects: o.select_set(False)
    for o in runtime_meshes: o.select_set(True)
    bpy.context.view_layer.objects.active=runtime_meshes[0]
    glb_path=os.path.join(OUT,slug+'.glb')
    # The design modules author positions using Y as vertical, matching the
    # game's Three.js scene. Disable Blender's default Z-up conversion so the
    # authored coordinate frame stays intact in the exported GLB.
    bpy.ops.export_scene.gltf(filepath=glb_path,export_format='GLB',use_selection=True,export_apply=True,export_texcoords=True,export_normals=True,export_tangents=False,export_materials='EXPORT',export_image_format='AUTO',export_yup=False)
    triangles=0
    for o in runtime_meshes: o.data.calc_loop_triangles(); triangles+=len(o.data.loop_triangles)
    used_materials=sorted({m.name for o in runtime_meshes for m in o.data.materials if m})
    texture_dimensions=sorted({tuple(node.image.size) for mat in MATS.values() for node in mat.node_tree.nodes if node.type=='TEX_IMAGE' and node.image},key=lambda item:(item[0],item[1]))
    file_bytes=os.path.getsize(glb_path)
    print('ENEMY_MODEL_RESULT',slug,triangles,glb_path,blend_path)
    return {'id':slug,'name':name,'mesh':slug+'.glb','triangles':triangles,'mesh_count':len(runtime_meshes),'source_mesh_count':len(meshes),'material_count':len(used_materials),'texture_dimensions':[list(size) for size in texture_dimensions],'file_bytes':file_bytes,'features':features,'materials':used_materials,'joint_count':0,'bounds':{'min':bounds[0],'max':bounds[1]}}
