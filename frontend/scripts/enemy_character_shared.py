"""Build the three Hollowwake enemy characters and export editable Blender + GLB assets.

Run with Blender 5.2 LTS:
  blender -b --python scripts/generate-enemy-characters.py

Each character is built from its own design function. Shared mesh, material, texture,
render, and export helpers keep parallel character work consistent and reviewable.
"""
import bpy
import math
import os
import random
import sys
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
OUT = os.path.join(ROOT, 'public', 'characters')
SOURCE = os.path.join(ROOT, 'art', 'enemy-characters')
TEXTURES = os.path.join(SOURCE, 'textures')
PREVIEWS = os.path.join(SOURCE, 'previews')
for folder in (OUT, SOURCE, TEXTURES, PREVIEWS):
    os.makedirs(folder, exist_ok=True)

random.seed(43)
MATS = {}
CREATED = []
PALETTE_OVERRIDES = {}
SINGLE_REVIEW = False

def noise_tex(name, base, bark=False, leaf=False, reed=False, skin=False, size=384, normal_size=512):
    import numpy as np
    rng = np.random.default_rng(sum(ord(c) for c in name))
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)
    x, y = xx / size, yy / size
    fine = rng.normal(0, 1, (size, size)).astype(np.float32)
    # Layered smooth grain avoids blocky procedural tiling at game camera distance.
    coarse = (np.sin(x * math.tau * 7 + np.sin(y * math.tau * 3)) * .46
              + np.sin(y * math.tau * 11 + x * math.tau * 2) * .31
              + np.sin((x + y) * math.tau * 17) * .23).astype(np.float32)
    if skin:
        spots=np.clip((np.sin(x*math.tau*83 + np.sin(y*math.tau*29)*2.5)
                       *np.sin(y*math.tau*97+x*math.tau*17)-.73)*.7,0,.18)
        pores=np.clip((np.sin(x*math.tau*211+y*math.tau*73)-.90)*.15,0,.035)
        height=np.clip(.5+coarse*.06+spots*.18+pores+fine*.012,0,1)
        color_mod=coarse*.14-spots*.34-pores*.4+fine*.014
    elif bark:
        grain = np.sin(x * 150 + np.sin(y * 17) * 2.2) * .065 + np.sin(x * 360 + y * 11) * .025
        cracks = np.clip((np.cos(x * 260 + np.sin(y * 43) * 3) - .92) * 4, 0, 1) * .10
        height = np.clip(.52 + grain + coarse * .08 + fine * .008 - cracks, 0, 1)
        color_mod = grain * .55 + coarse * .12 + fine * .012 - cracks * .6
    elif leaf or reed:
        vein = np.exp(-np.abs(np.sin(x * 18 + np.sin(y * 13) * 1.4)) * 24) * .11
        ribs = np.sin(x * 250 + y * 12) * (.04 if reed else .018)
        height = np.clip(.5 + vein + ribs + coarse * .08 + fine * .006, 0, 1)
        color_mod = vein * .6 + ribs + coarse * .13 + fine * .01
    else:
        pores = np.clip((.13 - fine) * .7, 0, .12)
        height = np.clip(.5 + coarse * .09 + fine * .008 - pores, 0, 1)
        color_mod = coarse * .16 + fine * .012 - pores
    base = np.asarray(base, dtype=np.float32)
    rgb = np.clip(base[None, None, :] * (1 + color_mod[:, :, None]), 0, 1)
    pixels = np.concatenate((rgb, np.ones((size, size, 1), dtype=np.float32)), axis=2)
    image = bpy.data.images.new(name + '_albedo', width=size, height=size, alpha=True)
    image.pixels.foreach_set(pixels.astype(np.float32).ravel())
    image.filepath_raw = os.path.join(TEXTURES, name.lower().replace(' ', '-') + '-albedo.jpg')
    image.file_format = 'JPEG'; image.save()
    stride=max(1,round(size/normal_size))
    normal_height=height[::stride,::stride]
    dy, dx = np.gradient(normal_height)
    strength = 3.0
    normal = np.stack((-dx * strength, -dy * strength, np.ones_like(dx)), axis=2)
    normal /= np.linalg.norm(normal, axis=2, keepdims=True)
    normal = normal * .5 + .5
    nimage = bpy.data.images.new(name + '_normal', width=normal_height.shape[1], height=normal_height.shape[0], alpha=True)
    npix = np.concatenate((normal, np.ones((normal_height.shape[0], normal_height.shape[1], 1), dtype=np.float32)), axis=2)
    nimage.pixels.foreach_set(npix.astype(np.float32).ravel())
    nimage.filepath_raw = os.path.join(TEXTURES, name.lower().replace(' ', '-') + '-normal.png')
    nimage.file_format = 'PNG'; nimage.save()
    return image, nimage

def material(name, color, rough=.82, metallic=0, bark=False, leaf=False, reed=False, skin=False, textured=True):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.use_nodes = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    bsdf = nodes.get('Principled BSDF')
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metallic
    bsdf.inputs['Base Color'].default_value = (*color, 1)
    subsurface=bsdf.inputs.get('Subsurface Weight')
    if skin and subsurface: subsurface.default_value=.16
    mat['surface_color']=list(color); mat['surface_flags']=[bark,leaf,reed,skin]; mat['textured']=textured
    MATS[name] = mat
    return mat

def ensure_surface_texture(mat):
    if not mat.get('textured') or mat.get('surface_ready'): return
    color=mat['surface_color']; bark,leaf,reed,skin=mat['surface_flags']
    nodes,links=mat.node_tree.nodes,mat.node_tree.links; bsdf=nodes.get('Principled BSDF')
    if mat.name=='Heartwood' and not PALETTE_OVERRIDES:
        import numpy as np
        albedo=bpy.data.images.load(os.path.join(SOURCE,'shared','textures','mirewarden-heartwood-albedo.jpg'),check_existing=True)
        w,h=albedo.size; values=np.asarray(albedo.pixels[:],dtype=np.float32).reshape((h,w,4))
        gray=values[:,:,:3].mean(axis=2); dy,dx=np.gradient(gray)
        normal=np.stack((-dx*16,-dy*16,np.ones_like(gray)),axis=2); normal/=np.linalg.norm(normal,axis=2,keepdims=True); normal=normal*.5+.5
        nimage=bpy.data.images.new(mat.name+'_detail_normal',width=w,height=h,alpha=True)
        npixels=np.concatenate((normal,np.ones((h,w,1),dtype=np.float32)),axis=2)
        nimage.pixels.foreach_set(npixels.astype(np.float32).ravel())
        # Keep this tangent normal crisp at close range while avoiding an
        # oversized uncompressed 1254px PNG inside every exported GLB.
        nimage.scale(1024,1024)
        nimage.filepath_raw=os.path.join(TEXTURES,'mirewarden-heartwood-normal.png'); nimage.file_format='PNG'; nimage.save()
        tex=nodes.new('ShaderNodeTexImage'); tex.image=albedo; tex.label='Authored seamless heartwood albedo'
        links.new(tex.outputs['Color'],bsdf.inputs['Base Color'])
        bw=nodes.new('ShaderNodeRGBToBW'); links.new(tex.outputs['Color'],bw.inputs['Color'])
        rough=nodes.new('ShaderNodeValToRGB'); rough.label='Bark pore roughness variation'
        rough.color_ramp.elements[0].position=.16; rough.color_ramp.elements[0].color=(.72,.72,.72,1)
        rough.color_ramp.elements[1].position=.82; rough.color_ramp.elements[1].color=(.96,.96,.96,1)
        links.new(bw.outputs['Val'],rough.inputs['Fac']); links.new(rough.outputs['Color'],bsdf.inputs['Roughness'])
        normal=nimage
    elif skin and not PALETTE_OVERRIDES:
        import numpy as np
        skin_path=os.path.join(SOURCE,'shared','textures','swamp-skin-albedo.png')
        albedo=bpy.data.images.load(skin_path,check_existing=True)
        w,h=albedo.size; values=np.asarray(albedo.pixels[:],dtype=np.float32).reshape((h,w,4))
        gray=values[:,:,:3].mean(axis=2); dy,dx=np.gradient(gray)
        normal=np.stack((-dx*36,-dy*36,np.ones_like(gray)),axis=2); normal/=np.linalg.norm(normal,axis=2,keepdims=True); normal=normal*.5+.5
        nimage=bpy.data.images.new(mat.name+'_detail_normal',width=w,height=h,alpha=True)
        npixels=np.concatenate((normal,np.ones((h,w,1),dtype=np.float32)),axis=2)
        nimage.pixels.foreach_set(npixels.astype(np.float32).ravel())
        nimage.filepath_raw=os.path.join(TEXTURES,mat.name.lower().replace(' ','-')+'-normal.png'); nimage.file_format='PNG'; nimage.save()
        if mat.name=='Pale bog skin':
            tint=nodes.new('ShaderNodeHueSaturation'); tint.inputs['Value'].default_value=1.42
            texnode=nodes.new('ShaderNodeTexImage'); texnode.image=albedo; texnode.label=mat.name+' detailed skin'
            links.new(texnode.outputs['Color'],tint.inputs['Color']); links.new(tint.outputs['Color'],bsdf.inputs['Base Color'])
        else:
            tex=nodes.new('ShaderNodeTexImage'); tex.image=albedo; tex.label=mat.name+' detailed skin'; links.new(tex.outputs['Color'],bsdf.inputs['Base Color'])
        normal=nimage
    else:
        texture_size=1024 if mat.name in {'Heartwood','Reed','Feather'} else 512
        albedo,normal=noise_tex(mat.name,color,bark=bark,leaf=leaf,reed=reed,skin=skin,size=texture_size,normal_size=512)
        tex=nodes.new('ShaderNodeTexImage'); tex.image=albedo; tex.label=mat.name+' color'; links.new(tex.outputs['Color'],bsdf.inputs['Base Color'])
    ntex=nodes.new('ShaderNodeTexImage'); ntex.image=normal; ntex.image.colorspace_settings.name='Non-Color'; ntex.label=mat.name+' micro-normal'
    nmap=nodes.new('ShaderNodeNormalMap'); nmap.inputs['Strength'].default_value=.24 if skin else .68
    links.new(ntex.outputs['Color'],nmap.inputs['Color']); links.new(nmap.outputs['Normal'],bsdf.inputs['Normal'])
    mat['surface_ready']=True

def setup_materials():
    material('Heartwood', (.22,.105,.052), bark=True)
    material('Bark highlight', (.39,.22,.105), bark=True)
    material('Moss', (.18,.27,.095), leaf=True)
    material('Marsh leaves', (.30,.39,.12), leaf=True)
    material('Leaf underside', (.20,.27,.09), leaf=True)
    material('Reed', (.55,.39,.15), reed=True)
    material('Pale reed', (.76,.61,.30), reed=True)
    material('Bone', (.71,.66,.48), rough=.62, bark=True)
    material('Woven hide', (.22,.24,.16), bark=True)
    material('Leather', (.19,.09,.045), bark=True)
    material('Dull iron', (.12,.17,.17), rough=.38, metallic=.62)
    material('Brass', (.63,.40,.12), rough=.3, metallic=.72)
    material('Fen glow', (.12,.82,.62), rough=.23, metallic=.08)
    material('Feather', (.24,.33,.20), leaf=True)
    material('Feather light', (.47,.45,.29), leaf=True)
    material('Black beak', (.12,.10,.065), rough=.36)
    material('Bog skin', (.22,.30,.20), rough=.70, skin=True)
    material('Pale bog skin', (.34,.39,.26), rough=.68, skin=True)
    material('Scale skin', (.20,.29,.23), rough=.72, skin=True)

def smooth(obj, mat, bevel=0):
    ensure_surface_texture(MATS[mat]); obj.data.materials.append(MATS[mat])
    if obj.type == 'MESH':
        for p in obj.data.polygons: p.use_smooth = True
    if bevel:
        mod = obj.modifiers.new('Soft worn edges', 'BEVEL'); mod.width = bevel; mod.segments = 3
        obj.modifiers.new('Weighted corner normals', 'WEIGHTED_NORMAL')
    CREATED.append(obj)
    return obj

def uv_sphere(name, pos, scale, mat, segments=32, rings=20, roughness=.0):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments, ring_count=rings, location=pos)
    o = bpy.context.object; o.name = name; o.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    smooth(o, mat)
    if roughness:
        tex = bpy.data.textures.new(name + '_form', type='CLOUDS'); tex.noise_scale = roughness; tex.noise_depth = 2; tex.intensity = .9
        d = o.modifiers.new('Organic sculpt undulation', 'DISPLACE'); d.texture = tex; d.strength = min(.095, roughness * .58); d.mid_level = .5
        sub = o.modifiers.new('Sculpt smoothness', 'SUBSURF'); sub.levels = 2; sub.render_levels = 2
    return o

def tube(name, points, radius, mat, taper=None, resolution=16):
    curve = bpy.data.curves.new(name, 'CURVE'); curve.dimensions = '3D'; curve.resolution_u = 16
    curve.use_fill_caps = True
    curve.bevel_depth = radius; curve.bevel_resolution = 5; curve.resolution_u = resolution
    spl = curve.splines.new('BEZIER'); spl.bezier_points.add(len(points)-1)
    for i, (bp, co) in enumerate(zip(spl.bezier_points, points)):
        bp.co = co; bp.handle_left_type = 'AUTO'; bp.handle_right_type = 'AUTO'
        if taper is not None: bp.radius = taper[i] if isinstance(taper, (list, tuple)) else max(.08, 1-i/(len(points)-1)*.92)
    ob = bpy.data.objects.new(name, curve); bpy.context.collection.objects.link(ob)
    # `object.convert` only processes selected objects. Merely setting the
    # active object silently left these detailed curves out of GLB exports,
    # because build_one exports mesh objects only. Convert this curve alone.
    bpy.ops.object.select_all(action='DESELECT')
    ob.select_set(True); bpy.context.view_layer.objects.active = ob
    bpy.ops.object.convert(target='MESH'); ob=bpy.context.object
    smooth(ob, mat); return ob

def cone_between(name, a, b, r1, r2, mat, verts=16):
    va, vb = Vector(a), Vector(b); d = vb-va
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r1, radius2=r2, depth=d.length, location=(va+vb)/2)
    ob=bpy.context.object; ob.name=name; ob.rotation_mode='QUATERNION'; ob.rotation_quaternion=d.to_track_quat('Z','Y')
    smooth(ob,mat); return ob

def fuse_mesh_parts(parts, name, mat, voxel_size=.024):
    """Voxel-fuse authored anatomy pieces into a single sculptable body form."""
    parts=[obj for obj in parts if obj and obj.type=='MESH' and obj.name in bpy.context.scene.objects.keys()]
    if not parts: raise ValueError(f'No mesh parts supplied for {name}')
    bpy.ops.object.select_all(action='DESELECT')
    for obj in parts: obj.select_set(True)
    bpy.context.view_layer.objects.active=parts[0]
    bpy.ops.object.join()
    body=bpy.context.object; body.name=name
    body.data.remesh_voxel_size=voxel_size
    bpy.ops.object.voxel_remesh()
    for polygon in body.data.polygons: polygon.use_smooth=True
    body.data.materials.clear(); body.data.materials.append(MATS[mat])
    return body

def organic_branch(name, points, radii, mat, sides=32, flutes=7, steps=3):
    """Build a tapered, subtly fluted branch from a curved centerline.

    Unlike a beveled curve this gives bark limbs a controlled organic cross
    section and a silhouette that can be fused into the trunk.
    """
    controls=[Vector(p) for p in points]
    if len(controls)<2 or len(controls)!=len(radii):
        raise ValueError(f'{name}: points and radii must have equal length >= 2')
    samples=[]; count=len(controls)
    for segment in range(count-1):
        p0=controls[max(0,segment-1)]; p1=controls[segment]
        p2=controls[segment+1]; p3=controls[min(count-1,segment+2)]
        r0,r1=radii[max(0,segment-1)],radii[segment]
        r2,r3=radii[segment+1],radii[min(count-1,segment+2)]
        for step in range(steps):
            t=step/steps
            def catmull(a,b,c,d):
                return .5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t*t*t)
            center=Vector(tuple(catmull(p0[i],p1[i],p2[i],p3[i]) for i in range(3)))
            radius=max(.006,catmull(r0,r1,r2,r3))
            samples.append((center,radius,segment+t))
    samples.append((controls[-1],radii[-1],count-1))
    verts=[]; faces=[]
    for index,(center,radius,along) in enumerate(samples):
        before=samples[max(index-1,0)][0]; after=samples[min(index+1,len(samples)-1)][0]
        tangent=(after-before).normalized()
        reference=Vector((0,0,1))
        if abs(tangent.dot(reference))>.92: reference=Vector((0,1,0))
        side=tangent.cross(reference).normalized(); normal=tangent.cross(side).normalized()
        for j in range(sides):
            angle=math.tau*j/sides
            flute=1+.055*math.cos(flutes*angle+along*.65)+.022*math.sin(3*angle+along*.38)
            point=center+radius*flute*(side*math.cos(angle)+normal*math.sin(angle))
            verts.append(tuple(point))
    for ring in range(len(samples)-1):
        for j in range(sides):
            a=ring*sides+j; b=ring*sides+(j+1)%sides
            faces.append((a,b,b+sides,a+sides))
    faces.extend([tuple(range(sides-1,-1,-1)),tuple((len(samples)-1)*sides+j for j in range(sides))])
    mesh=bpy.data.meshes.new(name); mesh.from_pydata(verts,[],faces); mesh.update()
    obj=bpy.data.objects.new(name,mesh); bpy.context.collection.objects.link(obj); smooth(obj,mat)
    for polygon in mesh.polygons: polygon.use_smooth=True
    refine=obj.modifiers.new('Organic branch surface refinement','SUBSURF'); refine.levels=1; refine.render_levels=1
    return obj

def organic_loft_y(name, profile, mat, segments=64, steps=4, flutes=9, flute_depth=.035):
    """Create one shaped vertical trunk/head mesh from elliptical cross-sections."""
    rings=[]
    for index in range(len(profile)-1):
        p0=profile[max(0,index-1)]; p1=profile[index]
        p2=profile[index+1]; p3=profile[min(len(profile)-1,index+2)]
        for step in range(steps):
            t=step/steps; row=[]
            for field in range(len(p1)):
                a,b,c,d=p0[field],p1[field],p2[field],p3[field]
                row.append(.5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t*t*t))
            rings.append(row)
    rings.append(list(profile[-1]))
    verts=[]; faces=[]
    for ring_index,(y,cx,cz,rx,rz) in enumerate(rings):
        for i in range(segments):
            angle=math.tau*i/segments
            irregular=1+flute_depth*math.cos(flutes*angle+y*1.7)+.012*math.sin(3*angle-y*2.1)
            verts.append((cx+rx*math.cos(angle)*irregular,y,cz+rz*math.sin(angle)*irregular))
    for ring in range(len(rings)-1):
        for i in range(segments):
            a=ring*segments+i; b=ring*segments+(i+1)%segments
            faces.append((a,b,b+segments,a+segments))
    faces.extend([tuple(range(segments-1,-1,-1)),tuple((len(rings)-1)*segments+i for i in range(segments))])
    mesh=bpy.data.meshes.new(name); mesh.from_pydata(verts,[],faces); mesh.update()
    obj=bpy.data.objects.new(name,mesh); bpy.context.collection.objects.link(obj); smooth(obj,mat)
    for polygon in mesh.polygons: polygon.use_smooth=True
    refine=obj.modifiers.new('Trunk form refinement','SUBSURF'); refine.levels=1; refine.render_levels=1
    return obj

def leaf(name, base, tip, width, mat, seed=0, vein=True):
    a,b=Vector(base),Vector(tip); axis=(b-a).normalized(); side=axis.cross(Vector((0,0,1)))
    if side.length < .1: side=axis.cross(Vector((0,1,0)))
    side.normalize(); front=side.cross(axis).normalized()
    length=(b-a).length; verts=[]; faces=[]; steps=8
    for i in range(steps+1):
        t=i/steps; w=width*(math.sin(math.pi*t)**.8)*(1-.25*t)
        center=a.lerp(b,t)+front*math.sin(math.pi*t)*width*.22
        for j in range(5):
            u=(j-2)/2; verts.append(tuple(center+side*w*u+front*(1-u*u)*width*.07))
    for i in range(steps):
        for j in range(4):
            q=i*5+j; faces.append((q,q+1,q+6,q+5))
    mesh=bpy.data.meshes.new(name); mesh.from_pydata(verts,[],faces); mesh.update()
    ob=bpy.data.objects.new(name,mesh); bpy.context.collection.objects.link(ob); smooth(ob,mat)
    ob.modifiers.new('Leaf thickness','SOLIDIFY').thickness=max(.014,min(.032,width*.11))
    sub=ob.modifiers.new('Silhouette smooth','SUBSURF'); sub.levels=1; sub.render_levels=1
    if vein and length>.22:
        tube(name+' central vein',[tuple(a.lerp(b,.12)),tuple(a.lerp(b,.5)+front*width*.22),tuple(a.lerp(b,.9))],max(.008,width*.06),'Pale reed',resolution=8)
    return ob

def bark_scratches(center, radius, y0, y1, count, seed):
    rng=random.Random(seed)
    for i in range(count):
        angle=2*math.pi*i/count+rng.uniform(-.12,.12); x=math.cos(angle); z=math.sin(angle)
        h=rng.uniform(.16,.62); y=rng.uniform(y0,y1-h)
        points=[(center[0]+x*radius,y,center[2]+z*radius),(center[0]+x*(radius+.018),y+h*.5,center[2]+z*(radius+.018)),(center[0]+x*radius,y+h,center[2]+z*radius)]
        tube('Raised bark fissure',points,rng.uniform(.009,.018),'Bark highlight',resolution=7)

def twigs_and_moss():
    for x in [-.5,.5]:
        for j in range(10):
            y=.55+j*.21; z=.26+random.uniform(-.16,.16)
            leaf('Hanging moss blade',(x+random.uniform(-.12,.12),y,z),(x+random.uniform(-.34,.34),y-random.uniform(.2,.55),z+.04),.09,'Moss',j,False)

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
    bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
    for datablocks in (bpy.data.meshes,bpy.data.curves,bpy.data.materials,bpy.data.cameras,bpy.data.lights,bpy.data.images,bpy.data.textures):
        for block in list(datablocks):
            if block.users==0: datablocks.remove(block)
    MATS.clear(); CREATED.clear(); setup_materials()
    for material_name,color in PALETTE_OVERRIDES.items():
        if material_name in MATS:
            MATS[material_name]['surface_color']=list(color)
            MATS[material_name].diffuse_color=(*color,1)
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
    if not SINGLE_REVIEW:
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
