"""Reef, mangrove, ice, thorn, dune, and salt enemy builders."""
from enemy_character_shared import *
from structure_helpers import *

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
