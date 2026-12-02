/* Island's RNG [ Survival ] · Continuous 3D World Renderer
 * Procedural geometry is a temporary art source. Replace individual catalog entries
 * with atlas/model assets later without changing gameplay or object dimensions.
 */
(()=>{'use strict';
const ASSET_CATALOG=Object.freeze({
 grassTuft:{width:.42,depth:.34,height:.24,anchor:'ground'},
 flowerPatch:{width:.58,depth:.48,height:.32,anchor:'ground'},
 fern:{width:.95,depth:.82,height:.72,anchor:'ground'},
 bush:{width:1.5,depth:1.25,height:1.35,anchor:'ground'},
 palmSmall:{width:1.8,depth:1.8,height:4.8,anchor:'ground'},
 palmMedium:{width:2.5,depth:2.4,height:7.2,anchor:'ground'},
 palmLarge:{width:3.4,depth:3.2,height:10.5,anchor:'ground'},
 jungleTree:{width:4.2,depth:3.8,height:9.4,anchor:'ground'},
 rockSmall:{width:1.1,depth:.9,height:.8,anchor:'ground'},
 boulder:{width:2.8,depth:2.2,height:2.1,anchor:'ground'},
 copperVein:{width:2.1,depth:1.7,height:1.55,anchor:'ground'},
 ironVein:{width:2.3,depth:1.9,height:1.65,anchor:'ground'},
 woodenCrate:{width:1.1,depth:1.1,height:1.0,anchor:'ground'},
 barrel:{width:.75,depth:.75,height:1.1,anchor:'ground'},
 workbench:{width:2.2,depth:1.35,height:1.25,anchor:'ground'},
 miner:{width:3.6,depth:2.8,height:3.2,anchor:'ground'},
 steamMiner:{width:4.2,depth:3.4,height:4.1,anchor:'ground'},
 electricMiner:{width:3.8,depth:3.3,height:3.5,anchor:'ground'},
 furnace:{width:2.5,depth:2.2,height:3.1,anchor:'ground'},
 generator:{width:3.4,depth:2.7,height:2.7,anchor:'ground'},
 assembler:{width:4.5,depth:3.4,height:3.0,anchor:'ground'},
 houseSmall:{width:7.5,depth:6.2,height:5.8,anchor:'ground'},
 houseLarge:{width:11,depth:8.5,height:7.5,anchor:'ground'},
 arcadeCabinet:{width:1.1,depth:1.0,height:2.25,anchor:'ground'},
 mountain:{width:30,depth:22,height:18,anchor:'base'}
});
window.ISLAND_ASSET_CATALOG=ASSET_CATALOG;
const canvas=document.getElementById('game'),wrap=document.getElementById('worldWrap');
if(!canvas||!wrap)return;
const originalRender=render;
let T=null,renderer=null,scene=null,camera=null,terrain=null,terrainMat=null,playerRoot=null;
let treeTrunks=null,treeCrowns=null,grassMesh=null,rockMesh=null,nodeMeshes=[];
let buildingRoots=new Map(),enemyRoots=new Map(),remoteRoots=new Map(),zoneObjects=[];
let raycaster=null,pointer=new (window.PointerEvent?THREEPointerFallback():class{})(),quality='medium',fpsFrames=0,fpsTime=0,lastQualityCheck=0,lastSync=0;
let activityObjects=[],trackBoxes=[],cameraTarget=new (class{constructor(){this.x=0;this.y=0;this.z=0;}})();
function THREEPointerFallback(){return class{constructor(){this.x=0;this.y=0;this.z=0;}}}
function seeded(x,y,s=0){let v=Math.sin(x*127.1+y*311.7+s*74.7)*43758.5453;return v-Math.floor(v);}
function worldPos(x,y){return {x:(x-MAP_W/2)*2,z:(y-MAP_H/2)*2};}
function mapPos(v){return {x:v.x/2+MAP_W/2,y:v.z/2+MAP_H/2};}
function zoneAt(x,y){const d=(a,b)=>Math.hypot(x-a,y-b);if(d(48,38)<9)return'spawn';if(d(18,14)<14)return'race';if(d(78,14)<17)return'build';return'wild';}
function heightAt(wx,wz){
 const mx=wx/2+MAP_W/2,my=wz/2+MAP_H/2;
 const broad=Math.sin(mx*.075)*.55+Math.cos(my*.092)*.48+Math.sin((mx+my)*.045)*.45;
 const peak=(x,y,h,r)=>h*Math.exp(-((mx-x)**2+(my-y)**2)/(r*r));
 const mountains=peak(12,54,15,12)+peak(34,62,12,10)+peak(80,56,17,13)+peak(60,67,9,9);
 const hills=Math.sin(mx*.22+Math.sin(my*.13))*Math.cos(my*.2)*.8;
 const low=zoneAt(mx,my)!=='wild'?.0:0;
 return Math.max(-.15,broad+mountains+hills+low);
}
function colorAt(mx,my,h){
 const t=tileAt(Math.max(0,Math.min(MAP_W-1,Math.floor(mx))),Math.max(0,Math.min(MAP_H-1,Math.floor(my))));
 if(h>8)return new T.Color(h>13?0x777d79:0x8d948c);
 if(h>4)return new T.Color(0x777f69);
 if(t?.type==='water')return new T.Color(0x2b6570);
 if(t?.type==='sand')return new T.Color(0xc1ad78);
 if(t?.type==='rock')return new T.Color(0x68786e);
 if(t?.type==='forest')return new T.Color(0x315f43);
 return new T.Color(0x568052);
}
function makeTerrain(){
 const w=MAP_W*2,d=MAP_H*2,sx=MAP_W*2,sz=MAP_H*2;
 const positions=[],colors=[],uv=[],indices=[];
 for(let iz=0;iz<=sz;iz++)for(let ix=0;ix<=sx;ix++){
  const wx=-w/2+w*ix/sx,wz=-d/2+d*iz/sz,mx=ix/2,my=iz/2,h=heightAt(wx,wz);
  positions.push(wx,h,wz);const c=colorAt(mx,my,h);colors.push(c.r,c.g,c.b);uv.push(ix/sx,iz/sz);
 }
 for(let iz=0;iz<sz;iz++)for(let ix=0;ix<sx;ix++){
  const a=iz*(sx+1)+ix,b=a+1,c=a+sx+1,e=c+1;indices.push(a,c,b,b,c,e);
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();
 terrainMat=new T.MeshStandardMaterial({vertexColors:true,roughness:1,metalness:0});
 terrain=new T.Mesh(g,terrainMat);terrain.receiveShadow=true;scene.add(terrain);
 const water=new T.Mesh(new T.PlaneGeometry(w+48,d+48),new T.MeshStandardMaterial({color:0x174b59,roughness:.34,metalness:.12}));water.rotation.x=-Math.PI/2;water.position.y=-.55;water.receiveShadow=true;scene.add(water);
 const shore=new T.Mesh(new T.PlaneGeometry(w+10,d+10),new T.MeshStandardMaterial({color:0x9a9b70,roughness:1}));shore.rotation.x=-Math.PI/2;shore.position.y=-.35;scene.add(shore);
}
function buildFoliage(){
 const trunks=[],crowns=[],grasses=[],rocks=[];
 for(let y=2;y<MAP_H-2;y++)for(let x=2;x<MAP_W-2;x++){
  const t=tileAt(x,y),r=seeded(x,y,state.worldSeed);
  if(zoneAt(x,y)!=='wild')continue;
  const p=worldPos(x,y),h=heightAt(p.x,p.z);
  if((t?.type==='forest'||r>.91)&&r>.16){
   const size=.72+seeded(x+8,y+4)*.95,height=4.3+seeded(x+3,y+9)*5.4;
   trunks.push({x:p.x,z:p.z,y:h,size,height,kind:seeded(x+6,y+2)>.75?'palm':'tree'});
  }else if(r>.73&&t?.type!=='water'){
   grasses.push({x:p.x+(r-.8)*1.4,z:p.z+(seeded(x+9,y+3)-.5)*1.3,y:h,s:.55+seeded(x+2,y+8)*.7});
  }
  if(t?.type==='rock'&&seeded(x+4,y+7)>.35)rocks.push({x:p.x,z:p.z,y:h,s:.7+seeded(x+7,y+1)*1.6});
 }
 const dummy=new T.Object3D();
 const trunkGeo=new T.CylinderGeometry(.13,.22,1,6),crownGeo=new T.IcosahedronGeometry(1,1);
 treeTrunks=new T.InstancedMesh(trunkGeo,new T.MeshStandardMaterial({color:0x79553a,roughness:1}),trunks.length);
 treeCrowns=new T.InstancedMesh(crownGeo,new T.MeshStandardMaterial({color:0x34744b,roughness:1}),trunks.length);
 trunks.forEach((a,i)=>{const ht=a.height*.42;dummy.position.set(a.x,a.y+ht/2,a.z);dummy.scale.set(a.size,ht,a.size);dummy.rotation.set(0,seeded(i,4)*6.28,0);dummy.updateMatrix();treeTrunks.setMatrixAt(i,dummy.matrix);dummy.position.set(a.x,a.y+ht+a.height*.28,a.z);dummy.scale.set(a.size*1.3,a.height*.32,a.size*1.15);dummy.rotation.set(seeded(i,8)*.2,seeded(i,9)*6.28,0);dummy.updateMatrix();treeCrowns.setMatrixAt(i,dummy.matrix);});
 scene.add(treeTrunks,treeCrowns);
 const grassGeo=new T.ConeGeometry(.16,.36,4),grassMat=new T.MeshStandardMaterial({color:0x78a75f,roughness:1});
 grassMesh=new T.InstancedMesh(grassGeo,grassMat,grasses.length);grasses.forEach((a,i)=>{dummy.position.set(a.x,a.y+.12*a.s,a.z);dummy.scale.set(a.s,a.s,a.s);dummy.rotation.set(0,seeded(i,11)*6.28,0);dummy.updateMatrix();grassMesh.setMatrixAt(i,dummy.matrix);});scene.add(grassMesh);
 const rockGeo=new T.DodecahedronGeometry(.7,0),rockMat=new T.MeshStandardMaterial({color:0x78827e,roughness:1});
 rockMesh=new T.InstancedMesh(rockGeo,rockMat,rocks.length);rocks.forEach((a,i)=>{dummy.position.set(a.x,a.y+a.s*.35,a.z);dummy.scale.set(a.s*1.3,a.s*.75,a.s);dummy.rotation.set(seeded(i,12)*.3,seeded(i,13)*6.28,seeded(i,14)*.2);dummy.updateMatrix();rockMesh.setMatrixAt(i,dummy.matrix);});scene.add(rockMesh);
 // Ore outcrops are separate, irregular formations with their own dimensions.
 for(let y=0;y<MAP_H;y++)for(let x=0;x<MAP_W;x++){const n=tileAt(x,y)?.node;if(!n)continue;const p=worldPos(x,y),h=heightAt(p.x,p.z),col=({wood:0x946b43,stone:0x8a9690,copper:0xc77c4d,tin:0xbac7c8,iron:0x657c86,coal:0x353d3d,crystal:0x9b80d2})[n.res]||0x87918b;
  const g=new T.DodecahedronGeometry(n.res==='crystal'?.8:.62,1),m=new T.MeshStandardMaterial({color:col,roughness:.75,metalness:n.res==='iron'?.35:.05});const rock=new T.Mesh(g,m);rock.position.set(p.x,h+.55,p.z);rock.scale.set(n.res==='crystal'?.7:1.3,.8,n.res==='crystal'?.7:1.05);rock.castShadow=true;scene.add(rock);nodeMeshes.push(rock);
 }
}
function addBox(parent,w,h,d,color,x,y,z,material={}){
 const m=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshStandardMaterial({color,roughness:material.roughness??.82,metalness:material.metalness??0}));m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;
}
function makeTrack(){
 const center=worldPos(18,14),pts=[];for(let i=0;i<=128;i++){const a=i/128*Math.PI*2;pts.push(new T.Vector3(center.x+Math.cos(a)*25,.16+heightAt(center.x+Math.cos(a)*25,center.z+Math.sin(a)*13),center.z+Math.sin(a)*13));}
 const curve=new T.CatmullRomCurve3(pts,true,'catmullrom',.1);
 const trackShape=new T.Shape();trackShape.absellipse(center.x,center.z,25,13,0,Math.PI*2,false,0);const trackHole=new T.Path();trackHole.absellipse(center.x,center.z,21.5,9.5,0,Math.PI*2,true,0);trackShape.holes.push(trackHole);const roadGeo=new T.ShapeGeometry(trackShape,96);roadGeo.rotateX(-Math.PI/2);const road=new T.Mesh(roadGeo,new T.MeshStandardMaterial({color:0x343d3e,roughness:.96,side:T.DoubleSide}));road.position.y=.12;road.receiveShadow=true;scene.add(road);
 const linePts=[];for(let i=0;i<=128;i++){const a=i/128*Math.PI*2;linePts.push(new T.Vector3(center.x+Math.cos(a)*25,.25+heightAt(center.x+Math.cos(a)*25,center.z+Math.sin(a)*13),center.z+Math.sin(a)*13));}
 const line=new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(linePts,true),240,.065,5,true),new T.MeshStandardMaterial({color:0xe8dfb1,emissive:0x393322}));scene.add(line);
 const barrierGeo=new T.BoxGeometry(1.2,.65,.5),barrierMat=new T.MeshStandardMaterial({color:0xe3e3d2});
 for(let i=0;i<64;i++){const a=i/64*Math.PI*2;for(const sign of [-1,1]){const x=center.x+Math.cos(a)* (25+sign*2.5),z=center.z+Math.sin(a)*(13+sign*2.5),b=new T.Mesh(barrierGeo,barrierMat);b.position.set(x,heightAt(x,z)+.42,z);b.rotation.y=-a;b.castShadow=true;scene.add(b);}}
 // Item boxes at several race checkpoints.
 for(let i=0;i<8;i++){const a=i/8*Math.PI*2,x=center.x+Math.cos(a)*25,z=center.z+Math.sin(a)*13;const g=new T.Group();const cube=new T.Mesh(new T.BoxGeometry(.95,.95,.95),new T.MeshStandardMaterial({color:0x4fc7db,emissive:0x164e5a,metalness:.35,roughness:.25}));g.add(cube);const q=new T.Mesh(new T.BoxGeometry(1.12,1.12,1.12),new T.MeshStandardMaterial({color:0xd9f9ff,wireframe:true,transparent:true,opacity:.8}));g.add(q);g.position.set(x,heightAt(x,z)+1.5,z);scene.add(g);trackBoxes.push(g);}
 // Starting line and pit building.
 const start=addBox(scene,8,.16,3,0xe8e4d3,center.x,heightAt(center.x,center.z)+.2,center.z+13);
 const pit=new T.Group();pit.position.set(center.x-1,0,center.z+19);scene.add(pit);addBox(pit,14,3,4,0x485e5b,0,2,0);addBox(pit,15,.45,4.6,0x283b3c,0,3.8,0);
}
function makeSpawnAndArcade(){
 const spawn=worldPos(48,38),plaza=new T.Mesh(new T.CircleGeometry(12,48),new T.MeshStandardMaterial({color:0x8d9978,roughness:1}));plaza.rotation.x=-Math.PI/2;plaza.position.set(spawn.x,heightAt(spawn.x,spawn.z)+.12,spawn.z);scene.add(plaza);
 const shop=new T.Group();shop.position.set(spawn.x-8,0,spawn.z-4);scene.add(shop);
 addBox(shop,5,2.4,3.2,0x876447,0,1.2,0);addBox(shop,5.5,.4,3.7,0x3c6654,0,2.55,0);addBox(shop,1.8,.16,1.1,0xb8874e,0,.9,2.05);
 for(let i=-2;i<=2;i+=4){const post=addBox(shop,.16,2.6,.16,0x6c4c34,i*1.1,1.3,1.4);post.position.y=1.3;}
 const sign=addBox(shop,2.2,.55,.12,0xf0d18a,0,2.1,2.0);sign.userData.activity='shop';
 const arcade=worldPos(78,14),building=new T.Group();building.position.set(arcade.x,0,arcade.z+7);scene.add(building);
 addBox(building,18,4.2,10,0x344c4b,0,2.1,0);addBox(building,19,.7,10.8,0x6c8a73,0,4.45,0);
 for(let i=0;i<4;i++){const cab=new T.Group();cab.position.set(-6+i*4,0,5.6);building.add(cab);addBox(cab,1.25,1.5,1.0,0x283b40,0,.75,0);addBox(cab,1.05,.78,.1,[0x4ec5d7,0xeaa15f,0xb58bdf,0x8fdaaa][i],0,1.4,.55);addBox(cab,1.4,.12,1.1,0x1b292d,0,2.25,0);cab.userData.activity=['typing','pong','reaction','memory'][i];activityObjects.push(cab);}
 const board=addBox(building,7,.55,.2,0xe4c981,0,4.5,5.5);board.userData.activity='arcade';
 // Free-build plots are open lawns with natural boundary stones, never a visible tile grid.
 for(let i=0;i<4;i++){const x=arcade.x-13+i*8,z=arcade.z-8;const marker=new T.Mesh(new T.CylinderGeometry(.25,.34,.7,7),new T.MeshStandardMaterial({color:0xb1aa81}));marker.position.set(x,heightAt(x,z)+.35,z);scene.add(marker);}
}
function makeMountains(){
 // Terrain height is continuous; these exposed rock ridges are natural sculpted silhouettes.
 for(const [mx,my,sx,sz] of [[12,54,12,9],[34,62,10,8],[80,56,13,10],[60,67,9,7]]){
  const p=worldPos(mx,my),g=new T.Group();g.position.set(p.x,heightAt(p.x,p.z)-1,p.z);scene.add(g);
  const base=new T.Mesh(new T.ConeGeometry(Math.max(sx,sz)*1.1,Math.max(sx,sz)*1.7,9,4),new T.MeshStandardMaterial({color:0x727a73,roughness:1,flatShading:false}));base.scale.set(sx/Math.max(sx,sz),1,sz/Math.max(sx,sz));base.position.y=4;g.add(base);
  const cap=new T.Mesh(new T.ConeGeometry(Math.max(sx,sz)*.48,Math.max(sx,sz)*.85,8,3),new T.MeshStandardMaterial({color:0x9ca49a,roughness:1}));cap.scale.set(sx/Math.max(sx,sz),1,sz/Math.max(sx,sz));cap.position.set(.5,Math.max(sx,sz)*.75,-.3);g.add(cap);
 }
}
function makePlayer(){
 playerRoot=new T.Group();scene.add(playerRoot);
 const body=new T.Mesh(new T.CapsuleGeometry(.42,.9,4,8),new T.MeshStandardMaterial({color:0x3e7662,roughness:.8}));body.position.y=1.1;body.castShadow=true;playerRoot.add(body);
 const head=new T.Mesh(new T.SphereGeometry(.34,12,10),new T.MeshStandardMaterial({color:0xd8b28d,roughness:.8}));head.position.y=1.92;head.castShadow=true;playerRoot.add(head);
 const pack=addBox(playerRoot,.55,.6,.3,0x8b6d4c,0,1.12,-.42);
 const aura=new T.Mesh(new T.TorusGeometry(.78,.045,6,24),new T.MeshBasicMaterial({color:0x8fe0b0,transparent:true,opacity:.75}));aura.rotation.x=Math.PI/2;aura.position.y=.25;playerRoot.add(aura);playerRoot.userData.aura=aura;
}
function makeBuilding(b){
 const root=new T.Group(),d=({foundation:[2.8,.25,2.8],woodFloor:[2.8,.22,2.8],pillar:[.45,3,.45],roof:[3.4,1.25,3],bridge:[3.2,.25,2.3],campfire:[1.2,.8,1.2],workbench:[2.2,1.25,1.35],wall:[3.2,2.2,.5],spikes:[2.6,.35,2.1],miner:[3.6,3.2,2.8],steamMiner:[4.2,4.1,3.4],electricMiner:[3.8,3.5,3.3],conveyor:[3.3,.65,1.25],furnace:[2.5,3.1,2.2],bronzeFurnace:[3.0,3.8,2.6],ironFurnace:[3.2,4.2,2.8],storage:[2.3,2.1,2],turret:[1.8,2.6,1.8],steamTurret:[2.4,3.4,2.4],electricTurret:[2.2,3.0,2.2],laserTurret:[2.6,4.0,2.6],boiler:[3.2,3.8,2.8],generator:[3.4,2.7,2.7],solar:[3.8,.45,3],assembler:[4.5,3,3.4],repairDrone:[3.4,3.4,3.2],radar:[2.8,3.6,2.8],cabin:[7.5,5.8,6.2],villa:[11,7.5,8.5],greenhouse:[6.2,3.4,5.2],windTurbine:[2.4,9,2.4],waterPump:[3.4,2.8,3.0],arcadeCabinet:[1.1,2.25,1.0]})[b.type]||[2.4,2,2];
 root.userData.baseY=d[1];root.userData.gameId=b.id;
 const colors={foundation:0x89928c,woodFloor:0x98754e,pillar:0x8b6847,roof:0x765044,bridge:0x96734c,campfire:0xc96e3e,workbench:0x8b6847,wall:0x795b43,spikes:0x77533b,miner:0x687b72,steamMiner:0x596f70,electricMiner:0x4c7b85,conveyor:0x8d7854,furnace:0x6e6460,bronzeFurnace:0x8b654b,ironFurnace:0x5e6d72,storage:0x99724b,turret:0x687e79,steamTurret:0x677c7a,electricTurret:0x4b8290,laserTurret:0x7767a5,boiler:0x68797a,generator:0x5f7b73,solar:0x387b91,assembler:0x6d8880,repairDrone:0x657f9b,radar:0x708f9a,cabin:0x98714d,villa:0xe0d1ad,greenhouse:0x77a99b,windTurbine:0xe1e6d9,waterPump:0x638d91,arcadeCabinet:0x354c50};
 const base=addBox(root,d[0],d[1],d[2],colors[b.type]||0x88765b,0,d[1]/2,0);
 if(['cabin','villa','greenhouse','windTurbine','waterPump','arcadeCabinet'].includes(b.type))base.visible=false;
 if(['miner','steamMiner','electricMiner'].includes(b.type)){addBox(root,.5,d[1]*.9,.5,0x303d3b,d[0]*.24,d[1]*.85,0);const arm=addBox(root,d[0]*.6,.18,.18,0xb7a77d,0,d[1]*.8,0);arm.rotation.z=.45;addBox(root,.8,.45,.8,0x394a48,-d[0]*.25,.25,0);}
 else if(['furnace','bronzeFurnace','ironFurnace','campfire','boiler'].includes(b.type)){addBox(root,d[0]*.55,.22,d[2]*.55,0x303b3b,0,d[1]*.55,d[2]*.18);const glow=new T.Mesh(new T.SphereGeometry(.38,8,6),new T.MeshBasicMaterial({color:0xff9a4b}));glow.position.set(0,d[1]*.58,d[2]*.25);root.add(glow);root.userData.glow=glow;}
 else if(b.type==='solar'){const panel=addBox(root,d[0],.12,d[2],0x246b82,0,.9,0,{metalness:.3});panel.rotation.x=-.18;}
 else if(b.type.includes('Turret')||b.type==='turret'){addBox(root,.8,.95,.8,0x9aa9a0,0,d[1]+.4,0);const barrel=addBox(root,.25,.25,1.5,0x293a3b,0,d[1]+.5,.8);barrel.rotation.x=.1;}
 else if(b.type==='conveyor'){for(let i=-1;i<=1;i++)addBox(root,.16,.08,d[2]*.75,i*.8,.42,0x333d3c);}
 else if(b.type==='storage'){addBox(root,d[0]*.8,.18,.16,0xc6a16c,0,d[1]*.5,d[2]*.52);}
 else if(b.type==='workbench'){addBox(root,d[0]*.9,.18,d[2]*.8,0xb38a5d,0,d[1]+.1,0);addBox(root,.2,.8,.2,0x6a6e68,d[0]*.22,d[1]+.5,0);}
 else if(b.type==='cabin'||b.type==='villa'){const roofH=b.type==='villa'?2.1:1.7;addBox(root,d[0]*.92,d[1]*.62,d[2]*.88,b.type==='villa'?0xe4d6b9:0x9b805b,0,d[1]*.31,0);const roof=new T.Mesh(new T.ConeGeometry(d[0]*.72,roofH,4),new T.MeshStandardMaterial({color:b.type==='villa'?0x8e6650:0x704b3d,roughness:1}));roof.rotation.y=Math.PI/4;roof.position.y=d[1]*.62+roofH/2;root.add(roof);for(let side of [-1,1])addBox(root,1.1,1.0,.08,0x78b9c2,side*d[0]*.28,d[1]*.34,d[2]*.45);}
 else if(b.type==='greenhouse'){const glass=new T.Mesh(new T.BoxGeometry(d[0]*.9,d[1]*.72,d[2]*.88),new T.MeshStandardMaterial({color:0x8fd5c0,transparent:true,opacity:.32,roughness:.18,metalness:.08}));glass.position.y=d[1]*.48;root.add(glass);for(let x of [-1,1])addBox(root,.14,d[1],.14,0x607e70,x*d[0]*.42,d[1]/2,0);}
 else if(b.type==='windTurbine'){const mast=new T.Mesh(new T.CylinderGeometry(.12,.28,d[1],8),new T.MeshStandardMaterial({color:0xd8ded6,metalness:.25}));mast.position.y=d[1]/2;root.add(mast);const hub=new T.Mesh(new T.SphereGeometry(.42,10,8),new T.MeshStandardMaterial({color:0xeaf0e7,metalness:.25}));hub.position.set(0,d[1]-.3,.12);root.add(hub);for(let j=0;j<3;j++){const blade=addBox(root,.2,3.4,.12,0xe7ece4,0,d[1]-.3,1.8);blade.rotation.z=j*Math.PI*2/3;}}
 else if(b.type==='waterPump'){const tank=new T.Mesh(new T.CylinderGeometry(.75,.8,1.8,12),new T.MeshStandardMaterial({color:0x76999b,metalness:.28}));tank.position.set(.55,1.5,0);root.add(tank);addBox(root,.22,2.2,.22,0x455f61,-.8,1.1,0);addBox(root,1.8,.18,.18,0x9eb9b4,0,2.5,0);}
 else if(b.type==='arcadeCabinet'){addBox(root,d[0],d[1],d[2],0x293c43,0,d[1]/2,0);const screen=addBox(root,.82,.72,.08,0x56c7d8,0,d[1]*.66,.55);screen.material.emissive=new T.Color(0x164b55);addBox(root,.72,.16,.08,0xd5b66c,0,d[1]*.38,.56);}
 else if(b.type==='wall'){for(let i=-1;i<=1;i++)addBox(root,.5,.35,.55,0xb59b74,i*.9,d[1]+.16,0);}
 if(b.hp<b.maxHp){const bar=addBox(root,Math.max(1,d[0]),.09,.08,0x9b4f45,0,d[1]+.55,d[2]*.55);root.userData.healthBar=bar;}
 const p=worldPos(b.x,b.y);root.position.set(p.x,heightAt(p.x,p.z),p.z);root.rotation.y=(b.rotation||0)*Math.PI/2;scene.add(root);return root;
}
function syncBuildings(){const seen=new Set();for(const b of state.buildings){seen.add(b.id);let root=buildingRoots.get(b.id);if(!root){root=makeBuilding(b);buildingRoots.set(b.id,root);}const p=worldPos(b.x,b.y);root.position.set(p.x,heightAt(p.x,p.z),p.z);root.visible=b.hp>0;if(root.userData.glow)root.userData.glow.scale.setScalar(.9+Math.sin(state.time*4+b.x)*.12);if(root.userData.healthBar){const ratio=Math.max(0,b.hp/b.maxHp);root.userData.healthBar.scale.x=Math.max(.01,ratio);}}
 for(const [id,obj] of buildingRoots)if(!seen.has(id)){scene.remove(obj);buildingRoots.delete(id);}}
function makeEnemy(e){const g=new T.Group(),col=e.type==='boss'?0x9c4942:e.type==='brute'?0x8b7059:e.type==='flyer'?0x9a9366:0x617b59;const body=new T.Mesh(new T.CapsuleGeometry(e.type==='boss'?.85:.38,e.type==='boss'?1.4:.55,4,7),new T.MeshStandardMaterial({color:col,roughness:.9}));body.position.y=e.type==='boss'?1.5:1;body.castShadow=true;g.add(body);const eyeMat=new T.MeshBasicMaterial({color:0xff5547});for(const s of [-1,1]){const eye=new T.Mesh(new T.SphereGeometry(.08,6,5),eyeMat);eye.position.set(s*.16,e.type==='boss'?1.9:1.3,.34);g.add(eye);}scene.add(g);return g;}
function syncEnemies(){const seen=new Set();for(const e of state.enemies){const id=e.id??(e.id=e.__renderId||('e'+Math.random().toString(36).slice(2)));seen.add(id);let g=enemyRoots.get(id);if(!g){g=makeEnemy(e);enemyRoots.set(id,g);}const p=worldPos(e.x,e.y);g.position.set(p.x,heightAt(p.x,p.z),p.z);g.rotation.y=Math.atan2(state.player.x-e.x,state.player.y-e.y);g.visible=Math.hypot(e.x-state.player.x,e.y-state.player.y)<42;}
 for(const [id,g] of enemyRoots)if(!seen.has(id)){scene.remove(g);enemyRoots.delete(id);}}
function makeRemote(){const g=new T.Group();const body=new T.Mesh(new T.CapsuleGeometry(.38,.85,4,8),new T.MeshStandardMaterial({color:0x61b7a0}));body.position.y=1;g.add(body);const head=new T.Mesh(new T.SphereGeometry(.3,10,8),new T.MeshStandardMaterial({color:0xe0b997}));head.position.y=1.8;g.add(head);scene.add(g);return g;}
function syncRemote(){const seen=new Set();for(const p of networkPlayers){const id=p.user_id||p.username||('p'+p.x+':'+p.y);seen.add(id);let g=remoteRoots.get(id);if(!g){g=makeRemote();remoteRoots.set(id,g);}const q=worldPos(p.x,p.y);g.position.set(q.x,heightAt(q.x,q.z),q.z);g.visible=Math.hypot(p.x-state.player.x,p.y-state.player.y)<50;}
 for(const [id,g] of remoteRoots)if(!seen.has(id)){scene.remove(g);remoteRoots.delete(id);}}
function updateQuality(dt){
 fpsFrames++;fpsTime+=dt;if(performance.now()-lastQualityCheck<3500)return;const fps=fpsFrames/Math.max(.001,fpsTime);fpsFrames=0;fpsTime=0;lastQualityCheck=performance.now();
 const cores=navigator.hardwareConcurrency||4,mem=navigator.deviceMemory||4;
 if(cores<=2||mem<=2)quality='low';else if(cores<=4||mem<=4)quality='medium';else quality='high';
 if(fps<34)quality='low';else if(fps<48&&quality==='high')quality='medium';
 const ratio=quality==='high'?Math.min(1.7,devicePixelRatio||1):quality==='medium'?Math.min(1.25,devicePixelRatio||1):1;
 renderer.setPixelRatio(ratio);renderer.shadowMap.enabled=quality==='high';renderer.setSize(wrap.clientWidth,wrap.clientHeight,false);
}
function render3D(dt){
 if(!renderer)return originalRender(dt);
 const p=state.player,q=worldPos(p.x,p.y),ground=heightAt(q.x,q.z);
 playerRoot.position.set(q.x,ground,q.z);playerRoot.rotation.y=p.dir||0;playerRoot.userData.aura.rotation.z=state.time*1.8;
 const desired=new T.Vector3(q.x-17,ground+19,q.z+23);camera.position.lerp(desired,Math.min(1,dt*3.4));camera.lookAt(q.x,ground+1.2,q.z);
 syncBuildings();if(performance.now()-lastSync>260){syncEnemies();syncRemote();lastSync=performance.now();}
 for(let i=0;i<trackBoxes.length;i++){const b=trackBoxes[i];b.rotation.y+=dt*1.1;b.position.y+=Math.sin(state.time*2+i)*dt*.18;}
 renderer.render(scene,camera);updateQuality(dt);
}
function setupPointer(){
 canvas.style.opacity='0';canvas.style.pointerEvents='none';
 renderer.domElement.addEventListener('pointerdown',e=>{if(!state||state.paused)return;const rect=renderer.domElement.getBoundingClientRect();const ndc=new T.Vector2((e.clientX-rect.left)/rect.width*2-1,-((e.clientY-rect.top)/rect.height)*2+1);raycaster.setFromCamera(ndc,camera);const hit=raycaster.intersectObject(terrain,false)[0];if(!hit)return;const mp=mapPos(hit.point),x=Math.round(mp.x),y=Math.round(mp.y);if(x<0||x>=MAP_W||y<0||y>=MAP_H)return;state.selectedTile={x,y};if(state.buildMode)placeBuilding(x,y);else{const b=state.buildings.find(v=>v.x===x&&v.y===y);if(b)showBuildingInfo(b);else if(tileAt(x,y)?.node)toast((RES_NAMES[tileAt(x,y).node.res]||tileAt(x,y).node.res)+'鉱脈 · Eで採取');}});
}
function boot(){
 const script=document.createElement('script');script.src='https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.min.js';
 script.onload=()=>{
  try{
   T=window.THREE;if(!T)throw Error('Three.js global unavailable');
   renderer=new T.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});renderer.setClearColor(0x7db3bd,1);renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.08;
   renderer.domElement.id='world3d';renderer.domElement.style.cssText='position:absolute;inset:0;width:100%;height:100%;display:block;z-index:1;touch-action:none;';
   wrap.insertBefore(renderer.domElement,wrap.firstChild);
   scene=new T.Scene();scene.background=new T.Color(0x8bb7b9);scene.fog=new T.Fog(0x8bb7b9,55,185);
   camera=new T.PerspectiveCamera(48,wrap.clientWidth/Math.max(1,wrap.clientHeight),.1,260);
   scene.add(new T.HemisphereLight(0xdaf4ed,0x53614b,2.0));
   const sun=new T.DirectionalLight(0xffe2b4,2.1);sun.position.set(-65,90,45);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);sun.shadow.camera.left=-90;sun.shadow.camera.right=90;sun.shadow.camera.top=90;sun.shadow.camera.bottom=-90;scene.add(sun);
   makeTerrain();buildFoliage();makeMountains();makeTrack();makeSpawnAndArcade();makePlayer();
   raycaster=new T.Raycaster();setupPointer();
   const resize=()=>{if(!renderer)return;const w=wrap.clientWidth,h=wrap.clientHeight;camera.aspect=w/Math.max(1,h);camera.updateProjectionMatrix();renderer.setSize(w,h,false);};
   new ResizeObserver(resize).observe(wrap);resize();
   render=render3D;
   window.ISLAND_GAME_RENDER_MODE='3D';
   const tag=document.getElementById('waveTag');if(tag)tag.textContent='OPEN WORLD · 3D';
   console.info('[Island RNG] continuous 3D renderer ready',ASSET_CATALOG);
  }catch(err){console.error('[Island RNG] 3D initialization failed; using compatibility renderer',err);if(renderer?.domElement)renderer.domElement.remove();renderer=null;canvas.style.opacity='1';canvas.style.pointerEvents='auto';}
 };
 script.onerror=()=>{console.warn('[Island RNG] Three.js CDN unavailable; compatibility renderer remains active');};
 document.head.appendChild(script);
}
boot();
})();