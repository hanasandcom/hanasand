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


from enemy_character_meshes import *
from enemy_character_export import *
