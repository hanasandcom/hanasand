"""Biome-coded enemy forms assigned to the authored structure roster."""
from structure_helpers import PALETTES
from structure_builders_a import (
    build_crab, build_rootcoil, build_ice_ram, build_brood_spider,
    build_sandmaw, build_glass_strider,
)
from structure_builders_b import (
    build_forge_beetle, build_canopy_glider, build_fen_lurker,
    build_canyon_roller, build_dune_citadel, build_army_runner,
    build_army_seer, build_army_brute, build_army_viper, build_army_burrower,
)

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
