"""Ember, canopy, fen, canyon, and citadel army builders."""
from enemy_character_shared import *
from structure_helpers import *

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
