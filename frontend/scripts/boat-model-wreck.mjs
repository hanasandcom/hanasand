export function buildWreckedBoat({THREE,mats,root,box,tube,rod,width,zAt}) {
    const wreckWood=mats.broken.clone();wreckWood.side=THREE.DoubleSide
    // Each board carries its own grain, cracks and knots in local coordinates,
    // so the marks follow the board as it is tilted or scattered.
    function detailPlank(board,size,seed){
        const longX=size[0]>size[2], len=longX?size[0]:size[2], breadth=longX?size[2]:size[0], top=size[1]/2+.003
        const local=(along,across)=>longX?new THREE.Vector3(along,top,across):new THREE.Vector3(across,top,along)
        function line(name,coords,r,material){const curve=new THREE.CatmullRomCurve3(coords.map(([a,b])=>local(a,b)));const item=new THREE.Mesh(new THREE.TubeGeometry(curve,Math.max(8,coords.length*4),r,5,false),mats[material]);item.name=name;board.add(item)}
        for(let k=0;k<4;k++){
            const across=(-.34+k*.22)*breadth,phase=seed*.8+k
            const points=[];for(let j=0;j<7;j++){const a=len*(-.43+j*.14),b=across+Math.sin(j*1.4+phase)*breadth*.025;points.push([a,b])}
            line('Carved wood grain',points,.003,k===1?'trimDark':'hullDark')
        }
        const knotAlong=len*((seed%3-1)*.13), knotAcross=((seed%2)*2-1)*breadth*.1
        const knot=[];for(let j=0;j<=20;j++){const angle=j*Math.PI*2/20;knot.push([knotAlong+Math.cos(angle)*Math.min(.07,len*.09),knotAcross+Math.sin(angle)*breadth*.13])}
        line('Wood knot',knot,.004,'hullDark')
        const crackSide=seed%2?1:-1
        line('Split wood crack',[[crackSide*len*.49,-breadth*.12],[crackSide*len*.39,-breadth*.02],[crackSide*len*.32,-breadth*.09],[crackSide*len*.23,breadth*.03]],.006,'hullDark')
        line('Forked crack',[[crackSide*len*.36,-breadth*.05],[crackSide*len*.31,breadth*.08],[crackSide*len*.25,breadth*.13]],.0035,'hullDark')
        // Several small tapered splinters at the broken end.
        for(let k=0;k<3;k++){
            const across=(-.3+k*.3)*breadth, tip=local(crackSide*len*.49,across)
            const splinter=new THREE.Mesh(new THREE.ConeGeometry(Math.min(.025,breadth*.13),.11,5),mats[seed%2?'deckAlt':'broken'])
            splinter.rotation.z=longX?(crackSide<0?Math.PI/2:-Math.PI/2):0
            if(!longX)splinter.rotation.x=crackSide<0?-Math.PI/2:Math.PI/2
            splinter.position.copy(tip);splinter.position.y-=.022;splinter.name='Tapered broken wood end';board.add(splinter)
        }
    }
    // Broken, splayed hull fragments, with deliberately uneven top edges and gaps.
    for(const side of [-1,1])for(let band=0;band<3;band++){
        const intervals=side===-1?[[.08,.40],[.46,.71],[.77,.94]]:[[.10,.25],[.36,.53],[.66,.90]]
        for(const [start,end] of intervals){
            const vertices=[],triangles=[],n=12
            for(let i=0;i<=n;i++){
                const t=start+(end-start)*i/n,w=width(t),splinter=(i===0||i===n)?-.07:Math.sin(i*2.2+band)*.025
                const x=side*(w*(.52+band*.14)+band*.08), y=.16+band*.12
                vertices.push(x,y,zAt(t),x+side*.075,y+.105+splinter,zAt(t))
            }
            for(let i=0;i<n;i++){let a=i*2,b=a+2;triangles.push(a,b,a+1,b,b+1,a+1)}
            const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));geo.setIndex(triangles);geo.computeVertexNormals()
            const piece=new THREE.Mesh(geo,wreckWood);piece.name='Collapsed hull fragment';root.add(piece)
            // Grain follows the curved surface of each broken hull plank.
            for(let lineIndex=0;lineIndex<2;lineIndex++){
                const points=[];for(let j=0;j<=10;j++){const t=start+(end-start)*(.05+j*.09),w=width(t);points.push([side*(w*(.52+band*.14)+band*.08+.022+lineIndex*.025),.16+band*.12+.035+lineIndex*.035,zAt(t)])}
                tube('Hull fragment wood grain',points,.0035,'hullDark',16)
            }
        }
    }
    // A low, fractured floor made of separate boards, exposing the gaps below.
    for(let i=0;i<14;i++){
        if([3,7,11].includes(i))continue
        const z=-1.65+i*.255,t=(z+2.30)/4.95,w=width(t)*(.48+(i%3)*.08)
        const plank=box('Broken deck board',[((i%4)-1.5)*.10,.18+(i%3)*.025,z],[w*2,.09,.20],i%2?'broken':'hullDark',((i%5)-2)*.055)
        plank.rotation.z=((i%4)-1.5)*.035
        detailPlank(plank,[w*2,.09,.20],i)
    }
    // Exposed, twisted ribs and the snapped keel hold the debris together.
    for(const z of [-1.25,-.65,.10,.8,1.45]){
        const t=(z+2.30)/4.95,w=width(t)
        for(const side of [-1,1])rod('Exposed broken rib',[side*.26,.13,z],[side*w*.79,.48,z+.06],.052,'trimDark')
    }
    rod('Cracked keel',[0,.13,-1.9],[.09,.10,.35],.09,'hullDark')
    rod('Detached keel',[.13,.10,.52],[.35,.13,2.10],.09,'hullDark')
    rod('Snapped mast stump',[-.18,.20,.05],[-.11,.66,.03],.11,'trimDark')
    rod('Fallen mast',[-.14,.31,.08],[1.35,.17,-1.30],.105,'trimDark')
    rod('Fallen yard',[.22,.23,.72],[-1.32,.18,1.48],.06,'broken')
    const wreckage=[[[.36,.28,-.25],[.18,.09,1.45],.48],[[-.38,.29,.23],[.22,.10,1.38],-.75],[[1.18,.13,-1.05],[.23,.10,1.28],.72],[[-1.02,.14,1.08],[.24,.10,1.20],-.48],[[.58,.31,.88],[.20,.09,.92],1.03],[[-.65,.20,-.85],[.18,.10,.87],-.4]]
    for(const [p,size,angle] of wreckage){const debris=box('Loose splintered plank',p,size,'broken',angle);debris.rotation.z=.08*Math.sin(angle*5);detailPlank(debris,size,Math.round((angle+2)*10))}
    for(let i=0;i<5;i++){const size=[.13,.08,.38];const fragment=box('Jagged splinter',[-.8+i*.34,.26,-.48+i*.13],size,i%2?'hullDark':'broken',i*.31);detailPlank(fragment,size,i+20)}
    // Torn rope and a broken stern post make the wreck readable at a glance.
    tube('Loose rope',[[-.7,.19,-1.20],[-.38,.23,-.92],[.02,.20,-1.03],[.20,.18,-.72]],.035,'ropeDark',24)
    const post=box('Fallen stern post',[-.58,.25,1.38],[.22,.20,.72],'trimDark',.42);post.rotation.z=.18;detailPlank(post,[.22,.20,.72],32)
    // Finish the exposed cylindrical timbers with longitudinal grain and cracks.
    for(const timber of root.children.filter(item=>item.isMesh && /rib|keel|mast|yard/i.test(item.name) && item.geometry.type==='CylinderGeometry')){
        const radius=timber.geometry.parameters.radiusTop, length=timber.geometry.parameters.height
        for(let k=0;k<8;k++){
            const angle=k*Math.PI/4, points=[]
            for(let j=0;j<=10;j++){const y=length*(-.46+j*.092),a=angle+Math.sin(j*.9+k)*.035;points.push(new THREE.Vector3(Math.cos(a)*(radius+.002),y,Math.sin(a)*(radius+.002)))}
            const grain=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),20,.0035,5,false),mats.hullDark);grain.name='Timber grain and cracks';timber.add(grain)
        }
        const ring=new THREE.Mesh(new THREE.TorusGeometry(radius*.38,.004,5,16),mats.hullDark);ring.position.y=length*.502;ring.rotation.x=Math.PI/2;ring.name='Broken timber end grain';timber.add(ring)
    }
    // Knots and cracks sit directly on both sides of each curved hull fragment.
    for(const piece of root.children.filter(item=>item.name==='Collapsed hull fragment')){
        const a=piece.geometry.attributes.position, count=a.count, index=Math.floor(count*.5/2)*2
        const p0=new THREE.Vector3().fromBufferAttribute(a,index),p1=new THREE.Vector3().fromBufferAttribute(a,index+1)
        const center=p0.clone().lerp(p1,.5), dir=p1.clone().sub(p0).normalize(), tangent=new THREE.Vector3(0,0,1)
        const points=[];for(let j=0;j<=16;j++){const angle=j*Math.PI*2/16;points.push(center.clone().addScaledVector(dir,Math.sin(angle)*.015).addScaledVector(tangent,Math.cos(angle)*.035))}
        const knot=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),24,.004,5,false),mats.hullDark);knot.name='Hull plank knot';root.add(knot)
        const crack=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([center.clone().addScaledVector(tangent,-.12),center.clone().addScaledVector(dir,.015).addScaledVector(tangent,-.07),center.clone().addScaledVector(dir,-.01),center.clone().addScaledVector(tangent,.07)]),20,.004,5,false),mats.hullDark);crack.name='Hull plank crack';root.add(crack)
    }
    return root
}
