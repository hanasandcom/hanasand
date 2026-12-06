"""Shared palettes and anatomy helpers for the enemy structure roster."""
from enemy_character_shared import *

"""Biome-coded enemy forms assigned to the authored structure roster."""
from enemy_character_shared import *

MATERIALS = {
    'Heartwood': (.22,.105,.052), 'Bark highlight': (.39,.22,.105),
    'Moss': (.18,.27,.095), 'Marsh leaves': (.30,.39,.12), 'Leaf underside': (.20,.27,.09),
    'Reed': (.55,.39,.15), 'Pale reed': (.76,.61,.30), 'Bone': (.71,.66,.48),
    'Woven hide': (.22,.24,.16), 'Leather': (.19,.09,.045), 'Dull iron': (.12,.17,.17),
    'Brass': (.63,.40,.12), 'Fen glow': (.12,.82,.62), 'Feather': (.24,.33,.20),
    'Feather light': (.47,.45,.29), 'Black beak': (.12,.10,.065), 'Bog skin': (.22,.30,.20),
    'Pale bog skin': (.34,.39,.26), 'Scale skin': (.20,.29,.23),
}

PALETTES = {
    'reef': {'Heartwood':(.035,.14,.18),'Bark highlight':(.92,.26,.16),'Moss':(.02,.20,.19),'Marsh leaves':(.04,.43,.38),'Leaf underside':(.018,.12,.17),'Reed':(.72,.33,.20),'Pale reed':(.91,.71,.43),'Bone':(.88,.78,.56),'Woven hide':(.025,.10,.16),'Leather':(.10,.055,.04),'Dull iron':(.055,.09,.12),'Brass':(.89,.55,.18),'Fen glow':(.05,.85,.73),'Feather':(.015,.27,.32),'Feather light':(.91,.30,.21),'Black beak':(.015,.035,.05),'Bog skin':(.04,.35,.32),'Pale bog skin':(.31,.73,.62),'Scale skin':(.025,.18,.23)},
    'mangrove': {'Heartwood':(.14,.075,.035),'Bark highlight':(.42,.22,.095),'Moss':(.06,.24,.10),'Marsh leaves':(.18,.42,.15),'Leaf underside':(.08,.20,.08),'Reed':(.46,.31,.11),'Pale reed':(.71,.53,.26),'Bone':(.64,.57,.38),'Woven hide':(.14,.12,.06),'Leather':(.10,.045,.02),'Dull iron':(.10,.13,.09),'Brass':(.58,.39,.11),'Fen glow':(.42,.82,.15),'Feather':(.10,.24,.08),'Feather light':(.42,.54,.18),'Black beak':(.04,.055,.025),'Bog skin':(.16,.31,.12),'Pale bog skin':(.36,.46,.21),'Scale skin':(.10,.26,.10)},
    'ice': {'Heartwood':(.055,.13,.22),'Bark highlight':(.22,.48,.68),'Moss':(.06,.20,.29),'Marsh leaves':(.18,.45,.57),'Leaf underside':(.035,.12,.22),'Reed':(.34,.63,.75),'Pale reed':(.75,.89,.96),'Bone':(.84,.91,.94),'Woven hide':(.09,.19,.30),'Leather':(.08,.12,.18),'Dull iron':(.11,.23,.36),'Brass':(.55,.76,.85),'Fen glow':(.32,.91,1),'Feather':(.19,.41,.56),'Feather light':(.70,.89,.96),'Black beak':(.04,.08,.12),'Bog skin':(.14,.34,.46),'Pale bog skin':(.52,.75,.82),'Scale skin':(.11,.29,.42)},
    'thorn': {'Heartwood':(.10,.035,.065),'Bark highlight':(.42,.11,.20),'Moss':(.12,.20,.045),'Marsh leaves':(.28,.39,.07),'Leaf underside':(.08,.13,.035),'Reed':(.39,.17,.10),'Pale reed':(.72,.45,.20),'Bone':(.75,.65,.41),'Woven hide':(.16,.07,.09),'Leather':(.08,.025,.035),'Dull iron':(.12,.08,.11),'Brass':(.82,.39,.12),'Fen glow':(.82,.30,.045),'Feather':(.21,.10,.08),'Feather light':(.55,.22,.13),'Black beak':(.04,.025,.035),'Bog skin':(.25,.21,.055),'Pale bog skin':(.49,.34,.10),'Scale skin':(.16,.16,.055)},
    'dune': {'Heartwood':(.27,.13,.055),'Bark highlight':(.62,.34,.12),'Moss':(.29,.26,.08),'Marsh leaves':(.52,.42,.11),'Leaf underside':(.21,.17,.045),'Reed':(.70,.44,.16),'Pale reed':(.90,.69,.32),'Bone':(.86,.75,.53),'Woven hide':(.34,.20,.08),'Leather':(.21,.10,.035),'Dull iron':(.16,.13,.09),'Brass':(.91,.55,.13),'Fen glow':(.12,.78,.63),'Feather':(.49,.31,.12),'Feather light':(.86,.62,.23),'Black beak':(.06,.04,.025),'Bog skin':(.45,.29,.11),'Pale bog skin':(.69,.48,.21),'Scale skin':(.34,.23,.09)},
    'salt': {'Heartwood':(.15,.19,.28),'Bark highlight':(.53,.36,.62),'Moss':(.18,.30,.35),'Marsh leaves':(.34,.53,.60),'Leaf underside':(.10,.18,.28),'Reed':(.50,.49,.68),'Pale reed':(.87,.87,.91),'Bone':(.90,.89,.82),'Woven hide':(.17,.22,.31),'Leather':(.16,.12,.17),'Dull iron':(.16,.20,.30),'Brass':(.70,.58,.86),'Fen glow':(.45,.85,1),'Feather':(.22,.34,.48),'Feather light':(.69,.75,.88),'Black beak':(.04,.06,.11),'Bog skin':(.28,.42,.48),'Pale bog skin':(.65,.73,.78),'Scale skin':(.16,.30,.43)},
    'ember': {'Heartwood':(.045,.035,.032),'Bark highlight':(.39,.10,.035),'Moss':(.10,.15,.035),'Marsh leaves':(.29,.24,.035),'Leaf underside':(.055,.075,.02),'Reed':(.42,.13,.035),'Pale reed':(.91,.38,.045),'Bone':(.72,.53,.32),'Woven hide':(.09,.065,.05),'Leather':(.06,.035,.025),'Dull iron':(.075,.075,.07),'Brass':(.95,.33,.04),'Fen glow':(1,.14,.015),'Feather':(.16,.09,.035),'Feather light':(.76,.23,.035),'Black beak':(.015,.01,.008),'Bog skin':(.17,.09,.035),'Pale bog skin':(.45,.21,.06),'Scale skin':(.12,.065,.03)},
    'canopy': {'Heartwood':(.075,.13,.065),'Bark highlight':(.31,.34,.12),'Moss':(.06,.23,.12),'Marsh leaves':(.17,.49,.20),'Leaf underside':(.055,.16,.09),'Reed':(.37,.31,.10),'Pale reed':(.75,.67,.34),'Bone':(.73,.70,.50),'Woven hide':(.10,.17,.08),'Leather':(.09,.055,.025),'Dull iron':(.09,.12,.07),'Brass':(.76,.52,.12),'Fen glow':(.45,.90,.18),'Feather':(.11,.28,.13),'Feather light':(.46,.64,.18),'Black beak':(.025,.04,.02),'Bog skin':(.16,.33,.14),'Pale bog skin':(.40,.54,.23),'Scale skin':(.09,.24,.10)},
    'fen': MATERIALS,
    'canyon': {'Heartwood':(.23,.075,.04),'Bark highlight':(.61,.22,.09),'Moss':(.16,.18,.045),'Marsh leaves':(.37,.30,.08),'Leaf underside':(.10,.12,.03),'Reed':(.62,.25,.10),'Pale reed':(.84,.53,.25),'Bone':(.82,.70,.50),'Woven hide':(.24,.12,.065),'Leather':(.13,.05,.02),'Dull iron':(.13,.09,.07),'Brass':(.88,.40,.09),'Fen glow':(.73,.50,.12),'Feather':(.28,.11,.06),'Feather light':(.68,.34,.12),'Black beak':(.045,.025,.02),'Bog skin':(.36,.20,.09),'Pale bog skin':(.65,.38,.18),'Scale skin':(.28,.13,.06)},
}

def P(point, s): return tuple(float(v)*s for v in point)

def limb(name, start, mid, end, side, s, mat, radius=.18, claw=True):
    organic_branch(name+' upper limb',[P(start,s),P(mid,s),P(end,s)],
        [radius*s,radius*.72*s,.055*s],mat,sides=28,flutes=7,steps=5)
    if claw:
        organic_branch(name+' hooked claw',[P(end,s),P((end[0]+side*.14,end[1]-.04,end[2]+.12),s),P((end[0]+side*.19,end[1]-.12,end[2]+.23),s)],
            [.075*s,.043*s,.003], 'Bone',sides=18,flutes=5,steps=4)

def plates(name, centers, s, mat, size=(.18,.08,.22), spines=False):
    for i,(x,y,z) in enumerate(centers):
        uv_sphere(name+' overlapping armor scute',P((x,y,z),s),P(size,s),mat,24,14)
        if spines and i%2==0:
            # Horn starts beneath the scute cap and visibly penetrates the body.
            organic_branch(name+' attached dorsal horn',[
                P((x,y+size[1]*.18,z),s),P((x+.035,y+size[1]+.17,z-.025),s),P((x+.07,y+size[1]+.36,z-.08),s)],
                [.075*s,.044*s,.001], 'Pale reed',sides=18,flutes=5,steps=4)

def eye_pair(prefix, y, z, s, color='Fen glow', separation=.24, mat='Heartwood'):
    for side in [-1,1]:
        uv_sphere(prefix+' recessed socket',(side*separation*s,y*s,z*s),(.105*s,.095*s,.060*s),mat,24,16)
        uv_sphere(prefix+' luminous eye',(side*(separation+.025)*s,(y+.055)*s,(z+.045)*s),(.045*s,.040*s,.028*s),color,20,12)
        uv_sphere(prefix+' slit pupil',(side*(separation+.03)*s,(y+.082)*s,(z+.066)*s),(.010*s,.019*s,.009*s),'Dull iron',12,8)

def body_tube(name, points, radii, s, mat='Scale skin', flutes=8):
    return organic_branch(name,[P(p,s) for p in points],[r*s for r in radii],mat,sides=44,flutes=flutes,steps=5)

def shell(name, pos, scale, s, mat):
    ob=uv_sphere(name,P(pos,s),P(scale,s),mat,36,22,.012)
    return ob

def dorsal_lattice(prefix, center_y, vertical_depth, half_width, z_start, z_end, s,
                   rows=7, cols=5, mat='Bark highlight'):
    """Shallow overlapping scutes that sit into the underlying shell/skin.

    The offset follows a raised elliptical back rather than laying round beads
    in a flat row; this gives the small and boss forms close-view surface relief.
    """
    for row in range(rows):
        z=z_start+(z_end-z_start)*(row/(rows-1 if rows>1 else 1))
        row_shift=(row%2)*.10
        for col in range(cols):
            u=((col-(cols-1)/2)+row_shift)*.82/max(1,(cols-1)/2)
            if abs(u)>.92: continue
            x=u*half_width
            z_mid=(z_start+z_end)*.5
            z_radius=max((z_end-z_start)*.5+.16,.18)
            v=(z-z_mid)/z_radius
            y=center_y+vertical_depth*math.sqrt(max(.08,1-u*u-v*v))-.012
            scute_size=(.095*s,.036*s,.090*s)
            plate=uv_sphere(prefix+' fitted dorsal scute',P((x,y,z),s),scute_size,mat,18,10)
            plate.rotation_euler[1]=(col-2)*.04
            if (row+col)%3==0:
                # Fine raised growth line across each third plate.
                tube(prefix+' scute growth ridge',[
                    (x-.05*s,(y+.026)*s,z-.025*s),
                    (x,(y+.038)*s,z),
                    (x+.05*s,(y+.026)*s,z+.025*s)],.007*s,'Pale reed',resolution=6)
