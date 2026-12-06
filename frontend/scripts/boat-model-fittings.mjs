export function addBoatFittings({THREE,mats,linen,root,level,rich,box,sphere,tube,rod,width}) {
    // Raised red stern platform, timber corner posts and curved backrest.
    for(let i=0;i<5;i++)box('Red stern deck plank',[0,1.29,.90+i*.22],[1.60,.095,.20],i%2?'red':'redLight')
    for(const x of [-.84,.84]){for(const z of [.78,1.84]){box('Stern upright',[x,1.28,z],[.23,.70,.23],'trim');box('Post cap',[x,1.66,z],[.28,.13,.28],(level>=9 && z>1)?'gold':level>=3 && z<1?'iron':'trim')}box('Stern side frame',[x,1.38,1.31],[.18,.16,1.25],'trim')}
    tube('Curved stern rail',[[-.83,1.65,1.84],[-.42,1.49,1.86],[0,1.44,1.88],[.42,1.49,1.86],[.83,1.65,1.84]],.075,'trim',24)
    // Mast, cross spar, flag, and a smooth billowed cream sail.
    rod('Main mast',[0,.95,.03],[0,3.24,.03],.105,'trimDark');sphere('Mast finial',[0,3.27,.03],.14,rich?'gold':'trim')
    rod('Sail yard',[-1.48,2.83,-.10],[1.48,2.83,-.10],.075,'trimDark')
    const vs=[],uv=[],indices=[], nx=32,ny=22
    for(let j=0;j<=ny;j++){const t=j/ny;for(let i=0;i<=nx;i++){const u=i/nx;const x=(u-.5)*(2.52-.35*t), y=2.77-1.66*t+.06*Math.sin(Math.PI*u)-.16*t*Math.sin(Math.PI*u), z=-.10-.44*Math.sin(Math.PI*u)*Math.sin(Math.PI*t*.88);vs.push(x,y,z);uv.push(u,1-t)}}
    for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){let a=j*(nx+1)+i,b=a+nx+1;indices.push(a,b,a+1,b,b+1,a+1)}
    const sailgeo=new THREE.BufferGeometry();sailgeo.setAttribute('position',new THREE.Float32BufferAttribute(vs,3));sailgeo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));sailgeo.setIndex(indices);sailgeo.computeVertexNormals()
    const sailmat=mats.sail.clone();sailmat.side=THREE.DoubleSide;sailmat.map=linen
    const stripe=mats.blue.clone();stripe.side=THREE.DoubleSide;stripe.map=linen
    if(level>=8)for(let j=0;j<ny;j++)for(let i=0;i<nx;i++)sailgeo.addGroup((j*nx+i)*6,6,((i>=5&&i<10)||(i>=22&&i<27))?1:0)
    const sail=new THREE.Mesh(sailgeo,level>=8?[sailmat,stripe]:sailmat);sail.name=level>=8?'Cream sail with blue stripes':'Billowed cream canvas';root.add(sail)
    for(const u of [.30,.68]){const pts=[];for(let j=0;j<=16;j++){let t=j/16;pts.push([(u-.5)*(2.52-.35*t),2.77-1.66*t+.06*Math.sin(Math.PI*u)-.16*t*Math.sin(Math.PI*u),-.109-.44*Math.sin(Math.PI*u)*Math.sin(Math.PI*t*.88)])}tube('Sail stitched seam',pts,.008,'rope',20)}
    // Reinforced stitched canvas hems around the outer edges.
    for(const u of [0,1]){const pts=[];for(let j=0;j<=20;j++){const t=j/20;pts.push([(u-.5)*(2.52-.35*t),2.77-1.66*t+.06*Math.sin(Math.PI*u)-.16*t*Math.sin(Math.PI*u),-.10-.44*Math.sin(Math.PI*u)*Math.sin(Math.PI*t*.88)])}tube('Canvas side hem',pts,.018,'sail',24)}
    {const pts=[];for(let i=0;i<=24;i++){const u=i/24;pts.push([(u-.5)*2.17,1.11-.10*Math.sin(Math.PI*u),-.10-.44*Math.sin(Math.PI*u)*Math.sin(Math.PI*.88)])}tube('Canvas bottom hem',pts,.018,'sail',30)}
    // Short contrasting stitches sit on top of the canvas seams.
    for(const u of [.30,.68])for(let j=0;j<24;j++){
        const points=[];for(const t of [j/24+.006,j/24+.021])points.push([(u-.5)*(2.52-.35*t),2.77-1.66*t+.06*Math.sin(Math.PI*u)-.16*t*Math.sin(Math.PI*u),-.115-.44*Math.sin(Math.PI*u)*Math.sin(Math.PI*t*.88)])
        rod('Canvas stitching',points[0],points[1],.006,'ropeDark')
    }
    const flagShape=new THREE.Shape();flagShape.moveTo(0,0);flagShape.lineTo(.55,.02);flagShape.lineTo(.91,-.12);flagShape.lineTo(.69,-.20);flagShape.lineTo(.92,-.33);flagShape.lineTo(.43,-.25);flagShape.lineTo(0,-.24);flagShape.closePath();const flag=new THREE.Mesh(new THREE.ShapeGeometry(flagShape,12),new THREE.MeshStandardMaterial({name:'Red pennant',color:0xb51f27,roughness:.85,side:THREE.DoubleSide}));flag.position.set(.08,3.08,.07);root.add(flag)
    // Gold rope rigging and several thick wraps around mast and yard.
    const ropes=[[[0,2.92,-.02],[-1.12,1.08,-1.63]],[[0,2.9,.02],[1.07,1.08,-1.55]],[[0,2.95,.04],[-.78,1.48,1.65]],[[0,2.95,.04],[.78,1.48,1.65]],[[-1.18,1.12,-.15],[-1.15,1.06,-1.2]],[[1.18,1.12,-.15],[1.15,1.06,-1.2]]]
    for(const [a,b] of ropes){const mid=[(a[0]+b[0])/2,(a[1]+b[1])/2-.06,(a[2]+b[2])/2];tube('Rigging rope',[a,mid,b],.034,'rope',24)}
    for(let i=0;i<4;i++){const m=new THREE.Mesh(new THREE.TorusGeometry(.126,.026,7,18),mats.rope);m.rotation.x=Math.PI/2;m.position.set(0,2.70+i*.065,.03);m.name='Rope wraps';root.add(m)}
    // Rings around the yard and brass fasteners provide the rope and timber detail.
    for(const x of [-1.15,-.65,.65,1.15])for(let j=0;j<3;j++){
        const wrap=new THREE.Mesh(new THREE.TorusGeometry(.085,.017,7,16),mats.rope);wrap.rotation.y=Math.PI/2;wrap.position.set(x+j*.045,2.83,-.10);wrap.name='Yard rope lashing';root.add(wrap)
    }
    for(const x of [-.84,.84])for(const z of [.78,1.84]){
        for(const y of [1.12,1.40])sphere('Stern post brass bolt',[x+(x<0?-.12:.12),y,z-.02],.025,'gold')
    }
    for(let i=0;i<5;i++){const z=.90+i*.22;for(const x of [-.67,.67])sphere('Stern plank nail',[x,1.344,z],.014,'gold')}
    // Bow stem, brass mooring ring, square hatch and rope coil.
    box('Bow stem',[0,.76,-2.15],[.31,.85,.34],'trim');rod('Bow keel',[0,.45,-2.10],[0,.02,-2.55],.12,'trimDark')
    const ring=new THREE.Mesh(new THREE.TorusGeometry(.16,.035,9,24),mats[level===4||level===7?'iron':'gold']);ring.name='Bow mooring ring';ring.position.set(0,.85,-2.34);root.add(ring)
    box('Hatch dark frame',[-.49,1.035,-1.05],[.72,.10,.67],'hullDark');box('Hatch red base',[-.49,1.10,-1.05],[.57,.04,.53],'red')
    for(let i=0;i<4;i++){let k=-.72+i*.15;box('Hatch lattice',[k,1.13,-1.05],[.035,.045,.54],'iron');box('Hatch lattice',[-.49,1.13,-1.28+i*.15],[.57,.045,.035],'iron')}
    for(let n=0;n<3;n++){const m=new THREE.Mesh(new THREE.TorusGeometry(.13+n*.065,.028,8,24),mats.rope);m.rotation.x=Math.PI/2;m.position.set(.58,1.065,-1.04);m.name='Coiled rope';root.add(m)}
    for(const side of [-1,1])for(const z of [-1.5,.15])sphere('Gunwale peg',[side*width((z+2.30)/4.95),1.11,z],.09,rich?'gold':'trim')
    // The fittings follow the individual reference illustrations.
    if(level>=2)for(const x of [-1.19,1.19]){
        const collar=new THREE.Mesh(new THREE.TorusGeometry(.083,.022,8,20),mats.iron);collar.rotation.y=Math.PI/2;collar.position.set(x,2.83,-.10);collar.name='Iron yard collar';root.add(collar)
    }
    if(level>=3)for(const x of [-.84,.84])box('Iron forward post footing',[x,1.02,.78],[.27,.12,.27],'iron')
    if(level>=4)for(const side of [-1,1])for(const z of [-1.1,.15]){
        const w=width((z+2.30)/4.95)*1.03
        box('Gunwale iron bracket',[side*w,1.045,z],[.16,.18,.23],level>=9?'gold':'iron')
        sphere('Bracket rivet',[side*(w+.08),1.05,z],.025,'iron')
    }
    if(level>=6){
        const base=new THREE.Mesh(new THREE.CylinderGeometry(.23,.27,.08,24),mats.iron);base.position.set(0,1.05,.03);base.name='Iron mast footing';root.add(base)
        for(let n=0;n<4;n++)sphere('Mast footing rivet',[.2*Math.cos(n*Math.PI/2),1.095,.03+.2*Math.sin(n*Math.PI/2)],.025,'gold')
    }
    if(level>=7)for(const x of [-.84,.84])box('Iron stern upright band',[x,1.45,1.84],[.25,.22,.25],'iron')
    if(level>=9){
        for(const x of [-.84,.84])box('Gilded forward post trim',[x,1.68,.78],[.19,.04,.19],'gold')
        const collar=new THREE.Mesh(new THREE.TorusGeometry(.14,.035,8,20),mats.gold);collar.rotation.x=Math.PI/2;collar.position.set(0,1.12,.03);collar.name='Gold mast collar';root.add(collar)
    }
    if(level>=10){
        box('Gilded bow plate',[0,.86,-2.32],[.31,.30,.075],'gold')
        for(const x of [-1.46,1.46]){const tip=new THREE.Mesh(new THREE.SphereGeometry(.079,12,8),mats.gold);tip.position.set(x,2.83,-.10);tip.name='Gold yard tip';root.add(tip)}
        for(const x of [-.84,.84])box('Golden forward post cap',[x,1.66,.78],[.28,.13,.28],'gold')
    }
    return root
}
