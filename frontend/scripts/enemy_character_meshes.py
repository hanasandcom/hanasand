"""Blender mesh construction helpers shared by authored enemy designs."""
import math
import random
import bpy
from mathutils import Vector
from enemy_character_shared import CREATED, MATS, ensure_surface_texture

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
