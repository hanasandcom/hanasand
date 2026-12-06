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

def build_crab(s,boss,slug):
    parts=[]
    parts.append(body_tube('Coral crab fused mantle',[(0,.66,-.78),(0,.70,-.35),(0,.74,.12),(0,.78,.54),(0,.77,.91)], [.10,.34,.47,.36,.13],s,'Scale skin',9))
    shell('Broad flattened coral carapace',(0,1.00,.02),(.79,.25,.79 if boss else .67),s,'Heartwood')
    plates('Spined coral rim',[(x,1.03,z) for z in [-.49,-.18,.16,.48] for x in [-.55,0,.55]],s,'Bark highlight',(.16,.075,.20),boss)
    for side in [-1,1]:
        for z in [-.52,.0,.48]:
            limb('Tidebreaker radial leg',(side*.37,.72,z),(side*.72,.46,z+.08),(side*(.98 if boss else .85),.14,z+.24),side,s,'Scale skin',.16 if not boss else .22)
        organic_branch('Coral crusher forearm',[P((side*.38,.68,.58),s),P((side*.62,.55,.78),s),P((side*.78,.49,.93),s)],[.16*s,.20*s,.17*s],'Scale skin',sides=32,flutes=9,steps=6)
        # A split articulated claw has a curved fixed thumb and an opposing
        # movable pincer, making the silhouette read as a crushing tool.
        organic_branch('Coral crusher fixed finger',[P((side*.74,.50,.91),s),P((side*.96,.42,1.05),s),P((side*1.02,.34,1.25),s)],[.12*s,.085*s,.006],'Bark highlight',sides=24,flutes=8,steps=5)
        organic_branch('Coral crusher articulated finger',[P((side*.78,.48,.91),s),P((side*.99,.38,.86),s),P((side*1.08,.31,.71),s)],[.11*s,.075*s,.004],'Bark highlight',sides=24,flutes=8,steps=5)
        cone_between('Pincer fixed tooth',P((side*.98,.36,1.10),s),P((side*.93,.33,1.01),s),.07*s,.002,'Bone',16)
        cone_between('Pincer movable tooth',P((side*1.01,.35,.81),s),P((side*.95,.32,.91),s),.065*s,.002,'Bone',16)
        uv_sphere('Coral claw joint socket',P((side*.79,.49,.91),s),(.18*s,.15*s,.17*s),'Heartwood',24,16)
        eye_pair('Raised tide eye',1.13,.77,s,separation=.29,mat='Heartwood')
    for i in range(14 if boss else 9):
        a=math.tau*i/(14 if boss else 9)
        tube('Coral branch growth',[(.55*math.cos(a)*s, .94*s, .32*math.sin(a)*s),(.76*math.cos(a)*s,1.12*s,.46*math.sin(a)*s),(.88*math.cos(a)*s,1.35*s,.52*math.sin(a)*s)],.045*s,'Reed',[1,.55,.03],10)
    dorsal_lattice('Coral carapace',1.0,.25,.68,-.48,.48,s,rows=6,cols=5,mat='Moss')
    return ([-1.55,0,-1.2],[1.55,1.65,1.45]) if boss else ([-1.32,0,-1.0],[1.32,1.48,1.25])

def build_rootcoil(s,boss,slug):
    pts=[(0,.54,-1.15),(.20,.58,-.83),(.34,.67,-.52),(.10,.73,-.18),(-.28,.66,.16),(-.30,.72,.48),(0,.80,.77),(.24,.88,1.03)]
    body_tube('Sinuous mangrove root body',pts,[.11,.25,.34,.39,.34,.31,.30,.18],s,'Heartwood',11)
    for i,(x,y,z) in enumerate(pts[1:-1]):
        if i%1==0:
            side=-1 if i%2 else 1
            organic_branch('Rootgrain ridge',[P((x-side*.09,y-.08,z-.10),s),P((x+side*.11,y+.06,z+.08),s)],[.04*s,.003*s],'Bark highlight')
    for side in [-1,1]:
        for z in [-.42,.18,.70]:
            organic_branch('Mangrove anchor limb',[P((side*.22,.62,z),s),P((side*.55,.43,z+.10),s),P((side*.77,.13,z+.27),s)],[.18*s,.13*s,.02],'Heartwood',sides=28,flutes=8,steps=5)
        for i in range(4 if boss else 2):
            z=-.75+i*.48
            organic_branch('Living root whip',[P((side*.14,.72,z),s),P((side*.38,1.02+i*.03,z+.12),s),P((side*.58,1.42+(i%2)*.14,z+.24),s)],[.07*s,.035*s,.002],'Bark highlight',sides=18,flutes=6,steps=5)
            # The leaf blade begins inside the raised root whip; its stalk
            # visibly overlaps the branch before flaring out above the back.
            uv_sphere('Root whip leaf socket',P((side*.47,.94,z+.13),s),(.085*s,.075*s,.10*s),'Moss',20,12)
            leaf('Mangrove canopy blade',P((side*.49,1.12,z+.18),s),P((side*.70,1.31,z+.38),s),.12*s,'Marsh leaves',i,True)
    plates('Moss-covered root armor',[(.0,.91,z) for z in [-.63,-.20,.23,.62]],s,'Moss',(.31,.11,.22),boss)
    for side in [-1,1]:
        for i in range(22 if boss else 14):
            z=-.72+i*.055; x=side*(.30+.025*math.sin(i*1.7)); y=.78+.12*math.sin(i*.9)
            uv_sphere('Attached bark knot and moss rosette',P((x,y,z),s),(.075*s,.055*s,.10*s),'Moss' if i%3 else 'Bark highlight',16,10)
    dorsal_lattice('Mangrove knot armor',.82,.34,.34,-.48,.58,s,rows=8,cols=3,mat='Bark highlight')
    eye_pair('Rootcoil knot eye',.82,.94,s,separation=.16,mat='Heartwood')
    return ([-1.3,0,-1.45],[1.3,1.68,1.42])

def build_ice_ram(s,boss,slug):
    body_tube('Glacier ram barrel',[(0,.72,-.73),(0,.75,-.35),(0,.77,.1),(0,.78,.50),(0,.85,.86)], [.08,.35,.46,.39,.21],s,'Scale skin',8)
    shell('Icefall shoulder shield',(0,1.0,.15),(.62,.22,.54),s,'Heartwood')
    for side in [-1,1]:
        # Shoulder and haunch armor anchor the four weight-bearing limbs.
        shell('Glacier shoulder mantle',(side*.40,.91,.50),(.30,.23,.34),s,'Heartwood')
        shell('Glacier haunch plate',(side*.39,.78,-.52),(.28,.25,.34),s,'Heartwood')
        limb('Frosthorn foreleg',(side*.32,.78,.54),(side*.43,.47,.65),(side*.46,.12,.78),side,s,'Bog skin',.19 if boss else .15)
        limb('Frosthorn hindleg',(side*.32,.74,-.49),(side*.44,.44,-.60),(side*.48,.12,-.76),side,s,'Bog skin',.18 if boss else .14)
        for j in range(3):
            z=.36-j*.17
            cone_between('Shoulder ice spur',P((side*.57,.94,z),s),P((side*.83,.98,z-.10),s),.095*s,.002,'Bark highlight',16)
        organic_branch('Sweeping ice ram horn',[P((side*.24,1.03,.79),s),P((side*.58,1.35,.87),s),P((side*.80,1.30,.61),s),P((side*.78,1.12,.43),s)],[.16*s,.12*s,.07*s,.002],'Pale reed',sides=30,flutes=6,steps=5)
        eye_pair('Glacial blue eye',1.05,.88,s,separation=.21,mat='Dull iron')
    for i in range(11 if boss else 7):
        z=-.48+i*.13
        cone_between('Embedded dorsal ice shard',P((0,.91,z),s),P(((i%3-1)*.10,1.34+(i%2)*.12,z-.09),s),.12*s,.003,'Bark highlight',18)
    dorsal_lattice('Glacier back plating',1.0,.22,.58,-.38,.55,s,rows=7,cols=5,mat='Pale reed')
    for i in range(42 if boss else 28):
        z=-.62+(i%14)*.085; x=((-1)**(i//14))*(.42+.08*math.sin(i*1.4)); y=.78+.16*math.sin(i*.81)
        uv_sphere('Embedded frost crystal nodule',P((x,y,z),s),(.055*s,.07*s,.09*s),'Bark highlight' if i%4 else 'Pale reed',16,10)
    return ([-1.32,0,-1.25],[1.32,1.70,1.27])

def build_brood_spider(s,boss,slug):
    shell('Briar spider abdomen',(0,.86,-.48),(.48,.47,.70 if boss else .56),s,'Heartwood')
    body_tube('Armored thorax',[(0,.78,.05),(0,.82,.40)], [.32,.30], s, 'Bark highlight')
    shell('Angular spider head',(0,.79,.69),(.34,.31,.40),s,'Scale skin')
    eye_pair('Brood jewel eye',.91,.89,s,separation=.22,mat='Dull iron')
    for side in [-1,1]:
        for idx,z in enumerate([.51,.18,-.18,-.53]):
            bend=(side*(.66+.05*idx),.56,z+.02)
            foot=(side*(1.02+.04*idx),.08,z+(.24 if idx%2==0 else -.20))
            limb('Briar brood articulated leg',(side*.24,.78,z),bend,foot,side,s,'Heartwood',.095 if not boss else .13)
            tube('Thorn spur on leg',[(bend[0]*s,.48*s,bend[2]*s),(side*(abs(bend[0])+.19)*s,.40*s,bend[2]*s)],.045*s,'Pale reed',[1,.05],10)
    for side in [-1,1]:
        organic_branch('Curved brood fangs',[P((side*.12,.70,.81),s),P((side*.19,.50,1.02),s),P((side*.11,.38,1.09),s)],[.08*s,.052*s,.002],'Bone',sides=18,flutes=5,steps=4)
        organic_branch('Thorned ovipositor',[P((side*.13,.92,-.90),s),P((side*.20,1.16,-1.04),s),P((side*.28,1.38,-1.16),s)],[.11*s,.055*s,.002],'Bark highlight',sides=18,flutes=6,steps=4)
    for i in range(9 if boss else 5):
        x=(i-4)*.13
        cone_between('Briar carapace thorn',P((x,.99,-.45),s),P((x*1.12,1.32+(i%2)*.12,-.57),s),.09*s,.002,'Pale reed',14)
    # Chitin tiles follow the curved abdomen surface and overlap at their edges.
    for row in range(7):
        z=-1.02+row*.16
        rz=.70 if boss else .56
        width=.48*math.sqrt(max(.12,1-((z+.48)/rz)**2))
        for col in range(5):
            u=(col-2)/2
            if abs(u)>.9: continue
            x=u*width*.90
            y=.86+.47*math.sqrt(max(.12,1-(x/.50)**2-((z+.48)/rz)**2))-.035
            tile=uv_sphere('Fitted overlapping thorn chitin tile',P((x,y,z),s),(.105*s,.045*s,.095*s),'Bark highlight' if (row+col)%3 else 'Moss',20,12)
            tile.rotation_euler[1]=u*.12
    for side in [-1,1]:
        for row in range(6):
            z=-.92+row*.17; x=side*(.37+.045*math.sin(row*1.3)); y=.82+.05*math.sin(row)
            uv_sphere('Side-set thorn chitin plate',P((x,y,z),s),(.11*s,.12*s,.13*s),'Heartwood',18,12)
    return ([-1.45,0,-1.55],[1.45,1.62,1.35])

def build_sandmaw(s,boss,slug):
    body_tube('Buried sandmaw trunk',[(0,.40,-1.55),(.06,.44,-1.12),(-.04,.49,-.67),(0,.58,-.22),(.07,.68,.20),(0,.74,.55)], [.05,.14,.23,.31,.39,.42],s,'Scale skin',12)
    shell('Sand armored skull',(0,.80,.57),(.50,.29,.55),s,'Heartwood')
    # Radial jaws make the face a circular trap instead of a familiar animal snout.
    for i in range(10 if boss else 7):
        a=math.tau*i/(10 if boss else 7); x=math.cos(a); y=.74+math.sin(a)*.20
        organic_branch('Radial sandmaw jaw blade',[P((x*.20,y,.76),s),P((x*.39,y+.06,.99),s),P((x*.50,y-.06,1.18),s)],[.12*s,.075*s,.002],'Bark highlight',sides=20,flutes=5,steps=4)
        cone_between('Sandmaw tooth',P((x*.34,y+.04,.93),s),P((x*.40,y-.08,1.10),s),.045*s,.001,'Bone',12)
    for side in [-1,1]:
        for z in [-.72,-.12,.42]:
            limb('Burrowing fin limb',(side*.22,.52,z),(side*.53,.38,z+.10),(side*.83,.12,z+.30),side,s,'Bark highlight',.14)
        eye_pair('Sandmaw buried eye',.96,.70,s,separation=.24,mat='Heartwood')
    plates('Sandmaw dorsal keel',[(0,.84,z) for z in [-.75,-.42,-.08,.24]],s,'Reed',(.20,.10,.24),boss)
    dorsal_lattice('Sandmaw segmented hide',.61,.38,.36,-1.02,.43,s,rows=10,cols=5,mat='Bark highlight')
    return ([-1.45,0,-1.8],[1.45,1.45,1.40])

def build_glass_strider(s,boss,slug):
    # Low, many-legged salt flat insect with a segmented crystal mantle.
    body_tube('Saltglass segmented insect thorax',[(0,.66,-.72),(0,.70,-.40),(0,.74,-.08),(0,.78,.28),(0,.82,.54)],[.08,.24,.35,.31,.17],s,'Scale skin',10)
    shell('Saltglass faceted abdomen',(0,.86,-.42),(.47,.24,.48 if boss else .40),s,'Heartwood')
    shell('Saltglass wedge head',(0,.84,.48),(.34,.26,.35),s,'Dull iron')
    for side in [-1,1]:
        for z in [-.48,-.10,.30]:
            # Six laterally splayed stilts keep the silhouette close to the ground.
            limb('Saltglass articulated stilt',(side*.22,.68,z),(side*.60,.45,z+.06),(side*(.95 if boss else .83),.10,z+.22),side,s,'Bog skin',.12 if boss else .095)
        eye_pair('Prism inset eye',1.04,.77,s,separation=.20,mat='Dull iron')
        # Thin crystal sails flare laterally and backward from a visible shoulder socket.
        for row,z in enumerate([.25,-.15,-.52]):
            shell('Crystal sail root socket',(side*.28,.91,z),(.18,.16,.19),s,'Heartwood')
            leaf('Saltglass prism sail',(side*.28,.92,z),(side*(1.18 if boss else 1.0),1.05,z-.32),.30*s,'Feather light',row,False)
            tube('Sail crystal leading edge',[(side*.28,.93,z),(side*.72,1.12,z-.12),(side*(1.18 if boss else 1.0),1.05,z-.32)],.035*s,'Pale reed',[.8,.5,.03],10)
        for j in range(3):
            organic_branch('Crested saltglass antenna',[P((side*.12,.96,.63),s),P((side*.23,1.22,.78+j*.04),s),P((side*.38,1.48,.80+j*.05),s)],[.065*s,.04*s,.001],'Bark highlight',sides=16,flutes=5,steps=4)
    for i in range(13 if boss else 9):
        z=-.60+i*.095
        x=.42*math.sin(i*2.1)
        # Embedded faceted mineral blades break the upper shell contour.
        cone_between('Embedded salt crystal blade',P((x,.91,z),s),P((x*1.3,1.24+(i%3)*.07,z-.06),s),.075*s,.002,'Pale reed',12)
    dorsal_lattice('Prism mantle facets',.88,.24,.42,-.62,.34,s,rows=8,cols=5,mat='Bark highlight')
    return ([-1.55,0,-1.25],[1.55,1.70,1.05])

def build_forge_beetle(s,boss,slug):
    body_tube('Kiln beetle segmented abdomen',[(0,.47,-.70),(0,.58,-.39),(0,.67,.04),(0,.69,.44),(0,.64,.79)],[.08,.34,.48,.37,.12],s,'Scale skin',10)
    shell('Blackened forge elytron',(0,.99,-.04),(.65,.32,.72),s,'Heartwood')
    tube('Paired elytra seam',[(0,1.24,-.60),(0,1.29,-.22),(0,1.30,.13),(0,1.20,.55)],.025*s,'Brass',resolution=8)
    for side in [-1,1]:
        for z in [-.43,.05,.45]:
            limb('Forge beetle armored leg',(side*.36,.66,z),(side*.63,.40,z+.04),(side*.86,.10,z+.16),side,s,'Bog skin',.15 if boss else .12)
        organic_branch('Twin furnace mandible',[P((side*.12,.70,.69),s),P((side*.29,.50,.95),s),P((side*.36,.38,1.06),s)],[.11*s,.075*s,.002],'Bark highlight',sides=22,flutes=6,steps=4)
        eye_pair('Coal beetle eye',.94,.77,s,separation=.25,mat='Dull iron')
    for i in range(5 if boss else 3):
        x=(i-2)*.17
        tube('Open ember vent rim',[(x*s,1.23*s,-.28*s),(x*s,1.35*s,-.28*s),(x*s,1.39*s,-.20*s)],.042*s,'Bark highlight',resolution=8)
        uv_sphere('Molten vent core',(x*s,1.36*s,-.24*s),(.045*s,.04*s,.05*s),'Fen glow',16,10)
    for i in range(10 if boss else 6):
        z=-.53+i*.12
        cone_between('Forge shell clinker',(0,.98*s,z*s),(0,1.26*s,z*s),.07*s,.002,'Pale reed',12)
    dorsal_lattice('Forge elytra armor tiles',.99,.31,.59,-.53,.53,s,rows=8,cols=5,mat='Bark highlight')
    return ([-1.38,0,-1.25],[1.38,1.62,1.35])

def build_canopy_glider(s,boss,slug):
    body_tube('Canopy glider fuselage',[(0,.55,-.95),(0,.62,-.52),(0,.72,-.12),(0,.78,.30),(0,.82,.72),(0,.87,1.03)],[.06,.24,.35,.31,.24,.08],s,'Scale skin',9)
    shell('Shoulder keel',(0,.92,.24),(.45,.20,.48),s,'Heartwood')
    for side in [-1,1]:
        # Cambered broad membranes and individual vane ridges form a winged
        # canopy beast, clearly distinct from a bird or humanoid flyer.
        leaf('Rootwing gliding sail',(side*.18,.86,.32),(side*(1.5 if boss else 1.25),.68,-.25),.61*s,'Feather',0,False)
        for j in range(6):
            t=(j+1)/7; x=side*(.18+t*(1.35 if boss else 1.10))
            tube('Raised gliding sail rib',[(side*.19,.89,.30),(x,.77,-.02),(side*(1.55 if boss else 1.30),.65,-.24)],.022*s,'Pale reed',[1,.55,.03],8)
        limb('Canopy grasping forelimb',(side*.24,.75,.38),(side*.55,.45,.59),(side*.72,.12,.68),side,s,'Bog skin',.12,True)
        limb('Canopy climbing hindlimb',(side*.20,.64,-.39),(side*.53,.39,-.52),(side*.72,.11,-.68),side,s,'Bog skin',.13,True)
        eye_pair('Canopy amber eye',1.02,.82,s,separation=.16,mat='Heartwood')
        leaf('Trailing leaf tail',(side*.08,.62,-.76),(side*.20,.46,-1.25),.17*s,'Marsh leaves',0,False)
    plates('Canopy dorsal moss plates',[(0,.94,z) for z in [-.47,-.10,.28,.57]],s,'Moss',(.20,.08,.17),boss)
    dorsal_lattice('Rootwing back scales',.78,.31,.31,-.57,.52,s,rows=8,cols=3,mat='Moss')
    return ([-1.95,0,-1.5],[1.95,1.55,1.35])

def build_fen_lurker(s,boss,slug):
    body_tube('Fen lantern lurker torso',[(0,.48,-.70),(0,.53,-.34),(0,.58,.08),(0,.60,.47),(0,.58,.83)],[.06,.30,.43,.38,.15],s,'Scale skin',10)
    shell('Wet plated back',(0,.89,.04),(.55,.20,.58),s,'Heartwood')
    for side in [-1,1]:
        for z in [-.43,.18,.63]:
            limb('Webbed marsh limb',(side*.30,.56,z),(side*.61,.35,z+.09),(side*.88,.11,z+.21),side,s,'Bog skin',.15 if boss else .12)
        eye_pair('Lantern lurker eye',.82,.76,s,separation=.24,mat='Heartwood')
        organic_branch('Fishing lure tendril',[P((side*.12,.67,.70),s),P((side*.18,1.03,.91),s),P((side*.28,1.27,1.03),s)],[.06*s,.035*s,.003],'Reed',sides=18,flutes=5,steps=4)
        uv_sphere('Lantern lure glow',(side*.28*s,1.28*s,1.04*s),(.12*s,.10*s,.10*s),'Fen glow',20,12)
    for i in range(7 if boss else 4):
        z=-.45+i*.20
        uv_sphere('Dorsal fen glow sac',((-.16 if i%2 else .16)*s,.98*s,z*s),(.09*s,.11*s,.12*s),'Fen glow',18,12)
    plates('Fen moss scutes',[(0,.95,z) for z in [-.37,.02,.39,.66]],s,'Moss',(.23,.07,.17),boss)
    dorsal_lattice('Lantern lurker scale armor',.70,.36,.48,-.48,.60,s,rows=8,cols=5,mat='Bark highlight')
    return ([-1.40,0,-1.15],[1.40,1.48,1.40])

def build_canyon_roller(s,boss,slug):
    body_tube('Canyon roller armored trunk',[(0,.54,-.79),(0,.64,-.38),(0,.72,.05),(0,.76,.47),(0,.72,.78)],[.08,.35,.45,.36,.12],s,'Scale skin',8)
    shell('Sandstone rolling carapace',(0,1.03,-.06),(.74,.34,.78 if boss else .66),s,'Heartwood')
    plates('Canyon layered rock plates',[(x,1.11,z) for z in [-.54,-.24,.08,.38,.59] for x in [-.38,0,.38]],s,'Bark highlight',(.22,.08,.19),boss)
    for side in [-1,1]:
        for z in [-.45,.50]:
            limb('Canyon block foot',(side*.41,.65,z),(side*.62,.40,z+.05),(side*.84,.13,z+.19),side,s,'Bog skin',.22 if boss else .17)
        organic_branch('Canyon brow horn',[P((side*.17,.87,.72),s),P((side*.32,1.07,.99),s),P((side*.47,1.15,1.13),s)],[.14*s,.095*s,.001],'Pale reed',sides=24,flutes=6,steps=4)
        eye_pair('Canyon amber eye',.93,.78,s,separation=.23,mat='Heartwood')
    for i in range(5 if boss else 3):
        x=(i-2)*.16
        organic_branch('Stone ridge back spike',[P((x,1.18,-.45),s),P((x+.04,1.47,-.55),s),P((x+.09,1.60,-.66),s)],[.10*s,.055*s,.002],'Bone',sides=16,flutes=5,steps=4)
    dorsal_lattice('Canyon shell courses',1.03,.33,.65,-.56,.50,s,rows=8,cols=5,mat='Bark highlight')
    return ([-1.42,0,-1.32],[1.42,1.76,1.34])

def build_dune_citadel(s,boss,slug):
    # The mega boss grows out of an armored dune wyrm with a high plated crest.
    build_sandmaw(s,True,slug)
    organic_loft_y('Citadel monarch raised throat',[(.65*s,0,.90*s,.28*s,.30*s),(.92*s,0,1.00*s,.40*s,.38*s),(1.28*s,0,1.02*s,.52*s,.46*s),(1.58*s,0,.94*s,.44*s,.38*s),(1.82*s,0,.86*s,.22*s,.21*s)],'Heartwood',segments=56,steps=5,flutes=11,flute_depth=.04)
    for side in [-1,1]:
        organic_branch('Citadel crown scythe',[P((side*.25,1.53,.88),s),P((side*.46,1.97,.90),s),P((side*.73,2.24,.94),s)],[.20*s,.13*s,.002],'Pale reed',sides=28,flutes=7,steps=5)
        eye_pair('Citadel molten eye',1.24,1.15,s,separation=.26,mat='Dull iron')
    for i in range(11):
        x=(i-5)*.13
        cone_between('Citadel crown armor tooth',P((x,1.54,.80),s),P((x*1.08,1.90+(i%3)*.08,.76),s),.10*s,.001,'Bark highlight',14)
    return ([-1.8,0,-1.9],[1.8,2.55,1.65])

def build_army_runner(s,boss,slug):
    body_tube('Sand runner elongated body',[(0,.48,-.85),(0,.55,-.35),(0,.61,.10),(0,.65,.52),(0,.58,.86)],[.06,.22,.28,.21,.08],s,'Scale skin')
    for side in [-1,1]:
        for z in [-.5,-.05,.4]: limb('Runner spring leg',(side*.18,.55,z),(side*.43,.38,z+.04),(side*.61,.08,z+.20),side,s,'Bog skin',.10)
        eye_pair('Runner black eye',.80,.76,s,separation=.14,mat='Heartwood')
    for i in range(5): cone_between('Runner dorsal spike',(0,.73*s,(-.45+i*.19)*s),(0,1.02*s,(-.50+i*.19)*s),.06*s,.001,'Pale reed',12)
    dorsal_lattice('Runner flank scales',.61,.26,.25,-.52,.43,s,rows=7,cols=3,mat='Bark highlight')
    return ([-1.02,0,-1.15],[1.02,1.1,1.10])

def build_army_seer(s,boss,slug):
    organic_loft_y('Desert seer crystal body',[(.25,0,0,.18,.16),(.51,0,.02,.28,.22),(.86,0,.04,.34,.28),(1.12,0,.04,.22,.18),(1.36,0,.04,.13,.12)],'Scale skin',segments=48,steps=4,flutes=8,flute_depth=.02)
    for side in [-1,1]:
        organic_branch('Seer floating sensory arm',[P((side*.20,.77,.05),s),P((side*.42,.92,.12),s),P((side*.61,1.16,.18),s)],[.07*s,.045*s,.002],'Reed',sides=18,flutes=5)
        uv_sphere('Seer crystal eye',(side*.115*s,1.02*s,.26*s),(.055*s,.06*s,.035*s),'Fen glow',20,12)
        cone_between('Seer crystal crown',(side*.12*s,1.20*s,.03*s),(side*.20*s,1.66*s,.07*s),.08*s,.001,'Pale reed',14)
    for i in range(6):
        a=math.tau*i/6; uv_sphere('Floating sand glass shard',(math.cos(a)*.46*s, .67*s, math.sin(a)*.42*s),(.08*s,.15*s,.08*s),'Bark highlight',16,10)
    dorsal_lattice('Seer engraved crystal',.86,.26,.25,-.12,.14,s,rows=5,cols=3,mat='Pale reed')
    return ([-.9,0,-.8],[.9,1.72,.8])

def build_army_brute(s,boss,slug):
    build_forge_beetle(s,True,slug)
    shell('Ash tusk iron-plated hump',(0,1.20,-.12),(.72,.43,.78),s,'Heartwood')
    for side in [-1,1]:
        organic_branch('Ash tusk forward ram horn',[P((side*.24,.78,.73),s),P((side*.48,.94,1.06),s),P((side*.53,1.05,1.20),s)],[.20*s,.13*s,.001],'Pale reed',sides=28,flutes=7,steps=5)
    return ([-1.45,0,-1.45],[1.45,1.75,1.50])

def build_army_viper(s,boss,slug):
    pts=[(0,.42,-1.5),(.18,.48,-1.12),(.28,.57,-.74),(.12,.66,-.34),(-.20,.69,.06),(-.27,.73,.45),(0,.83,.79)]
    body_tube('Dune whip segmented serpent',pts,[.04,.11,.16,.18,.17,.20,.26],s,'Scale skin',12)
    for side in [-1,1]:
        organic_branch('Viper jaw fang',[P((side*.12,.80,.88),s),P((side*.20,.60,1.08),s),P((side*.16,.47,1.15),s)],[.07*s,.04*s,.001],'Bone',sides=16,flutes=5,steps=4)
        eye_pair('Viper slit eye',.91,.91,s,separation=.14,mat='Heartwood')
    for i,(x,y,z) in enumerate(pts[1:-1]):
        if i%2==0:
            cone_between('Serpent dorsal needle',P((x,y+.10,z),s),P((x+.06,y+.30,z-.06),s),.06*s,.001,'Pale reed',12)
    dorsal_lattice('Dune whip overlapping scales',.66,.17,.17,-.66,.43,s,rows=9,cols=3,mat='Bark highlight')
    return ([-.8,0,-1.65],[.8,1.3,1.4])

def build_army_burrower(s,boss,slug):
    build_brood_spider(s,False,slug)
    shell('Burrower sand shovel face',(0,.75,.99),(.37,.22,.35),s,'Bark highlight')
    for side in [-1,1]:
        organic_branch('Burrower shovel fang',[P((side*.14,.64,.99),s),P((side*.25,.44,1.20),s),P((side*.32,.34,1.27),s)],[.10*s,.06*s,.001],'Bone',sides=18,flutes=5,steps=4)
    return ([-1.30,0,-1.5],[1.30,1.55,1.4])

BUILDERS={'reef':build_crab,'mangrove':build_rootcoil,'ice':build_ice_ram,'thorn':build_brood_spider,'dune':build_sandmaw,'salt':build_glass_strider,'ember':build_forge_beetle,'canopy':build_canopy_glider,'fen':build_fen_lurker,'canyon':build_canyon_roller}

ROSTER = [
    ('reef-bastion-skitter','Reef Bastion Skitter','reef-bastion','reef','small','reef',.78,['Low tide-shelled runner','Six lateral limbs','Coral crushing claws']),
    ('reef-bastion-reefbreaker','Reef Bastion Reefbreaker','reef-bastion','reef','boss','reef',1.28,['Boss-class coral carapace','Oversized crushing claws','Branching reef crown']),
    ('mangrove-snare-rootling','Mangrove Snare Rootling','mangrove-snare','mangrove','small','mangrove',.82,['Coiled root body','Anchor limbs','Leaf-fringed root whips']),
    ('mangrove-snare-great-constrictor','Mangrove Snare Great Constrictor','mangrove-snare','mangrove','boss','mangrove',1.22,['Thick sinuous trunk','Six root anchors','High canopy tendrils']),
    ('icefall-beacon-shardling','Icefall Beacon Shardling','icefall-beacon','ice','small','ice',.82,['Low ice ram silhouette','Sweeping paired horns','Embedded glacier shards']),
    ('icefall-beacon-frosthorn','Icefall Beacon Frosthorn','icefall-beacon','ice','boss','ice',1.25,['Massive glacier shoulder shield','Curved frost horns','Layered dorsal ice blades']),
    ('thornheart-nest-briar-stalker','Thornheart Nest Briar Stalker','thornheart-nest','thorn','small','thorn',.82,['Eight jointed legs','Briar fangs','Hooked nest stinger']),
    ('thornheart-nest-crown-broodmother','Thornheart Nest Crown Broodmother','thornheart-nest','thorn','boss','thorn',1.28,['Heavy brood abdomen','Eight thorned limbs','Crown of barbed spines']),
    ('dune-maw-sand-pup','Dune Maw Sand Pup','dune-maw','dune','small','dune',.78,['Burrowing segmented body','Radial jaw blades','Sand-colored dorsal keel']),
    ('dune-maw-gaping-titan','Dune Maw Gaping Titan','dune-maw','dune','boss','dune',1.30,['Enlarged radial maw','Burrowing flank fins','Layered sand armor']),
    ('saltglass-spire-mirror-strider','Saltglass Spire Mirror Strider','saltglass-spire','salt','small','salt',.80,['Needle-thin stilt limbs','Wide saltglass sails','Facet antenna crown']),
    ('saltglass-spire-prism-matron','Saltglass Spire Prism Matron','saltglass-spire','salt','boss','salt',1.22,['Tall faceted silhouette','Broad prism sails','Long crystal crown']),
    ('ember-kiln-cinder-scarab','Ember Kiln Cinder Scarab','ember-kiln','ember','small','ember',.80,['Low blackened elytra','Six furnace legs','Molten vent cores']),
    ('ember-kiln-forge-colossus','Ember Kiln Forge Colossus','ember-kiln','ember','boss','ember',1.27,['Heavy kiln-shell armor','Molten back vents','Clinker spine and mandibles']),
    ('skyroot-watch-canopy-glider','Skyroot Watch Canopy Glider','skyroot-watch','canopy','small','canopy',.82,['Broad cambered gliding sails','Root-grasping limbs','Long leaf tail']),
    ('skyroot-watch-rootwing-elder','Skyroot Watch Rootwing Elder','skyroot-watch','canopy','boss','canopy',1.23,['Canopy-wide gliding membranes','Ribbed rootwing sails','Moss-plated dorsal keel']),
    ('fen-lantern-shrine-lantern-newt','Fen Lantern Shrine Lantern Newt','fen-lantern-shrine','fen','small','fen',.78,['Six low webbed limbs','Luminous dorsal sacs','Paired lantern lures']),
    ('fen-lantern-shrine-marsh-lurker','Fen Lantern Shrine Marsh Lurker','fen-lantern-shrine','fen','boss','fen',1.25,['Broad wetland body','Bright fen lantern sacs','Moss-armored back']),
    ('canyon-tollgate-cliff-roller','Canyon Tollgate Cliff Roller','canyon-tollgate','canyon','small','canyon',.82,['Blocky sandstone carapace','Four planted limbs','Canyon brow horns']),
    ('canyon-tollgate-crown-ravager','Canyon Tollgate Crown Ravager','canyon-tollgate','canyon','boss','canyon',1.25,['Layered rock plates','Crown of stone ridges','Heavy canyon horns']),
    ('dune-maw-citadel-sun-eater','Dune Maw Citadel Sun Eater','dune-maw-citadel','dune','mega-boss','mega',1.48,['Citadel-scale armored wyrm','Raised monarch throat','Twin scythe crown']),
    ('dune-maw-citadel-army-sand-runner','Citadel Army Sand Runner','dune-maw-citadel','dune-runner','army','mega',.68,['Fast six-legged vanguard','Needle dorsal ridge','Pack runner']),
    ('dune-maw-citadel-army-glass-seer','Citadel Army Glass Seer','dune-maw-citadel','dune-seer','army','mega',.78,['Tall crystal stalker','Floating sandglass shards','Glowing sight organs']),
    ('dune-maw-citadel-army-ash-tusk','Citadel Army Ash Tusk','dune-maw-citadel','dune-brute','army','mega',.88,['Heavy ash-black carapace','Paired forward tusks','Molten vent core']),
    ('dune-maw-citadel-army-dune-whip','Citadel Army Dune Whip','dune-maw-citadel','dune-viper','army','mega',.72,['Sinuous segmented serpent','Needle dorsal spines','Hooked jaw fangs']),
    ('dune-maw-citadel-army-burrow-spider','Citadel Army Burrow Spider','dune-maw-citadel','dune-burrower','army','mega',.78,['Eight low digging legs','Sand shovel brow','Twin heavy digging fangs']),
]

def make_build(archetype,scale,boss,slug):
    if archetype=='dune-citadel': fn=build_dune_citadel
    elif archetype=='dune-runner': fn=build_army_runner
    elif archetype=='dune-seer': fn=build_army_seer
    elif archetype=='dune-brute': fn=build_army_brute
    elif archetype=='dune-viper': fn=build_army_viper
    elif archetype=='dune-burrower': fn=build_army_burrower
    else: fn=BUILDERS[archetype]
    def build(): return fn(scale,boss,slug)
    return build

def descriptors():
    from types import SimpleNamespace
    out=[]
    for slug,name,structure_id,archetype,tier,palette_key,scale,features in ROSTER:
        palette=PALETTES['dune'] if palette_key=='mega' else PALETTES[palette_key]
        out.append(SimpleNamespace(SLUG=slug,NAME=name,STRUCTURE_ID=structure_id,ARCHETYPE=archetype,TIER=tier,PALETTE=palette,SCALE=scale,FEATURES=features,build=make_build('dune-citadel' if archetype=='mega' else archetype,scale,tier in {'boss','mega-boss'},slug)))
    return out
