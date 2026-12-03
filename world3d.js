import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.161.0/build/three.module.js';

(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const MAP = 144, TILE = 2.15, WORLD = MAP * TILE, HALF = WORLD / 2;
  const TOWN = 56, SHOP = { x: 58, z: 55 }, BOARD = { x: 50, z: 54 };
  const RACE = { x: 22, z: 20, rx: 16, rz: 10 }, BUILD = { x: 90, z: 20, rx: 17, rz: 15 };
  const wrap = $('worldWrap'), fallbackCanvas = $('game');
  if (!wrap || !fallbackCanvas) return;

  const canvas = document.createElement('canvas');
  canvas.id = 'game3d'; canvas.setAttribute('aria-label', '3D island world');
  wrap.insertBefore(canvas, fallbackCanvas);
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:3;pointer-events:none;display:block;opacity:0;transition:opacity .12s;';
  fallbackCanvas.style.position = 'absolute';
  fallbackCanvas.style.inset = '0';
  fallbackCanvas.style.zIndex = '2';
  fallbackCanvas.style.opacity = '1';
  fallbackCanvas.style.pointerEvents = 'auto';

  let renderer, scene, camera, ground, groundMaterial, water, sky, staticGroup, buildGroup, actorGroup, rainSystem, sunLight, hemiLight, fillLight, activityGroup, terrainTexture=null, waterTexture=null, skyTexture=null, skyMaterial=null;
  let activityItems = [], racePlayerCar = null, raceCpuCar = null, raceRemoteCar = null, raceVisualState = null, raceCars = [];
  let qualityLevel = 'low', graphicsMode = 'performance', fpsWindow = 0, fpsFrames = 0, qualityCheckAt = 0, lastRenderAt = 0, lastUpdateAt = 0, lastBuildingCheckAt = 0, lastAnimationAt = 0, lastActorsAt = 0, lastActivityAt = 0, lastLightingAt = 0, fpsMeterAt = 0, fpsMeterFrames = 0, currentFPS = 0;
  let terrainData = null, lastMapSignature = '', lastBuildingSignature = '', lastNPCSignature = '';
  let dynamicActors = new Map(), remoteActors = new Map(), buildingActors = new Map();
  let localActor = null, shopNPC = null, enemyBatches=null, buildingShadowMesh=null, raycaster = new THREE.Raycaster(), pointer = new THREE.Vector2();
  let clock = new THREE.Clock(), yaw = Math.PI * .25, cameraDistance = 38, cameraPitch = .72, pinchStartDistance = 0, pinchStartZoom = 38;const touchPoints=new Map();
  let initialized = false, degraded = false, rendererError='', frameHandle = 0, lastSnapshot = 0, selectedMarker = null, time = 0, lastMapCheck = 0, cachedMapSignature = 0, hasRendered = false, renderFailures = 0;
  const v = (x=0,y=0,z=0) => new THREE.Vector3(x,y,z);
  const MATERIAL_CACHE=new Map();let SHARED_MATERIALS=null;
  const mat = (color, roughness=.9, metalness=0, extra={}) => {
    const extraKey=Object.keys(extra).sort().map(k=>k+':'+String(extra[k])).join('|');
    const key=[String(color),roughness,metalness,extraKey].join('~');
    let material=MATERIAL_CACHE.get(key);
    if(!material){material=new THREE.MeshStandardMaterial({color,roughness,metalness,...extra});MATERIAL_CACHE.set(key,material);SHARED_MATERIALS?.add(material);}
    return material;
  };
  const mats = {
    grass: mat('#557e4c'), grass2: mat('#688a50'), leaf: mat('#2f6844'), leafLight: mat('#4f8750'), leafDark: mat('#214c39'),
    bark: mat('#79543a'), barkLight: mat('#a27b4f'), sand: mat('#c3b07a'), sand2: mat('#d7c38b'), stone: mat('#7e8780'), rock: mat('#59665f'),
    rockLight: mat('#a0a69a'), wood: mat('#886344'), woodLight: mat('#b48a58'), woodDark: mat('#523d2d'), roof: mat('#694a3b'), roofLight: mat('#8a5f49'),
    metal: mat('#647c7a',.48,.68), darkMetal: mat('#344a4b',.52,.72), copper: mat('#bd774e',.5,.68), brass: mat('#c6a260',.42,.66), glass: mat('#7ec5c2',.2,.25,{transparent:true,opacity:.58}),
    cloth: mat('#d6bd7e',.84,0), cream: mat('#e6d7b3'), water: mat('#2e7d8c',.23,.16,{transparent:true,opacity:.9}),
    player: mat('#3b7767'), skin: mat('#d5ae88'), pants: mat('#344940'), enemy: mat('#647b57'), boss: mat('#843f3b'), glow: mat('#f5c46f',.25,.1,{emissive:'#d87839',emissiveIntensity:1.25}),
    fire: new THREE.MeshBasicMaterial({color:'#ffad54',transparent:true,opacity:.9}), lamp: new THREE.MeshBasicMaterial({color:'#ffdf91'}), lampHalo: new THREE.MeshBasicMaterial({color:'#ffc978',transparent:true,opacity:.12,depthWrite:false}), outline: new THREE.MeshBasicMaterial({color:'#f5d890',transparent:true,opacity:.35,side:THREE.DoubleSide})
  };
  const ASSET_DIMENSIONS=Object.freeze({dimensionOrder:'width,height,depth',units:'world meters',
    grassTuft:{w:.42,h:.28,d:.34,anchor:'ground',atlasKey:'grass_tuft'},flowerPatch:{w:.58,h:.34,d:.48,anchor:'ground',atlasKey:'flower_patch'},
    fern:{w:.95,h:.72,d:.82,anchor:'ground',atlasKey:'fern'},bush:{w:1.5,h:1.35,d:1.25,anchor:'ground',atlasKey:'bush'},
    palmSmall:{w:1.8,h:4.8,d:1.8,anchor:'ground',atlasKey:'palm_small'},palmMedium:{w:2.5,h:7.2,d:2.4,anchor:'ground',atlasKey:'palm_medium'},
    palmLarge:{w:3.4,h:10.5,d:3.2,anchor:'ground',atlasKey:'palm_large'},jungleTree:{w:4.2,h:9.4,d:3.8,anchor:'ground',atlasKey:'jungle_tree'},
    rockSmall:{w:1.1,h:.8,d:.9,anchor:'ground',atlasKey:'rock_small'},boulder:{w:2.8,h:2.1,d:2.2,anchor:'ground',atlasKey:'boulder'},
    copperVein:{w:2.1,h:1.55,d:1.7,anchor:'ground',atlasKey:'copper_vein'},ironVein:{w:2.3,h:1.65,d:1.9,anchor:'ground',atlasKey:'iron_vein'},
    cabin:{w:7.5,h:5.8,d:6.2,anchor:'ground',atlasKey:'cabin'},villa:{w:11,h:7.5,d:8.5,anchor:'ground',atlasKey:'villa'},
    greenhouse:{w:6.2,h:3.4,d:5.2,anchor:'ground',atlasKey:'greenhouse'},windTurbine:{w:2.4,h:9,d:2.4,anchor:'ground',atlasKey:'wind_turbine'},
    waterPump:{w:3.4,h:2.8,d:3,anchor:'ground',atlasKey:'water_pump'},arcadeCabinet:{w:1.1,h:2.25,d:1,anchor:'ground',atlasKey:'arcade_cabinet'},
    miner:{w:3.6,h:3.2,d:2.8,anchor:'ground',atlasKey:'miner'},steamMiner:{w:4.2,h:4.1,d:3.4,anchor:'ground',atlasKey:'steam_miner'},
    electricMiner:{w:3.8,h:3.5,d:3.3,anchor:'ground',atlasKey:'electric_miner'},furnace:{w:2.5,h:3.1,d:2.2,anchor:'ground',atlasKey:'furnace'},
    generator:{w:3.4,h:2.7,d:2.7,anchor:'ground',atlasKey:'generator'},assembler:{w:4.5,h:3,d:3.4,anchor:'ground',atlasKey:'assembler'},mountain:{w:30,h:18,d:22,anchor:'base',atlasKey:'mountain'},
    sawmill:{w:5.6,h:2.8,d:4.1,anchor:'ground',atlasKey:'sawmill'},stoneQuarry:{w:4.5,h:3.7,d:4.2,anchor:'ground',atlasKey:'stone_quarry'},crusher:{w:4.1,h:3.8,d:3.6,anchor:'ground',atlasKey:'crusher'},glassworks:{w:4.8,h:5.1,d:4.4,anchor:'ground',atlasKey:'glassworks'},foundry:{w:5.4,h:6.4,d:4.6,anchor:'ground',atlasKey:'foundry'},chemicalPlant:{w:5.6,h:5.2,d:4.7,anchor:'ground',atlasKey:'chemical_plant'},electronicsLab:{w:4.6,h:3.2,d:4.1,anchor:'ground',atlasKey:'electronics_lab'},batteryBank:{w:3.8,h:3.2,d:3.2,anchor:'ground',atlasKey:'battery_bank'},waterWheel:{w:4.8,h:4.8,d:3.4,anchor:'ground',atlasKey:'water_wheel'},dronePort:{w:6.5,h:3.4,d:6.5,anchor:'ground',atlasKey:'drone_port'},observatory:{w:5.2,h:8.5,d:5.2,anchor:'ground',atlasKey:'observatory'},advancedAssembler:{w:5.2,h:3.7,d:4.6,anchor:'ground',atlasKey:'advanced_assembler'}
  });window.ISLAND_ASSET_DIMENSIONS=ASSET_DIMENSIONS;
  const sphereGeo = new THREE.SphereGeometry(1,12,10);
  const trunkGeo = new THREE.CylinderGeometry(.105,.19,1,7,3);
  const bushGeo = new THREE.IcosahedronGeometry(1,1);
  const rockGeo = new THREE.IcosahedronGeometry(1,2);
  const bladeGeo = (() => {
    const verts=[], inds=[]; const N=7;
    for(let i=0;i<=N;i++){const t=i/N, width=Math.sin(Math.PI*t)*.25, z=t*1.9;verts.push(-width, .25*Math.sin(t*Math.PI),z, width,.25*Math.sin(t*Math.PI),z); if(i<N){const a=i*2;inds.push(a,a+1,a+2,a+1,a+3,a+2);}}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));g.setIndex(inds);g.computeVertexNormals();return g;
  })();
  const SHARED_GEOMETRIES=new Set([sphereGeo,trunkGeo,bushGeo,rockGeo,bladeGeo]);
  const BOX_GEOMETRIES=new Map(),CYLINDER_GEOMETRIES=new Map();
  function cachedBoxGeometry(w,h,d){
    const key=[w,h,d].map(n=>Number(n).toFixed(3)).join('/');
    let g=BOX_GEOMETRIES.get(key);if(!g){g=new THREE.BoxGeometry(w,h,d);BOX_GEOMETRIES.set(key,g);SHARED_GEOMETRIES.add(g);}return g;
  }
  function cachedCylinderGeometry(rTop,rBottom,h,segments=12){
    const key=[rTop,rBottom,h,segments].map(n=>Number(n).toFixed(3)).join('/');
    let g=CYLINDER_GEOMETRIES.get(key);if(!g){g=new THREE.CylinderGeometry(rTop,rBottom,h,segments);CYLINDER_GEOMETRIES.set(key,g);SHARED_GEOMETRIES.add(g);}return g;
  }
  SHARED_MATERIALS=new Set([...Object.values(mats),...MATERIAL_CACHE.values()]);
  function disposeObjectTree(root){
    if(!root)return;const disposedGeometry=new Set(),disposedMaterials=new Set();
    root.traverse(o=>{
      if(o.geometry&&!SHARED_GEOMETRIES.has(o.geometry)&&!disposedGeometry.has(o.geometry)){disposedGeometry.add(o.geometry);o.geometry.dispose?.();}
      const list=Array.isArray(o.material)?o.material:[o.material];
      for(const material of list){if(material&&!SHARED_MATERIALS.has(material)&&!disposedMaterials.has(material)){disposedMaterials.add(material);material.map?.dispose?.();material.dispose?.();}}
    });
  }
  const tempObj = new THREE.Object3D();

  function hash(x,y,s=0){let n=Math.sin(x*127.1+y*311.7+s*74.7)*43758.5453123;return n-Math.floor(n);}
  function inDistrict(x,z,d,pad=1){return ((x-d.x)/(d.rx*pad))**2+((z-d.z)/(d.rz*pad))**2<=1;}
  function smooth(t){t=THREE.MathUtils.clamp(t,0,1);return t*t*(3-2*t);}
  function gauss(x,z,cx,cz,r,h){const d=((x-cx)**2+(z-cz)**2)/(r*r);return h*Math.exp(-d*1.65);}
  function groundHeight(tx,tz){
    const wx=(tx-MAP/2)*TILE,wz=(tz-MAP/2)*TILE;
    let h=.62*Math.sin(wx*.105+Math.sin(wz*.07))*Math.cos(wz*.12)+.34*Math.sin(wx*.31+wz*.19);
    h+=.32*Math.sin(wx*.55)*Math.sin(wz*.43);
    h+=gauss(tx,tz,13,78,13,14)+gauss(tx,tz,46,96,13,17)+gauss(tx,tz,98,77,14,18)+gauss(tx,tz,82,99,11,12);
    h+=gauss(tx,tz,12,42,8,7)+gauss(tx,tz,101,42,9,8);
    const townDist=Math.hypot(tx-TOWN,tz-TOWN), townBlend=1-smooth(THRESH(townDist,8,17));
    h=h*(1-townBlend)+.18*townBlend;
    const raceDist=Math.hypot((tx-RACE.x)/RACE.rx,(tz-RACE.z)/RACE.rz),raceBlend=1-smooth(THRESH(raceDist,.78,1.2));
    h=h*(1-raceBlend)+.16*raceBlend;
    const buildDist=Math.hypot((tx-BUILD.x)/BUILD.rx,(tz-BUILD.z)/BUILD.rz),buildBlend=1-smooth(THRESH(buildDist,.82,1.18));
    h=h*(1-buildBlend)+.14*buildBlend;
    const edge=Math.min(tx,tz,MAP-tx,MAP-tz);
    h-=Math.pow(1-smooth(THRESH(edge,1.8,5.6)),1.25)*3.8;
    return h;
  }
  function THRESH(v,a,b){return (v-a)/(b-a);}
  function worldPos(tx,tz,extra=0){return v((tx-MAP/2)*TILE,groundHeight(tx,tz)+extra,(tz-MAP/2)*TILE);}
  function colorForTile(t,tx,tz){
    const n=hash(Math.floor(tx*3),Math.floor(tz*3),4)*.09-.045;
    let c=new THREE.Color('#5b814b');
    if(t==='forest')c.set('#426e46'); else if(t==='sand')c.set('#c6b27b'); else if(t==='rock')c.set('#7b8078'); else if(t==='water')c.set('#c5b47e'); else if(t==='snow'||t==='aurora')c.set('#c5d5d0'); else if(t==='ash')c.set('#776f6c'); else if(t==='bloom')c.set('#6f9862'); else if(t==='null')c.set('#303a43'); else if(t==='mirage')c.set('#d2bd83'); else if(t==='clockwork')c.set('#747b73'); else if(t==='abyss')c.set('#34404c'); else if(t==='crystal')c.set('#8079b8'); else if(t==='fungal')c.set('#826986'); else if(t==='volcanic')c.set('#925344'); else if(t==='coral')c.set('#579b96');
    c.offsetHSL(n*.22,n*.15,n); return c;
  }
  function getTile(data,x,z){return data?.tiles?.[Math.max(0,Math.min(MAP-1,Math.floor(z)))]?.[Math.max(0,Math.min(MAP-1,Math.floor(x)))]||{type:'grass'};}
  function makeGroundTexture(){
    const c=document.createElement('canvas');c.width=c.height=256;const x=c.getContext('2d');
    x.fillStyle='#f0f2e3';x.fillRect(0,0,256,256);
    let seed=721;const rnd=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
    for(let i=0;i<1800;i++){const v=Math.floor(225+rnd()*30);x.fillStyle=`rgba(${v},${v+Math.floor(rnd()*3)},${v-3},.16)`;const px=rnd()*256,py=rnd()*256,r=.25+rnd()*1.25;x.fillRect(px,py,r,r);}
    x.lineWidth=1.25;x.lineCap='round';
    for(let i=0;i<420;i++){const px=rnd()*256,py=rnd()*256;x.strokeStyle=rnd()>.5?'rgba(49,95,48,.16)':'rgba(255,255,220,.23)';x.beginPath();x.moveTo(px,py);x.lineTo(px+(rnd()-.5)*4,py-1-rnd()*4);x.stroke();}
    const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(1,1);t.anisotropy=1;t.generateMipmaps=true;t.minFilter=THREE.LinearMipmapLinearFilter;return t;
  }
  function makeWaterTexture(){
    const c=document.createElement('canvas');c.width=c.height=256;const x=c.getContext('2d');x.fillStyle='#f1f7f6';x.fillRect(0,0,256,256);
    for(let row=0;row<26;row++){const y=row*10+Math.sin(row*1.8)*2;x.strokeStyle=row%3===0?'rgba(98,184,193,.22)':'rgba(255,255,255,.34)';x.lineWidth=row%4===0?2:1;x.beginPath();for(let px=0;px<=256;px+=8){const py=y+Math.sin(px*.045+row)*1.6;if(px===0)x.moveTo(px,py);else x.lineTo(px,py);}x.stroke();}
    const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(8,8);t.anisotropy=1;t.minFilter=THREE.LinearMipmapLinearFilter;return t;
  }
  function makeSkyTexture(){
    const c=document.createElement('canvas');c.width=512;c.height=256;const x=c.getContext('2d');
    const g=x.createLinearGradient(0,0,0,256);g.addColorStop(0,'#557e9f');g.addColorStop(.42,'#8db3bc');g.addColorStop(.78,'#c7d6bd');g.addColorStop(1,'#ead9ad');x.fillStyle=g;x.fillRect(0,0,512,256);
    for(let i=0;i<18;i++){const px=(i*83+29)%512,py=55+(i*37)%115,rx=25+(i*13)%40,rg=x.createRadialGradient(px,py,2,px,py,rx);rg.addColorStop(0,'rgba(255,255,255,.17)');rg.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=rg;x.fillRect(px-rx,py-rx,rx*2,rx*2);}
    const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=THREE.RepeatWrapping;t.wrapT=THREE.ClampToEdgeWrapping;t.minFilter=THREE.LinearMipmapLinearFilter;return t;
  }
  function buildTerrain(data){
    if(ground){scene.remove(ground);ground.geometry.dispose();ground.material.dispose();}
    if(water){scene.remove(water);if(water.geometry!==undefined)water.geometry.dispose();water=null;}
    const seg=qualityLevel==='low'?64:qualityLevel==='medium'?80:112, verts=[], colors=[], uvs=[], indices=[];
    for(let j=0;j<=seg;j++) for(let i=0;i<=seg;i++){
      const tx=i/seg*MAP,tz=j/seg*MAP, wp=worldPos(tx,tz), tile=getTile(data,tx,tz);
      verts.push(wp.x,wp.y,wp.z);uvs.push(tx/MAP*18,tz/MAP*18);
      // Blend adjacent tile colours over a whole tile to avoid visible tile seams.
      const x0=Math.floor(tx),z0=Math.floor(tz),fx=smooth(tx-x0),fz=smooth(tz-z0);
      const c00=colorForTile(getTile(data,x0,z0).biome||getTile(data,x0,z0).type,tx,tz),c10=colorForTile(getTile(data,x0+1,z0).biome||getTile(data,x0+1,z0).type,tx,tz),c01=colorForTile(getTile(data,x0,z0+1).biome||getTile(data,x0,z0+1).type,tx,tz),c11=colorForTile(getTile(data,x0+1,z0+1).biome||getTile(data,x0+1,z0+1).type,tx,tz);
      const c=c00.clone().lerp(c10,fx).lerp(c01.clone().lerp(c11,fx),fz);
      const noise=(hash(i,j,12)-.5)*.055;c.offsetHSL(noise*.2,noise*.15,noise);colors.push(c.r,c.g,c.b);
      if(i<seg&&j<seg){const a=j*(seg+1)+i,b=a+1,c1=a+seg+1,d=c1+1;indices.push(a,c1,b,b,c1,d);}
    }
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));geometry.setIndex(indices);geometry.computeVertexNormals();
    if(!terrainTexture)terrainTexture=makeGroundTexture();
    groundMaterial=new THREE.MeshStandardMaterial({map:terrainTexture,vertexColors:true,roughness:1,metalness:0});ground=new THREE.Mesh(geometry,groundMaterial);ground.receiveShadow=true;ground.name='continuous-natural-terrain';scene.add(ground);
    const waterGeo=new THREE.PlaneGeometry(WORLD+105,WORLD+105,1,1);waterGeo.rotateX(-Math.PI/2);if(!waterTexture)waterTexture=makeWaterTexture();mats.water.map=waterTexture;mats.water.needsUpdate=true;water=new THREE.Mesh(waterGeo,mats.water);water.position.y=-1.35;water.receiveShadow=false;scene.add(water);
    if(sky){scene.remove(sky);sky.geometry.dispose();}
    if(!skyMaterial){skyTexture=makeSkyTexture();skyMaterial=new THREE.MeshBasicMaterial({map:skyTexture,color:'#ffffff',side:THREE.BackSide,fog:false,depthWrite:false});}
    sky=new THREE.Mesh(new THREE.SphereGeometry(420,32,20),skyMaterial);sky.position.y=45;scene.add(sky);
  }
  function addInstance(group,geo,material,items){
    if(!items.length)return;
    const mesh=new THREE.InstancedMesh(geo,material,items.length);mesh.castShadow=group.name!=='natural-assets';mesh.receiveShadow=true;
    items.forEach((o,i)=>{tempObj.position.copy(o.p);tempObj.rotation.set(o.r?.x||0,o.r?.y||0,o.r?.z||0);tempObj.scale.copy(o.s);tempObj.updateMatrix();mesh.setMatrixAt(i,tempObj.matrix);if(o.color)mesh.setColorAt(i,new THREE.Color(o.color));});mesh.instanceMatrix.needsUpdate=true;group.add(mesh);
  }
const WORLD_ATLAS_CELLS=Object.freeze({
 broadleaf_tree:[0,0],palm_tree:[1,0],pine_tree:[2,0],fern:[3,0],flower_patch:[4,0],
 rock_boulder:[0,1],copper_ore:[1,1],iron_ore:[2,1],crystal_ore:[3,1],gold_ore:[4,1],
 mobile_excavator:[0,2],steam_miner:[1,2],crusher:[2,2],smelter:[3,2],electric_generator:[4,2],
 conveyor_straight:[0,3],conveyor_curve:[1,3],conveyor_splitter:[2,3],robotic_assembler:[3,3],resource_crate:[4,3],
 survivor:[0,4],infected:[1,4],boss_rock_beast:[2,4],flying_wasp:[3,4],race_buggy:[4,4]
});
let spriteAtlasTexture=null,spriteAtlasMaterial=null,atlasWorldGroup=null,atlasLoadStarted=false;
const atlasGeometryCache=new Map();
function atlasSpriteGeometry(key){
 let geo=atlasGeometryCache.get(key);if(geo)return geo;
 const cell=WORLD_ATLAS_CELLS[key];if(!cell)return null;
 const [col,row]=cell,u0=col/5,u1=(col+1)/5,vTop=1-row/5,vBottom=1-(row+1)/5;
 geo=new THREE.PlaneGeometry(1,1);const uv=geo.attributes.uv;
 uv.setXY(0,u0,vTop);uv.setXY(1,u1,vTop);uv.setXY(2,u0,vBottom);uv.setXY(3,u1,vBottom);uv.needsUpdate=true;
 atlasGeometryCache.set(key,geo);return geo;
}
function addAtlasInstances(group,key,items,crossed=true){
 if(!spriteAtlasMaterial||!items?.length)return;
 const geo=atlasSpriteGeometry(key);if(!geo)return;
 const rotations=crossed?[0,Math.PI/2]:[0];
 for(const rotation of rotations){
  const mesh=new THREE.InstancedMesh(geo,spriteAtlasMaterial,items.length);
  mesh.count=items.length;mesh.frustumCulled=false;mesh.castShadow=false;mesh.receiveShadow=false;mesh.renderOrder=3;
  items.forEach((item,i)=>{
   tempObj.position.set(item.p.x,item.p.y+(item.h||1)*.5,item.p.z);
   tempObj.rotation.set(0,(item.ry||0)+rotation,0);
   tempObj.scale.set(item.w||1,item.h||1,1);tempObj.updateMatrix();mesh.setMatrixAt(i,tempObj.matrix);
  });
  mesh.instanceMatrix.needsUpdate=true;group.add(mesh);
 }
}
function rebuildAtlasNature(batches){
 if(!spriteAtlasMaterial||!scene)return;
 if(atlasWorldGroup){scene.remove(atlasWorldGroup);atlasWorldGroup=null;}
 atlasWorldGroup=new THREE.Group();atlasWorldGroup.name='world-atlas-billboards';
 for(const key of Object.keys(WORLD_ATLAS_CELLS)){
  const items=batches[key];if(items?.length)addAtlasInstances(atlasWorldGroup,key,items,key!=='flower_patch');
 }
 scene.add(atlasWorldGroup);
}
function createEnemyAtlasBatches(){
 if(!enemyBatches||!spriteAtlasMaterial||enemyBatches.spriteMeshes)return;
 const make=(key)=>{const geo=atlasSpriteGeometry(key),mesh=new THREE.InstancedMesh(geo,spriteAtlasMaterial,MAX_ENEMY_BATCH);mesh.count=0;mesh.frustumCulled=false;mesh.castShadow=false;mesh.receiveShadow=false;mesh.renderOrder=4;actorGroup.add(mesh);return mesh;};
 enemyBatches.spriteMeshes={infected:make('infected'),boss:make('boss_rock_beast'),flyer:make('flying_wasp'),raider:make('survivor')};
 for(const key of ['body','head','eyes','limbs','wings','horns'])enemyBatches[key].visible=false;
}
function loadWorldAtlas(){
 if(atlasLoadStarted)return;atlasLoadStarted=true;
 const loader=new THREE.TextureLoader();
 const url=new URL('./assets/island-world-atlas.webp',import.meta.url).href;
 loader.load(url,texture=>{
  spriteAtlasTexture=texture;texture.colorSpace=THREE.SRGBColorSpace;texture.magFilter=THREE.LinearFilter;texture.minFilter=THREE.LinearMipmapLinearFilter;texture.generateMipmaps=true;texture.anisotropy=1;
  spriteAtlasMaterial=new THREE.MeshBasicMaterial({map:texture,transparent:true,alphaTest:.08,side:THREE.DoubleSide,depthWrite:true,toneMapped:false});
  for(const [key,geo] of atlasGeometryCache)geo.attributes.uv.needsUpdate=true;
  if(terrainData)buildVegetation(terrainData);
  if(enemyBatches){createEnemyAtlasBatches();syncEnemyBatches(terrainData?.enemies||[],0);}
  console.info('[Island 3D] shared sprite atlas loaded:',url);
 },undefined,error=>{console.warn('[Island 3D] sprite atlas unavailable; low-poly 3D assets remain active.',error);});
}

  function createRockGeometry(){const g=rockGeo.clone(),a=g.attributes.position;for(let i=0;i<a.count;i++){const k=.84+hash(i,5,22)*.32;a.setXYZ(i,a.getX(i)*k,a.getY(i)*k,a.getZ(i)*k);}g.computeVertexNormals();return g;}
  function buildVegetation(data){
    if(staticGroup){scene.remove(staticGroup);disposeObjectTree(staticGroup);}
    staticGroup=new THREE.Group();staticGroup.name='natural-assets';scene.add(staticGroup);
    const trunks=[],crowns=[],crowns2=[],palmFronds=[],shrubs=[],grass=[],flowers=[],rocks=[],oreCopper=[],oreCrystal=[],oreIron=[],orePetroleum=[],oreTitanium=[],oreSilica=[];
    const atlasBatches={broadleaf_tree:[],palm_tree:[],pine_tree:[],fern:[],flower_patch:[],rock_boulder:[],copper_ore:[],iron_ore:[],crystal_ore:[],gold_ore:[]};
    const palmMat=mat('#3d774b'),palmMat2=mat('#6b9851'),rockMaterial=mat('#737c73'),copperMat=mat('#b97551',.6,.35),crystalMat=mat('#8d8be4',.24,.25,{emissive:'#5b57a7',emissiveIntensity:.3}),ironMat=mat('#647e83',.5,.55),petroleumMat=mat('#263e46',.28,.72,{emissive:'#102c31',emissiveIntensity:.22}),titaniumMat=mat('#9baec0',.35,.72),silicaMat=mat('#d8d6c6',.72,.05);
    for(let z=3;z<MAP-3;z++)for(let x=3;x<MAP-3;x++){
      const t=getTile(data,x,z);if((Math.abs(x-TOWN)<11&&Math.abs(z-TOWN)<11)||inDistrict(x,z,RACE,1.28)||inDistrict(x,z,BUILD,1.12))continue;
      const n=hash(x,z,33),p=worldPos(x+(n-.5)*.42,z+(hash(x,z,34)-.5)*.42);
      const treeCut=qualityLevel==='low'?.58:qualityLevel==='medium'?.42:.22;
      if(t.type==='forest' && n>treeCut){
        const species=hash(x,z,35),h=(species<.34?7.4:species<.68?5.4:8.8)*(0.82+hash(x,z,36)*.38),radius=(species<.34?1.45:species<.68?1.8:1.25)*(0.88+hash(x,z,37)*.26);
        if(spriteAtlasMaterial){
          const key=species<.38?'palm_tree':species<.72?'broadleaf_tree':'pine_tree';
          const height=(key==='palm_tree'?8.8:key==='pine_tree'?8.2:7.2)*(0.88+hash(x,z,36)*.24);
          atlasBatches[key].push({p:v(p.x,p.y,p.z),w:(key==='pine_tree'?3.6:4.4)*(0.9+hash(x,z,37)*.2),h:height,ry:hash(x,z,38)*Math.PI*2});
        }else if(species<.38){
          trunks.push({p:v(p.x,p.y+h*.46,p.z),s:v(.78,h,.78),r:v(0,hash(x,z,38)*.25,0)});
          for(let k=0;k<7;k++){const ang=k*Math.PI*2/7+hash(x,z,k)*.2,len=radius*(.8+hash(x,z,k+41)*.6),baseAng=ang;const leafP=v(p.x+Math.cos(ang)*len*.22,p.y+h+Math.sin(k)*.12,p.z+Math.sin(ang)*len*.22);palmFronds.push({p:leafP,s:v(.92+hash(x,z,k+45)*.35,1.1+hash(x,z,k+46)*.55,1.25+hash(x,z,k+47)*.6),r:v(.45+hash(x,z,k+48)*.2,baseAng,Math.cos(ang)*.34)});}
        }else{
          trunks.push({p:v(p.x,p.y+h*.43,p.z),s:v(.9,h,.9),r:v(0,hash(x,z,39)*.4,0)});
          crowns.push({p:v(p.x,p.y+h,p.z),s:v(radius*1.1,radius*.72,radius),r:v(hash(x,z,40)*.12,hash(x,z,41)*6,0),color:species<.7?'#397346':'#4b8050'});
          crowns2.push({p:v(p.x+radius*.42,p.y+h*.91,p.z-radius*.18),s:v(radius*.72,radius*.58,radius*.8),r:v(.12,hash(x,z,42)*5,0),color:species<.7?'#4d8650':'#67904e'});
        }
      }else if(t.type==='grass'&&n<(qualityLevel==='low'?.022:qualityLevel==='medium'?.05:.10)){
        if(spriteAtlasMaterial)atlasBatches.fern.push({p:v(p.x,p.y,p.z),w:1.25,h:1.25,ry:hash(x,z,54)*Math.PI*2});else shrubs.push({p:v(p.x,p.y+.45,p.z),s:v(.55+hash(x,z,51)*.85,.5+hash(x,z,52)*.55,.55+hash(x,z,53)*.85),r:v(0,hash(x,z,54)*6,0),color:hash(x,z,55)>.5?'#54834a':'#759457'});
      }else if(t.type==='sand'&&n<.025){grass.push({p:v(p.x,p.y+.26,p.z),s:v(.25,.25+hash(x,z,56)*.2,.25),r:v(0,hash(x,z,57)*6,0)});}
      if(t.type==='rock'&&hash(x,z,61)>(qualityLevel==='low'?.64:qualityLevel==='medium'?.50:.38)){const scale=.7+hash(x,z,62)*1.4;rocks.push({p:v(p.x,p.y+scale*.36,p.z),s:v(scale*1.05,scale*(.7+hash(x,z,63)*.65),scale*.88),r:v(hash(x,z,64)*.2,hash(x,z,65)*6,0)});}
      if(t.type==='grass'&&hash(x,z,76)<.018){const palette=['#f4d58c','#e79a91','#b7a8e3','#e9e6c3'];if(spriteAtlasMaterial)atlasBatches.flower_patch.push({p:v(p.x,p.y+.04,p.z),w:.82,h:.48,ry:hash(x,z,77)*Math.PI*2});else flowers.push({p:v(p.x,p.y+.2,p.z),s:v(.11,.15,.11),r:v(0,hash(x,z,77)*6,0),color:palette[Math.floor(hash(x,z,78)*palette.length)]});}
      if(t.node){const res=t.node.res;
        if(spriteAtlasMaterial){const key=['copper','tin'].includes(res)?'copper_ore':res==='crystal'?'crystal_ore':['petroleum','titanium','silica'].includes(res)?'gold_ore':'iron_ore';atlasBatches[key].push({p:v(p.x,p.y,p.z),w:1.8,h:1.8,ry:hash(x,z,98)*Math.PI*2});continue;}if(['copper','tin'].includes(res)){for(let q=0;q<3;q++)oreCopper.push({p:v(p.x+(q-1)*.47,p.y+.34,p.z+(q%2)*.38),s:v(.38+q*.04,.45+q*.08,.34),r:v(.18,q*1.8,.1)});}else if(res==='crystal'){for(let q=0;q<3;q++)oreCrystal.push({p:v(p.x+(q-1)*.32,p.y+.55,p.z+(q%2)*.25),s:v(.32,.8+q*.2,.28),r:v(.1,q*1.2,.08)});}else if(res==='petroleum'){for(let q=0;q<3;q++)orePetroleum.push({p:v(p.x+(q-1)*.36,p.y+.22,p.z+(q%2)*.3),s:v(.43,.32+q*.05,.42),r:v(.08,q*1.9,.04)});}else if(res==='titanium'){for(let q=0;q<3;q++)oreTitanium.push({p:v(p.x+(q-1)*.34,p.y+.42,p.z+(q%2)*.28),s:v(.36,.62+q*.1,.32),r:v(.1,q*1.6,.12)});}else if(res==='silica'){for(let q=0;q<4;q++)oreSilica.push({p:v(p.x+(q-1.5)*.25,p.y+.22,p.z+(q%2)*.26),s:v(.22,.27+q*.035,.22),r:v(.08,q*1.1,.02)});}else{for(let q=0;q<3;q++)oreIron.push({p:v(p.x+(q-1)*.34,p.y+.34,p.z+(q%2)*.3),s:v(.36,.48+q*.08,.33),r:v(.18,q*1.7,.1)});}}
    }
    const treeMat=mat('#78553a'),treeDark=mat('#674731');addInstance(staticGroup,trunkGeo,treeMat,trunks);
    addInstance(staticGroup,bushGeo,mat('#397246',.94,0,{flatShading:true}),crowns);addInstance(staticGroup,bushGeo,mat('#65914f',.94,0,{flatShading:true}),crowns2);
    addInstance(staticGroup,bladeGeo,palmMat,palmFronds);addInstance(staticGroup,bushGeo,mat('#577f4b'),shrubs);
    addInstance(staticGroup,bladeGeo,mat('#78935b'),grass);addInstance(staticGroup,createRockGeometry(),rockMaterial,rocks);
    addInstance(staticGroup,rockGeo,copperMat,oreCopper);addInstance(staticGroup,rockGeo,crystalMat,oreCrystal);addInstance(staticGroup,rockGeo,ironMat,oreIron);addInstance(staticGroup,rockGeo,petroleumMat,orePetroleum);addInstance(staticGroup,rockGeo,titaniumMat,oreTitanium);addInstance(staticGroup,rockGeo,silicaMat,oreSilica);
    if(spriteAtlasMaterial)rebuildAtlasNature(atlasBatches);
    // Smooth mountain spurs and exposed stone faces, never voxel stacks.
    createMountainOutcrops(staticGroup,data);
    // Small ground cover uses instancing; individual scale is deliberately independent.
    const groundTufts=[],tuftStep=qualityLevel==='low'?6:qualityLevel==='medium'?4:2;for(let z=2;z<MAP-2;z+=tuftStep)for(let x=2;x<MAP-2;x+=tuftStep){const h=hash(x,z,89);if(h>.74&&getTile(data,x,z).type==='grass'&&!(Math.abs(x-TOWN)<12&&Math.abs(z-TOWN)<12)&&!inDistrict(x,z,RACE,1.28)&&!inDistrict(x,z,BUILD,1.12)){const p=worldPos(x+h*.6,z+(1-h)*.5);groundTufts.push({p:v(p.x,p.y+.15,p.z),s:v(.12,.2+hash(x,z,90)*.18,.12),r:v(0,h*6,0),color:'#82995d'});}}
    addInstance(staticGroup,bladeGeo,mat('#839963'),groundTufts);
    addInstance(staticGroup,sphereGeo,mat('#ffffff',.62,0,{flatShading:true}),flowers);
  }
  function createMountainOutcrops(group,data){
    const geo=createRockGeometry(),points=[[13,78,8.2],[46,96,10.2],[98,77,11.2],[82,99,8.8],[12,42,6.4],[101,42,7.3]];
    points.forEach(([x,z,s],idx)=>{const p=worldPos(x,z);const g=new THREE.Group();g.position.copy(p);g.rotation.y=hash(idx,3,5)*6;const rock=new THREE.Mesh(geo,mat(idx%2?'#777e77':'#626d66'));rock.scale.set(s*1.35,s,s*1.2);rock.castShadow=true;g.add(rock);const cap=new THREE.Mesh(geo,mat('#93978b'));cap.position.set(-s*.23,s*.45,-s*.12);cap.scale.set(s*.54,s*.48,s*.5);cap.castShadow=true;g.add(cap);group.add(g);});
  }
  function addBox(g,w,h,d,material,x,y,z,rx=0,ry=0,rz=0){const m=new THREE.Mesh(cachedBoxGeometry(w,h,d),material);m.position.set(x,y,z);m.rotation.set(rx,ry,rz);m.castShadow=true;m.receiveShadow=true;g.add(m);return m;}
  function addCylinder(g,r1,r2,h,material,x,y,z,segments=12,rx=0,ry=0,rz=0){const m=new THREE.Mesh(cachedCylinderGeometry(r1,r2,h,segments),material);m.position.set(x,y,z);m.rotation.set(rx,ry,rz);m.castShadow=true;m.receiveShadow=true;g.add(m);return m;}
  function addSphere(g,r,material,x,y,z,sx=1,sy=1,sz=1){const m=new THREE.Mesh(sphereGeo,material);m.position.set(x,y,z);m.scale.set(r*sx,r*sy,r*sz);m.castShadow=true;g.add(m);return m;}
  function makeLabel(text,color='#f4e7c2'){const c=document.createElement('canvas');c.width=512;c.height=128;const x=c.getContext('2d');x.fillStyle='rgba(9,22,18,.72)';x.beginPath();x.roundRect(12,12,488,104,24);x.fill();x.strokeStyle='rgba(235,208,146,.75)';x.lineWidth=4;x.stroke();x.fillStyle=color;x.font='bold 42px system-ui';x.textAlign='center';x.textBaseline='middle';x.fillText(text,256,64);const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,transparent:true,depthWrite:false}));sprite.scale.set(5.6,1.4,1);sprite.userData.temporary=true;return sprite;}
  function makeTreeSimple(height=7,radius=1.4){const g=new THREE.Group();addCylinder(g,.16,.28,height*.6,mats.bark,0,height*.3,0,8);const canopy=addSphere(g,radius,mats.leafLight,0,height*.72,0,1, .85,1);canopy.material=mats.leaf;for(let i=0;i<3;i++){const a=i*Math.PI*2/3;addSphere(g,radius*.58,mats.leafLight,Math.cos(a)*radius*.55,height*.66,Math.sin(a)*radius*.55,1,.9,1);}return g;}
  function createHouse(width=5.2,height=3.3,depth=4.7){const g=new THREE.Group();addBox(g,width,height,depth,mats.wood,0,height/2,0);for(const s of [-1,1]){addBox(g,.22,height,depth+.1,mats.woodLight,s*width*.47,height/2,0);addBox(g,width+.1,height,.22,mats.woodLight,0,height/2,s*depth*.47);}addBox(g,width*.22,height*.65,.18,mats.woodDark,0,height*.33,depth/2+.1);addBox(g,width*.14,height*.37,.2,mats.brass,0,height*.18,depth/2+.2);
    const roofGeo=new THREE.ConeGeometry(Math.max(width,depth)*.78,1.9,4);const roof=new THREE.Mesh(roofGeo,mats.roof);roof.position.y=height+0.5;roof.rotation.y=Math.PI/4;roof.scale.z=.83;roof.castShadow=true;g.add(roof);const chimney=addBox(g,.48,1.7,.48,mats.stone,width*.25,height+1.25,-depth*.1);return g;}
  function makeNPC(){const g=new THREE.Group();addCylinder(g,.32,.38,1.35,mats.player,0,.9,0,10);addSphere(g,.29,mats.skin,0,1.77,0);addSphere(g,.31,mats.woodDark,0,1.96,0,1,.45,1);addBox(g,.14,.55,.13,mats.skin,.43,1.15,0,0,0,-.3);addBox(g,.18,.18,.2,mats.wood,0,.18,0);g.add(makeLabel('MERCHANT'));return g;}
  function makeTown(data){
    const g=new THREE.Group();staticGroup.add(g);
    const townBase=worldPos(TOWN,TOWN);const aura=new THREE.Mesh(new THREE.CylinderGeometry(24.2,24.2,.09,80,1,true),mats.outline);aura.position.set(townBase.x,.42,townBase.z);g.add(aura);
    const ring=new THREE.Mesh(new THREE.TorusGeometry(24.1,.13,8,96),new THREE.MeshStandardMaterial({color:'#d4ba7a',emissive:'#876c3d',emissiveIntensity:.22,transparent:true,opacity:.66}));ring.rotation.x=Math.PI/2;ring.position.set(townBase.x,.48,townBase.z);g.add(ring);
    // Soft stone promenade and wharf around the lagoon.
    for(let z=49;z<=63;z+=7){const p=worldPos(TOWN,z,.16);addBox(g,8,.18,1.2,mats.sand2,p.x,p.y,p.z);}
    for(let k=0;k<5;k++){const p=worldPos(43+k*.8,46,.3);addBox(g,2.6,.22,.42,mats.wood,p.x,p.y,p.z);}
    // Market building, counter, awning, barrels and stacked crates.
    const sp=worldPos(SHOP.x,SHOP.z,.15),shop=new THREE.Group();shop.position.copy(sp);g.add(shop);
    addBox(shop,4.5,.55,2,mats.wood,0,.52,0);addBox(shop,4.8,.22,2.3,mats.woodLight,0,.88,0);
    for(let x of [-1.9,1.9])addCylinder(shop,.085,.11,3,mats.bark,x,1.6,-.5,8);
    const awning=addBox(shop,4.9,.17,2.6,mats.cloth,0,2.9,-.7,-.12,0,0);awning.material=mat('#e2c98c');
    for(let x=-2.2;x<2.3;x+=.9){const stripe=addBox(shop,.34,.025,2.55,mat('#a95e49'),x,3.01,-.7,-.12,0,0);}
    for(let x of [-1.35,1.25]){addCylinder(shop,.27,.3,.7,mats.wood,x,.4,1.15,10);addCylinder(shop,.3,.3,.12,mats.woodLight,x,.8,1.15,10);}
    addBox(shop,.75,.7,.62,mats.woodLight,-1.25,.52,1.45);addBox(shop,.78,.55,.65,mats.wood,.75,.47,1.43);
    shopNPC=makeNPC();shopNPC.position.set(sp.x+.5,sp.y+.95,sp.z+2.05);shopNPC.rotation.y=Math.PI;g.add(shopNPC);
    const shopTag=makeLabel('ISLAND SUPPLY');shopTag.position.set(sp.x,sp.y+4.1,sp.z);shopTag.scale.set(5.4,1.25,1);g.add(shopTag);
    // Notice board and readable post.
    const bp=worldPos(BOARD.x,BOARD.z,.2),board=new THREE.Group();board.position.copy(bp);g.add(board);addCylinder(board,.1,.12,2.7,mats.bark,-.65,1.25,0,8);addCylinder(board,.1,.12,2.7,mats.bark,.65,1.25,0,8);addBox(board,1.8,1.35,.18,mats.woodLight,0,2.1,0);addBox(board,1.55,1.08,.08,mats.woodDark,0,2.1,.13);addBox(board,1.36,.88,.04,mats.cream,0,2.1,.19);const boardTag=makeLabel('QUEST BOARD');boardTag.position.set(bp.x,bp.y+4,bp.z);boardTag.scale.set(4.7,1.1,1);g.add(boardTag);
    const houses=[[49,50,'#765744'],[63,50,'#765744'],[49,62,'#81694e'],[63,62,'#735641']];houses.forEach(([x,z])=>{const p=worldPos(x,z,.12),h=createHouse(4.5,2.8,4);h.position.copy(p);h.rotation.y=hash(x,z,55)*.5;g.add(h);});
    // Harbor lanterns, bollards and benches.
    [[51,52],[62,52],[53,63],[61,62],[46,56],[67,57]].forEach(([x,z])=>{const p=worldPos(x,z,.15),lamp=new THREE.Group();lamp.position.copy(p);g.add(lamp);addCylinder(lamp,.09,.13,2.65,mats.woodDark,0,1.28,0,8);addBox(lamp,.48,.12,.48,mats.brass,0,2.52,0);const glow=new THREE.Mesh(sphereGeo,mats.lamp);glow.position.y=2.28;lamp.add(glow);const halo=new THREE.Mesh(sphereGeo,mats.lampHalo);halo.position.y=2.3;halo.scale.set(.62,.62,.62);lamp.add(halo);});
    [[47,59],[66,59],[56,48]].forEach(([x,z])=>{const p=worldPos(x,z,.16),bench=new THREE.Group();bench.position.copy(p);g.add(bench);addBox(bench,2.2,.18,.55,mats.wood,0,.62,0);for(let xx of [-.8,.8])addBox(bench,.14,.65,.45,mats.woodDark,xx,.34,0);});
  }
  function makeRaceCar(color='#4ca8a1'){
 const g=new THREE.Group(),body=mat(color,.42,.28),dark=mat('#26383b',.55,.35),glass=mat('#a9d9d6',.2,.18,{transparent:true,opacity:.78}),rim=mat('#d6d7c9',.36,.48),rubber=mat('#151c1d',.9,.08);
 // Low-poly chassis, nose, rear diffuser and side skirts.
 addBox(g,3.15,.62,1.8,body,0,.78,0);
 addBox(g,1.25,.23,1.92,body,1.45,.66,0);
 addBox(g,.78,.15,1.95,dark,1.82,.42,0);
 addBox(g,1.0,.18,1.94,dark,-1.45,.55,0);
 addBox(g,.22,.36,1.95,body,-1.46,.82,0);
 addBox(g,.18,.18,1.75,mat('#f7e8ad',.25,.06,{emissive:'#f4d98a',emissiveIntensity:.5}),1.55,.94,0);
 // Cockpit, windscreen and safety roll cage.
 addBox(g,1.45,.58,1.58,body,.35,1.25,-.08);
 addBox(g,1.08,.42,1.31,glass,.38,1.56,-.12);
 for(const z of [-.7,.7]){
  const bar=addCylinder(g,.035,.04,1.25,dark,.08,1.7,z,6,0,0,Math.PI/2);
 }
 addBox(g,.09,.65,.08,dark,-.26,1.4,-.72);addBox(g,.09,.65,.08,dark,-.26,1.4,.64);
 // Front and rear aero packages.
 addBox(g,.52,.13,2.18,dark,1.86,.44,0);
 addBox(g,1.15,.12,2.05,body,-1.58,1.43,0);
 for(const z of [-.72,.72])addBox(g,.12,.52,.12,dark,-1.48,1.12,z);
 addBox(g,1.22,.13,.16,dark,-1.48,1.48,0);
 // Four detailed low-poly wheels with visible hubs; wheel rotation is animated during a race.
 const wheels=[];
 for(const x of [-1.02,1.02])for(const z of [-.92,.92]){
  const wheel=new THREE.Group();wheel.position.set(x,.45,z);
  const tire=new THREE.Mesh(new THREE.CylinderGeometry(.43,.43,.32,12),rubber);tire.rotation.z=Math.PI/2;wheel.add(tire);
  const hub=new THREE.Mesh(new THREE.CylinderGeometry(.22,.22,.34,10),rim);hub.rotation.z=Math.PI/2;wheel.add(hub);
  for(let k=0;k<5;k++){const spoke=addBox(wheel,.045,.25,.035,mat('#7a8980',.4,.4),0,0,0);spoke.rotation.x=k*Math.PI*2/5;}
  g.add(wheel);wheels.push(wheel);
 }
 // Head lamps, rear lamps and exhausts.
 for(const z of [-.58,.58]){
  addBox(g,.25,.16,.14,mat('#fff0bc',.2,.02,{emissive:'#fff0bc',emissiveIntensity:.75}),1.62,.96,z);
  addBox(g,.18,.13,.12,mat('#e47a65',.3,.2,{emissive:'#8b322b',emissiveIntensity:.35}),-1.59,.9,z);
  addCylinder(g,.09,.1,.32,dark,-1.78,.55,z,8,Math.PI/2,0,0);
 }
 const driver=new THREE.Group();addBox(driver,.46,.5,.44,mat('#416a63'),0,1.28,0);addSphere(driver,.22,mats.skin,0,1.72,.04);addSphere(driver,.24,mat('#e2c36f'),0,1.86,.04);
 g.add(driver);g.userData.wheels=wheels;g.userData.driver=driver;g.visible=false;return g;
 }
  function makeActivityZones(){
    if(activityGroup){scene.remove(activityGroup);const sharedMats=new Set(Object.values(mats)),disposedMats=new Set();activityGroup.traverse(o=>{if(o.geometry&&o.geometry!==sphereGeo)o.geometry.dispose?.();const list=Array.isArray(o.material)?o.material:[o.material];for(const m of list){if(m&&!sharedMats.has(m)&&!disposedMats.has(m)){disposedMats.add(m);m.map?.dispose?.();m.dispose?.();}}});}
    activityGroup=new THREE.Group();activityGroup.name='race-build-arcade-zones';scene.add(activityGroup);activityItems=[];
    const c=worldPos(RACE.x,RACE.z,.16),outerX=34.4,outerZ=21.5,innerX=27,innerZ=14.1;
    const shape=new THREE.Shape();shape.absellipse(0,0,outerX,outerZ,0,Math.PI*2,false,0);const hole=new THREE.Path();hole.absellipse(0,0,innerX,innerZ,0,Math.PI*2,true,0);shape.holes.push(hole);
    const roadGeo=new THREE.ShapeGeometry(shape,128);roadGeo.rotateX(-Math.PI/2);const road=new THREE.Mesh(roadGeo,mat('#353d3e',.98,0,{side:THREE.DoubleSide}));road.position.set(c.x,.18,c.z);road.receiveShadow=true;activityGroup.add(road);
    // A 3D checkerboard start/finish strip on the outer-right straight.
    for(let ix=0;ix<12;ix++)for(let iz=0;iz<2;iz++){
      const tile=new THREE.Mesh(new THREE.BoxGeometry(.5,.055,.38),mat((ix+iz)%2?'#efe9d1':'#252b2a',.9,.05));
      tile.position.set(c.x+26.9+ix*.53,.285,c.z-.19+iz*.38);tile.receiveShadow=false;activityGroup.add(tile);
    }
    const startPostMat=mat('#d7d9ce',.6,.1),startLight=mat('#d95b4e',.25,.1,{emissive:'#b13d35',emissiveIntensity:.7});
    for(const z of [-1.7,1.7]){addBox(activityGroup,.18,2.25,.18,startPostMat,c.x+33,.12+1.12,c.z+z);for(let lamp=0;lamp<3;lamp++){const bulb=new THREE.Mesh(new THREE.SphereGeometry(.13,8,6),startLight);bulb.position.set(c.x+33,1.9+lamp*.28,c.z+z);activityGroup.add(bulb);}}
 
    const lanePts=[];for(let i=0;i<=120;i++){const a=i/120*Math.PI*2;lanePts.push(v(c.x+Math.cos(a)*30.7,.29+groundHeight(RACE.x+Math.cos(a)*14.3,RACE.z+Math.sin(a)*8.1),c.z+Math.sin(a)*17.4));}
    const lane=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(lanePts,true),144,.07,5,true),mat('#e9ddb7',.8,0,{emissive:'#53462a',emissiveIntensity:.18}));activityGroup.add(lane);
    const guardGeo=new THREE.BoxGeometry(1.25,.68,.52),guardLight=new THREE.InstancedMesh(guardGeo,mat('#e6e4d8'),36),guardRed=new THREE.InstancedMesh(guardGeo,mat('#a95b4d'),36);
    guardLight.castShadow=guardRed.castShadow=false;guardLight.receiveShadow=guardRed.receiveShadow=false;
    for(let i=0;i<72;i++){const a=i/72*Math.PI*2,x=c.x+Math.cos(a)*36,z=c.z+Math.sin(a)*22.5,mapX=x/TILE+MAP/2,mapZ=z/TILE+MAP/2;tempObj.position.set(x,groundHeight(mapX,mapZ)+.38,z);tempObj.rotation.set(0,-a,0);tempObj.scale.set(1,1,1);tempObj.updateMatrix();const mesh=i%4<2?guardLight:guardRed,ix=Math.floor(i/2);mesh.setMatrixAt(ix,tempObj.matrix);}
    guardLight.instanceMatrix.needsUpdate=true;guardRed.instanceMatrix.needsUpdate=true;activityGroup.add(guardLight,guardRed);
    // Start/finish stripe, pit building and item boxes.
    for(let i=0;i<8;i++){const a=i/8*Math.PI*2,x=c.x+Math.cos(a)*30.6,z=c.z+Math.sin(a)*17.2,mapX=x/TILE+MAP/2,mapZ=z/TILE+MAP/2;const g=new THREE.Group();const cube=new THREE.Mesh(new THREE.BoxGeometry(1.1,1.1,1.1),mat('#5bc8d7',.22,.25,{emissive:'#145d68',emissiveIntensity:.6}));g.add(cube);const outline=new THREE.Mesh(new THREE.BoxGeometry(1.3,1.3,1.3),new THREE.MeshBasicMaterial({color:'#e4fbff',wireframe:true,transparent:true,opacity:.75}));g.add(outline);g.position.set(x,groundHeight(mapX,mapZ)+1.55,z);g.userData.baseY=g.position.y;activityGroup.add(g);activityItems.push(g);}
    const startX=c.x,startZ=c.z+17.8;for(let i=0;i<12;i++){const stripe=addBox(activityGroup,.52,.05,2.2,i%2?mat('#f4efda'):mat('#303a3a'),startX-3.1+i*.56,groundHeight(RACE.x,RACE.z+8.2)+.27,startZ);}
    const pit=new THREE.Group();const pitPos=worldPos(RACE.x,RACE.z+13,.18);pit.position.copy(pitPos);activityGroup.add(pit);addBox(pit,13,3.1,4.2,mats.darkMetal,0,1.55,0);addBox(pit,13.5,.42,4.7,mats.roof,0,3.28,0);for(let i=-2;i<=2;i++)addBox(pit,1.4,1.7,.1,mats.glass,i*2.3,1.35,2.12);
    const raceSign=makeLabel('ISLAND GRAND PRIX','#fff0bd');raceSign.position.set(pitPos.x,pitPos.y+5,pitPos.z);raceSign.scale.set(7,1.5,1);activityGroup.add(raceSign);
    raceCars=[makeRaceCar('#4eaa9b'),makeRaceCar('#df8b59'),makeRaceCar('#72b9d2'),makeRaceCar('#b49be8')];racePlayerCar=raceCars[0];raceCpuCar=raceCars[1];raceRemoteCar=raceCars[2];activityGroup.add(...raceCars);
    const b=worldPos(BUILD.x,BUILD.z,.12),districtRing=new THREE.Mesh(new THREE.TorusGeometry(26,.1,7,96),new THREE.MeshStandardMaterial({color:'#b9d3a0',transparent:true,opacity:.38}));districtRing.rotation.x=Math.PI/2;districtRing.position.set(b.x,.28,b.z);activityGroup.add(districtRing);
    // Open residential plot: corner stones only, no visible construction grid.
    for(const [dx,dz] of [[-18,-14],[18,-14],[-18,14],[18,14]]){const p=worldPos(BUILD.x+dx,BUILD.z+dz,.18);addBox(activityGroup,.9,.55,.9,mats.sand2,p.x,p.y+.25,p.z);}
    const arcadePos=worldPos(BUILD.x,BUILD.z+7,.12),arcade=new THREE.Group();arcade.position.copy(arcadePos);activityGroup.add(arcade);
    addBox(arcade,17,4.5,10,mats.darkMetal,0,2.25,0);addBox(arcade,17.6,.5,10.6,mats.roofLight,0,4.72,0);addBox(arcade,14.5,2.6,.12,mats.glass,0,2.55,5.08);
    for(let i=0;i<4;i++){const cab=new THREE.Group();cab.position.set(-5.6+i*3.7,0,5.7);arcade.add(cab);addBox(cab,1.25,1.65,1.0,mats.woodDark,0,.82,0);const screen=addBox(cab,.94,.82,.08,[mat('#55c7d6'),mat('#e9a15e'),mat('#a68be1'),mat('#78d6a1')][i],0,1.35,.54);screen.material.emissive=new THREE.Color(i===0?'#124d58':i===1?'#5d3014':i===2?'#382054':'#174e31');addBox(cab,1.0,.12,.1,mats.brass,0,.66,.55);addCylinder(cab,.08,.08,.2,mats.brass,-.25,.63,.62,8);}
    const arcadeTag=makeLabel('FRONTIER ARCADE','#c7f3e0');arcadeTag.position.set(arcadePos.x,arcadePos.y+6.3,arcadePos.z);arcadeTag.scale.set(6.8,1.4,1);activityGroup.add(arcadeTag);
    const districtTag=makeLabel('FREE BUILD DISTRICT','#f1e6b7');districtTag.position.set(b.x,b.y+3,b.z-20);districtTag.scale.set(7.2,1.35,1);activityGroup.add(districtTag);
    const displayHome=createHouse(6.2,3.3,5.2);const homePos=worldPos(BUILD.x+10,BUILD.z-5,.12);displayHome.position.copy(homePos);displayHome.rotation.y=-.3;activityGroup.add(displayHome);
  }
  function syncActivityZones(data,dt){for(const item of activityItems){item.rotation.y+=dt*.9;item.position.y=(item.userData.baseY||item.position.y)+Math.sin(time*2+item.position.x)*.18;}const r=raceVisualState;if(!raceCars.length)return;const drivers=Array.isArray(r?.drivers)?r.drivers:[];raceCars.forEach((car,i)=>{const d=drivers[i];car.visible=!!r?.active&&!!d;if(!car.visible)return;const progress=Math.max(0,Math.min(1,Number(d.progress)||0)),lane=Number.isFinite(Number(d.lane))?Number(d.lane):((i-1.5)*.82),a=progress*Math.PI*6-Math.PI/2,tx=RACE.x+Math.cos(a)*14.25+lane,tz=RACE.z+Math.sin(a)*8.05,p=worldPos(tx,tz,.4);car.position.set(p.x,p.y,p.z);car.rotation.y=-a+Math.PI/2;const wheelSpeed=2.5+progress*9;for(const wheel of car.userData.wheels||[])wheel.rotation.x+=dt*wheelSpeed;});}
  window.ISLAND_3D_SET_RACE_STATE=(v)=>{raceVisualState=v||null;};
  function machineGroup(type){
    const g=new THREE.Group(), baseY=0;
    if(['foundation','woodFloor','bridge'].includes(type)){
      addBox(g,type==='bridge'?3.3:.0+2.55,.22,type==='bridge'?1.9:2.55,type==='foundation'?mats.stone:mats.wood,0,.13,0);
      if(type==='bridge'){for(let z of [-.65,.65])addBox(g,3.4,.16,.13,mats.woodDark,0,.32,z);for(let x of [-1.3,-.65,0,.65,1.3])addBox(g,.16,.55,.16,mats.woodDark,x,-.12,.77);}
    }else if(type==='campfire'){
      const ring=new THREE.Mesh(new THREE.TorusGeometry(.62,.18,8,16),mats.stone);ring.rotation.x=Math.PI/2;ring.position.y=.28;g.add(ring);
      for(let i=0;i<3;i++){const a=i*Math.PI/3;addCylinder(g,.12,.13,1.1,mats.woodDark,Math.cos(a)*.18,.25,Math.sin(a)*.18,7,0,0,Math.PI/2);}
      const flame=new THREE.Mesh(new THREE.ConeGeometry(.34,1.05,7),mats.glow);flame.position.y=.85;g.add(flame);g.userData.flame=flame;
    }else if(type==='workbench'){
      addBox(g,2.1,.25,1.25,mats.woodLight,0,1,0);for(let x of [-.8,.8])for(let z of [-.42,.42])addBox(g,.15,1,.15,mats.woodDark,x,.48,z);
      addBox(g,.9,.12,.7,mats.metal,0,1.2,0);addCylinder(g,.15,.15,.5,mats.brass,.55,1.5,0,10,0,0,Math.PI/2);
    }else if(type==='wall'){
      for(let i=0;i<5;i++)addBox(g,.48,1.4,.22,mats.woodDark,-.96+i*.48,.72,0);addBox(g,2.7,.17,.3,mats.woodLight,0,1.4,0);
    }else if(type==='spikes'){
      for(let i=0;i<6;i++){const x=-.9+i*.36;addCylinder(g,0,.13,.95,mats.woodDark,x,.47,0,5);}
    }else if(type==='conveyor'){
      const frame=addBox(g,3,.28,1.1,mats.darkMetal,0,.62,0);const belt=addBox(g,2.72,.08,.82,mat('#252f31'),0,.8,0);g.userData.belt=belt;
      for(let x of [-1.3,1.3])addCylinder(g,.19,.19,1.05,mats.metal,x,.65,0,14,Math.PI/2,0,0);
      const slats=[];for(let x=-1.05;x<=1.05;x+=.42)slats.push(addBox(g,.06,.07,.85,mats.brass,x,.87,0));g.userData.slats=slats;
      for(let x of [-1.1,1.1])for(let z of [-.38,.38])addCylinder(g,.08,.1,.48,mats.darkMetal,x,.28,z,8);
    }else if(['miner','steamMiner','electricMiner'].includes(type)){
      addBox(g,2.5,.35,2.3,mats.darkMetal,0,.28,0);for(let x of [-.9,.9])for(let z of [-.75,.75])addCylinder(g,.12,.14,2,mats.metal,x,1,z,10);
      addBox(g,2.0,.22,1.75,mats.brass,0,1.95,0);addCylinder(g,.23,.31,.95,mats.metal,0,2.5,0,12);
      addCylinder(g,.16,.06,1.05,mats.brass,0,1.25,0,10);
      const drill=addCylinder(g,.0,.33,.75,mats.metal,0,.7,0,8);drill.rotation.x=Math.PI;
      if(type==='steamMiner'){addCylinder(g,.22,.22,1.8,mats.copper,-1.3,1.3,0,10,Math.PI/2);addCylinder(g,.12,.12,.8,mats.brass,1.1,1.9,0,10,0,0,Math.PI/2);}
      if(type==='electricMiner'){const coil=addCylinder(g,.42,.42,.28,mats.glass,1.2,1.2,0,16,0,0,Math.PI/2);coil.material=mats.glass;}
      g.userData.rotor=drill;
    }else if(['furnace','bronzeFurnace','ironFurnace'].includes(type)){
      addBox(g,2.4,2.5,2.15,type==='ironFurnace'?mats.darkMetal:mats.stone,0,1.25,0);addBox(g,1.05,1.05,.1,mats.woodDark,0,.8,1.1);addBox(g,.72,.72,.08,mats.glow,0,.85,1.17);addCylinder(g,.42,.5,1.65,mats.rock,0,3.2,-.45,10);addCylinder(g,.27,.28,.42,mats.darkMetal,0,4.12,-.45,10);const flame=addSphere(g,.26,mats.fire,0,.85,1.25,1,1.4,.5);g.userData.flame=flame;
    }else if(type==='storage'){
      addBox(g,2.7,1.85,2.3,mats.wood,0,.95,0);addBox(g,2.85,.22,2.42,mats.woodLight,0,1.95,0);addBox(g,.85,1.5,.12,mats.woodDark,0,.85,1.2);for(let x of [-.75,.75])addBox(g,.1,1.85,.1,mats.brass,x,.95,1.2);addBox(g,.3,.2,.1,mats.brass,.25,1.05,1.3);
    }else if(['turret','steamTurret','electricTurret','laserTurret'].includes(type)){
      addCylinder(g,.95,1.1,.5,mats.darkMetal,0,.25,0,16);addCylinder(g,.68,.85,.42,mats.metal,0,.68,0,16);const head=addCylinder(g,.42,.58,.68,type==='laserTurret'?mats.brass:mats.metal,0,1.12,0,12);g.userData.head=head;
      const barrel=addCylinder(g,.13,.17,1.45,type==='steamTurret'?mats.copper:mats.darkMetal,0,1.48,-.68,10,Math.PI/2);g.userData.barrel=barrel;
      addCylinder(g,.29,.34,.14,mats.brass,0,.91,0,12);
      if(type==='electricTurret'||type==='laserTurret'){for(let x of [-.5,.5])addCylinder(g,.07,.1,1.15,mats.glass,x,1.0,0,8);}
    }else if(type==='solar'){
      for(let x of [-.85,.85])addCylinder(g,.07,.09,1.25,mats.metal,x,.58,0,8);
      addBox(g,2.7,.16,1.8,mat('#345e75',.3,.6),0,1.1,0,-.18,0,0);for(let x=-1;x<=1;x+=.5)addBox(g,.035,.18,1.72,mats.glass,x,1.2,0,-.18,0,0);
    }else if(type==='generator'){
      addBox(g,2.45,1.7,1.7,mats.darkMetal,0,.9,0);addCylinder(g,.55,.55,.45,mats.metal,0,1.05,.92,16,Math.PI/2);const rotor=addCylinder(g,.23,.23,1.0,mats.brass,0,1.05,1.0,8,Math.PI/2);g.userData.rotor=rotor;addCylinder(g,.4,.4,.7,mats.metal,0,2.05,-.45,12);
    }else if(type==='boiler'){
      addCylinder(g,1.0,1.0,2.1,mats.darkMetal,0,1.1,0,20);addCylinder(g,1.05,1.05,.18,mats.brass,0,2.1,0,20);addCylinder(g,.12,.12,2.1,mats.metal,.72,1.6,0,10,0,0,Math.PI/2);addCylinder(g,.26,.3,1.4,mats.metal,0,2.8,-.35,12);
    }else if(type==='assembler'){
      addBox(g,2.8,2.1,2.4,mats.metal,0,1.05,0);addBox(g,1.8,.1,1.5,mats.darkMetal,0,2.15,0);for(let x of [-.9,.9])addCylinder(g,.1,.12,2.25,mats.brass,x,1.1,0,10);const arm=addBox(g,.16,1.0,.16,mats.brass,0,2.6,0,0,0,.7);g.userData.arm=arm;
    }else if(type==='cabin'||type==='villa'){
      const house=createHouse(type==='villa'?9.6:6.3,type==='villa'?4.5:3.4,type==='villa'?7.8:5.4);g.add(house);g.userData.home=true;
    }else if(type==='greenhouse'){
      const glass=mat('#9bd7cb',.18,.12,{transparent:true,opacity:.34,side:THREE.DoubleSide});addBox(g,5.6,2.6,4.6,glass,0,1.45,0);for(let x of [-2.8,0,2.8])addBox(g,.13,3,.13,mats.metal,x,1.5,0);for(let z of [-2.3,2.3])addBox(g,5.8,.13,.13,mats.metal,0,1.5,z);addBox(g,5.9,.16,4.9,mats.glass,0,3,0,-.08,0,0);for(let x of [-1.5,0,1.5])addBox(g,.12,.55,3.9,mats.brass,x,.48,0);
    }else if(type==='windTurbine'){
      addCylinder(g,.28,.46,7.7,mats.metal,0,3.85,0,12);addCylinder(g,.5,.55,.35,mats.brass,0,7.45,0,12);const rotor=new THREE.Group();rotor.position.set(0,7.45,.22);g.add(rotor);addSphere(rotor,.35,mats.cream,0,0,0);for(let i=0;i<3;i++){const blade=addBox(rotor,.3,3.7,.13,mats.cream,0,1.95,0);blade.rotation.z=i*Math.PI*2/3;}g.userData.windRotor=rotor;
    }else if(type==='waterPump'){
      addBox(g,2.8,.35,2.4,mats.darkMetal,0,.2,0);addCylinder(g,.85,.9,1.8,mats.metal,.65,1.35,0,16);addCylinder(g,.18,.22,2.2,mats.brass,-.72,1.15,0,10,0,0,Math.PI/2);addCylinder(g,.14,.16,1.6,mats.glass,.05,2.25,-.45,10);const piston=addCylinder(g,.14,.18,.7,mats.brass,-.8,2.0,0,10);g.userData.piston=piston;
    }else if(type==='arcadeCabinet'){
      addBox(g,1.05,2.15,.92,mats.darkMetal,0,1.08,0);const screen=addBox(g,.82,.75,.08,mat('#56c7d6',.22,.1,{emissive:'#164b55',emissiveIntensity:.7}),0,1.52,.5);screen.material.emissiveIntensity=.7;addBox(g,.82,.13,.1,mats.brass,0,.88,.51);addCylinder(g,.075,.075,.18,mats.brass,-.24,.85,.59,8);addSphere(g,.08,mats.glow,.22,.84,.59);
    }else if(type==='radar'){
      addCylinder(g,.38,.55,1.2,mats.darkMetal,0,.6,0,12);addCylinder(g,.08,.1,1.9,mats.metal,0,2.0,0,8);const dish=new THREE.Mesh(new THREE.SphereGeometry(.9,18,10,0,Math.PI*2,0,Math.PI/2),mats.metal);dish.position.y=2.8;dish.rotation.x=-Math.PI/2;g.add(dish);g.userData.dish=dish;
    }else if(type==='repairDrone'){
      addCylinder(g,.8,.95,.45,mats.darkMetal,0,.24,0,12);addCylinder(g,.5,.6,1.1,mats.metal,0,.95,0,12);addSphere(g,.4,mats.glass,0,1.7,0,1,1,1);
      for(let i=0;i<4;i++){const a=i*Math.PI/2;addCylinder(g,.09,.12,1.5,mats.metal,Math.cos(a)*.9,1.7,Math.sin(a)*.9,8,0,0,Math.PI/2);}
    }else if(type==='sawmill'){
      addBox(g,3.6,.45,2.8,mats.woodDark,0,.3,0);addBox(g,3.3,.18,1.25,mats.metal,0,.62,0);
      for(let x of [-1.2,1.2])addBox(g,.22,1.2,.22,mats.wood,x,.9,-.75);
      const blade=addCylinder(g,.9,.9,.2,mats.brass,0,1.05,.35,20,Math.PI/2);g.userData.dish=blade;addBox(g,2.4,.2,.6,mats.woodLight,0,1.55,-.8);
    }else if(type==='stoneQuarry'){
      addBox(g,3.4,.38,3.1,mats.darkMetal,0,.25,0);addCylinder(g,.7,.9,1.3,mats.metal,0,.95,0,12);
      const drill=addCylinder(g,.2,.45,1.4,mats.brass,0,1.9,.1,8);drill.rotation.x=Math.PI;g.userData.rotor=drill;addBox(g,1.8,.25,.75,mats.rock,0,2.65,-.85);
    }else if(type==='crusher'){
      addBox(g,3.1,2.0,2.8,mats.darkMetal,0,1,0);addBox(g,2.3,.3,2.1,mats.metal,0,2.15,0);addCylinder(g,.9,.5,1.1,mats.brass,0,2.75,0,8);
      const roller=addCylinder(g,.38,.38,1.9,mats.metal,0,.9,1.45,16,Math.PI/2);g.userData.rotor=roller;
    }else if(type==='glassworks'){
      addBox(g,3.6,2.6,3.2,mats.stone,0,1.3,0);addSphere(g,.68,mats.glass,0,1.25,1.35,1,1.3,.55);
      addCylinder(g,.42,.5,2.5,mats.brass,-1.1,3.55,-.55,12);addCylinder(g,.34,.38,2.1,mats.darkMetal,1.05,3.2,-.45,10);addSphere(g,.22,mats.glow,0,.7,1.55,1,1.2,.7);
    }else if(type==='foundry'){
      addBox(g,3.6,3.5,3.3,mats.darkMetal,0,1.75,0);addBox(g,1.5,1.5,.15,mats.glow,0,1.1,1.7);
      for(let x of [-1.2,1.2]){addCylinder(g,.42,.48,3.2,mats.rock,x,4.4,-.8,10);addCylinder(g,.28,.3,.35,mats.darkMetal,x,6.05,-.8,10);}addCylinder(g,.65,.7,1.25,mats.brass,0,3.8,.4,12);
    }else if(type==='chemicalPlant'){
      for(let x of [-1.25,0,1.25]){addCylinder(g,.58,.62,2.9,mats.metal,x,1.55,0,16);addCylinder(g,.62,.62,.16,mats.brass,x,3.0,0,16);addCylinder(g,.12,.12,.75,mats.glass,x,3.45,0,10);}
      addBox(g,3.5,.25,1.5,mats.darkMetal,0,.2,0);addCylinder(g,.13,.13,2.6,mats.copper,0,2.4,-1.2,10,Math.PI/2);
    }else if(type==='electronicsLab'){
      addBox(g,3.3,1.2,2.8,mats.darkMetal,0,.65,0);addBox(g,2.8,.15,2.3,mats.metal,0,1.35,0);
      for(let i=0;i<4;i++)addBox(g,.38,.14,.4,mats.brass,-.95+i*.63,1.55,.45);addCylinder(g,.32,.35,.32,mats.glass,0,1.6,-.65,14);addSphere(g,.18,mats.glow,0,1.6,-.65);
    }else if(type==='batteryBank'){
      addBox(g,3.0,2.25,2.6,mats.darkMetal,0,1.1,0);for(let x of [-.8,0,.8]){addBox(g,.55,1.75,1.9,mats.metal,x,1.35,.35);addBox(g,.59,.15,1.95,mats.glass,x,1.7,.35);}addCylinder(g,.18,.18,1.2,mats.brass,0,2.55,-.8,10);
    }else if(type==='waterWheel'){
      addCylinder(g,.28,.32,3.1,mats.woodDark,0,1.5,0,10,Math.PI/2);const wheel=new THREE.Group();wheel.position.set(0,1.8,.1);g.add(wheel);
      const hoop=new THREE.Mesh(new THREE.TorusGeometry(1.55,.12,8,32),mats.woodLight);wheel.add(hoop);for(let i=0;i<10;i++){const a=i*Math.PI/5;const paddle=addBox(wheel,.22,.7,.13,mats.wood,Math.cos(a)*1.52,Math.sin(a)*1.52,0);paddle.rotation.z=a;}g.userData.windRotor=wheel;addBox(g,3.2,.35,2.2,mats.darkMetal,0,.28,0);
    }else if(type==='dronePort'){
      addBox(g,5.8,.35,5.8,mats.darkMetal,0,.2,0);for(let x of [-2,2])for(let z of [-2,2])addCylinder(g,.16,.2,2.3,mats.metal,x,1.15,z,10);const ring=new THREE.Mesh(new THREE.TorusGeometry(1.05,.12,8,24),mats.brass);ring.rotation.x=Math.PI/2;ring.position.y=2.35;g.add(ring);addSphere(g,.42,mats.glass,0,2.35,0);
    }else if(type==='observatory'){
      addCylinder(g,.85,1.05,1.6,mats.stone,0,.8,0,12);addCylinder(g,.45,.5,4.8,mats.metal,0,3.4,0,12);const scope=addCylinder(g,.42,.48,3.2,mats.brass,0,6.1,-.15,16,Math.PI/2,0,-.45);g.userData.arm=scope;addSphere(g,.3,mats.glass,0,7.15,-.45);
    }else if(type==='advancedAssembler'){
      addBox(g,3.5,2.3,3.1,mats.metal,0,1.15,0);addBox(g,2.7,.12,2.2,mats.darkMetal,0,2.35,0);const arm1=addBox(g,.2,1.6,.2,mats.brass,-1.3,2.9,0,0,0,-.65),arm2=addBox(g,.2,1.6,.2,mats.brass,1.3,2.9,0,0,0,.65);g.userData.slats=[arm1,arm2];addSphere(g,.28,mats.glass,0,2.7,0);
    }else if(type==='oilPump'){
      addBox(g,2.8,.35,2.5,mats.darkMetal,0,.2,0);addBox(g,.5,3.5,.5,mats.metal,0,2,0);
      addBox(g,2.0,.2,1.8,mats.brass,0,3.75,0);const pumpArm=addBox(g,2.3,.18,.24,mats.copper,.55,3.4,0,0,0,-.22);g.userData.arm=pumpArm;
      addCylinder(g,.2,.2,1.4,mats.darkMetal,-1.1,1.2,0,10,0,0,Math.PI/2);
    }else if(type==='refinery'){
      addBox(g,4.8,.35,3.7,mats.darkMetal,0,.2,0);
      for(const x of [-1.45,0,1.45]){addCylinder(g,.72,.82,2.8,mats.metal,x,1.65,0,16);addCylinder(g,.75,.75,.18,mats.brass,x,3.08,0,16);addCylinder(g,.14,.14,1.1,mats.copper,x,3.7,-.45,10);}
      addBox(g,4.3,.22,.22,mats.brass,0,2.35,1.35);addCylinder(g,.3,.34,2.4,mats.darkMetal,2.0,2.0,-1.1,10);
    }else if(type==='titaniumFurnace'){
      addBox(g,3.4,3.4,3.0,mats.darkMetal,0,1.7,0);addBox(g,1.45,1.55,.14,mats.glow,0,1.35,1.57);
      addCylinder(g,.52,.58,2.8,mats.metal,0,4.2,-.45,12);addCylinder(g,.33,.36,.35,mats.brass,0,5.78,-.45,12);
      for(const x of [-1.05,1.05])addBox(g,.25,1.9,.28,mats.brass,x,2.3,.8);
    }else if(type==='hydroponics'){
      addBox(g,4.2,.3,3.5,mats.darkMetal,0,.16,0);const glassRoof=new THREE.Mesh(new THREE.BoxGeometry(4.25,2.4,3.55),mats.glass);glassRoof.position.y=1.55;g.add(glassRoof);
      for(let x=-1.35;x<=1.36;x+=.9){addBox(g,.18,1.1,.18,mats.metal,x,.7,0);addBox(g,.72,.12,2.6,mats.woodLight,x,.45,0);for(let z of [-.75,0,.75])addSphere(g,.18,mat('#70a95d'),x,.75,z,.8,1.2,.8);}
      for(let x of [-2.0,2.0])addBox(g,.12,2.3,.12,mats.metal,x,1.2,0);
    }else if(type==='concreteMixer'){
      addBox(g,3.0,.45,2.6,mats.darkMetal,0,.22,0);const drum=addCylinder(g,.9,1.05,1.7,mats.metal,0,1.65,0,14,Math.PI/2);drum.rotation.z=.28;g.userData.rotor=drum;
      addBox(g,.55,1.5,.55,mats.brass,1.25,.9,0);addCylinder(g,.2,.2,1.3,mats.darkMetal,-1.3,1.0,0,10,0,0,Math.PI/2);
    }else if(type==='crystalResonator'){
      addCylinder(g,.95,1.1,.55,mats.darkMetal,0,.28,0,16);addCylinder(g,.72,.85,1.1,mats.brass,0,1.05,0,12);
      const crystal=new THREE.Mesh(new THREE.OctahedronGeometry(.95,1),mat('#9b90e8',.2,.15,{emissive:'#5a4fc0',emissiveIntensity:.9}));crystal.position.y=2.65;g.add(crystal);g.userData.dish=crystal;
      const ring=new THREE.Mesh(new THREE.TorusGeometry(1.35,.08,8,24),mats.glass);ring.position.y=2.35;ring.rotation.x=Math.PI/2;g.add(ring);
    }else if(type==='reinforcedWall'){
      addBox(g,2.8,2.0,.42,mats.darkMetal,0,1,0);for(let x of [-1.1,-.55,0,.55,1.1])addBox(g,.14,2.2,.5,mats.brass,x,1,0);
      addBox(g,2.95,.16,.52,mats.metal,0,2.08,0);
    }else if(type==='glassDome'){
      addCylinder(g,3.8,3.8,.35,mats.darkMetal,0,.18,0,32);
      const dome=new THREE.Mesh(new THREE.SphereGeometry(2.0,24,12,0,Math.PI*2,0,Math.PI/2),mats.glass);dome.position.y=.3;g.add(dome);
      for(let a=0;a<8;a++){const ang=a*Math.PI/4;addBox(g,.12,2.3,.12,mats.brass,Math.cos(ang)*1.9,1.3,Math.sin(ang)*1.9);}
    }else{
      addBox(g,2.2,1.4,2,mats.wood,0,.7,0);addBox(g,2.3,.2,2.1,mats.woodLight,0,1.5,0);
    }
    return g;
  }
  function buildBuildings(data){
    const desired=new Map((data.buildings||[]).map((b,i)=>[String(b.id??`${b.type}-${i}`),b]));
    for(const [id,obj] of buildingActors){if(!desired.has(id)){buildGroup.remove(obj);disposeObjectTree(obj);buildingActors.delete(id);}}
    if(!buildingShadowMesh){
      const geo=new THREE.PlaneGeometry(1,1);geo.rotateX(-Math.PI/2);
      const shadowMaterial=new THREE.MeshBasicMaterial({map:makeShadowTexture(),color:'#8ca18a',transparent:true,opacity:.30,depthWrite:false,toneMapped:false});
      buildingShadowMesh=new THREE.InstancedMesh(geo,shadowMaterial,1024);buildingShadowMesh.name='batched-building-contact-shadows';buildingShadowMesh.frustumCulled=false;buildingShadowMesh.renderOrder=1;buildingShadowMesh.castShadow=false;buildGroup.add(buildingShadowMesh);
    }
    let shadowIndex=0;
    for(const [id,b] of desired){
      let obj=buildingActors.get(id);
      if(!obj||obj.userData.type!==b.type){
        if(obj){buildGroup.remove(obj);disposeObjectTree(obj);}
        obj=machineGroup(b.type);obj.userData.type=b.type;obj.userData.id=id;
        let shadowAssigned=false;obj.traverse(child=>{if(child.isMesh){child.castShadow=!shadowAssigned;shadowAssigned=true;child.receiveShadow=true;}});
        buildGroup.add(obj);buildingActors.set(id,obj);
      }
      const p=worldPos(b.x,b.y,.12);obj.position.set(p.x,p.y,p.z);obj.rotation.y=(Number(b.rotation)||0)*Math.PI/2;
      obj.userData.hpRatio=b.maxHp?b.hp/b.maxHp:1;obj.visible=b.hp>0||b.type==='foundation';obj.scale.y=obj.userData.hpRatio<.35?.84:1;
      if(obj.visible&&shadowIndex<1024){
        const dims=ASSET_DIMENSIONS[b.type]||{w:3.2,d:3.0};tempObj.position.set(p.x,p.y-.035,p.z);
        tempObj.rotation.set(0,obj.rotation.y,0);tempObj.scale.set(Math.max(1.9,(dims.w||3.2)*.8),1,Math.max(1.7,(dims.d||3)*.8));
        tempObj.updateMatrix();buildingShadowMesh.setMatrixAt(shadowIndex++,tempObj.matrix);
      }
    }
    buildingShadowMesh.count=shadowIndex;buildingShadowMesh.instanceMatrix.needsUpdate=true;
  }
  function createCharacter(color='#3b7767',name='Survivor',isRemote=false){const g=new THREE.Group();const bodyMat=mat(color,.82,.02),skinMat=mat('#d8b18b'),legMat=mat('#32463e');addCylinder(g,.28,.34,.9,bodyMat,0,1.05,0,10);addSphere(g,.25,skinMat,0,1.72,0);addSphere(g,.27,mat('#4a352c'),0,1.9,0,1,.45,1);addBox(g,.14,.68,.15,bodyMat,-.37,1.1,0,0,0,-.12);addBox(g,.14,.68,.15,bodyMat,.37,1.1,0,0,0,.12);addBox(g,.2,.18,.24,legMat,-.15,.43,.04);addBox(g,.2,.18,.24,legMat,.15,.43,.04);addBox(g,.48,.55,.26,mat('#9a754d'),0,1.1,-.29);const aura=new THREE.Mesh(new THREE.TorusGeometry(.65,.045,7,24),new THREE.MeshBasicMaterial({color:isRemote?'#83cce4':'#a5efc1',transparent:true,opacity:.75}));aura.rotation.x=Math.PI/2;aura.position.y=.09;g.add(aura);const label=makeLabel(name);label.position.y=2.7;label.scale.set(4.5,1.05,1);g.add(label);g.userData.aura=aura;g.userData.label=label;g.userData.body=bodyMat;g.userData.walk=0;return g;}
  const MAX_ENEMY_BATCH=64;
  function createEnemyBatches(){
    if(enemyBatches)return enemyBatches;
    const bodyMat=mat('#ffffff',.82,.02,{flatShading:true}),headMat=mat('#ffffff',.76,.01,{flatShading:true});
    const limbMat=mat('#ffffff',.88,0,{flatShading:true}),wingMat=mat('#ffffff',.78,0,{flatShading:true}),hornMat=mat('#ffffff',.55,.12,{flatShading:true});
    const eyeMat=mat('#ffffff',.34,.04,{emissive:'#9c5735',emissiveIntensity:.22});
    const barBackMat=new THREE.MeshBasicMaterial({color:'#17211f',transparent:true,opacity:.92,depthTest:false,depthWrite:false});
    const barFillMat=new THREE.MeshBasicMaterial({color:'#ffffff',transparent:true,depthTest:false,depthWrite:false});
    const shadowMat=new THREE.MeshBasicMaterial({map:makeShadowTexture(),transparent:true,opacity:.36,depthWrite:false,toneMapped:false});
    const bodyGeo=new THREE.IcosahedronGeometry(1,1),headGeo=sphereGeo,limbGeo=new THREE.CylinderGeometry(.09,.16,1,7,1),wingGeo=cachedBoxGeometry(1.5,.07,.6),hornGeo=new THREE.ConeGeometry(.15,.9,6),barGeo=new THREE.PlaneGeometry(1.3,.11),shadowGeo=new THREE.PlaneGeometry(1,1);
    shadowGeo.rotateX(-Math.PI/2);
    const make=(geo,material,count)=>{const mesh=new THREE.InstancedMesh(geo,material,count);mesh.count=0;mesh.frustumCulled=false;mesh.castShadow=false;mesh.receiveShadow=false;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);actorGroup.add(mesh);return mesh;};
    enemyBatches={
      body:make(bodyGeo,bodyMat,MAX_ENEMY_BATCH),head:make(headGeo,headMat,MAX_ENEMY_BATCH),
      eyes:make(headGeo,eyeMat,MAX_ENEMY_BATCH*2),limbs:make(limbGeo,limbMat,MAX_ENEMY_BATCH*4),
      wings:make(wingGeo,wingMat,MAX_ENEMY_BATCH*2),horns:make(hornGeo,hornMat,MAX_ENEMY_BATCH*2),
      barBack:make(barGeo,barBackMat,MAX_ENEMY_BATCH),barFill:make(barGeo,barFillMat,MAX_ENEMY_BATCH),
      shadows:make(shadowGeo,shadowMat,MAX_ENEMY_BATCH),colorKeys:Array(MAX_ENEMY_BATCH).fill('')
    };
    enemyBatches.shadows.renderOrder=1;enemyBatches.barBack.renderOrder=8;enemyBatches.barFill.renderOrder=9;
    return enemyBatches;
  }
  function makeShadowTexture(){
    const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d');
    const g=x.createRadialGradient(32,32,2,32,32,31);g.addColorStop(0,'rgba(12,20,18,.52)');g.addColorStop(.48,'rgba(12,20,18,.23)');g.addColorStop(1,'rgba(12,20,18,0)');
    x.fillStyle=g;x.fillRect(0,0,64,64);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;
  }
  function setBatchMatrix(mesh,index,x,y,z,sx,sy,sz,rotationY=0,rotationZ=0,quat=null){
    tempObj.position.set(x,y,z);tempObj.scale.set(sx,sy,sz);
    if(quat)tempObj.quaternion.copy(quat);else tempObj.rotation.set(0,rotationY,rotationZ);
    tempObj.updateMatrix();mesh.setMatrixAt(index,tempObj.matrix);
  }
  function syncEnemyBatches(enemies,dt){
 const batch=createEnemyBatches(),live=(enemies||[]).filter(e=>e&&!e.dead).slice(0,MAX_ENEMY_BATCH),count=live.length;
 const atlas=batch.spriteMeshes;
 const bodyColors={boss:'#9a4544',brute:'#90694f',flyer:'#a39b6a',raider:'#719184',infected:'#71945f'};
 const headColors={boss:'#d08a76',brute:'#b58c69',flyer:'#c4b778',raider:'#9bc3a8',infected:'#a9bf82'};
 batch.barBack.count=batch.barFill.count=batch.shadows.count=count;
 const right=camera?new THREE.Vector3(1,0,0).applyQuaternion(camera.quaternion):v(1,0,0);
 const spriteCounts={infected:0,boss:0,flyer:0,raider:0};
 if(atlas){
  for(const mesh of Object.values(atlas))mesh.count=0;
  batch.body.count=batch.head.count=batch.eyes.count=batch.limbs.count=batch.wings.count=batch.horns.count=0;
 }else{
  batch.body.visible=batch.head.visible=batch.eyes.visible=batch.limbs.visible=batch.wings.visible=batch.horns.visible=true;
  batch.body.count=batch.head.count=count;batch.eyes.count=count*2;batch.limbs.count=count*4;
 }
 let wingCount=0,hornCount=0;
 live.forEach((e,i)=>{
  const kind=e.type==='boss'?'boss':e.type==='brute'?'brute':e.type==='flyer'?'flyer':e.type==='raider'?'raider':'infected';
  const boss=kind==='boss',brute=kind==='brute',flyer=kind==='flyer',size=boss?1.85:brute?1.35:flyer?.8:1;
  const p=worldPos(e.x,e.y,.06),bob=hash(Math.floor(e.x*3),Math.floor(e.y*3),2)*6;
  const floatY=flyer?Math.sin(time*2+bob)*.04:Math.sin(time*1.8+bob)*.025,y=p.y+floatY;
  const walk=Math.sin(time*4+i*.7)*.06,turn=Math.sin(time*.6+i)*.12;
  if(atlas){
   const spriteKey=boss||brute?'boss':flyer?'flyer':kind==='raider'?'raider':'infected';
   const mesh=atlas[spriteKey],si=spriteCounts[spriteKey]++;
   const spriteH=boss?4.65:brute?3.65:flyer?2.1:2.7,spriteW=boss?3.8:brute?3.0:flyer?2.6:2.0;
   setBatchMatrix(mesh,si,p.x,y+spriteH*.5,p.z,spriteW,spriteH,1,0,0,camera?.quaternion);
  }else{
   const bodyKey=kind;
   if(batch.colorKeys[i]!==bodyKey){
    const bc=new THREE.Color(bodyColors[kind]),hc=new THREE.Color(headColors[kind]);
    batch.body.setColorAt(i,bc);batch.head.setColorAt(i,hc);
    for(let k=0;k<4;k++)batch.limbs.setColorAt(i*4+k,bc);
    batch.colorKeys[i]=bodyKey;
   }
   setBatchMatrix(batch.body,i,p.x,y+size*.8,p.z,size*.504,size*.648,size*.408,turn);
   setBatchMatrix(batch.head,i,p.x,y+size*1.55,p.z+.05*size,size*.34,size*.34,size*.34,turn);
   for(let eye=0;eye<2;eye++)setBatchMatrix(batch.eyes,i*2+eye,p.x+(eye?1:-1)*.18*size,y+size*1.6,p.z+.34*size,size*.06,size*.06,size*.06,turn);
   for(let side=0;side<2;side++){
    const sign=side?1:-1;
    setBatchMatrix(batch.limbs,i*4+side,p.x+sign*size*.46,y+size*.83,p.z,size*.09,size*.75,size*.09,turn,sign*.25);
    setBatchMatrix(batch.limbs,i*4+2+side,p.x+sign*size*.23,y+.25+walk,p.z,size*.09,size*.67,size*.09,turn,-sign*.08);
   }
   if(flyer){for(let w=0;w<2;w++){const sign=w?1:-1;batch.wings.setColorAt(wingCount,new THREE.Color('#aeb18a'));setBatchMatrix(batch.wings,wingCount++,p.x+sign*.8*size,y+size*1.2,p.z,1,1,1,turn,sign*(.45+Math.sin(time*7+i)*.3));}}
   if(boss){for(let h=0;h<2;h++){const sign=h?1:-1;batch.horns.setColorAt(hornCount,new THREE.Color('#e0b66f'));setBatchMatrix(batch.horns,hornCount++,p.x+(h?-.4:.4),y+size*2,p.z,.95,.95,.95,turn,sign*.38);}}
  }
  const ratio=THREE.MathUtils.clamp((Number(e.hp)||0)/(Number(e.maxHp)||1),0,1);
  const shadowScale=atlas?(boss?3.3:brute?2.6:flyer?1.9:1.75):1.8*size;
  setBatchMatrix(batch.shadows,i,p.x,p.y+.025,p.z,shadowScale,shadowScale*.62,1);
  const barY=y+(atlas?(boss?5.0:brute?4.05:flyer?2.55:3.05):2.55);
  setBatchMatrix(batch.barBack,i,p.x,barY,p.z,1.15,1,1,0,0,camera?.quaternion);
  const fillPos=new THREE.Vector3(p.x,barY,p.z).addScaledVector(right,-.63+.63*ratio);
  setBatchMatrix(batch.barFill,i,fillPos.x,fillPos.y,fillPos.z,ratio,1,1,0,0,camera?.quaternion);
  batch.barFill.setColorAt(i,new THREE.Color().setHSL(.02+ratio*.30,.82,.54));
 });
 if(atlas){for(const [key,mesh] of Object.entries(atlas)){mesh.count=spriteCounts[key]||0;mesh.instanceMatrix.needsUpdate=true;}}
 else{batch.wings.count=wingCount;batch.horns.count=hornCount;}
 for(const key of ['body','head','eyes','limbs','wings','horns','barBack','barFill','shadows']){
  const mesh=batch[key];if(mesh.count>0){mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;}
 }
}
  function enemyModel(e){const g=new THREE.Group();const boss=e.type==='boss',brute=e.type==='brute',flyer=e.type==='flyer',raider=e.type==='raider';const body=mat(boss?'#8a4441':brute?'#80604a':flyer?'#8b8b62':raider?'#687d70':'#6d805c');const size=boss?1.85:brute?1.35:flyer?.8:1;
    addSphere(g,size*.48,body,0,size*.8,0,1.05,1.35,.85);addSphere(g,size*.34,mat(boss?'#af6d5b':'#a4a27a'),0,size*1.55,.05,1,1,.95);addSphere(g,size*.06,mat('#f4ad77'),-.18,size*1.6,.34,1,1,1);addSphere(g,size*.06,mat('#f4ad77'),.18,size*1.6,.34,1,1,1);
    for(let s of [-1,1]){addCylinder(g,.09,.16,size*.75,body,s*size*.46,size*.83,0,7,0,0,s*.25);addCylinder(g,.09,.13,size*.67,body,s*size*.23,.25,0,7,0,0,-s*.08);}
    if(flyer){const wing=addBox(g,1.5,.07,.6,mat('#818b6e'),-.8,size*1.2,0,0,0,.45);const wing2=addBox(g,1.5,.07,.6,mat('#818b6e'),.8,size*1.2,0,0,0,-.45);g.userData.wings=[wing,wing2];}
    if(boss){for(let i=0;i<2;i++){const horn=new THREE.Mesh(new THREE.ConeGeometry(.15,.9,6),mat('#d5a36c'));horn.position.set(i?-.4:.4,size*2.0,0);horn.rotation.z=i?.38:-.38;g.add(horn);}}
    g.userData.hpRatio=1;g.userData.bob=hash(Math.floor(e.x*3),Math.floor(e.y*3),2)*6;return g;}
  function addHealthBar(g,ratio){if(g.userData.hpBarGroup){g.remove(g.userData.hpBarGroup);g.userData.hpBarGroup.traverse(o=>{o.geometry?.dispose?.();if(Array.isArray(o.material))o.material.forEach(m=>m.dispose?.());else o.material?.dispose?.();});}const bar=new THREE.Group();const bg=new THREE.Mesh(new THREE.PlaneGeometry(1.3,.11),new THREE.MeshBasicMaterial({color:'#1c211c',side:THREE.DoubleSide,depthTest:false}));bg.position.set(0,2.55,0);const fg=new THREE.Mesh(new THREE.PlaneGeometry(1.26,.07),new THREE.MeshBasicMaterial({color:'#e87566',side:THREE.DoubleSide,depthTest:false}));fg.position.set(-.63+1.26*Math.max(0,ratio)/2,2.55,.01);fg.scale.x=Math.max(.001,ratio);bar.add(bg,fg);bar.userData.fill=fg;bar.renderOrder=5;g.add(bar);g.userData.hpBarGroup=bar;}
  function mapSignature(data){let h=2166136261;for(let z=0;z<MAP;z++)for(let x=0;x<MAP;x++){const t=getTile(data,x,z);h=Math.imul(h^String(t.type||'g').charCodeAt(0),16777619);h=Math.imul(h^String(t.biome||'').charCodeAt(0),16777619);if(t.node)h=Math.imul(h^String(t.node.res||'').charCodeAt(0),16777619);}return h>>>0;}
  function buildingSignature(data){return (data.buildings||[]).map((b,i)=>`${b.id??i}:${b.type}:${b.x}:${b.y}:${Math.round(b.hp||0)}:${b.rotation||0}`).join('|');}
  function createRainSystem(){const count=260,positions=new Float32Array(count*6);for(let i=0;i<count;i++){const x=(hash(i,2,91)-.5)*56,z=(hash(i,7,92)-.5)*56,y=hash(i,9,93)*24;const k=i*6;positions[k]=x;positions[k+1]=y;positions[k+2]=z;positions[k+3]=x-.16;positions[k+4]=y-.8;positions[k+5]=z-.08;}const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(positions,3));const material=new THREE.LineBasicMaterial({color:'#d8e9e5',transparent:true,opacity:.42});rainSystem=new THREE.LineSegments(geo,material);rainSystem.visible=false;scene.add(rainSystem);}
  function init(){
 try{
  try{
   const savedMode=localStorage.getItem('islandGraphicsMode');
   if(['performance','balanced','quality'].includes(savedMode))graphicsMode=savedMode;
   else graphicsMode='performance';
  }catch{graphicsMode='performance';}
  qualityLevel=graphicsMode==='quality'?'high':graphicsMode==='balanced'?'medium':'low';
  const w=Math.max(1,wrap.clientWidth),h=Math.max(1,wrap.clientHeight);
  renderer=new THREE.WebGLRenderer({canvas,antialias:false,alpha:false,powerPreference:'low-power',failIfMajorPerformanceCaveat:false,precision:'mediump',stencil:false});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,qualityLevel==='low'?.60:qualityLevel==='medium'?.76:.9));
  renderer.setSize(w,h,false);renderer.shadowMap.enabled=qualityLevel==='high';renderer.shadowMap.type=THREE.PCFShadowMap;
  renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.08;
  scene=new THREE.Scene();scene.background=new THREE.Color('#9bbfb0');scene.fog=new THREE.FogExp2('#9bbfb0',qualityLevel==='low'?.0038:.0028);
  camera=new THREE.PerspectiveCamera(62,w/h,.1,qualityLevel==='low'?300:qualityLevel==='medium'?420:600);
  hemiLight=new THREE.HemisphereLight('#e2f3ed','#415b3d',1.35);scene.add(hemiLight);
  sunLight=new THREE.DirectionalLight('#ffe4b4',1.75);sunLight.position.set(-65,92,-38);sunLight.castShadow=qualityLevel==='high';
  sunLight.shadow.mapSize.set(512,512);sunLight.shadow.camera.left=-80;sunLight.shadow.camera.right=80;sunLight.shadow.camera.top=80;sunLight.shadow.camera.bottom=-80;sunLight.shadow.bias=-.00035;scene.add(sunLight);
  fillLight=new THREE.DirectionalLight('#94c7d2',.5);fillLight.position.set(65,30,70);scene.add(fillLight);
  staticGroup=new THREE.Group();scene.add(staticGroup);buildGroup=new THREE.Group();scene.add(buildGroup);actorGroup=new THREE.Group();scene.add(actorGroup);
  createEnemyBatches();createRainSystem();loadWorldAtlas();
  const data=window.ISLAND_GAME_GET_RENDER_DATA?.();if(data){terrainData=data;buildTerrain(data);buildVegetation(data);makeTown(data);makeActivityZones();lastMapSignature=mapSignature(data);}
  localActor=createCharacter('#477a6a','YOU');actorGroup.add(localActor);
  const base=data?.player||{x:56,y:56},p=worldPos(base.x,base.y,.05);
  camera.position.set(p.x+24,p.y+22,p.z+24);camera.lookAt(p.x,p.y+1,p.z);
  initialized=true;wrap.classList.add('has-3d-world');$('world3dStatus')?.remove();
  const ro=new ResizeObserver(resize);ro.observe(wrap);window.addEventListener('resize',resize);attachCameraControls();
  // Keep the compatibility canvas hidden. The visible world is always the Three.js canvas.
  canvas.style.opacity='0';fallbackCanvas.style.opacity='0';fallbackCanvas.style.pointerEvents='none';
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();pause();degraded=true;canvas.style.opacity='0';show3DFailure(new Error('WebGL context was lost. Re-enter the island to retry the 3D renderer.'));});
  canvas.addEventListener('webglcontextrestored',()=>{degraded=false;hasRendered=false;canvas.style.opacity='0';resize();window.ISLAND_GAME_CLEAR_3D_ERROR?.();if(window.ISLAND_WORLD_ACTIVE)resume();});
  requestAnimationFrame(resize);if(window.ISLAND_WORLD_ACTIVE)resume();
 }catch(e){
  console.error('3D renderer startup failed',e);degraded=true;hasRendered=false;canvas.style.opacity='0';fallbackCanvas.style.opacity='0';fallbackCanvas.style.pointerEvents='none';
  wrap.classList.remove('world3d-fallback');show3DFailure(e);
 }
}
function show3DFailure(error){
 const message=String(error?.message||error||'Unknown WebGL error');rendererError=message;
 console.error('[Island 3D] renderer unavailable:',message);
 window.ISLAND_GAME_FORCE_2D?.(new Error(message));
}
  function resize(){if(!renderer||!camera)return;const w=Math.max(1,wrap.clientWidth),h=Math.max(1,wrap.clientHeight);renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();}
  function attachCameraControls(){
 let dragging=false,lastX=0,lastY=0;
 wrap.style.touchAction='none';fallbackCanvas.style.touchAction='none';
 wrap.addEventListener('contextmenu',e=>e.preventDefault());
 fallbackCanvas.addEventListener('pointerdown',e=>{if(e.button!==2)return;dragging=true;lastX=e.clientX;lastY=e.clientY;fallbackCanvas.setPointerCapture?.(e.pointerId);});
 window.addEventListener('pointermove',e=>{if(!dragging)return;yaw-=(e.clientX-lastX)*.006;cameraPitch=THREE.MathUtils.clamp(cameraPitch+(e.clientY-lastY)*.003,.38,1.08);lastX=e.clientX;lastY=e.clientY;});
 window.addEventListener('pointerup',()=>dragging=false);window.addEventListener('pointercancel',()=>dragging=false);
 // Two-finger pinch zoom works on touchscreens / Chromebooks as well as mouse-wheel zoom.
 wrap.addEventListener('pointerdown',e=>{
  if(e.pointerType!=='touch')return;
  touchPoints.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(touchPoints.size===2){
   const pts=[...touchPoints.values()],dx=pts[0].x-pts[1].x,dy=pts[0].y-pts[1].y;
   pinchStartDistance=Math.max(1,Math.hypot(dx,dy));pinchStartZoom=cameraDistance;window.ISLAND_CAMERA_PINCHING=true;e.preventDefault();
  }
 },{capture:true,passive:false});
 wrap.addEventListener('pointermove',e=>{
  if(!touchPoints.has(e.pointerId))return;touchPoints.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(touchPoints.size>=2){
   const pts=[...touchPoints.values()],dx=pts[0].x-pts[1].x,dy=pts[0].y-pts[1].y,distance=Math.max(1,Math.hypot(dx,dy));
   cameraDistance=THREE.MathUtils.clamp(pinchStartZoom*pinchStartDistance/distance,14,68);window.ISLAND_CAMERA_PINCHING=true;e.preventDefault();
  }
 },{capture:true,passive:false});
 const endTouch=e=>{if(e.pointerType==='touch'){touchPoints.delete(e.pointerId);if(touchPoints.size<2)window.ISLAND_CAMERA_PINCHING=false;}};
 wrap.addEventListener('pointerup',endTouch,{capture:true});wrap.addEventListener('pointercancel',endTouch,{capture:true});
 fallbackCanvas.addEventListener('wheel',e=>{cameraDistance=THREE.MathUtils.clamp(cameraDistance+e.deltaY*.025,14,68);e.preventDefault();},{passive:false});
}
  function syncMachineAnimations(){for(const [,obj] of buildingActors){if(obj.userData.rotor){obj.userData.rotor.rotation.y=time*(obj.userData.type==='miner'||obj.userData.type==='steamMiner'||obj.userData.type==='electricMiner'?5.2:2.1);}if(obj.userData.windRotor)obj.userData.windRotor.rotation.z=time*1.4;if(obj.userData.piston)obj.userData.piston.position.y=2+Math.sin(time*5)*.22;if(obj.userData.arm)obj.userData.arm.rotation.z=Math.sin(time*1.8)*.62;if(obj.userData.dish)obj.userData.dish.rotation.z=time*.55;if(obj.userData.flame){const pulse=.88+Math.sin(time*13+obj.position.x)*.12;obj.userData.flame.scale.set(pulse,1+Math.sin(time*17)*.18,pulse);}if(obj.userData.slats){obj.userData.slats.forEach((slat,i)=>{slat.position.x=-1.15+((i*.42+time*1.35)%2.3);});}}}
  function syncActors(data,dt){
    const p=data.player||{x:56,y:56};if(!localActor){localActor=createCharacter('#477a6a','YOU');actorGroup.add(localActor);}const pos=worldPos(p.x,p.y,.08);localActor.position.lerp(pos,.38);localActor.rotation.y=-(Number(p.dir)||0);localActor.userData.walk+=dt*(Math.hypot(p.vx||0,p.vy||0)>0?9:2);localActor.position.y=pos.y+Math.sin(localActor.userData.walk)*.035;
    if(data.auraColor)localActor.userData.aura.material.color.set(data.auraColor);
    const remote=data.remotePlayers||[],needed=new Set();remote.forEach((rp,i)=>{const id=String(rp.user_id||rp.id||rp.username||i);needed.add(id);let obj=remoteActors.get(id);if(!obj){obj=createCharacter('#528f99',rp.username||'Survivor',true);remoteActors.set(id,obj);actorGroup.add(obj);}const pp=worldPos(rp.x,rp.y,.08);obj.position.lerp(pp,.32);if(obj.userData.label.userData.lastName!==rp.username){const old=obj.userData.label;obj.remove(old);old.material?.map?.dispose?.();old.material?.dispose?.();const label=makeLabel(String(rp.username||'Survivor').slice(0,18),'#c9eff2');label.position.y=2.7;label.scale.set(4.5,1.05,1);label.userData.lastName=rp.username;obj.userData.label=label;obj.add(label);}});
    for(const [id,obj] of remoteActors){if(!needed.has(id)){actorGroup.remove(obj);disposeObjectTree(obj);remoteActors.delete(id);}}
    syncEnemyBatches(data.enemies||[],dt);
  }
  function update(data,dt=0){
    if(!initialized||!data||degraded)return;
    const now=performance.now();if(now-lastUpdateAt<32)return;lastUpdateAt=now;
    time=Number(data.time)||0;
    if(now-lastMapCheck>15000){lastMapCheck=now;cachedMapSignature=mapSignature(data);if(cachedMapSignature!==lastMapSignature){terrainData=data;buildTerrain(data);buildVegetation(data);makeTown(data);makeActivityZones();lastMapSignature=cachedMapSignature;}}
    if(now-lastBuildingCheckAt>650){lastBuildingCheckAt=now;const bSig=buildingSignature(data);if(bSig!==lastBuildingSignature){buildBuildings(data);lastBuildingSignature=bSig;}}
    if(now-lastAnimationAt>50){lastAnimationAt=now;syncMachineAnimations();}
    if(now-lastActivityAt>66){lastActivityAt=now;syncActivityZones(data,dt);}
    if(now-lastActorsAt>32){lastActorsAt=now;syncActors(data,dt);}
    const p=data.player||{x:56,y:56},target=worldPos(p.x,p.y,.4);const offset=v(Math.cos(yaw)*cameraDistance,Math.sin(cameraPitch)*cameraDistance,Math.sin(yaw)*cameraDistance);
    const desired=target.clone().add(offset);camera.position.lerp(desired,1-Math.pow(.001,Math.max(0,dt)));camera.lookAt(target.x,target.y+1.2,target.z);
    const phase=(time%100)/100;const night=phase>.56&&phase<.95;
    if(now-lastLightingAt>500){lastLightingAt=now;scene.fog.color.set(night?'#172c37':'#a5c4ae');scene.background.set(night?'#172c37':'#a5c4ae');if(hemiLight)hemiLight.intensity=night?.82:1.55;if(sunLight){sunLight.intensity=night?.42:2.05;sunLight.color.set(night?'#9bb8d5':'#ffe4b4');}if(fillLight)fillLight.intensity=night?.92:.62;if(skyMaterial)skyMaterial.color.set(night?'#637c99':'#ffffff');}
    if(water){water.position.y=-1.35+Math.sin(time*1.4)*.04;if(water.userData.lastWeather!==data.weather){water.userData.lastWeather=data.weather;water.material.color.set(data.weather==='RAIN'||data.weather==='THUNDERSTORM'?'#286b7c':'#367f8d');}}if(rainSystem){const rain=data.weather==='RAIN',rp=worldPos(p.x,p.y,0);rainSystem.visible=rain;rainSystem.position.set(rp.x,0,rp.z);if(rain){const attr=rainSystem.geometry.attributes.position;const a=attr.array;for(let i=0;i<a.length;i+=6){a[i+1]-=dt*18;a[i+4]-=dt*18;if(a[i+1]<1){const y=19+hash(i,time,17)*8;a[i+1]=y;a[i+4]=y-.8;}}attr.needsUpdate=true;}}
  }
  function qualityForMode(mode){
 const cores=navigator.hardwareConcurrency||4,mem=navigator.deviceMemory||4;
 if(mode==='performance')return 'low';
 if(mode==='balanced')return 'medium';
 if(mode==='quality')return 'high';
 return 'low';
}
function applyQualityLevel(next){
 if(!renderer||!camera||next===qualityLevel)return;
 const previous=qualityLevel;qualityLevel=next;
 renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,next==='low'?.60:next==='medium'?.76:.9));
 renderer.antialias=false;
 renderer.shadowMap.enabled=next==='high';sunLight.castShadow=next==='high';
 const shadowSize=next==='low'?384:next==='medium'?512:768;
 sunLight.shadow.mapSize.set(shadowSize,shadowSize);sunLight.shadow.needsUpdate=true;
 camera.far=next==='low'?300:next==='medium'?420:600;camera.updateProjectionMatrix();
 scene.fog.density=next==='low'?.0038:next==='medium'?.0030:.0024;renderer.setSize(wrap.clientWidth,wrap.clientHeight,false);
 // Preserve 3D model geometry during AUTO quality changes; adjust only pixel fill and shadows.
 console.info('[Island 3D] graphics mode:',graphicsMode,'quality:',previous,'→',next);
}
function setGraphicsMode(mode){
 if(!['auto','performance','balanced','quality'].includes(mode))return graphicsMode;
 graphicsMode=mode;
 try{localStorage.setItem('islandGraphicsMode',mode);}catch{}
 applyQualityLevel(qualityForMode(mode));
 return graphicsMode;
}
let autoDownWindows=0,autoUpWindows=0;
  function updateAdaptiveQuality(dt){
 fpsWindow+=dt;fpsFrames++;const now=performance.now();if(now-qualityCheckAt<4000)return;
 const fps=fpsFrames/Math.max(.1,fpsWindow);fpsWindow=0;fpsFrames=0;qualityCheckAt=now;
 if(graphicsMode!=='auto')return;
 if(fps<24&&qualityLevel!=='low')applyQualityLevel('low');
 }
  function frame(){
 frameHandle=0;if(!initialized||degraded||!window.ISLAND_WORLD_ACTIVE)return;
 const now=performance.now(),minInterval=1000/30;
 if(now-lastRenderAt<minInterval){frameHandle=requestAnimationFrame(frame);return;}
 const dt=Math.min(.05,clock.getDelta());lastRenderAt=now;
 try{updateAdaptiveQuality(dt);renderer.render(scene,camera);renderFailures=0;fpsMeterFrames++;if(now-fpsMeterAt>=900){currentFPS=Math.round(fpsMeterFrames*1000/Math.max(1,now-(fpsMeterAt||now-900)));fpsMeterFrames=0;fpsMeterAt=now;const fpsLabel=document.getElementById('worldFpsValue');if(fpsLabel)fpsLabel.textContent=String(currentFPS);}if(!hasRendered){hasRendered=true;rendererError='';canvas.style.opacity='1';fallbackCanvas.style.opacity='0';fallbackCanvas.style.pointerEvents='none';window.ISLAND_GAME_CLEAR_3D_ERROR?.();}}
 catch(e){renderFailures++;rendererError=String(e?.message||e);if(renderFailures===1)console.error('3D render failed; keeping Three.js renderer in retry state.',e);if(renderFailures>=5){degradeToFallback(e);return;}canvas.style.opacity='0';fallbackCanvas.style.opacity='0';}
 frameHandle=requestAnimationFrame(frame);
}
  function degradeToFallback(error){
 if(degraded)return true;degraded=true;hasRendered=false;
 try{pause();}catch{}
 canvas.style.opacity='0';canvas.style.pointerEvents='none';fallbackCanvas.style.opacity='0';fallbackCanvas.style.pointerEvents='none';
 wrap.classList.remove('world3d-fallback');show3DFailure(error||new Error('3D rendering failed repeatedly.'));
 return true;
}
function resume(){if(!initialized||degraded||frameHandle||!window.ISLAND_WORLD_ACTIVE)return;clock.getDelta();lastRenderAt=0;frameHandle=requestAnimationFrame(frame);}
  function pause(){if(frameHandle){cancelAnimationFrame(frameHandle);frameHandle=0;}clock.getDelta();}
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();else if(window.ISLAND_WORLD_ACTIVE)resume();});
  function pickTile(clientX,clientY){if(!initialized||!ground)return null;const rect=fallbackCanvas.getBoundingClientRect();pointer.set(((clientX-rect.left)/rect.width)*2-1,-((clientY-rect.top)/rect.height)*2+1);raycaster.setFromCamera(pointer,camera);const hits=raycaster.intersectObject(ground,false);if(!hits.length)return null;const hit=hits[0].point;const x=Math.round(hit.x/TILE+MAP/2),y=Math.round(hit.z/TILE+MAP/2);if(x<0||y<0||x>=MAP||y>=MAP)return null;return {x,y};}
  window.ISLAND_3D={update,pickTile,resume,pause,resize,degradeToFallback,get lastError(){return rendererError;},get spriteAtlasReady(){return !!spriteAtlasTexture;},teleportTo(tx,tz){if(!camera)return false;const target=worldPos(Number(tx)||56,Number(tz)||56,.4),offset=v(Math.cos(yaw)*cameraDistance,Math.sin(cameraPitch)*cameraDistance,Math.sin(yaw)*cameraDistance);camera.position.copy(target).add(offset);camera.lookAt(target.x,target.y+1.2,target.z);lastUpdateAt=0;return true;},zoomBy(delta){cameraDistance=THREE.MathUtils.clamp(cameraDistance+Number(delta||0),17,88);return cameraDistance;},resetCamera(){yaw=Math.PI*.25;cameraPitch=.72;cameraDistance=38;lastUpdateAt=0;return true;},setGraphicsMode,getGraphicsMode(){return graphicsMode;},getFPS(){return currentFPS;},get ready(){return initialized;},get degraded(){return degraded;},get hasRendered(){return hasRendered;},get camera(){return camera;}};
  window.ISLAND_3D_PICK=(x,y)=>pickTile(x,y);
  const start=()=>{if(!renderer&&!initialized)init();};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();