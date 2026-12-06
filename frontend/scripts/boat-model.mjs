import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { buildWreckedBoat } from './boat-model-wreck.mjs'
import { addBoatFittings } from './boat-model-fittings.mjs'

export function model(level, mats, linen) {
    const root = new THREE.Group()
    const broken = level === 0
    const rich = level >= 9
    function vec(x,y,z) { return new THREE.Vector3(x,y,z) }
    function box(name, p, size, mat, rotation=0) { const m=new THREE.Mesh(new RoundedBoxGeometry(...size,2,Math.min(...size)*0.12),mats[mat]);m.name=name;m.position.set(...p);m.rotation.y=rotation;root.add(m);return m }
    function sphere(name,p,r,mat) { const m=new THREE.Mesh(new THREE.SphereGeometry(r,12,8),mats[mat]);m.name=name;m.position.set(...p);root.add(m) }
    function tube(name,points,r,mat,segments=24) {const c=new THREE.CatmullRomCurve3(points.map(p=>vec(...p))); const m=new THREE.Mesh(new THREE.TubeGeometry(c,segments,r,7,false),mats[mat]);m.name=name;root.add(m)}
    function rod(name,a,b,r,mat) { const aa=vec(...a), bb=vec(...b); const m=new THREE.Mesh(new THREE.CylinderGeometry(r,r,aa.distanceTo(bb),12),mats[mat]);m.name=name;m.position.copy(aa.clone().add(bb).multiplyScalar(.5));m.quaternion.setFromUnitVectors(vec(0,1,0),bb.clone().sub(aa).normalize());root.add(m) }
    function width(t){return 1.34*Math.pow(Math.max(0,Math.sin(Math.PI*t)),0.53)*(0.91+0.16*t)}
    const zAt=t=>-2.30+4.95*t
    if (broken) return buildWreckedBoat({THREE,mats,root,box,tube,rod,width,zAt})
    for(let band=0;band<5;band++){
        const y0=.15+band*.16, y1=y0+.16, f0=.48+band*.115, f1=.48+(band+1)*.115
        const v=[],idx=[], n=48
        for(let i=0;i<=n;i++){const t=i/n;const w=width(t);for(const side of [-1,1]){v.push(side*w*f0,y0,zAt(t));v.push(side*w*f1,y1,zAt(t))}}
        for(let i=0;i<n;i++)for(let side=0;side<2;side++){const a=i*4+side*2,b=a+4; if(side===0)idx.push(a,b,a+1,b,b+1,a+1);else idx.push(a,a+1,b,b,a+1,b+1)}
        const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(v,3));geo.setIndex(idx);geo.computeVertexNormals();const mesh=new THREE.Mesh(geo,mats[band%2?'hullLight':'hull']);mesh.name=`Hull plank ${band+1}`;root.add(mesh)
        for(const side of [-1,1]) {let points=[];for(let i=0;i<=24;i++){const t=i/24;points.push([side*width(t)*f1,y1,zAt(t)])}tube('Hull plank seam',points,.018,'hullDark',48)}
        // Fine carved grain follows each curved hull board rather than crossing seams.
        if(!broken)for(const side of [-1,1])for(let grain=0;grain<3;grain++){
            const fraction=.22+grain*.25, f=f0+(f1-f0)*fraction, y=y0+(y1-y0)*fraction
            for(let section=0;section<3;section++){
                const pts=[];for(let k=0;k<=8;k++){const t=.05+section*.30+k*.026, ripple=Math.sin(k*1.4+band*2+grain)*.002;pts.push([side*(width(t)*f+.003),y+ripple,zAt(t)])}
                tube('Carved hull wood grain',pts,.003,grain===1?'trimDark':'hullDark',12)
            }
        }

    }
    // A continuous keel and floor close the hull beneath the decorative planks.
    // The outline converges at both ends; no end faces are left open.
    function hullSkin(name, y, scale, material, upwards) {
        const vertices=[], triangles=[], segments=96
        for(let i=0;i<=segments;i++){const t=i/segments,w=width(t)*scale;vertices.push(-w,y,zAt(t),w,y,zAt(t))}
        for(let i=0;i<segments;i++){const a=i*2,b=a+2;if(upwards)triangles.push(a,b,a+1,b,b+1,a+1);else triangles.push(a,a+1,b,b,a+1,b+1)}
        const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));geometry.setIndex(triangles);geometry.computeVertexNormals()
        const mesh=new THREE.Mesh(geometry,mats[material]);mesh.name=name;root.add(mesh)
    }
    hullSkin('Solid hull bottom',.15,.48,'hullDark',false)
    hullSkin('Solid deck beneath planks',.914,1.045,'hullDark',true)
    // A keel and end stems reinforce the continuous lower shell.
    tube('Underwater keel',[[0,.15,-2.30],[0,.10,-1.4],[0,.08,0],[0,.10,1.5],[0,.15,2.65]],.07,'hullDark',48)
    rod('Solid bow stem',[0,.15,-2.30],[0,.98,-2.30],.07,'trimDark')
    rod('Solid stern stem',[0,.15,2.65],[0,.98,2.65],.07,'trimDark')
    // Close-spaced inner ribs make the open deck read as a usable wooden boat.
    if(!broken) for(let i=0;i<10;i++){const t=.14+i*.08,w=width(t);const z=zAt(t);for(const side of [-1,1]){
        rod('Interior rib',[side*w*.89,.96,z],[side*w*1.04,1.10,z],.035,'trim')
        sphere('Rib fastening',[side*w*.92,.985,z],.018,'gold')
    }}
    // Wooden deck boards are clipped to the hull width.
    for(let i=0;i<20;i++){let z=-2.0+i*.245,t=(z+2.30)/4.95,w=width(t)*.92;if(w<.22)continue;if(broken && i>=5 && i<=9)continue;box('Deck plank',[0,.965,z],[w*2,.09,.225],i%3===0?'deckAlt':'deck')}
    // Fine, irregular inlaid grain and small fastenings on the deck boards.
    if(!broken)for(let i=0;i<20;i++){
        const z=-2.0+i*.245,t=(z+2.30)/4.95,w=width(t)*.86;if(w<.25)continue
        for(let line=0;line<3;line++){const zline=z-.065+line*.064,span=w*(.55+.12*((i+line)%3))
            tube('Wood grain',[[ -span,1.015,zline],[ -span*.3,1.016,zline+.008],[span*.35,1.016,zline-.006],[span,1.015,zline+.003]],.0035,line===1?'trim':'trimDark',12)}
        for(const side of [-1,1])sphere('Deck nail',[side*w*.80,1.017,z],.012,'iron')
    }
    // Thick curved gunwale and carved sides.
    for(const side of [-1,1]){const points=[];for(let i=0;i<=24;i++){let t=i/24; if(broken&&side===1&&t>.34&&t<.68){if(points.length>2)tube('Broken rim',points,.085,'broken',32);points.length=0;continue}points.push([side*width(t)*1.03,1.03,zAt(t)])}if(points.length>2)tube('Rounded gunwale',points,.095,broken?'broken':level>=5?'blue':level>=2?'iron':'trimDark',48)}
    return addBoatFittings({THREE,mats,linen,root,level,rich,box,sphere,tube,rod,width})
}
