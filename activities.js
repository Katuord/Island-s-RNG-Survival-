/* Island's RNG [ Survival ] · Activities v0.12.0 */
(()=>{'use strict';
const gameBridge=window.ISLAND_GAME_ACTIVITY_BRIDGE||{};
// Activities must also work from the title screen, where the island renderer may not be active.
const state=gameBridge.state||null;
const hasWorldState=()=>!!(state&&state.player);
const save=()=>gameBridge.save?.();
const updateHUD=()=>gameBridge.updateHUD?.();
const toast=message=>gameBridge.toast?.(message);
const $=id=>document.getElementById(id);
const garticWorldAtlas=new Image();garticWorldAtlas.decoding='async';garticWorldAtlas.src=new URL('./assets/island-world-atlas.webp',document.baseURI).href;
const GARTIC_ATLAS_CELLS=Object.freeze({broadleaf_tree:[0,0],palm_tree:[1,0],pine_tree:[2,0],fern:[3,0],flower_patch:[4,0],rock_boulder:[0,1],copper_ore:[1,1],iron_ore:[2,1],crystal_ore:[3,1],gold_ore:[4,1],mobile_excavator:[0,2],steam_miner:[1,2],crusher:[2,2],smelter:[3,2],electric_generator:[4,2],conveyor_straight:[0,3],conveyor_curve:[1,3],conveyor_splitter:[2,3],robotic_assembler:[3,3],resource_crate:[4,3],survivor:[0,4],infected:[1,4],boss_rock_beast:[2,4],flying_wasp:[3,4],race_buggy:[4,4]});
function drawGarticAtlasSprite(ctx,key,x,y,w,h,flip=false){if(!garticWorldAtlas.complete||!garticWorldAtlas.naturalWidth)return false;const cell=GARTIC_ATLAS_CELLS[key];if(!cell)return false;const size=garticWorldAtlas.naturalWidth/5,sx=cell[0]*size,sy=cell[1]*size;ctx.save();if(flip){ctx.translate(x+w,y);ctx.scale(-1,1);ctx.drawImage(garticWorldAtlas,sx,sy,size,size,0,0,w,h);}else ctx.drawImage(garticWorldAtlas,sx,sy,size,size,x,y,w,h);ctx.restore();return true;}

const HUBS={spawn:{name:'Emerald Harbor',x:56,y:56},race:{name:'Island Grand Prix',x:22,y:20},build:{name:'Free Build District',x:90,y:20}};
let teleportReady=0,activityOpen=false,race=null,typing=null,raf=0,keys={},lastFrame=0;
const raceText='島の仲間と力を合わせて新しい文明を築き、広い世界を冒険しよう。';
const style=document.createElement('style');style.textContent=`
#hubBar{position:absolute;left:14px;top:58px;z-index:8;display:flex;gap:6px;flex-wrap:wrap;max-width:min(680px,calc(100% - 28px));pointer-events:auto}
#hubBar button{font-size:10px;padding:7px 10px;background:#10211edc;border:1px solid #6c8f78;border-radius:8px;color:#d9eddf;backdrop-filter:blur(8px);font-weight:800;letter-spacing:.4px}
#hubBar button.hub-current{border-color:#f0d58e;color:#ffe5a5;background:#3b3422e8}
#activityLayer{position:fixed;inset:0;z-index:1200;display:grid;place-items:center;background:#071310bd;backdrop-filter:blur(8px);padding:14px}
#activityPanel{width:min(780px,100%);max-height:94%;overflow:auto;border:1px solid #648875;border-radius:18px;background:linear-gradient(145deg,#1b3430,#0c191a);padding:18px;box-shadow:0 22px 70px #000b;color:#e8f4e9}
#activityPanel h2{font-size:22px;margin:3px 0 7px}#activityPanel p{font-size:12px;color:#a9c2b5;line-height:1.6}
.activity-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.activity-card{background:#102321;border:1px solid #36554a;border-radius:12px;padding:13px;text-align:left;min-height:92px;color:inherit}.activity-card b{display:block;margin-bottom:6px}.activity-card small{color:#9bb4a6;line-height:1.5}
.activity-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:10px 0}.activity-meter{height:10px;border-radius:20px;background:#273b36;overflow:hidden}.activity-meter i{display:block;height:100%;background:linear-gradient(90deg,#6ed39b,#f0d68b)}
.activity-track{height:220px;border:1px solid #48685c;border-radius:14px;background:radial-gradient(ellipse,#526b4e,#172e2c 72%);position:relative;overflow:hidden}.activity-track:before{content:"";position:absolute;inset:22px 10%;border:19px solid #424a4a;border-radius:50%;box-shadow:inset 0 0 0 2px #ddd4b4,0 0 0 2px #ddd4b4}
.activity-car{position:absolute;z-index:2;font-size:20px;transform:translate(-50%,-50%);filter:drop-shadow(0 3px 4px #0008)}
#pongCanvas{width:100%;height:250px;background:#071b1b;border:1px solid #4d7568;border-radius:12px;display:block;touch-action:none}
#typingInput{width:100%;min-height:62px;background:#091715;color:#f2fff3;border:1px solid #537568;border-radius:10px;padding:12px;font:15px/1.7 system-ui}
#districtMap{position:absolute;right:14px;top:68px;width:148px;height:148px;z-index:7;border:1px solid #7d9c82;border-radius:12px;background:#081615e8;box-shadow:0 8px 24px #0008;pointer-events:none}#activityInvite{position:absolute;left:50%;top:115px;transform:translateX(-50%);z-index:19;background:#172f2b;border:1px solid #9ad7ac;border-radius:12px;padding:10px 14px;display:flex;gap:9px;align-items:center;box-shadow:0 8px 30px #0008;font-size:11px;max-width:calc(100% - 20px)}
@media(max-width:760px){#districtMap{width:108px;height:108px;top:90px;right:7px}#hubBar{top:55px;left:6px;max-width:calc(100% - 12px)}#hubBar button{font-size:9px;padding:6px 7px}#activityPanel{padding:12px}.activity-grid{grid-template-columns:1fr}.activity-track{height:180px}}
`;document.head.appendChild(style);
const bar=document.createElement('div');bar.id='hubBar';bar.innerHTML='<button data-hub="spawn">⌂ HARBOR</button><button data-hub="race">🏁 GRAND PRIX</button><button data-hub="build">⌂ BUILD DISTRICT</button><button data-hub-action="shop">▣ SHOP</button><button data-hub-action="arcade">▤ ARCADE</button><span id="hubTimer" class="hudtag">TP READY</span>';$('worldWrap').appendChild(bar);
bar.style.pointerEvents='auto';
bar.addEventListener('click',e=>{
 const hub=e.target.closest('[data-hub]');
 if(hub){e.preventDefault();e.stopImmediatePropagation();const id=hub.dataset.hub;teleport(id,id==='race');return;}
 const action=e.target.closest('[data-hub-action]');
 if(action){e.preventDefault();e.stopImmediatePropagation();if(action.dataset.hubAction==='shop')openShop();else openArcade();}
},true);
const layer=document.createElement('div');layer.id='activityLayer';layer.className='hidden';layer.innerHTML='<div id="activityPanel"></div>';document.body.appendChild(layer);
const invite=document.createElement('div');invite.id='activityInvite';invite.className='hidden';document.querySelector('.main').appendChild(invite);
const mini=document.createElement('canvas');mini.id='districtMap';mini.width=288;mini.height=288;$('worldWrap').appendChild(mini);const mctx=mini.getContext('2d');
function toastMsg(s){if(typeof toast==='function'&&gameBridge.toast)toast(s);else if(window.ISLAND_UI_ALERT)window.ISLAND_UI_ALERT(s);else console.log(s);}
function showActivityNotice(message,title='お知らせ',tone='info'){if(typeof window.ISLAND_UI_ALERT==='function')window.ISLAND_UI_ALERT(message,title,tone);else toastMsg(message);}
function showPanel(title,html,desc=''){activityOpen=true;if(hasWorldState())state.paused=true;if(hasWorldState())window.ISLAND_GAME_SET_PAUSED?.(true);layer.classList.toggle('gartic-fullscreen',/GARTIC|SKETCH AI|STORY AI|TELEPHONE/i.test(String(title)));layer.classList.remove('hidden');$('activityPanel').innerHTML='<div class="row"><div><div class="eyebrow">ISLAND ACTIVITIES / MULTIPLAYER</div><h2>'+title+'</h2><p>'+desc+'</p></div><button id="activityClose" class="small">✕ CLOSE</button></div><div id="activityBody">'+html+'</div>';$('activityClose').onclick=closePanel;}
function closePanel(){
 if(raf)cancelAnimationFrame(raf);raf=0;
 if(typing?.timer)clearInterval(typing.timer);
 if(race?.lobbyTimer)clearInterval(race.lobbyTimer);
 if(garticRoom)closeGarticRoom();
 if(race?.host&&!race.finished)window.ISLAND_ONLINE?.broadcastActivity?.({type:'race_cancel',id:race.id});
 else if(race&&!race.host&&!race.finished)window.ISLAND_ONLINE?.broadcastActivity?.({type:'race_leave',id:race.id});
 activityOpen=false;race=null;typing=null;layer.classList.remove('race-live','race-lobby','gartic-fullscreen');layer.classList.add('hidden');invite.classList.remove('show');invite.classList.add('hidden');
 const inWorld=document.body.classList.contains('island-world-active');if(hasWorldState())state.paused=!inWorld;if(inWorld)window.ISLAND_GAME_SET_PAUSED?.(!inWorld);if(inWorld)window.ISLAND_3D_SET_RACE_STATE?.({active:false});
}
function teleport(id,open=false){
 if(!hasWorldState()){showActivityNotice('島のワールドに入ってから利用できる機能です。','ワールド未起動','info');return false;}
 const h=HUBS[id];if(!h){toastMsg('テレポート先が見つかりません');return false;}
 const now=Date.now(),distance=Math.hypot(state.player.x-h.x,state.player.y-h.y);
 if(distance<2){document.querySelectorAll('[data-hub]').forEach(b=>b.classList.toggle('hub-current',b.dataset.hub===id));if(open&&id==='race')enterRaceDistrict();if(open&&id==='build'){state.buildMode=true;state.selectedBuild='cabin';$('buildModeBtn').textContent='BUILD MODE: ON';}return true;}
 if(now<teleportReady){toastMsg('TPクールダウン中 · '+Math.ceil((teleportReady-now)/1000)+'秒後に再使用できます');return false;}
 state.player.x=h.x;state.player.y=h.y;state.player.vx=0;state.player.vy=0;
 state.player.hp=Math.min(state.player.maxHp,state.player.hp+12);state.paused=false;
 teleportReady=now+30000;
 document.querySelectorAll('[data-hub]').forEach(b=>b.classList.toggle('hub-current',b.dataset.hub===id));
 window.ISLAND_3D?.teleportTo?.(h.x,h.y);
 window.ISLAND_GAME_REFRESH_HUD?.();window.ISLAND_ONLINE?.syncPlayerLocation?.();
 save();toastMsg('テレポート完了: '+h.name+' · 次のTPまで30秒');
 if(open&&id==='race')enterRaceDistrict();
 if(open&&id==='build'){state.buildMode=true;state.selectedBuild='cabin';$('buildModeBtn').textContent='BUILD MODE: ON';}
 return true;
}
setInterval(()=>{$('hubTimer').textContent=Date.now()<teleportReady?'TP '+Math.ceil((teleportReady-Date.now())/1000)+'s':'TP READY';},250);
function drawDistrictMap(){const d=window.ISLAND_GAME_GET_RENDER_DATA?.();if(!d?.tiles)return;const w=mini.width,h=mini.height;mctx.clearRect(0,0,w,h);for(let y=0;y<144;y++)for(let x=0;x<144;x++){const t=d.tiles[y]?.[x],c=t?.type==='water'?'#245d68':t?.type==='sand'?'#b49e6b':t?.type==='rock'?'#65716c':t?.type==='forest'?'#2c6447':'#47734f';mctx.fillStyle=c;mctx.fillRect(x*2,y*2,2,2);}mctx.fillStyle='#d6c28b55';mctx.fillRect(92,92,40,40);mctx.strokeStyle='#ffe2a4';mctx.lineWidth=2;mctx.strokeRect(92,92,40,40);mctx.fillStyle='#d9a64d44';mctx.beginPath();mctx.ellipse(44,40,34,22,0,0,Math.PI*2);mctx.fill();mctx.strokeStyle='#e6c77c';mctx.stroke();mctx.fillStyle='#80c5a744';mctx.beginPath();mctx.ellipse(180,40,36,32,0,0,Math.PI*2);mctx.fill();mctx.strokeStyle='#8bd1b2';mctx.stroke();for(const b of d.buildings||[]){mctx.fillStyle='#e7c47e';mctx.fillRect(b.x*2-2,b.y*2-2,4,4);}for(const e of d.enemies||[]){mctx.fillStyle='#ed7565';mctx.fillRect(e.x*2-2,e.y*2-2,4,4);}for(const p of d.remotePlayers||[]){mctx.fillStyle='#73e0d0';mctx.fillRect(p.x*2-3,p.y*2-3,6,6);}mctx.fillStyle='#fff1a9';mctx.beginPath();mctx.arc(d.player.x*2,d.player.y*2,4,0,Math.PI*2);mctx.fill();mctx.fillStyle='#fff4cf';mctx.font='bold 10px system-ui';mctx.fillText('RACE',9,14);mctx.fillText('BUILD',166,14);mctx.fillText('HARBOR',92,148);mctx.strokeStyle='#f6f1d8';mctx.strokeRect(.5,.5,287,287);}
setInterval(drawDistrictMap,900);
function openShop(){if(Math.hypot(state.player.x-58,state.player.y-55)>4){if(!teleport('spawn'))return;}openShopNearby();}
function openArcade(){if(Math.hypot(state.player.x-HUBS.build.x,state.player.y-HUBS.build.y)>8){if(!teleport('build'))return;}showArcade();}
function showArcade(){showPanel('FRONTIER ARCADE','<div class="activity-grid"><button class="activity-card" data-game="typing"><b>⌨ TYPING GRAND PRIX</b><small>CPUと同じサーバーのプレイヤーとタイピング競争。オンライン招待対応。</small></button><button class="activity-card" data-game="pong"><b>🏓 PING PONG</b><small>CPUとラリー。マウスまたは上下キーでパドルを操作。</small></button><button class="activity-card" data-game="reaction"><b>⚡ REACTION TEST</b><small>緑色に変わった瞬間にクリックして反応速度を計測。</small></button><button class="activity-card" data-game="memory"><b>🧠 MEMORY LIGHTS</b><small>光る順番を覚えて再現。ラウンドごとに難しくなる。</small></button><button class="activity-card" data-game="target"><b>🎯 TARGET RUSH</b><small>15秒間、動くターゲットをクリックしてスコアを稼ごう。</small></button><button class="activity-card" data-game="coin"><b>🪙 COIN FLIP</b><small>表・裏を予想。正解するとコインを獲得。</small></button></div>');$('activityBody').querySelectorAll('[data-game]').forEach(b=>b.onclick=()=>startGame(b.dataset.game));}
function award(n){state.resources.coins=(state.resources.coins||0)+n;updateHUD();save();toastMsg('ARCADE REWARD +'+n+' COINS');}
const nearbyRaceLobbies=new Map(),raceDismissed=new Map();
let raceApproachId=null,raceApproachTimer=0;
function raceUserId(){return window.ISLAND_ONLINE?.user?.id||'local-player';}
function raceUserName(){return window.ISLAND_ONLINE?.displayName||window.ISLAND_ONLINE?.user?.user_metadata?.display_name||window.ISLAND_ONLINE?.user?.user_metadata?.username||'プレイヤー';}
function raceSafeName(v){return String(v||'プレイヤー').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function sendRace(payload){return window.ISLAND_ONLINE?.broadcastActivity?.(payload)||Promise.resolve(false);}
function raceParticipant(id,name,host=false){return {id:String(id),name:String(name||'プレイヤー').slice(0,18),host:!!host,progress:0,lane:0,finished:false};}
function raceDriverMarkup(){
 const drivers=race?.participants||[];
 return drivers.map((d,i)=>'<div class="race-driver-slot"><span class="race-slot-car">'+(i===0?'🏎️':'🚙')+'</span><span><b>'+raceSafeName(d.name)+'</b><small>'+(d.host?'HOST':'PLAYER')+'</small></span><em>PLAYER '+(i+1)+'</em></div>').join('')+
 '<div class="race-driver-slot race-cpu-slot"><span class="race-slot-car">🤖</span><span><b>CPU DRIVER</b><small>空き枠はCPUが参加</small></span><em>CPU × '+Math.max(0,4-drivers.length)+'</em></div>';
}
function updateRaceLobbyUI(){
 if(!race)return;
 const status=$('raceStatus'),slots=$('raceSlots'),drivers=$('raceDriverList'),start=$('raceStart'),inviteBtn=$('raceInvite');
 if(status)status.textContent=race.started?'RACE IN PROGRESS':race.host?'プレイヤーを待っています':'ホストが開始するのを待っています';
 if(slots)slots.textContent=(race.participants?.length||1)+' / 4 PLAYERS';
 if(drivers)drivers.innerHTML=raceDriverMarkup();
 if(start){start.disabled=!race.host||race.started;start.textContent=race.host?'今すぐ開始（CPUで補充）':'ホストの開始を待っています';}
 if(inviteBtn)inviteBtn.disabled=race.started;
}
function raceLobbyBeacon(){
 if(!race?.host||race.started)return;
 sendRace({type:'race_lobby',id:race.id,host_id:race.hostId,host_name:raceUserName(),participants:race.participants,open:true,expires_at:Date.now()+5200});
}
function openRace(){
 const id=raceUserId();
 race={id:'race-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,7),host:true,hostId:id,participants:[raceParticipant(id,raceUserName(),true)],remote:{},progress:0,items:0,item:null,boost:0,lane:0,shield:0,cpuSlow:0,started:false,finished:false};
 showRaceLobby();raceLobbyBeacon();race.lobbyTimer=setInterval(raceLobbyBeacon,1500);
}
let racePendingRequest=null;
function enterRaceDistrict(){
 if(race){if(!race.started&&race.host)showRaceLobby();return;}
 const now=Date.now(),self=raceUserId();
 const open=[...nearbyRaceLobbies.values()].filter(l=>l.open&&Number(l.expires_at||0)>now&&l.host_id!==self);
 if(open.length){promptRaceApproach(open.sort((a,b)=>Number(b.expires_at)-Number(a.expires_at))[0]);return;}
 if(racePendingRequest?.timer)clearTimeout(racePendingRequest.timer);
 const requestId='race-request-'+now.toString(36);
 racePendingRequest={id:requestId,timer:0};
 sendRace({type:'race_request',request_id:requestId,name:raceUserName()});
 racePendingRequest.timer=setTimeout(()=>{
  if(!racePendingRequest||racePendingRequest.id!==requestId)return;
  const lobby=[...nearbyRaceLobbies.values()].find(l=>l.open&&Number(l.expires_at||0)>Date.now()&&l.host_id!==self);
  racePendingRequest=null;
  if(lobby)promptRaceApproach(lobby);else openRace();
 },900);
}
function joinRaceLobby(lobby){
 if(race||!lobby?.id)return;
 if(racePendingRequest?.timer)clearTimeout(racePendingRequest.timer);racePendingRequest=null;
 race={id:lobby.id,host:false,hostId:lobby.host_id||lobby.user_id,hostName:lobby.host_name||lobby.username||'ホスト',participants:Array.isArray(lobby.participants)?lobby.participants.slice(0,4):[],remote:{},progress:0,items:0,item:null,boost:0,lane:0,started:false,finished:false};
 const self=raceUserId();
 if(!race.participants.some(p=>p.id===self))race.participants.push(raceParticipant(self,raceUserName(),false));
 sendRace({type:'race_join',id:race.id,name:raceUserName()});
 invite.classList.add('hidden');raceApproachId=null;showRaceLobby();updateRaceLobbyUI();
}
function promptRaceApproach(lobby){
 if(raceApproachId===lobby.id||invite.classList.contains('show'))return;
 raceApproachId=lobby.id;invite.classList.remove('hidden');invite.classList.add('show');
 invite.innerHTML='<span>🏁 <b>'+raceSafeName(lobby.host_name||lobby.username||'プレイヤー')+'</b> がレース参加者を待っています。<br>レースに入りますか？</span><button id="raceApproachYes" class="small primary">はい</button><button id="raceApproachNo" class="small">いいえ</button>';
 $('raceApproachYes').onclick=()=>joinRaceLobby(lobby);
 $('raceApproachNo').onclick=()=>{raceDismissed.set(lobby.id,Date.now()+12000);raceApproachId=null;invite.classList.remove('show');invite.classList.add('hidden');};
}
setInterval(()=>{
 const now=Date.now();
 for(const [id,lobby] of nearbyRaceLobbies)if(Number(lobby.expires_at||0)<now)nearbyRaceLobbies.delete(id);
 if(race||activityOpen||!state?.player)return;
 for(const [id,lobby] of nearbyRaceLobbies){
  if((raceDismissed.get(id)||0)>now)continue;
  const distance=Math.hypot(Number(state.player.x)-HUBS.race.x,Number(state.player.y)-HUBS.race.y);
  if(distance<=23){promptRaceApproach(lobby);break;}
 }
 for(const [id,until] of raceDismissed)if(until<now)raceDismissed.delete(id);
},350);
function showRaceLobby(){
 const html='<p>最大4台のカートでサーキットを3周。最初に入ったプレイヤーがホストになり、いつでもスタートできます。空き枠にはCPUが自動参加します。</p>'+
 '<div class="activity-track" id="raceTrack">'+
 '<span id="raceCar0" class="activity-car" style="left:50%;top:15%">🏎️</span><span id="raceCar1" class="activity-car" style="left:50%;top:83%">🚙</span><span id="raceCar2" class="activity-car" style="left:15%;top:50%">🚗</span><span id="raceCar3" class="activity-car" style="left:85%;top:50%">🏁</span></div>'+
 '<div class="activity-row"><b id="raceStatus">プレイヤーを待っています</b><span id="raceSlots">1 / 4 PLAYERS</span></div>'+
 '<div class="race-driver-list" id="raceDriverList"></div>'+
 '<div class="activity-row"><button id="raceInvite" class="small">招待を送る</button><button id="raceStart" class="primary">今すぐ開始（CPUで補充）</button></div>'+
 '<div class="race-mobile-controls"><button id="raceAccelerate" type="button">▲ 加速</button><button id="raceUseItem" type="button">✦ アイテム</button></div>'+
 '<div class="activity-row"><b id="raceLap">LAP 1 / 3</b><span id="raceSpeed">SPEED 0</span></div>'+
 '<div class="activity-meter"><i id="raceBar" style="width:0%"></i></div><p id="raceOpp">プレイヤーを待っています · 最大4人</p><p id="raceResult">近くのプレイヤーがコースに来ると参加確認が表示されます。</p>';
 showPanel('🏁 ISLAND GRAND PRIX',html);
 layer.classList.add('race-lobby');
 updateRaceLobbyUI();
 $('raceInvite').onclick=()=>{if(!window.ISLAND_ONLINE?.isConnected)return toastMsg('オンラインサーバーに参加してから招待できます');sendRace({type:'race_invite',id:race.id,host_name:raceUserName()});toastMsg('同じサーバーへレース招待を送信しました');};
 $('raceStart').onclick=startRace;
 const accel=$('raceAccelerate');
 accel.addEventListener('pointerdown',e=>{e.preventDefault();if(race)race.touchAccel=true;});
 ['pointerup','pointercancel','pointerleave'].forEach(ev=>accel.addEventListener(ev,()=>{if(race)race.touchAccel=false;}));
 $('raceUseItem').onclick=useRaceItem;
}
function startRace(){
 if(!race){openRace();return;}
 if(!race.host){toastMsg('ホストがレースを開始するまで待ってください');return;}
 if(race.started)return;
 const participants=(race.participants||[]).slice(0,4);
 const cpuDrivers=Array.from({length:Math.max(0,4-participants.length)},(_,i)=>({id:'cpu-'+(i+1),name:'CPU '+(i+1),isCpu:true,skill:.071+i*.008}));
 const payload={type:'race_start',id:race.id,participants,cpuDrivers,started_at:Date.now()};
 sendRace(payload);beginRace(payload);
}
function beginRace(payload){
 if(!race||race.id!==payload.id||race.started)return;
 if(race.lobbyTimer){clearInterval(race.lobbyTimer);race.lobbyTimer=0;}
 race.participants=(payload.participants||race.participants||[]).slice(0,4);
 const self=raceUserId();
 if(!race.participants.some(p=>p.id===self))race.participants.push(raceParticipant(self,raceUserName(),race.host));
 race.cpuDrivers=(payload.cpuDrivers||[]).slice(0,4-race.participants.length).map(x=>({...x,progress:0,lane:0,finished:false}));
 race.drivers=[...race.participants.map(p=>({...p,progress:0,lane:p.id===self?0:(race.participants.findIndex(x=>x.id===p.id)-1.5)*.82,finished:false})),...race.cpuDrivers];
 race.localProgress=0;race.progress=0;race.localLane=0;race.items=0;race.item=null;race.boost=0;race.shield=0;race.cpuSlow=0;race.started=true;race.finished=false;race.lastSend=0;
 lastFrame=performance.now();layer.classList.remove('race-lobby');layer.classList.add('race-live');updateRaceLobbyUI();
 $('raceResult').textContent='🏁 3 · 2 · 1 · GO!';
 $('raceStatus').textContent='RACE STARTED';$('raceStart').disabled=true;
 updateRaceVisual();raceFrame(performance.now());
}
function useRaceItem(){
 if(!race?.started||!race.item)return;
 if(race.item==='BOOST')race.boost=3.2;
 if(race.item==='SHIELD')race.shield=5;
 if(race.item==='OIL')race.cpuSlow=2.6;
 race.item=null;keys[' ']=false;
}
function updateRaceVisual(){
 if(!race)return;
 const drivers=race.drivers||[];
 const display=drivers.slice(0,4);
 display.forEach((d,i)=>{
  const el=$('raceCar'+i);if(!el)return;
  const p=Math.max(0,Math.min(1,Number(d.progress)||0)),a=p*Math.PI*6-Math.PI/2;
  el.style.display='block';el.style.left=(50+32*Math.cos(a))+'%';el.style.top=(50+32*Math.sin(a))+'%';
  el.title=d.name+(d.isCpu?' · CPU':'');
 });
 for(let i=display.length;i<4;i++){const el=$('raceCar'+i);if(el)el.style.display='none';}
 const list=$('raceDriverList');
 if(list&&race.started)list.innerHTML=display.slice().sort((a,b)=>b.progress-a.progress).map((d,i)=>'<div class="race-driver-slot"><span class="race-slot-car">'+(d.isCpu?'🤖':'🏎️')+'</span><span><b>'+raceSafeName(d.name)+'</b><small>'+Math.floor((d.progress||0)*100)+'% · '+(d.finished?'FINISH':d.isCpu?'CPU':'PLAYER')+'</small></span><em>#'+(i+1)+'</em></div>').join('');
 const view={active:!!race.started,drivers:display.map((d,i)=>({id:d.id,name:d.name,progress:Number(d.progress)||0,lane:Number(d.lane)||(-1.5+i)*.82,isCpu:!!d.isCpu}))};
 window.ISLAND_3D_SET_RACE_STATE?.(view);
}
function raceFrame(t){
 if(!race?.started||!$('raceBar'))return;
 const dt=Math.min(.05,(t-lastFrame)/1000);lastFrame=t;
 const self=raceUserId(),localDriver=race.drivers.find(d=>d.id===self);
 const accelerate=!!(keys.w||keys.arrowup||race.touchAccel),steer=(keys.a||keys.arrowleft?-1:0)+(keys.d||keys.arrowright?1:0);
 const speed=accelerate?.135:.057;
 race.localLane=Math.max(-2.5,Math.min(2.5,(race.localLane||0)+steer*dt*2));
 race.localProgress=Math.min(1,(race.localProgress||0)+speed*dt*(race.boost>0?1.85:1));
 if(localDriver){localDriver.progress=race.localProgress;localDriver.lane=race.localLane;}
 race.boost=Math.max(0,race.boost-dt);race.shield=Math.max(0,race.shield-dt);race.cpuSlow=Math.max(0,race.cpuSlow-dt);
 race.drivers.filter(d=>d.isCpu).forEach(d=>{d.progress=Math.min(1,(d.progress||0)+dt*(d.skill||.078)*(race.cpuSlow>0?.76:1));if(d.progress>=1)d.finished=true;});
 if(race.localProgress>race.items*.22&&race.items<4){race.items++;race.item=['BOOST','SHIELD','OIL'][Math.floor(Math.random()*3)];$('raceResult').textContent='ITEM BOX! '+race.item+' · SPACE / アイテムボタンで使用';}
 if((keys[' ']||race.touchItem)&&race.item)useRaceItem();
 const localPct=Math.floor(race.localProgress*100);
 $('raceBar').style.width=localPct+'%';$('raceLap').textContent='LAP '+Math.min(3,Math.floor(race.localProgress*3)+1)+' / 3';
 $('raceSpeed').textContent='SPEED '+Math.round(speed*1000*(race.boost>0?1.85:1));
 $('raceStatus').textContent='LAP '+Math.min(3,Math.floor(race.localProgress*3)+1)+' / 3 · '+localPct+'%';
 $('raceOpp').textContent='DRIVERS '+race.drivers.length+'/4 · '+(race.item?'ITEM '+race.item:race.boost>0?'BOOST ACTIVE':'ITEM BOX '+race.items+'/4');
 if(t-(race.lastSend||0)>180){race.lastSend=t;sendRace({type:'race_progress',id:race.id,progress:race.localProgress,lane:race.localLane,finished:race.localProgress>=1});}
 updateRaceVisual();
 if(race.localProgress>=1&&!race.finished){
  race.finished=true;race.started=false;
  if(localDriver)localDriver.finished=true;
  const order=[...race.drivers].sort((a,b)=>Number(b.finished)-Number(a.finished)||(b.progress||0)-(a.progress||0));
  const place=order.findIndex(d=>d.id===self)+1,prize=place===1?24:place===2?16:place===3?10:6;
  $('raceResult').textContent='🏆 FINISH · '+place+'位 / 4 · REWARD +'+prize;
  $('raceStatus').textContent='FINISH';award(prize);sendRace({type:'race_finish',id:race.id,progress:1,place});
  window.ISLAND_3D_SET_RACE_STATE?.({active:false,drivers:race.drivers});
  return;
 }
 raf=requestAnimationFrame(raceFrame);
}
function promptInvite(p){
 invite.classList.remove('hidden');invite.classList.add('show');
 invite.innerHTML='<span>🏁 '+raceSafeName(p.host_name||p.username||'プレイヤー')+' からレース招待</span><button id="acceptActivityInvite" class="small primary">参加</button><button id="dismissActivityInvite" class="small">あとで</button>';
 $('acceptActivityInvite').onclick=()=>{invite.classList.add('hidden');invite.classList.remove('show');if(p.type==='race_invite'){joinRaceLobby({...p,host_id:p.user_id,host_name:p.host_name||p.username});}else if(p.type==='typing_invite'){startTyping();typing.id=p.id;sendRace({type:'typing_join',id:p.id});}};
 $('dismissActivityInvite').onclick=()=>{invite.classList.remove('show');invite.classList.add('hidden');};
}
window.ISLAND_GAME_ACTIVITY_EVENT=p=>{
 if(!p)return;
 if(p.type==='race_request'&&race?.host&&!race.started&&p.user_id){
  sendRace({type:'race_lobby',id:race.id,host_id:race.hostId,host_name:raceUserName(),participants:race.participants,open:true,target_id:p.user_id,request_id:p.request_id,expires_at:Date.now()+5200});
  return;
 }
 if(p.type==='race_lobby'&&p.id){
  if(p.target_id&&p.target_id!==raceUserId())return;
  nearbyRaceLobbies.set(p.id,{...p,expires_at:Number(p.expires_at)||Date.now()+5000});
  if(racePendingRequest&&(!p.target_id||p.target_id===raceUserId())){
   if(racePendingRequest.timer)clearTimeout(racePendingRequest.timer);
   racePendingRequest=null;
   const distance=Math.hypot(Number(state.player.x)-HUBS.race.x,Number(state.player.y)-HUBS.race.y);
   if(distance<=23)promptRaceApproach(p);
  }
  return;
 }
 if(p.type==='race_invite'||p.type==='typing_invite'){promptInvite(p);return;}
 if(p.type==='race_join'&&race?.id===p.id&&race.host&&!race.started){
  const id=p.user_id||p.username||('player-'+Date.now());
  if(!race.participants.some(x=>x.id===id)){
   if(race.participants.length>=4){sendRace({type:'race_full',id:p.id,target:id});return;}
   race.participants.push(raceParticipant(id,p.name||p.username||'プレイヤー',false));
  }
  sendRace({type:'race_lobby_state',id:race.id,host_id:race.hostId,participants:race.participants,open:true});
  updateRaceLobbyUI();return;
 }
 if(p.type==='race_lobby_state'&&race?.id===p.id&&!race.started){race.participants=(p.participants||race.participants).slice(0,4);updateRaceLobbyUI();return;}
 if(p.type==='race_full'&&p.target===raceUserId()){invite.classList.remove('hidden');invite.textContent='このレースは満員です。';setTimeout(()=>invite.classList.add('hidden'),2800);return;}
 if(p.type==='race_cancel'&&race?.id===p.id&&!race.host){toastMsg('ホストがレース受付を終了しました');closePanel();return;}
 if(p.type==='race_start'&&race?.id===p.id&&!race.started){beginRace(p);return;}
 if(p.type==='race_progress'&&race?.id===p.id){
  const d=race.drivers?.find(x=>x.id===p.user_id);
  if(d){d.progress=Math.max(0,Math.min(1,Number(p.progress)||0));d.lane=Number(p.lane)||0;}
  return;
 }
 if(p.type==='race_finish'&&race?.id===p.id){
  const d=race.drivers?.find(x=>x.id===p.user_id);if(d){d.progress=1;d.finished=true;d.place=p.place||null;}
  return;
 }
 if(p.type==='race_leave'&&race?.id===p.id&&race.host&&!race.started){
  race.participants=race.participants.filter(d=>d.id!==p.user_id);updateRaceLobbyUI();return;
 }
 if(p.type==='typing_progress'&&typing?.id===p.id){typing.remote[p.user_id||p.username||'Player']=p.progress;const el=$('typingResult');if(el)el.textContent='ONLINE PLAYER · '+Math.floor(p.progress*100)+'%';}
};
function startGarticCPU(){
 const subjectRules=[
  {kind:'cat',name:'ネコ',terms:['ねこ','ネコ','猫','にゃんこ','cat']},
  {kind:'dog',name:'イヌ',terms:['いぬ','イヌ','犬','わんこ','dog']},
  {kind:'penguin',name:'ペンギン',terms:['ペンギン','ぺんぎん','penguin']},
  {kind:'frog',name:'カエル',terms:['カエル','かえる','蛙','frog']},
  {kind:'dragon',name:'ドラゴン',terms:['ドラゴン','竜','龍','dragon']},
  {kind:'robot',name:'ロボット',terms:['ロボット','機械','アンドロイド','robot']},
  {kind:'octopus',name:'タコ',terms:['タコ','たこ','蛸','octopus']},
  {kind:'shark',name:'サメ',terms:['サメ','さめ','鮫','shark']},
  {kind:'fish',name:'魚',terms:['魚','さかな','金魚','fish']},
  {kind:'bird',name:'鳥',terms:['鳥','とり','ペリカン','ふくろう','フクロウ','bird']},
  {kind:'whale',name:'クジラ',terms:['クジラ','くじら','鯨','whale']},
  {kind:'rabbit',name:'ウサギ',terms:['ウサギ','うさぎ','兎','rabbit']},
  {kind:'knight',name:'騎士',terms:['騎士','勇者','戦士','王子','王様','兵士']},
  {kind:'rocket',name:'ロケット',terms:['ロケット','宇宙船','UFO','rocket']},
  {kind:'car',name:'車',terms:['車','自動車','レーシングカー','car']}
 ];
 const propRules=[
  {kind:'bicycle',name:'自転車',terms:['自転車','チャリ','bicycle']},
  {kind:'moon',name:'月',terms:['月','お月様','moon']},
  {kind:'cake',name:'ケーキ',terms:['ケーキ','誕生日','cake']},
  {kind:'crown',name:'王冠',terms:['王冠','冠','クラウン','crown']},
  {kind:'treasure',name:'宝箱',terms:['宝箱','宝','財宝','treasure']},
  {kind:'sword',name:'剣',terms:['剣','刀','ソード','sword']},
  {kind:'umbrella',name:'傘',terms:['傘','かさ','umbrella']},
  {kind:'flower',name:'花',terms:['花','ひまわり','桜','flower']},
  {kind:'pizza',name:'ピザ',terms:['ピザ','pizza']},
  {kind:'hotSpring',name:'温泉',terms:['温泉','お風呂','風呂','hot spring']},
  {kind:'book',name:'本',terms:['本','絵本','book']},
  {kind:'balloon',name:'風船',terms:['風船','バルーン','balloon']},
  {kind:'watermelon',name:'スイカ',terms:['スイカ','すいか','西瓜','watermelon']},
  {kind:'cheese',name:'チーズ',terms:['チーズ','cheese']}
 ];
 const actionRules=[
  {key:'ride',terms:['乗って','乗る','乗り','運転','操縦'],text:'乗り物に乗って走っている'},
  {key:'eat',terms:['食べ','かじ','飲ん','むしゃむしゃ'],text:'おいしそうに何かを食べている'},
  {key:'sleep',terms:['寝','眠','昼寝','お昼寝'],text:'気持ちよさそうに眠っている'},
  {key:'fly',terms:['飛ん','空中','浮かん','空を舞'],text:'空をふわふわ飛んでいる'},
  {key:'swim',terms:['泳','海底','潜っ'],text:'水の中を泳いでいる'},
  {key:'cook',terms:['料理','作っ','焼い','ラーメン','お店'],text:'一生懸命に料理をしている'},
  {key:'run',terms:['走っ','逃げ','追いかけ'],text:'あわてて走っている'},
  {key:'look',terms:['見つめ','眺め','探し','追いかけ'],text:'何かをじっと見つめている'},
  {key:'play',terms:['遊ん','踊っ','歌っ','演奏'],text:'楽しそうに遊んでいる'},
  {key:'explore',terms:['探検','冒険','旅','探索'],text:'未知の場所を探検している'},
  {key:'hold',terms:['持っ','抱え','運ん','守っ'],text:'大事そうに何かを抱えている'}
 ];
 const settingRules=[
  {key:'space',terms:['宇宙','星空','惑星','銀河','ロケット'],name:'宇宙'},
  {key:'ocean',terms:['海','水中','海底','サメ','クジラ','魚'],name:'海の中'},
  {key:'night',terms:['夜','月','星','暗闇'],name:'夜空の下'},
  {key:'volcano',terms:['火山','溶岩','噴火'],name:'火山の近く'},
  {key:'forest',terms:['森',' जंगल','木々','林'],name:'森の中'},
  {key:'snow',terms:['雪','氷','冬','スキー'],name:'雪景色'},
  {key:'city',terms:['街','町','ビル','都会'],name:'街の中'},
  {key:'beach',terms:['浜辺','砂浜','海岸','島'],name:'島の浜辺'}
 ];
 const pick=(arr,n)=>arr[Math.abs(n)%arr.length];
 const hash=text=>{let h=2166136261;for(const ch of String(text||''))h=Math.imul(h^ch.charCodeAt(0),16777619);return h>>>0;};
 const hasAny=(text,terms)=>terms.some(t=>String(text).toLowerCase().includes(t.toLowerCase()));
 function parseScene(text,seed=hash(text)){
  const source=String(text||'').toLowerCase();
  const subject=subjectRules.find(x=>hasAny(source,x.terms))||pick(subjectRules,seed+3);
  const action=actionRules.find(x=>hasAny(source,x.terms))||{key:'look',text:'不思議そうにあたりを見回している'};
  const props=propRules.filter(x=>hasAny(source,x.terms)).slice(0,3);
  const setting=settingRules.find(x=>hasAny(source,x.terms))||{key:'field',name:'緑の丘'};
  const mood=hasAny(source,['巨大','大きな','でっかい'])?'giant':hasAny(source,['小さな','小さい','ちいさな'])?'tiny':'normal';
  const adjective=hasAny(source,['虹色','カラフル','色とりどり'])?'rainbow':hasAny(source,['王冠','王様','王女'])?'royal':'normal';
  return {source,subject,action,props,setting,mood,adjective,seed};
 }
 function aiInterpret(scene,seed){
  const subject=scene.subject.name,action=scene.action.text;
  const prop=scene.props[0]?.name||'何か大切なもの';
  const swaps={
   '月':'丸いチーズ','自転車':'二輪のショッピングカート','宝箱':'大きなお弁当箱',
   '剣':'銀色のスプーン','温泉':'大きなスープ皿','風船':'空飛ぶ惑星',
   'ケーキ':'カラフルなピザ','花':'巨大なブロッコリー','スイカ':'緑色のボール'
  };
  const reinterpret=swaps[prop]||prop;
  const variants=[
   scene.mood==='giant'?'ものすごく大きな':'',
   scene.mood==='tiny'?'手のひらサイズの':''
  ].filter(Boolean).join('');
  const lines=[
   variants+subject+'が'+action+'。'+(scene.setting.key==='space'?'背景にはたくさんの星が見える。':''),
   subject+'は'+reinterpret+'を'+(scene.action.key==='eat'?'食べようとしている':scene.action.key==='ride'?'乗り物だと思っている':'見つけてびっくりしている')+'ようだ。',
   scene.setting.name+'で'+subject+'が'+action+'。'+(scene.props.length?'近くには'+reinterpret+'もある。':'')
  ];
  return pick(lines,seed+11).replace(/[。]$/,'。');
 }
 function makePrompt(seed){
  const subjects=['虹色のペンギン','王冠をかぶったカエル','宇宙服を着たタコ','巨大なネコ','眠そうなドラゴン','サメの船長','小さなロボット','空飛ぶクジラ','騎士になったウサギ','おなかをすかせたイヌ'];
  const actions=['が月を追いかけている','が自転車に乗っている','が温泉で昼寝している','が宝箱を守っている','がケーキを焼いている','が火山から逃げている','が宇宙でピザを食べている','が海底でダンスしている','が風船で空を飛んでいる','が森で迷子になっている'];
  const places=['夜の島で','海の上で','雪山の頂上で','宇宙ステーションで','にぎやかな街で','火山の近くで'];
  return pick(places,seed)+pick(subjects,seed+1)+pick(actions,seed+2)+'。';
 }
 const game={original:'',scene1:null,caption:'',scene2:null,art1:'',art2:'',guess:'',seed:Date.now(),score:0};
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const palette=['#17251f','#e56f5d','#e6b94f','#70b9ec','#8bcf8b','#b99be8','#f3eee2','#7d4b32'];
 const toolbar=(prefix)=>'<div class="gartic-ai-toolbar">'+palette.map((color,i)=>'<button type="button" data-ai-color="'+prefix+'-'+i+'" style="--swatch:'+color+'" title="'+color+'"></button>').join('')+
  '<label>太さ <input id="'+prefix+'Size" type="range" min="2" max="28" value="8"></label><button type="button" id="'+prefix+'Eraser">消しゴム</button><button type="button" id="'+prefix+'Undo">↶ 戻す</button><button type="button" id="'+prefix+'Clear">全消去</button></div>';
 function drawCharacter(ctx,kind,x,y,scale,seed,colors){
  const c=ctx,main=colors.main,light=colors.light,dark=colors.dark,stroke='#24312e';
  c.save();c.translate(x,y);c.scale(scale,scale);c.lineWidth=6;c.lineJoin='round';c.lineCap='round';c.strokeStyle=stroke;
  const ellipse=(x,y,rx,ry,fill)=>{c.fillStyle=fill;c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fill();c.stroke();};
  const line=(points,width=7,color=main)=>{c.beginPath();c.strokeStyle=color;c.lineWidth=width;c.moveTo(points[0][0],points[0][1]);for(let i=1;i<points.length;i++)c.lineTo(points[i][0],points[i][1]);c.stroke();};
  const eye=(ex,ey)=>{c.fillStyle='#ffffff';c.beginPath();c.arc(ex,ey,9,0,Math.PI*2);c.fill();c.fillStyle='#202b29';c.beginPath();c.arc(ex+2,ey+1,4.5,0,Math.PI*2);c.fill();};
  if(kind==='cat'||kind==='rabbit'||kind==='dog'||kind==='penguin'||kind==='frog'||kind==='bird'||kind==='fish'||kind==='shark'||kind==='whale'||kind==='octopus'){
   if(kind==='cat'||kind==='dog'||kind==='rabbit'){
    ellipse(-4,43,72,72,main);
    // tail
    c.beginPath();c.moveTo(55,64);c.quadraticCurveTo(120,25,91,-6);c.strokeStyle=main;c.lineWidth=19;c.stroke();c.strokeStyle=stroke;c.lineWidth=5;c.stroke();
    ellipse(-8,-48,67,61,main);
    if(kind==='cat'||kind==='rabbit'){
     c.fillStyle=main;c.beginPath();if(kind==='cat'){c.moveTo(-58,-79);c.lineTo(-48,-150);c.lineTo(-5,-94);c.closePath();c.moveTo(10,-94);c.lineTo(52,-150);c.lineTo(63,-74);c.closePath();}
     else{c.moveTo(-42,-87);c.quadraticCurveTo(-83,-190,-42,-174);c.quadraticCurveTo(-16,-152,-14,-87);c.moveTo(8,-87);c.quadraticCurveTo(8,-192,46,-174);c.quadraticCurveTo(65,-140,52,-80);}c.fill();c.stroke();
    }else{ellipse(-69,-75,22,34,main);ellipse(56,-75,22,34,main);}
    ellipse(-31,-50,23,28,light);ellipse(28,-50,23,28,light);
    eye(-31,-54);eye(30,-54);
    c.fillStyle='#ef8d9c';c.beginPath();c.moveTo(-8,-22);c.lineTo(8,-22);c.lineTo(0,-12);c.closePath();c.fill();
    c.beginPath();c.moveTo(0,-12);c.quadraticCurveTo(-10,1,-22,-4);c.moveTo(0,-12);c.quadraticCurveTo(10,1,22,-4);c.strokeStyle=stroke;c.lineWidth=3;c.stroke();
    c.strokeStyle=stroke;c.lineWidth=3;for(const side of [-1,1])for(let k=0;k<2;k++){c.beginPath();c.moveTo(side*45,-24+k*9);c.lineTo(side*90,-33+k*15);c.stroke();}
    line([[-40,96],[-40,125],[-62,130]],12,main);line([[35,96],[35,125],[58,130]],12,main);
   }else if(kind==='penguin'){
    ellipse(0,20,79,109,'#263b45');ellipse(0,35,48,77,'#fff9e7');ellipse(0,-58,62,58,'#263b45');
    c.fillStyle='#f5b94f';c.beginPath();c.moveTo(-17,-18);c.lineTo(19,-18);c.lineTo(0,5);c.closePath();c.fill();c.stroke();
    eye(-28,-61);eye(28,-61);ellipse(-38,128,29,12,'#f5a946');ellipse(38,128,29,12,'#f5a946');
    line([[-63,-5],[-100,32],[-93,67]],15,'#263b45');line([[63,-5],[100,32],[93,67]],15,'#263b45');
   }else if(kind==='frog'){
    ellipse(0,50,83,72,main);ellipse(0,-35,73,58,main);ellipse(-43,-89,28,30,light);ellipse(43,-89,28,30,light);eye(-43,-89);eye(43,-89);
    c.strokeStyle=stroke;c.lineWidth=5;c.beginPath();c.arc(0,-5,31,.18,Math.PI-.18);c.stroke();
    ellipse(-75,112,35,13,main);ellipse(75,112,35,13,main);
   }else if(kind==='bird'){
    ellipse(0,20,82,65,main);ellipse(-12,-38,54,48,main);ellipse(18,33,49,35,light);
    c.fillStyle='#efaa45';c.beginPath();c.moveTo(32,-35);c.lineTo(93,-17);c.lineTo(32,-1);c.closePath();c.fill();c.stroke();eye(-25,-47);
    c.beginPath();c.ellipse(-10,14,48,24,-.6,0,Math.PI*2);c.fillStyle=dark;c.fill();c.stroke();
    line([[-18,77],[-22,105],[-40,110]],6,'#efaa45');line([[22,77],[24,105],[42,110]],6,'#efaa45');
   }else if(kind==='fish'||kind==='shark'||kind==='whale'){
    ellipse(0,12,112,65,kind==='whale'?'#6b9eb4':main);
    c.fillStyle=main;c.beginPath();c.moveTo(-102,8);c.lineTo(-155,-35);c.lineTo(-151,59);c.closePath();c.fill();c.stroke();
    c.beginPath();c.moveTo(-5,-44);c.lineTo(28,-100);c.lineTo(53,-42);c.closePath();c.fillStyle=dark;c.fill();c.stroke();
    c.fillStyle=light;c.beginPath();c.ellipse(25,33,49,24,.1,0,Math.PI*2);c.fill();
    eye(66,-8);c.strokeStyle=stroke;c.lineWidth=3;c.beginPath();c.arc(72,22,22,.2,1.5);c.stroke();
    if(kind==='shark'){c.fillStyle='#ffffff';c.beginPath();for(let i=0;i<5;i++){const xx=-5+i*17;c.lineTo(xx,48);c.lineTo(xx+8,67);c.lineTo(xx+16,48);}c.closePath();c.fill();c.stroke();}
    if(kind==='whale'){c.strokeStyle='#79cde0';c.lineWidth=8;c.beginPath();c.moveTo(-8,-58);c.quadraticCurveTo(-30,-103,-12,-120);c.moveTo(5,-58);c.quadraticCurveTo(37,-108,21,-128);c.stroke();}
   }else if(kind==='octopus'){
    for(let i=0;i<8;i++){const xx=-70+i*20;c.beginPath();c.moveTo(xx,44);c.bezierCurveTo(xx-20,90,xx+(i-3)*15,120,xx+(i-3)*22,145);c.strokeStyle=main;c.lineWidth=13;c.stroke();c.strokeStyle=stroke;c.lineWidth=3;c.stroke();}
    ellipse(0,-18,76,80,main);eye(-28,-30);eye(28,-30);c.strokeStyle=stroke;c.lineWidth=4;c.beginPath();c.arc(0,6,23,.2,Math.PI-.2);c.stroke();
   }
  }else if(kind==='dragon'){
   // wings and tail
   c.fillStyle=dark;c.beginPath();c.moveTo(-35,0);c.lineTo(-160,-130);c.lineTo(-135,5);c.lineTo(-82,39);c.closePath();c.fill();c.stroke();
   c.beginPath();c.moveTo(35,0);c.lineTo(160,-130);c.lineTo(135,5);c.lineTo(82,39);c.closePath();c.fill();c.stroke();
   c.beginPath();c.moveTo(48,67);c.bezierCurveTo(138,88,145,135,198,110);c.strokeStyle=main;c.lineWidth=24;c.stroke();c.strokeStyle=stroke;c.lineWidth=5;c.stroke();
   ellipse(0,35,72,92,main);ellipse(0,-65,70,59,main);ellipse(48,-42,54,28,light);
   eye(-32,-70);eye(24,-70);
   for(const xx of [-44,-15,15,44]){c.fillStyle=light;c.beginPath();c.moveTo(xx,-107);c.lineTo(xx+6,-145);c.lineTo(xx+18,-102);c.closePath();c.fill();c.stroke();}
   line([[-30,105],[-48,138],[-65,145]],12,main);line([[28,105],[43,138],[65,145]],12,main);
  }else if(kind==='robot'){
   c.fillStyle=dark;c.beginPath();c.roundRect(-76,-117,152,126,23);c.fill();c.stroke();
   c.fillStyle=main;c.beginPath();c.roundRect(-92,14,184,120,23);c.fill();c.stroke();
   c.fillStyle=light;c.beginPath();c.roundRect(-52,-86,104,61,15);c.fill();c.stroke();
   eye(-27,-56);eye(27,-56);
   c.strokeStyle=stroke;c.lineWidth=8;c.beginPath();c.moveTo(0,-118);c.lineTo(0,-150);c.stroke();ellipse(0,-158,12,12,'#f1bb56');
   line([[-88,33],[-126,75],[-120,112]],17,main);line([[88,33],[127,75],[120,112]],17,main);
   line([[-38,128],[-44,165]],19,dark);line([[38,128],[44,165]],19,dark);
   c.fillStyle='#f5c961';c.beginPath();c.arc(0,71,18,0,Math.PI*2);c.fill();c.stroke();
  }else if(kind==='knight'){
   ellipse(0,55,73,82,main);ellipse(0,-63,65,65,light);
   c.fillStyle=dark;c.beginPath();c.moveTo(-66,-65);c.lineTo(-47,-147);c.lineTo(0,-117);c.lineTo(47,-147);c.lineTo(68,-61);c.closePath();c.fill();c.stroke();
   c.fillStyle='#e7d9a6';c.fillRect(-38,-71,76,12);c.strokeRect(-38,-71,76,12);
   c.fillStyle='#222d31';c.beginPath();c.arc(-25,-36,8,0,Math.PI*2);c.arc(25,-36,8,0,Math.PI*2);c.fill();
   line([[70,6],[125,-120],[137,-115],[92,20]],11,'#c6d8e4');
   c.fillStyle='#c6d8e4';c.beginPath();c.moveTo(127,-122);c.lineTo(120,-153);c.lineTo(144,-120);c.closePath();c.fill();c.stroke();
   line([[-30,110],[-45,152]],17,dark);line([[30,110],[45,152]],17,dark);
  }else if(kind==='rocket'){
   c.fillStyle=main;c.beginPath();c.moveTo(0,-160);c.quadraticCurveTo(92,-75,63,95);c.lineTo(-63,95);c.quadraticCurveTo(-92,-75,0,-160);c.fill();c.stroke();
   ellipse(0,-35,27,34,'#9fd8e5');
   c.fillStyle=dark;c.beginPath();c.moveTo(-62,53);c.lineTo(-118,112);c.lineTo(-54,103);c.closePath();c.fill();c.stroke();
   c.beginPath();c.moveTo(62,53);c.lineTo(118,112);c.lineTo(54,103);c.closePath();c.fill();c.stroke();
   c.fillStyle='#f3a75e';c.beginPath();c.moveTo(-31,100);c.lineTo(0,172);c.lineTo(31,100);c.closePath();c.fill();c.stroke();
  }else if(kind==='car'){
   c.fillStyle=main;c.beginPath();c.roundRect(-125,-35,250,105,25);c.fill();c.stroke();
   c.beginPath();c.moveTo(-75,-35);c.lineTo(-30,-100);c.lineTo(58,-100);c.lineTo(105,-35);c.closePath();c.fill();c.stroke();
   c.fillStyle='#9fd5df';c.beginPath();c.moveTo(-55,-45);c.lineTo(-22,-88);c.lineTo(19,-88);c.lineTo(45,-45);c.closePath();c.fill();c.stroke();
   ellipse(-72,77,29,29,'#303a3b');ellipse(78,77,29,29,'#303a3b');ellipse(-72,77,12,12,'#d9e1d8');ellipse(78,77,12,12,'#d9e1d8');
   c.fillStyle='#f6d47a';c.fillRect(-119,0,22,15);c.fillRect(100,0,19,15);
  }else{
   ellipse(0,16,88,86,main);ellipse(0,-75,62,57,light);eye(-26,-82);eye(26,-82);line([[-60,45],[-90,95]],14,main);line([[60,45],[90,95]],14,main);line([[-32,90],[-38,135]],18,dark);line([[32,90],[38,135]],18,dark);
  }
  if(seed%3===0){c.strokeStyle='#f2d28a';c.lineWidth=8;c.beginPath();c.arc(0,-130,47,Math.PI,0);c.stroke();}
  c.restore();
 }
 function drawProp(ctx,prop,x,y,scale,seed){
  const c=ctx;c.save();c.translate(x,y);c.scale(scale,scale);c.lineWidth=6;c.lineJoin='round';c.strokeStyle='#28342f';
  const fill=(color)=>{c.fillStyle=color;};
  if(prop==='moon'||prop==='cheese'){
   fill(prop==='moon'?'#f5d978':'#f4ce55');c.beginPath();c.arc(0,0,58,0,Math.PI*2);c.fill();c.stroke();
   if(prop==='cheese'){for(const [x1,y1,r] of [[-18,-15,10],[25,7,14],[-20,28,7],[22,-28,7]]){c.beginPath();c.arc(x1,y1,r,0,Math.PI*2);c.fillStyle='#d99c39';c.fill();}}
   else{c.fillStyle='#fff1b8';c.beginPath();c.arc(22,-12,50,-1.1,1.4);c.fill();}
  }else if(prop==='bicycle'){
   c.strokeStyle='#437e9d';c.lineWidth=9;c.beginPath();c.arc(-60,18,39,0,Math.PI*2);c.arc(65,18,39,0,Math.PI*2);c.stroke();
   c.beginPath();c.moveTo(-60,18);c.lineTo(-16,-45);c.lineTo(20,18);c.lineTo(-60,18);c.lineTo(65,18);c.lineTo(15,-45);c.stroke();
   c.beginPath();c.moveTo(-28,-45);c.lineTo(-2,-45);c.moveTo(7,-45);c.lineTo(28,-52);c.stroke();
  }else if(prop==='cake'||prop==='pizza'){
   fill(prop==='cake'?'#e6a2b0':'#d88f47');c.beginPath();c.roundRect(-75,-48,150,105,15);c.fill();c.stroke();
   fill('#fff0d8');c.beginPath();c.roundRect(-75,-55,150,30,12);c.fill();c.stroke();
   for(let i=0;i<5;i++){c.fillStyle=pick(['#dc6d69','#74b8d2','#eac75f'],seed+i);c.beginPath();c.arc(-49+i*24,-8+(i%2)*20,7,0,Math.PI*2);c.fill();}
   if(prop==='cake'){c.fillStyle='#f7d971';c.beginPath();c.arc(0,-74,10,0,Math.PI*2);c.fill();c.stroke();}
  }else if(prop==='treasure'){
   fill('#b77a3c');c.beginPath();c.roundRect(-75,-25,150,95,12);c.fill();c.stroke();
   fill('#eac86c');c.beginPath();c.arc(0,-25,75,Math.PI,0);c.lineTo(75,12);c.lineTo(-75,12);c.closePath();c.fill();c.stroke();
   c.fillStyle='#f4df8d';c.fillRect(-9,-6,18,34);c.strokeRect(-9,-6,18,34);
  }else if(prop==='crown'){
   fill('#edc85c');c.beginPath();c.moveTo(-75,45);c.lineTo(-65,-45);c.lineTo(-18,0);c.lineTo(0,-68);c.lineTo(28,0);c.lineTo(70,-45);c.lineTo(77,45);c.closePath();c.fill();c.stroke();
   c.fillStyle='#fff0b0';for(const [xx,yy] of [[-65,-45],[0,-68],[70,-45]]){c.beginPath();c.arc(xx,yy,10,0,Math.PI*2);c.fill();c.stroke();}
  }else if(prop==='sword'){
   c.strokeStyle='#dce5e8';c.lineWidth=18;c.beginPath();c.moveTo(-35,60);c.lineTo(48,-80);c.stroke();c.strokeStyle='#6e4c38';c.lineWidth=17;c.beginPath();c.moveTo(-42,53);c.lineTo(-62,86);c.stroke();
  }else if(prop==='hotSpring'){
   fill('#8bc6d0');c.beginPath();c.ellipse(0,23,95,48,0,0,Math.PI*2);c.fill();c.stroke();
   for(let i=0;i<3;i++){c.beginPath();c.moveTo(-45+i*40,-22);c.bezierCurveTo(-65+i*40,-60,-20+i*40,-60,-35+i*40,-92);c.strokeStyle='#b8e2e1';c.lineWidth=6;c.stroke();}
  }else if(prop==='umbrella'){
   fill('#d97975');c.beginPath();c.moveTo(0,-65);c.bezierCurveTo(-100,-50,-105,35,-70,12);c.bezierCurveTo(-42,45,-12,35,0,15);c.bezierCurveTo(15,42,50,45,71,12);c.bezierCurveTo(105,35,100,-50,0,-65);c.fill();c.stroke();
   c.beginPath();c.moveTo(0,-65);c.lineTo(0,90);c.quadraticCurveTo(0,112,20,108);c.stroke();
  }else if(prop==='flower'){
   c.fillStyle='#f3cb61';for(let i=0;i<8;i++){c.beginPath();c.ellipse(Math.cos(i*Math.PI/4)*28,Math.sin(i*Math.PI/4)*28,19,28,i*Math.PI/4,0,Math.PI*2);c.fill();c.stroke();}
   c.beginPath();c.arc(0,0,20,0,Math.PI*2);c.fillStyle='#95633e';c.fill();c.stroke();c.beginPath();c.moveTo(0,25);c.lineTo(0,110);c.strokeStyle='#4f985b';c.lineWidth=11;c.stroke();
  }else if(prop==='balloon'){
   fill('#e78b8d');c.beginPath();c.ellipse(0,-8,47,61,-.2,0,Math.PI*2);c.fill();c.stroke();
   c.beginPath();c.moveTo(0,52);c.quadraticCurveTo(-25,95,5,126);c.strokeStyle='#b9c9bf';c.lineWidth=3;c.stroke();
  }else if(prop==='watermelon'){
   fill('#469b62');c.beginPath();c.ellipse(0,0,76,54,-.1,0,Math.PI*2);c.fill();c.stroke();
   c.strokeStyle='#f0e6b2';c.lineWidth=7;for(let i=-2;i<=2;i++){c.beginPath();c.moveTo(i*25-10,-48);c.quadraticCurveTo(i*25+17,0,i*25-10,48);c.stroke();}
  }else if(prop==='book'){
   fill('#d77c68');c.beginPath();c.roundRect(-75,-50,150,105,10);c.fill();c.stroke();c.beginPath();c.moveTo(0,-49);c.lineTo(0,54);c.stroke();c.fillStyle='#f0d8a1';c.fillRect(-52,-26,32,8);c.fillRect(18,-26,32,8);
  }
  c.restore();
 }
 function drawAiImage(canvas,scene,seed){
  if(!canvas)return null;
  const c=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
  c.clearRect(0,0,w,h);
  const dark=scene.setting.key==='space'||scene.setting.key==='night';
  const ocean=scene.setting.key==='ocean'||scene.subject.kind==='fish'||scene.subject.kind==='shark'||scene.subject.kind==='whale';
  const sky=c.createLinearGradient(0,0,0,h);sky.addColorStop(0,dark?'#17243e':ocean?'#83c9dc':'#a9dce8');sky.addColorStop(1,dark?'#34365c':ocean?'#d6f0de':'#f5edcf');c.fillStyle=sky;c.fillRect(0,0,w,h);
  // Hand-drawn-looking scenery, chosen from the sentence meaning.
  if(dark){c.fillStyle='#fff2bc';for(let i=0;i<38;i++){const x=(hash(seed+'s'+i)%w),y=(hash(seed+'t'+i)%210);c.beginPath();c.arc(x,y,1.5+(i%3),0,Math.PI*2);c.fill();}}
  else{c.fillStyle='#ffe39a';c.beginPath();c.arc(760,80,42,0,Math.PI*2);c.fill();for(let i=0;i<3;i++){const x=95+i*205,y=55+(i%2)*30;c.fillStyle='#ffffffb9';c.beginPath();c.ellipse(x,y,48,16,0,0,Math.PI*2);c.ellipse(x+29,y-9,27,19,0,0,Math.PI*2);c.fill();}}
  if(ocean){c.fillStyle='#4f9eae';c.beginPath();c.moveTo(0,250);for(let x=0;x<=w;x+=40)c.lineTo(x,248+Math.sin(x*.035+seed%9)*9);c.lineTo(w,h);c.lineTo(0,h);c.closePath();c.fill();c.strokeStyle='#d7f4e7';c.lineWidth=4;for(let x=15;x<w;x+=80){c.beginPath();c.moveTo(x,294+Math.sin(x)*6);c.quadraticCurveTo(x+20,280,x+43,294);c.stroke();}}
  else{c.fillStyle=scene.setting.key==='volcano'?'#554653':scene.setting.key==='snow'?'#d9e8e9':dark?'#263958':'#679b68';c.beginPath();c.moveTo(0,300);c.quadraticCurveTo(210,190,390,300);c.quadraticCurveTo(610,205,900,292);c.lineTo(900,520);c.lineTo(0,520);c.closePath();c.fill();}
  if(scene.setting.key==='volcano'){c.fillStyle='#56434b';c.beginPath();c.moveTo(575,305);c.lineTo(720,90);c.lineTo(875,305);c.closePath();c.fill();c.strokeStyle='#ed8059';c.lineWidth=13;c.beginPath();c.moveTo(700,123);c.quadraticCurveTo(710,173,755,204);c.stroke();}
  // The subject and props are separate visual objects, not emoji placeholders.
  const mainColors=scene.adjective==='rainbow'?{main:'#f08b92',light:'#f9d67d',dark:'#7e73b7'}:scene.mood==='giant'?{main:'#d98f63',light:'#f4cf9b',dark:'#775044'}:{main:pick(['#e39d71','#83b99b','#83a9ce','#ce91a8','#d3b45f'],seed),light:'#f8dfc0',dark:'#536b69'};
  const subjectX=scene.props.some(p=>p.kind==='bicycle')?485:425,subjectY=300,subjectScale=scene.mood==='giant'?1.22:scene.mood==='tiny'?.78:1;
  c.fillStyle='#17251f22';c.beginPath();c.ellipse(subjectX,440,140,22,0,0,Math.PI*2);c.fill();
  const subjectSprite={cat:'survivor',dog:'survivor',penguin:'survivor',frog:'infected',dragon:'boss_rock_beast',robot:'mobile_excavator',octopus:'flying_wasp',shark:'infected',fish:'crystal_ore',bird:'flying_wasp',whale:'boss_rock_beast',rabbit:'survivor',knight:'survivor',rocket:'race_buggy',car:'race_buggy'}[scene.subject.kind];
  const spriteHeight=(scene.mood==='giant'?285:scene.mood==='tiny'?190:230)*subjectScale,spriteWidth=(scene.subject.kind==='dragon'||scene.subject.kind==='whale'?245:scene.subject.kind==='car'||scene.subject.kind==='rocket'?270:190)*subjectScale;
  if(!drawGarticAtlasSprite(c,subjectSprite,subjectX-spriteWidth*.5,subjectY-spriteHeight*.66,spriteWidth,spriteHeight))drawCharacter(c,scene.subject.kind,subjectX,subjectY,subjectScale,seed,mainColors);
  if(scene.adjective==='royal'||scene.props.some(p=>p.kind==='crown'))drawProp(c,'crown',subjectX,subjectY-145,.55,seed);
  const propSprite={moon:'gold_ore',cheese:'gold_ore',bicycle:'race_buggy',cake:'resource_crate',pizza:'resource_crate',treasure:'resource_crate',crown:'gold_ore',sword:'survivor',hotSpring:'smelter',umbrella:'fern',flower:'flower_patch',balloon:'flying_wasp',watermelon:'copper_ore',book:'resource_crate'};
  const propsToDraw=scene.props.slice(0,3);
  propsToDraw.forEach((prop,i)=>{const key=propSprite[prop.kind]||'resource_crate',px=i===0?680:i===1?175:690,py=i===0?250:i===1?235:390,pw=i===0?175:125,ph=i===0?165:120;if(!drawGarticAtlasSprite(c,key,px-pw*.5,py-ph*.5,pw,ph))drawProp(c,prop.kind,px,py,.66,seed+i);});
  if(!propsToDraw.length&&scene.setting.key==='volcano')drawGarticAtlasSprite(c,'smelter',690,255,160,150);
  // Add a small speech balloon to make the generated drawing feel like a cartoon panel.
  c.fillStyle='#fff9e8';c.strokeStyle='#31433a';c.lineWidth=4;c.beginPath();c.roundRect(35,365,225,88,18);c.fill();c.stroke();c.beginPath();c.moveTo(200,365);c.lineTo(222,338);c.lineTo(225,365);c.fill();c.stroke();
  c.fillStyle='#25342d';c.font='bold 20px system-ui';c.fillText(scene.subject.name,53,400);c.font='15px system-ui';c.fillText(scene.setting.name+'の絵',53,431);
  c.strokeStyle='#eff8ed';c.lineWidth=5;c.strokeRect(8,8,w-16,h-16);
  return canvas.toDataURL('image/png');
 }
 function bindPlayerCanvas(canvasId,prefix){
  const canvas=$(canvasId);if(!canvas)return;
  const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height,background='#fffaf0';
  let color=palette[0],size=8,eraser=false,drawing=false,current=null;
  const strokes=[];
  const position=e=>{const r=canvas.getBoundingClientRect();return{x:(e.clientX-r.left)*w/r.width,y:(e.clientY-r.top)*h/r.height};};
  const render=()=>{
   ctx.fillStyle=background;ctx.fillRect(0,0,w,h);
   for(const stroke of strokes){if(!stroke.points.length)continue;ctx.strokeStyle=stroke.eraser?background:stroke.color;ctx.fillStyle=stroke.eraser?background:stroke.color;ctx.lineWidth=stroke.size;ctx.lineCap='round';ctx.lineJoin='round';ctx.beginPath();ctx.moveTo(stroke.points[0].x,stroke.points[0].y);for(let i=1;i<stroke.points.length;i++)ctx.lineTo(stroke.points[i].x,stroke.points[i].y);if(stroke.points.length===1){ctx.arc(stroke.points[0].x,stroke.points[0].y,stroke.size/2,0,Math.PI*2);ctx.fill();}else ctx.stroke();}
  };
  canvas.addEventListener('pointerdown',e=>{drawing=true;canvas.setPointerCapture(e.pointerId);current={color,size,eraser,points:[position(e)]};strokes.push(current);render();});
  canvas.addEventListener('pointermove',e=>{if(!drawing||!current)return;current.points.push(position(e));render();});
  const stop=()=>{drawing=false;current=null;};canvas.addEventListener('pointerup',stop);canvas.addEventListener('pointercancel',stop);
  document.querySelectorAll('[data-ai-color^="'+prefix+'-"]').forEach(b=>b.onclick=()=>{color=palette[Number(b.dataset.aiColor.split('-').pop())]||palette[0];eraser=false;});
  $(prefix+'Size').oninput=e=>size=Number(e.target.value)||8;
  $(prefix+'Eraser').onclick=()=>eraser=!eraser;
  $(prefix+'Undo').onclick=()=>{strokes.pop();render();};
  $(prefix+'Clear').onclick=()=>{strokes.length=0;render();};
  return ()=>canvas.toDataURL('image/png');
 }
 function start(){
  showPanel('✏ GARTIC PHONE · CPU STUDIO','<div class="gartic-ai-intro"><div><div class="gartic-progress">SOLO TELEPHONE · 3 CPU PLAYERS</div><h3>文章が、絵になって、また文章に変わる。</h3><p>あなたが書いたお題をCPUアーティストが意味を読み取って描き、別のCPUライターが絵を解釈して、もう一度絵にします。最後に何の絵になったか当てて、最初からの変化を見よう。</p></div><div class="gartic-ai-bots"><span>🤖 SKETCH AI</span><span>🧠 STORY AI</span><span>🎨 SKETCH AI 2</span></div></div><label class="frontier-label">最初のお題（文章）</label><textarea id="garticAiPrompt" class="frontier-textarea" maxlength="100" rows="3" placeholder="例：虹色のペンギンが月を追いかけて自転車に乗る"></textarea><div class="activity-row"><button id="garticAiRandom" class="small">🎲 お題を作る</button><button id="garticAiStart" class="primary">伝言をスタート</button></div><div class="gartic-ai-examples"><span>お題の例</span><button data-ai-example="ネコが月をチーズだと思って食べようとしている">🌙 ネコと月</button><button data-ai-example="王冠をかぶったカエルが火山から逃げている">🐸 カエルと火山</button><button data-ai-example="宇宙服を着たタコが海底でピザを焼いている">🐙 タコとピザ</button></div><p class="gartic-caption">CPUは文章中の生き物・動作・場所・道具を読み取り、キャンバス上にパーツを組み合わせて描きます。外部APIや追加アカウントは不要です。</p>');
  $('garticAiRandom').onclick=()=>{$('garticAiPrompt').value=makePrompt(game.seed++);};
  document.querySelectorAll('[data-ai-example]').forEach(b=>b.onclick=()=>{$('garticAiPrompt').value=b.dataset.aiExample;});
  $('garticAiStart').onclick=()=>{
   game.original=$('garticAiPrompt').value.trim()||makePrompt(game.seed++);
   game.seed=hash(game.original+Date.now());game.scene1=parseScene(game.original,game.seed);
   game.art1='';game.art2='';game.caption='';game.guess='';
   showAiDrawingOne();
  };
 }
 function showAiDrawingOne(){
  showPanel('🤖 SKETCH AI · 1枚目の絵','<div class="gartic-progress">STEP 1 / 4 · CPU ARTIST</div><p class="gartic-prompt">入力された文章：<b>'+esc(game.original)+'</b></p><div class="gartic-ai-art-wrap"><canvas id="garticAiCanvasOne" width="900" height="520"></canvas></div><div class="gartic-ai-agent-line"><span class="gartic-ai-pulse"></span><b>SKETCH AI</b><small>文章を解析して、主役・表情・背景・小物を描画しました</small></div><div class="activity-row"><button id="garticAiRepaint" class="small">↻ 別の構図で描く</button><button id="garticAiNextOne" class="primary">次へ：絵を読み取る</button></div>');
  game.art1=drawAiImage($('garticAiCanvasOne'),game.scene1,game.seed);
  $('garticAiRepaint').onclick=()=>{game.seed++;game.scene1=parseScene(game.original,game.seed);showAiDrawingOne();};
  $('garticAiNextOne').onclick=showAiInterpretation;
 }
 function showAiInterpretation(){
  game.caption=aiInterpret(game.scene1,game.seed+21);
  showPanel('🧠 STORY AI · 絵を文章にする','<div class="gartic-progress">STEP 2 / 4 · AI INTERPRETATION</div><p>別のCPUが、最初の絵から見えた情報だけを使って文章を作りました。</p><div class="gartic-ai-reading"><div class="gartic-ai-reading-art"><img src="'+game.art1+'" alt="最初のCPUの絵"></div><div class="gartic-ai-reading-text"><span>STORY AI の解釈</span><b>'+esc(game.caption)+'</b><small>読み取った要素：'+esc(game.scene1.subject.name)+' · '+esc(game.scene1.action.text)+' · '+esc(game.scene1.setting.name)+'</small></div></div><div class="activity-row"><button id="garticAiBackOne" class="small">戻る</button><button id="garticAiNextTwo" class="primary">次へ：もう一度描く</button></div>');
  $('garticAiBackOne').onclick=showAiDrawingOne;$('garticAiNextTwo').onclick=showAiDrawingTwo;
 }
 function showAiDrawingTwo(){
  game.scene2=parseScene(game.caption,game.seed+37);
  showPanel('🎨 SKETCH AI 2 · 2枚目の絵','<div class="gartic-progress">STEP 3 / 4 · SECOND CPU ARTIST</div><p>2人目のアーティストは、最初のお題を見ずに、解釈された文章だけを描きます。</p><div class="gartic-ai-art-wrap"><canvas id="garticAiCanvasTwo" width="900" height="520"></canvas></div><div class="gartic-ai-agent-line"><span class="gartic-ai-pulse"></span><b>SKETCH AI 2</b><small>2番目の文章から別の構図を組み立てました</small></div><div class="activity-row"><button id="garticAiBackTwo" class="small">戻る</button><button id="garticAiNextGuess" class="primary">次へ：何の絵か当てる</button></div>');
  game.art2=drawAiImage($('garticAiCanvasTwo'),game.scene2,game.seed+89);
  $('garticAiBackTwo').onclick=showAiInterpretation;$('garticAiNextGuess').onclick=showAiGuess;
 }
 function showAiGuess(){
  showPanel('🔎 YOUR TURN · 絵を当てよう','<div class="gartic-progress">STEP 4 / 4 · GUESS THE LAST DRAWING</div><p>最後の絵だけを見て、何が描かれていると思うか文章で入力してください。最初のお題は見えません。</p><div class="gartic-ai-art-wrap"><img class="gartic-ai-final-art" src="'+game.art2+'" alt="最後のCPUの絵"></div><textarea id="garticAiGuess" class="frontier-textarea" maxlength="100" rows="2" placeholder="この絵は何を描いたものだと思う？"></textarea><div class="activity-row"><button id="garticAiBackGuess" class="small">戻る</button><button id="garticAiReveal" class="primary">答え合わせ・伝言を公開</button></div>');
  $('garticAiBackGuess').onclick=showAiDrawingTwo;
  $('garticAiReveal').onclick=()=>{game.guess=$('garticAiGuess').value.trim()||'わからない';showAiReveal();};
 }
 function gradeGuess(){
  const guess=String(game.guess||'').toLowerCase(),scene=game.scene2;
  const subjectHit=scene.subject.terms.some(t=>guess.includes(t.toLowerCase()));
  const propHits=scene.props.filter(p=>p.terms.some(t=>guess.includes(t.toLowerCase()))).length;
  const actionHit=actionRules.some(a=>a.terms.some(t=>guess.includes(t))&&a.key===scene.action.key);
  const score=(subjectHit?65:0)+Math.min(2,propHits)*15+(actionHit?10:0);
  return {score:Math.min(100,score),subjectHit,propHits};
 }
 function showAiReveal(){
  const grade=gradeGuess(),result=grade.score>=75?'かなり正確！':grade.score>=50?'いい線いってる！':grade.score>=25?'惜しい！': '伝言が大きく変化！';
  showPanel('📖 TELEPHONE REVEAL · 結果発表','<div class="gartic-progress">YOUR GUESS · '+grade.score+' / 100 POINTS</div><div class="gartic-ai-result"><div class="gartic-ai-result-score"><b>'+grade.score+'</b><small>POINTS</small><strong>'+result+'</strong></div><div class="gartic-ai-result-answer"><span>最後の絵のAI判定</span><b>'+esc(game.scene2.subject.name)+'が'+esc(game.scene2.action.text)+'</b></div></div><div class="gartic-ai-chain"><article><small>1 · ORIGINAL MESSAGE / YOU</small><p>'+esc(game.original)+'</p></article><div class="gartic-ai-chain-arrow">↓</div><article><small>2 · SKETCH AI / DRAWING</small><img src="'+game.art1+'" alt="1枚目のCPUの絵"></article><div class="gartic-ai-chain-arrow">↓</div><article><small>3 · STORY AI / REINTERPRETATION</small><p>'+esc(game.caption)+'</p></article><div class="gartic-ai-chain-arrow">↓</div><article><small>4 · SKETCH AI 2 / DRAWING</small><img src="'+game.art2+'" alt="2枚目のCPUの絵"></article><div class="gartic-ai-chain-arrow">↓</div><article><small>5 · YOUR GUESS</small><p>'+esc(game.guess)+'</p></article></div><div class="activity-row"><button id="garticAiAgain" class="primary">もう一度遊ぶ</button><button id="garticAiExit" class="small">閉じる</button></div>');
  $('garticAiAgain').onclick=start;$('garticAiExit').onclick=closePanel;
 }
 start();
}

let garticRoom=null,garticRoomClockTimer=null,garticTimedOutSeq=-1;
const garticEscape=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function startGartic(){
 // Gartic Phone is a standalone party game. It must never teleport or initialize an island session.
 if(garticRoom){renderGarticRoom();return;}
 showPanel('✏ ISLAND SKETCH RELAY','<div class="gartic-mode-select"><button id="garticModeCpu" class="gartic-mode-card"><span>🤖</span><b>CPUと遊ぶ</b><small>ひとりで遊ぶ練習モード</small></button><button id="garticModeFriends" class="gartic-mode-card"><span>👥</span><b>フレンドと遊ぶ</b><small>招待を送り、同じルームでリアルタイム対戦</small></button></div><p class="gartic-caption">お題を書く → フレンドが絵を描く → 別の人が予想する。順番に伝言をつないで最後に公開！</p>');
 $('garticModeCpu').onclick=startGarticCPU;$('garticModeFriends').onclick=showGarticFriendPicker;
}
async function showGarticFriendPicker(){
 const online=window.ISLAND_ONLINE;if(!online?.user){toastMsg('フレンド戦はオンラインログイン後に使えます');return;}
 showPanel('👥 FRIEND PARTY','<p>一緒に遊ぶフレンドを1〜5人選択。招待はDMで届くので、別のサーバーにいても参加できます。</p><div id="garticFriendList" class="gartic-friend-list"><div class="frontier-empty">フレンドを読み込み中...</div></div><div class="activity-row"><button id="garticCreateRoom" class="primary" disabled>フレンドを選択してください</button><button id="garticBackMode" class="small">戻る</button></div>');
 $('garticBackMode').onclick=startGartic;const list=$('garticFriendList'),create=$('garticCreateRoom'),selected=new Set();
 try{
  const friends=await online.listGarticFriends();
  if(!friends.length){list.innerHTML='<div class="frontier-empty">承認済みフレンドがいません。フレンドを追加してからもう一度開いてね。</div>';return;}
  const drawList=()=>{
   list.innerHTML=friends.map(f=>{const name=f.display_name||f.username||'Survivor',checked=selected.has(f.id);return '<label class="gartic-friend-choice"><input type="checkbox" data-gartic-friend="'+garticEscape(f.id)+'" '+(checked?'checked':'')+'><span class="gartic-friend-avatar">'+(f.avatar_url?'<img src="'+garticEscape(f.avatar_url)+'" alt="">':'✦')+'</span><span class="gartic-friend-name"><b>'+garticEscape(name)+'</b><small>'+garticEscape(f.player_tag||'')+'</small></span><span class="gartic-friend-selected">'+(checked?'選択中':'選択')+'</span></label>';}).join('');
   list.querySelectorAll('[data-gartic-friend]').forEach(input=>input.onchange=()=>{if(input.checked){if(selected.size>=5){input.checked=false;toastMsg('フレンドは最大5人まで');return;}selected.add(input.dataset.garticFriend);}else selected.delete(input.dataset.garticFriend);drawList();});
   create.disabled=selected.size<1;create.textContent=selected.size?selected.size+'人を招待してルーム作成':'フレンドを選択してください';
  };
  drawList();
  create.onclick=async()=>{if(!selected.size)return;create.disabled=true;create.textContent='ルームを準備中...';try{await createGarticPhoneRoom(friends.filter(f=>selected.has(f.id)));}catch(e){create.disabled=false;create.textContent='招待してルーム作成';showActivityNotice(e.message||String(e),'ルーム作成エラー','error');}};
 }catch(e){list.innerHTML='<div class="frontier-empty">'+garticEscape(e.message||'フレンド一覧を取得できませんでした。')+'</div>';}
}
function newGarticRoomId(){
 if(typeof crypto!=='undefined'&&crypto.randomUUID)return crypto.randomUUID();
 return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{const r=Math.random()*16|0;return(c==='x'?r:(r&3|8)).toString(16);});
}
async function createGarticPhoneRoom(friends){
 const online=window.ISLAND_ONLINE,id=newGarticRoomId(),host=online.user,name=online.displayName||'プレイヤー';
 const result=await online.createGarticRoom(id,friends.map(f=>f.id));
 const players=[{id:host.id,name,joined:true,host:true},...friends.map(f=>({id:f.id,name:f.display_name||f.username||'フレンド',joined:false,host:false}))];
 garticRoom={id,hostId:host.id,host:true,channel:null,players,state:{roomId:id,hostId:host.id,players,phase:'lobby',turnIndex:0,turnCount:0,maxTurns:0,seq:1,history:[],currentText:'',currentDrawing:'',expiresAt:Date.now()+4*60*60*1000}};
 try{garticRoom.channel=await online.joinGarticRoom(id,handleGarticRoomEvent);await online.sendGarticRoomEvent(garticRoom.channel,{roomId:id,type:'state',state:garticRoom.state});}
 catch(e){await online.leaveGarticRoom(id,null,true).catch(()=>{});garticRoom=null;throw e;}
 renderGarticRoom();const failed=result.failed||[];toastMsg('招待を送信：'+result.sent.length+'人'+(failed.length?' / 送信失敗 '+failed.length+'人':''));
}
async function joinGarticPhoneRoom(invite){
 const online=window.ISLAND_ONLINE;if(!online?.user)throw Error('ログインが必要です。');
 if(garticRoom)await closeGarticRoom();
 const me=online.user;
 garticRoom={id:invite.roomId,hostId:invite.hostId,host:false,channel:null,players:[],state:{roomId:invite.roomId,hostId:invite.hostId,players:[],phase:'lobby',turnIndex:0,turnCount:0,maxTurns:0,seq:0,history:[],currentText:'',currentDrawing:'',expiresAt:invite.expiresAt}};
 garticRoom.channel=await online.joinGarticRoom(invite.roomId,handleGarticRoomEvent);
 await online.sendGarticRoomEvent(garticRoom.channel,{roomId:invite.roomId,type:'join',userId:me.id,name:online.displayName||'プレイヤー'});
 renderGarticRoom();
}
async function handleGarticRoomEvent(message){
 if(!garticRoom||!message||message.roomId&&message.roomId!==garticRoom.id)return;
 const senderId=message.senderId;
 if(message.type==='join'&&garticRoom.host){
  if(!senderId||message.userId!==senderId)return;
  const online=window.ISLAND_ONLINE,member=await online.isGarticRoomMember(garticRoom.id,senderId).catch(()=>false);if(!member)return;
  if(garticRoom.state.phase!=='lobby'){await sendGarticRoom({type:'late',targetId:senderId});return;}
  const players=garticRoom.state.players||[],found=players.find(p=>p.id===senderId);
  if(found){found.joined=true;found.name=String(message.name||found.name).slice(0,24);}
  else if(players.length<6)players.push({id:senderId,name:String(message.name||'フレンド').slice(0,24),joined:true,host:false});
  garticRoom.state.seq++;await broadcastGarticState();return;
 }
 if(message.type==='action'&&garticRoom.host){if(message.userId!==senderId)return;await processGarticHostAction(message);return;}
 if(message.type==='state'&&!garticRoom.host&&senderId===garticRoom.hostId&&message.state?.hostId===garticRoom.hostId){applyGarticRoomState(message.state);return;}
 if(message.type==='late'&&!garticRoom.host&&senderId===garticRoom.hostId&&message.targetId===window.ISLAND_ONLINE?.user?.id){showActivityNotice('このルームはすでにゲームが始まっています。次の部屋を作ってもらってね。');await closeGarticRoom();return;}
 if(message.type==='closed'&&!garticRoom.host&&senderId===garticRoom.hostId){showActivityNotice('ホストがGartic Phoneルームを終了しました。');await closeGarticRoom();return;}
 if(message.type==='leave'&&garticRoom.host){
  if(!senderId||message.userId!==senderId)return;
  const s=garticRoom.state,p=s.players.find(x=>x.id===senderId);if(!p||p.host)return;
  p.joined=false;
  const current=s.players[s.turnIndex];
  if(s.phase!=='lobby'&&current?.id===senderId){
   s.turnCount++;
   if(s.turnCount>=s.maxTurns)s.phase='reveal';
   else{for(let n=0;n<s.players.length;n++){s.turnIndex=(s.turnIndex+1)%s.players.length;if(s.players[s.turnIndex].joined)break;}}
  }
  if(s.phase!=='lobby'&&s.players.filter(x=>x.joined).length<2)s.phase='reveal';
  s.seq++;await broadcastGarticState();
 }
}

async function sendGarticRoom(payload){if(!garticRoom?.channel)throw Error('ルームへの接続がありません。');return window.ISLAND_ONLINE.sendGarticRoomEvent(garticRoom.channel,{roomId:garticRoom.id,...payload});}
function applyGarticRoomState(next){
 if(!garticRoom||!next||next.roomId!==garticRoom.id)return;
 if(Number(next.seq||0)<Number(garticRoom.state?.seq||0))return;
 garticRoom.state={...next};garticRoom.players=next.players||garticRoom.players;renderGarticRoom();
}
async function broadcastGarticState(){if(!garticRoom?.host)return;await sendGarticRoom({type:'state',state:garticRoom.state});}
function startGarticRoomGame(){
 if(!garticRoom?.host)return;
 const joined=(garticRoom.state.players||[]).filter(p=>p.joined);
 if(joined.length<2){toastMsg('フレンドが参加するまで待ってね');return;}
 garticRoom.state={...garticRoom.state,players:joined,phase:'write',turnIndex:0,turnCount:0,maxTurns:joined.length*2+1,turnDuration:90,turnDeadline:Date.now()+90000,seq:garticRoom.state.seq+1,history:[],currentText:'',currentDrawing:''};
 broadcastGarticState().catch(e=>showActivityNotice(e.message,'通信エラー','error'));renderGarticRoom();
}
function submitGarticRoomAction(content){
 const r=garticRoom;if(!r)return;const s=r.state,actor=s.players?.[s.turnIndex];
 if(!actor||actor.id!==window.ISLAND_ONLINE?.user?.id){toastMsg('あなたの順番ではありません');return;}
 const data={type:'action',userId:actor.id,stage:s.phase,content,expectedSeq:s.seq};
 if(r.host)processGarticHostAction(data).catch(e=>showActivityNotice(e.message,'通信エラー','error'));
 else sendGarticRoom(data).catch(e=>showActivityNotice(e.message,'通信エラー','error'));
}
function garticBlankDrawing(){
 const c=document.createElement('canvas');c.width=400;c.height=225;
 const x=c.getContext('2d');x.fillStyle='#fffaf0';x.fillRect(0,0,400,225);
 x.fillStyle='#89998e';x.font='bold 16px system-ui';x.textAlign='center';x.fillText('TIME UP',200,118);
 return c.toDataURL('image/jpeg',.38);
}
function startGarticRoomClock(){
 if(garticRoomClockTimer)clearInterval(garticRoomClockTimer);
 const tick=()=>{
  const r=garticRoom,s=r?.state;if(!s||['lobby','reveal'].includes(s.phase))return;
  const left=Math.max(0,Math.ceil((Number(s.turnDeadline||0)-Date.now())/1000));
  const clock=$('garticRoomTime'),bar=$('garticRoomTimeBar');
  if(clock)clock.textContent=left+'s';
  if(bar)bar.style.width=(Math.min(1,left/(Number(s.turnDuration)||90))*100)+'%';
  if(left<=0&&r.host&&garticTimedOutSeq!==s.seq){
   garticTimedOutSeq=s.seq;
   const actor=s.players?.[s.turnIndex];if(!actor)return;
   processGarticHostAction({userId:actor.id,stage:s.phase,content:s.phase==='draw'?garticBlankDrawing():'時間切れ。想像で補って次へ進みます。',expectedSeq:s.seq,timedOut:true})
    .catch(e=>showActivityNotice(e.message,'自動進行エラー','error'));
  }
 };
 tick();garticRoomClockTimer=setInterval(tick,250);
}
async function processGarticHostAction(action){
 const s=garticRoom?.state;if(!garticRoom?.host||!s||action.expectedSeq!==s.seq||action.stage!==s.phase)return;
 const actor=s.players?.[s.turnIndex];if(!actor||actor.id!==action.userId)return;
 const content=String(action.content||'');
 if(s.phase==='draw'){if(!content.startsWith('data:image/jpeg;base64,')||content.length>48000)throw Error('絵のデータが大きすぎます。キャンバスを消去して描き直してください。');}
 else if(!content.trim()||content.length>100)throw Error('1〜100文字で入力してください。');
 s.history=[...(s.history||[]),{stage:s.phase,content,authorId:actor.id,authorName:actor.name,timedOut:!!action.timedOut}];
 s.turnCount++;s.seq++;
 if(s.turnCount>=s.maxTurns){s.phase='reveal';s.currentText='';s.currentDrawing='';s.turnDeadline=0;}
 else{
  s.turnIndex=(s.turnIndex+1)%s.players.length;
  if(s.phase==='write'){s.phase='draw';s.currentText=content;s.currentDrawing='';}
  else if(s.phase==='draw'){s.phase='guess';s.currentDrawing=content;}
  else if(s.phase==='guess'){s.phase='draw';s.currentText=content;s.currentDrawing='';}
  s.turnDeadline=Date.now()+(Number(s.turnDuration)||90)*1000;
 }
 await broadcastGarticState();renderGarticRoom();
}
function renderGarticRoom(){
 const r=garticRoom;if(!r)return;const s=r.state,me=window.ISLAND_ONLINE?.user?.id,players=s.players||r.players||[],actor=players[s.turnIndex],isTurn=actor?.id===me,isHost=r.host;
 if(['lobby','reveal'].includes(s.phase)&&garticRoomClockTimer){clearInterval(garticRoomClockTimer);garticRoomClockTimer=null;}
 const playerHtml=players.map(p=>'<span class="gartic-room-player '+(p.joined?'joined':'waiting')+'"><i></i>'+garticEscape(p.name)+(p.host?' · HOST':p.joined?'':' · 招待中')+'</span>').join('');
 if(s.phase==='lobby'){
  showPanel('👥 GARTIC PHONE · LOBBY','<div class="gartic-progress">PRIVATE FRIEND ROOM · 最大6人</div><div class="gartic-room-player-list">'+playerHtml+'</div><p class="gartic-caption">招待したフレンドが参加するとここに表示されます。ホストが開始すると、お題・絵・予想が全員にリアルタイム共有されます。</p><div class="activity-row">'+(isHost?'<button id="garticRoomStart" class="primary" '+(players.filter(p=>p.joined).length<2?'disabled':'')+'>ゲーム開始</button>':'<span class="gartic-waiting">ホストが開始するのを待っています…</span>')+'<button id="garticRoomClose" class="small">退出</button></div>');
  $('garticRoomStart')?.addEventListener('click',startGarticRoomGame);$('garticRoomClose').onclick=()=>closePanel();return;
 }
 if(s.phase==='reveal'){
  const chain=(s.history||[]).map((h,i)=>'<div class="gartic-chain-step"><small>STEP '+(i+1)+' · '+(h.stage==='write'?'MESSAGE':h.stage==='draw'?'DRAWING':'INTERPRETATION')+'</small><b>'+garticEscape(h.authorName)+'</b>'+(h.stage==='draw'?'<img class="gartic-drawing-preview" src="'+h.content+'" alt="伝言の絵">':'<p>'+garticEscape(h.content)+'</p>')+'</div>').join('');
  showPanel('📖 TELEPHONE REVEAL','<div class="gartic-progress">ALL STEPS COMPLETE</div><div class="gartic-room-player-list">'+playerHtml+'</div><div class="gartic-chain">'+chain+'</div><div class="activity-row">'+(isHost?'<button id="garticRoomAgain" class="primary">もう一度遊ぶ</button>':'')+'<button id="garticRoomClose" class="small">退出</button></div>');
  $('garticRoomAgain')?.addEventListener('click',startGarticRoomGame);$('garticRoomClose').onclick=()=>closePanel();return;
 }
 const stageName=s.phase==='write'?'お題を入力':s.phase==='draw'?'絵を描く':'絵から予想する';
 const inputControls=!isTurn?'<div class="gartic-waiting-card">⏳ '+garticEscape(actor?.name||'次のプレイヤー')+' の番です。操作が終わると自動で更新されます。</div>':
  s.phase==='write'||s.phase==='guess'?'<textarea id="garticRoomText" maxlength="100" placeholder="'+(s.phase==='write'?'例：空飛ぶクジラがケーキを焼く':'この絵は何を表している？')+'"></textarea><button id="garticRoomSubmit" class="primary">送信する</button>':
  '<canvas id="garticRoomCanvas" width="640" height="360" aria-label="絵を描くキャンバス"></canvas><div class="gartic-toolbar"><button data-room-color="#17251f" style="background:#17251f">●</button><button data-room-color="#e56f5d" style="background:#e56f5d">●</button><button data-room-color="#e6c45c" style="background:#e6c45c">●</button><button data-room-color="#70b9ec" style="background:#70b9ec">●</button><button data-room-color="#8bcf8b" style="background:#8bcf8b">●</button><button data-room-color="#b99be8" style="background:#b99be8">●</button><label>太さ <input id="garticRoomSize" type="range" min="2" max="24" value="6"></label><button id="garticRoomEraser">消しゴム</button><button id="garticRoomUndo">↶ 戻す</button><button id="garticRoomClear">全消去</button></div><button id="garticRoomSubmit" class="primary">絵を送信する</button>';
 const content=s.phase==='write'?'':s.phase==='draw'?'<div class="gartic-prompt">お題：<b>'+garticEscape(s.currentText)+'</b></div>':'<p>前のプレイヤーの絵を見て、何を描いたのか予想してください。</p><img class="gartic-drawing-preview" src="'+s.currentDrawing+'" alt="フレンドの絵">';
 showPanel('✏ GARTIC PHONE · '+stageName,'<div class="gartic-progress">TURN '+(s.turnCount+1)+' / '+s.maxTurns+' · '+s.phase.toUpperCase()+'</div><div class="gartic-room-timer"><span>TIME LIMIT</span><b id="garticRoomTime">90s</b><i><em id="garticRoomTimeBar"></em></i></div><div class="gartic-room-player-list">'+playerHtml+'</div>'+content+'<div class="gartic-room-turn">'+(isTurn?'あなたの番です！':'次は '+garticEscape(actor?.name||'プレイヤー')+' の番です')+'</div><div class="gartic-input-area">'+inputControls+'</div><p class="gartic-caption">伝言の内容は最後まで非公開。全員の手番が終わると順番に公開されます。</p>');
 if(isTurn&&(s.phase==='write'||s.phase==='guess'))$('garticRoomSubmit').onclick=()=>submitGarticRoomAction($('garticRoomText').value.trim());
 if(isTurn&&s.phase==='draw')setupGarticRoomCanvas();
 startGarticRoomClock();
}
function setupGarticRoomCanvas(){
 const canvas=$('garticRoomCanvas');if(!canvas)return;
 const ctx=canvas.getContext('2d'),W=640,H=360,strokes=[];
 let drawing=false,current=null,color='#17251f',size=6,eraser=false;
 const point=e=>{const r=canvas.getBoundingClientRect();return{x:(e.clientX-r.left)*W/r.width,y:(e.clientY-r.top)*H/r.height};};
 const render=()=>{
  ctx.fillStyle='#fffaf0';ctx.fillRect(0,0,W,H);
  for(const st of strokes){
   if(!st.points.length)continue;
   ctx.strokeStyle=st.eraser?'#fffaf0':st.color;ctx.fillStyle=st.eraser?'#fffaf0':st.color;ctx.lineWidth=st.size;ctx.lineCap='round';ctx.lineJoin='round';ctx.beginPath();ctx.moveTo(st.points[0].x,st.points[0].y);
   if(st.points.length===1){ctx.arc(st.points[0].x,st.points[0].y,st.size/2,0,Math.PI*2);ctx.fill();}
   else{for(let i=1;i<st.points.length;i++)ctx.lineTo(st.points[i].x,st.points[i].y);ctx.stroke();}
  }
 };
 render();
 canvas.addEventListener('pointerdown',e=>{drawing=true;canvas.setPointerCapture(e.pointerId);current={color,size,eraser,points:[point(e)]};strokes.push(current);render();});
 canvas.addEventListener('pointermove',e=>{if(!drawing||!current)return;current.points.push(point(e));render();});
 const end=()=>{drawing=false;current=null;};canvas.addEventListener('pointerup',end);canvas.addEventListener('pointercancel',end);
 document.querySelectorAll('[data-room-color]').forEach(b=>b.onclick=()=>{color=b.dataset.roomColor;eraser=false;});
 $('garticRoomSize').oninput=e=>size=Number(e.target.value)||6;
 $('garticRoomEraser').onclick=()=>eraser=!eraser;
 $('garticRoomUndo').onclick=()=>{strokes.pop();render();};
 $('garticRoomClear').onclick=()=>{strokes.length=0;render();};
 $('garticRoomSubmit').onclick=()=>{const small=document.createElement('canvas');small.width=400;small.height=225;small.getContext('2d').drawImage(canvas,0,0,400,225);submitGarticRoomAction(small.toDataURL('image/jpeg',.38));};
}
async function closeGarticRoom(){
 if(garticRoomClockTimer){clearInterval(garticRoomClockTimer);garticRoomClockTimer=null;}
 const r=garticRoom;if(!r)return;garticRoom=null;
 try{if(r.host)await window.ISLAND_ONLINE.sendGarticRoomEvent(r.channel,{roomId:r.id,type:'closed'});else await window.ISLAND_ONLINE.sendGarticRoomEvent(r.channel,{roomId:r.id,type:'leave',userId:window.ISLAND_ONLINE.user.id});}catch{}
 await window.ISLAND_ONLINE.leaveGarticRoom(r.id,r.channel,!!r.host).catch(()=>{});
}
window.ISLAND_GAME_JOIN_GARTIC_ROOM=joinGarticPhoneRoom;

function startGame(k){if(k==='typing')startTyping();else if(k==='pong')startPong();else if(k==='reaction')startReaction();else if(k==='memory')startMemory();else if(k==='target')startTarget();else if(k==='coin')startCoin();}
function startTyping(){if(typing?.timer)clearInterval(typing.timer);typing={id:'typing-'+Date.now().toString(36),start:0,done:false,remote:{}};showPanel('⌨ TYPING GRAND PRIX','<p>次の文章を入力。正確さとスピードでCPUやオンライン参加者と競争。</p><div class="card"><b style="font-size:17px;line-height:1.9">'+raceText+'</b></div><textarea id="typingInput" placeholder="ここに入力…" autocomplete="off"></textarea><p id="typingStats">YOU 0 / '+raceText.length+' 文字</p><div class="activity-meter"><i id="typingBar" style="width:0%"></i></div><p id="typingCpu">CPU 0%</p><div class="activity-meter"><i id="typingCpuBar" style="width:0%;background:linear-gradient(90deg,#70a9e7,#b9d8ff)"></i></div><p id="typingResult">入力を開始すると計測します。</p><div class="activity-row"><button id="typingInvite" class="small">オンライン対戦を募集</button><button id="typingAgain" class="small">もう一度</button></div>');const input=$('typingInput');input.focus();input.oninput=()=>{if(typing.done)return;const chars=[...raceText],v=input.value,n=[...v].filter((c,i)=>c===chars[i]).length,pct=Math.min(1,n/chars.length);if(!typing.start){typing.start=performance.now();typing.timer=setInterval(()=>{if(!typing||typing.done||!$('typingCpuBar'))return;const cp=Math.min(1,(performance.now()-typing.start)/1000*2.35/raceText.length);$('typingCpu').textContent='CPU '+Math.floor(cp*100)+'%';$('typingCpuBar').style.width=(cp*100)+'%';if(cp>=1){typing.done=true;input.disabled=true;$('typingResult').textContent='CPU WINS · FINISH';}},100);}const sec=(performance.now()-typing.start)/1000,cpuPct=Math.min(1,sec*2.35/chars.length);$('typingStats').textContent='YOU '+n+' / '+chars.length+' 文字';$('typingBar').style.width=(pct*100)+'%';$('typingCpu').textContent='CPU '+Math.floor(cpuPct*100)+'%';$('typingCpuBar').style.width=(cpuPct*100)+'%';$('typingResult').textContent=Math.round(n/Math.max(.1,sec)*60)+' CPM · '+sec.toFixed(1)+'秒';window.ISLAND_ONLINE?.broadcastActivity?.({type:'typing_progress',id:typing.id,progress:pct});if(v===raceText){typing.done=true;if(typing.timer)clearInterval(typing.timer);$('typingResult').textContent=pct>=cpuPct?'🏆 YOU WIN! · '+Math.round(chars.length/Math.max(.1,sec)*60)+' CPM':'CPU WINS · '+Math.round(chars.length/Math.max(.1,sec)*60)+' CPM';award(pct>=cpuPct?5:2);}};$('typingInvite').onclick=()=>{if(!window.ISLAND_ONLINE?.isConnected)return toastMsg('オンラインサーバーに参加してから募集できます');window.ISLAND_ONLINE.broadcastActivity({type:'typing_invite',id:typing.id});toastMsg('タイピング対戦を募集しました');};$('typingAgain').onclick=startTyping;}
function startPong(){showPanel('🏓 PING PONG','<p>マウスでパドルを動かすか、↑ / ↓ キーで操作。先に5点取れば勝利。</p><canvas id="pongCanvas" width="720" height="360"></canvas><div class="activity-row"><b id="pongScore">YOU 0 — 0 CPU</b><button id="pongReset" class="small">リスタート</button></div>');const c=$('pongCanvas'),ctx=c.getContext('2d');let py=145,cy=145,b={x:360,y:180,vx:260,vy:130},score=[0,0],last=performance.now();c.onpointermove=e=>{const r=c.getBoundingClientRect();py=Math.max(0,Math.min(290,(e.clientY-r.top)/r.height*360-35));};const reset=()=>b={x:360,y:180,vx:(Math.random()<.5?-1:1)*260,vy:(Math.random()-.5)*200};$('pongReset').onclick=()=>{score=[0,0];reset();};function frame(t){if(!$('pongCanvas'))return;const dt=Math.min(.04,(t-last)/1000);last=t;if(keys.arrowup)py-=260*dt;if(keys.arrowdown)py+=260*dt;py=Math.max(0,Math.min(290,py));cy+=(b.y-35-cy)*Math.min(1,dt*3);b.x+=b.vx*dt;b.y+=b.vy*dt;if(b.y<7||b.y>353)b.vy*=-1;if(b.x<40&&b.x>20&&b.y>py&&b.y<py+70){b.vx=Math.abs(b.vx)*1.04;b.vy+=(b.y-py-35)*3;}if(b.x>680&&b.x<700&&b.y>cy&&b.y<cy+70){b.vx=-Math.abs(b.vx)*1.03;b.vy+=(b.y-cy-35)*2;}if(b.x<0){score[1]++;reset();}if(b.x>720){score[0]++;reset();}$('pongScore').textContent='YOU '+score[0]+' — '+score[1]+' CPU';ctx.clearRect(0,0,720,360);ctx.strokeStyle='#7cae9a';ctx.setLineDash([8,10]);ctx.beginPath();ctx.moveTo(360,0);ctx.lineTo(360,360);ctx.stroke();ctx.setLineDash([]);ctx.fillStyle='#d6f3dc';ctx.fillRect(24,py,12,70);ctx.fillRect(684,cy,12,70);ctx.beginPath();ctx.arc(b.x,b.y,8,0,Math.PI*2);ctx.fill();if(score[0]>=5||score[1]>=5){if(score[0]>score[1])award(6);return;}raf=requestAnimationFrame(frame);}raf=requestAnimationFrame(frame);}
function startReaction(){let stage=0,start=0,timer;showPanel('⚡ REACTION TEST','<p>STARTを押して、画面が緑色に変わった瞬間にクリック。早押しは失格。</p><button id="reactionPad" style="width:100%;height:180px;font-size:24px;background:#824a43">START</button><p id="reactionResult">準備OK？</p>');const b=$('reactionPad');b.onclick=()=>{if(stage===0){stage=1;b.textContent='WAIT...';timer=setTimeout(()=>{stage=2;start=performance.now();b.textContent='CLICK!';b.style.background='#238d62';},900+Math.random()*2600);}else if(stage===1){clearTimeout(timer);stage=0;b.textContent='TOO EARLY';b.style.background='#824a43';$('reactionResult').textContent='フライング！';}else{const ms=Math.round(performance.now()-start);stage=0;b.textContent='AGAIN';b.style.background='#824a43';$('reactionResult').textContent=ms+' ms';if(ms<450)award(ms<280?5:2);}};}
function startMemory(){let seq=[],round=1,locked=true,input=[];const colors=['#e56e62','#5fa8df','#e7c96e','#6bc38d'];showPanel('🧠 MEMORY LIGHTS','<p>光る順番を覚えて、同じ順番で押そう。</p><div class="activity-grid">'+colors.map((c,i)=>'<button data-light="'+i+'" style="height:76px;background:'+c+'">'+(i+1)+'</button>').join('')+'</div><p id="memoryStatus">ROUND 1 · START</p><button id="memoryStart">START</button>');const buttons=[...$('activityBody').querySelectorAll('[data-light]')];const flash=async i=>{buttons[i].style.filter='brightness(2.2)';await new Promise(r=>setTimeout(r,330));buttons[i].style.filter='';await new Promise(r=>setTimeout(r,130));};const play=async()=>{locked=true;input=[];$('memoryStatus').textContent='WATCH · ROUND '+round;for(const i of seq)await flash(i);locked=false;$('memoryStatus').textContent='YOUR TURN';};$('memoryStart').onclick=async()=>{seq.push(Math.floor(Math.random()*4));await play();};buttons.forEach((b,i)=>b.onclick=async()=>{if(locked||!seq.length)return;await flash(i);input.push(i);if(input[input.length-1]!==seq[input.length-1]){locked=true;$('memoryStatus').textContent='GAME OVER · ROUND '+round;if(round>=4)award(5);return;}if(input.length===seq.length){round++;$('memoryStatus').textContent='PERFECT!';setTimeout(async()=>{seq.push(Math.floor(Math.random()*4));await play();},450);}});}
function startTarget(){showPanel('🎯 TARGET RUSH','<p>15秒間、動くターゲットをクリック！</p><div id="targetField" style="height:220px;position:relative;border:1px solid #476b5d;border-radius:12px;background:#102522;overflow:hidden"><button id="targetDot" style="position:absolute;width:42px;height:42px;border-radius:50%;padding:0;background:#e9a65d">✦</button></div><p id="targetScore">SCORE 0 · 15s</p>');let score=0,left=15;const dot=$('targetDot'),field=$('targetField'),move=()=>{dot.style.left=Math.random()*(field.clientWidth-45)+'px';dot.style.top=Math.random()*(field.clientHeight-45)+'px';};dot.onclick=()=>{score++;$('targetScore').textContent='SCORE '+score+' · '+left+'s';move();};move();const timer=setInterval(()=>{left--;$('targetScore').textContent='SCORE '+score+' · '+left+'s';if(left<=0){clearInterval(timer);dot.disabled=true;if(score>=8)award(Math.min(6,Math.floor(score/3)));}},1000);}
function startCoin(){showPanel('🪙 COIN FLIP','<p>コインの表・裏を予想。正解でコイン獲得。</p><div class="activity-grid"><button class="activity-card" data-coin="表">☀ 表</button><button class="activity-card" data-coin="裏">☾ 裏</button></div><h3 id="coinResult">予想を選択</h3>');$('activityBody').querySelectorAll('[data-coin]').forEach(b=>b.onclick=()=>{const result=Math.random()<.5?'表':'裏';$('coinResult').textContent=result+'！ '+(b.dataset.coin===result?'正解 +2':'はずれ');if(b.dataset.coin===result)award(2);});}
document.addEventListener('click',e=>{if(e.target.id==='activityLayer')closePanel();});
document.addEventListener('keydown',e=>{if(['INPUT','TEXTAREA','SELECT'].includes(e.target?.tagName))return;keys[e.key.toLowerCase()]=true;if(activityOpen&&race?.started&&[' ','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key))e.preventDefault();if(activityOpen&&e.key==='Escape')closePanel();});document.addEventListener('keyup',e=>keys[e.key.toLowerCase()]=false);
window.ISLAND_GAME_TELEPORT=teleport;window.ISLAND_GAME_OPEN_ARCADE=openArcade;window.ISLAND_GAME_START_ACTIVITY=kind=>{if(kind==='race')openRace();else if(kind==='typing')startTyping();else if(kind==='gartic')startGartic();};window.ISLAND_GAME_JOIN_GARTIC_ROOM=joinGarticPhoneRoom;
})();