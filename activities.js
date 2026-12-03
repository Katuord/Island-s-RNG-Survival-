/* Island's RNG [ Survival ] · Activities v0.10.0 */
(()=>{'use strict';
const gameBridge=window.ISLAND_GAME_ACTIVITY_BRIDGE||{};
// Activities must also work from the title screen, where the island renderer may not be active.
const state=gameBridge.state||null;
const hasWorldState=()=>!!(state&&state.player);
const save=()=>gameBridge.save?.();
const updateHUD=()=>gameBridge.updateHUD?.();
const toast=message=>gameBridge.toast?.(message);
const $=id=>document.getElementById(id);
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
function showPanel(title,html,desc=''){activityOpen=true;if(hasWorldState())state.paused=true;if(hasWorldState())window.ISLAND_GAME_SET_PAUSED?.(true);layer.classList.remove('hidden');$('activityPanel').innerHTML='<div class="row"><div><div class="eyebrow">ISLAND ACTIVITIES / MULTIPLAYER</div><h2>'+title+'</h2><p>'+desc+'</p></div><button id="activityClose" class="small">✕ CLOSE</button></div><div id="activityBody">'+html+'</div>';$('activityClose').onclick=closePanel;}
function closePanel(){
 if(raf)cancelAnimationFrame(raf);raf=0;
 if(typing?.timer)clearInterval(typing.timer);
 if(race?.lobbyTimer)clearInterval(race.lobbyTimer);
 if(garticRoom)closeGarticRoom();
 if(race?.host&&!race.finished)window.ISLAND_ONLINE?.broadcastActivity?.({type:'race_cancel',id:race.id});
 else if(race&&!race.host&&!race.finished)window.ISLAND_ONLINE?.broadcastActivity?.({type:'race_leave',id:race.id});
 activityOpen=false;race=null;typing=null;layer.classList.remove('race-live','race-lobby');layer.classList.add('hidden');invite.classList.remove('show');invite.classList.add('hidden');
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
 const prompts=['虹色のペンギンが自転車に乗る','月を食べようとする巨大なネコ','海底でラーメン屋を開くロボット','空飛ぶスイカと小さな騎士','火山から逃げる王冠をかぶったカエル','雲の上で昼寝するドラゴン','宝箱を守るサメの船長','宇宙服を着たタコの探検家'];
 const guesses=[['虹色のペンギン','自転車に乗った鳥','カラフルなダチョウ','スケートするアヒル'],['月を食べるネコ','丸いチーズを持つネコ','空を飛ぶライオン','月に座るウサギ'],['海のラーメン屋','潜水艦のキッチン','魚の学校','ロボットの寿司屋'],['スイカに乗る騎士','空飛ぶボール','王冠をかぶったカメ','風船を持つ兵士'],['火山とカエル','赤い山の王様','燃える森のトカゲ','溶岩を泳ぐ魚'],['雲のベッドで寝るドラゴン','空飛ぶ恐竜','山に登るトカゲ','月で眠る怪獣'],['サメの船長','宝箱を運ぶ犬','海賊のクジラ','王冠をかぶる魚'],['宇宙タコ','宇宙船のクラゲ','ヘルメットをかぶったイカ','星を集めるエイリアン']];
 const game={phrase:'',promptIndex:0,strokes:[],lastGuess:'',drawData:''},choose=a=>a[Math.floor(Math.random()*a.length)];
 const toolbar='<div class="gartic-toolbar"><button data-gartic-color="#17251f" style="background:#17251f">●</button><button data-gartic-color="#e56f5d" style="background:#e56f5d">●</button><button data-gartic-color="#e6c45c" style="background:#e6c45c">●</button><button data-gartic-color="#70b9ec" style="background:#70b9ec">●</button><button data-gartic-color="#8bcf8b" style="background:#8bcf8b">●</button><button data-gartic-color="#b99be8" style="background:#b99be8">●</button><label>太さ <input id="garticSize" type="range" min="2" max="22" value="7"></label><button id="garticUndo">↶ 戻す</button><button id="garticClear">消去</button></div>';
 function write(){showPanel('✏ ISLAND SKETCH RELAY','<div class="gartic-progress">ROUND 1 / 4 · WRITE A SENTENCE</div><p>短いお題を書こう。次の人が絵にして、さらに別の人が解釈する「お絵かき伝言ゲーム」だよ。</p><div class="gartic-seat-row"><span>YOU</span><span>🤖 SketchBot</span><span>🖍 Pixel</span><span>🎨 Doodle</span></div><input id="garticPhrase" class="frontier-input" maxlength="70" placeholder="例：宇宙服を着たネコが温泉に入る"><div class="activity-row"><button id="garticStart" class="primary">伝言スタート</button><button id="garticRandom" class="small">お題をランダム生成</button></div><p class="gartic-caption">オリジナルの4人パーティー。CPUの予想と最後の伝言チェーンを楽しもう。</p>');$('garticRandom').onclick=()=>{$('garticPhrase').value=choose(prompts);};$('garticStart').onclick=()=>{game.phrase=$('garticPhrase').value.trim()||choose(prompts);game.promptIndex=Math.floor(Math.random()*prompts.length);draw();};}
 function draw(){
  game.strokes=[];const prompt=prompts[game.promptIndex];showPanel('🖌 DRAW THE MESSAGE','<div class="gartic-progress">ROUND 2 / 4 · DRAWING</div><p class="gartic-prompt">お題：<b>'+prompt+'</b></p><canvas id="garticCanvas" width="900" height="520" aria-label="drawing canvas"></canvas>'+toolbar+'<div class="activity-row"><button id="garticFinishDraw" class="primary">描き終わった！</button><button id="garticSkipDraw" class="small">お題を変更</button></div><p class="gartic-caption">マウス・タッチで描けるよ。線を戻す・消去・色と太さも変更できる。</p>');
  const canvas=$('garticCanvas'),ctx=canvas.getContext('2d');ctx.fillStyle='#fffaf0';ctx.fillRect(0,0,900,520);let drawing=false,current=null,color='#17251f',size=7;
  const point=e=>{const r=canvas.getBoundingClientRect();return{x:(e.clientX-r.left)*900/r.width,y:(e.clientY-r.top)*520/r.height};};
  canvas.addEventListener('pointerdown',e=>{drawing=true;canvas.setPointerCapture(e.pointerId);current={color,size,points:[point(e)]};game.strokes.push(current);});
  canvas.addEventListener('pointermove',e=>{if(!drawing||!current)return;const p=point(e);current.points.push(p);ctx.strokeStyle=current.color;ctx.lineWidth=current.size;ctx.lineCap='round';ctx.lineJoin='round';const a=current.points;ctx.beginPath();if(a.length===1){ctx.arc(p.x,p.y,size/2,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();}else{ctx.moveTo(a[a.length-2].x,a[a.length-2].y);ctx.lineTo(p.x,p.y);ctx.stroke();}});
  const end=()=>{drawing=false;current=null;};canvas.addEventListener('pointerup',end);canvas.addEventListener('pointercancel',end);document.querySelectorAll('[data-gartic-color]').forEach(b=>b.onclick=()=>color=b.dataset.garticColor);$('garticSize').oninput=e=>size=Number(e.target.value)||7;
  const redraw=()=>{ctx.fillStyle='#fffaf0';ctx.fillRect(0,0,900,520);for(const st of game.strokes){if(!st.points.length)continue;ctx.strokeStyle=st.color;ctx.lineWidth=st.size;ctx.lineCap='round';ctx.lineJoin='round';ctx.beginPath();ctx.moveTo(st.points[0].x,st.points[0].y);for(let i=1;i<st.points.length;i++)ctx.lineTo(st.points[i].x,st.points[i].y);ctx.stroke();}};
  $('garticUndo').onclick=()=>{game.strokes.pop();redraw();};$('garticClear').onclick=()=>{game.strokes=[];redraw();};$('garticSkipDraw').onclick=()=>{game.promptIndex=(game.promptIndex+1)%prompts.length;draw();};
  $('garticFinishDraw').onclick=()=>{game.drawData=canvas.toDataURL('image/png');game.lastGuess=choose(['不思議な生き物','島の伝説の怪物','お祭りのマスコット','夢で見た風景']);guess();};
 }
 function guess(){const options=guesses[game.promptIndex]||guesses[0],correct=options[0],order=[correct,...options.slice(1)].sort(()=>Math.random()-.5);showPanel('🔎 WHAT DID THEY DRAW?','<div class="gartic-progress">ROUND 3 / 4 · GUESSING</div><p>SketchBotが描いた絵を見て、元のお題を当てよう。</p><div class="gartic-cpu-doodle"><span>'+['🐧🚲','🐈🌙','🤖🍜','🍉🛡️','🐸🌋','🐉☁️','🦈👑','🐙🚀'][game.promptIndex]+'</span></div><div class="gartic-guess-grid">'+order.map((v,i)=>'<button class="activity-card" data-gartic-guess="'+i+'"><b>'+String.fromCharCode(65+i)+'. '+v+'</b></button>').join('')+'</div>');document.querySelectorAll('[data-gartic-guess]').forEach(b=>b.onclick=()=>{game.lastGuess=b.textContent.slice(3);reveal(b.textContent.includes(correct));});}
 function reveal(correct){const art=game.drawData?'<img class="gartic-drawing-preview" src="'+game.drawData+'" alt="あなたの絵">':'<div class="gartic-reveal-art">絵はありません</div>';showPanel('📖 MESSAGE REVEAL','<div class="gartic-progress">ROUND 4 / 4 · THE TELEPHONE CHAIN</div><div class="gartic-chain"><div><small>ORIGINAL MESSAGE</small><b>'+game.phrase.replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))+'</b></div><div class="gartic-chain-arrow">↓</div><div><small>DRAWING PROMPT</small><b>'+prompts[game.promptIndex]+'</b></div><div class="gartic-chain-arrow">↓</div>'+art+'<div class="gartic-chain-arrow">↓</div><div><small>CPU INTERPRETATION</small><b>'+game.lastGuess+'</b></div><div class="gartic-score">'+(correct?'🎉 正解！ +100 POINTS':'😆 伝言が変化した！')+'</div></div><div class="activity-row"><button id="garticAgain" class="primary">もう一度遊ぶ</button><button id="garticExit" class="small">閉じる</button></div>');$('garticAgain').onclick=write;$('garticExit').onclick=closePanel;}
 write();
}

let garticRoom=null;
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
 garticRoom.state={...garticRoom.state,players:joined,phase:'write',turnIndex:0,turnCount:0,maxTurns:joined.length*2+1,seq:garticRoom.state.seq+1,history:[],currentText:'',currentDrawing:''};
 broadcastGarticState().catch(e=>showActivityNotice(e.message,'通信エラー','error'));renderGarticRoom();
}
function submitGarticRoomAction(content){
 const r=garticRoom;if(!r)return;const s=r.state,actor=s.players?.[s.turnIndex];
 if(!actor||actor.id!==window.ISLAND_ONLINE?.user?.id){toastMsg('あなたの順番ではありません');return;}
 const data={type:'action',userId:actor.id,stage:s.phase,content,expectedSeq:s.seq};
 if(r.host)processGarticHostAction(data).catch(e=>showActivityNotice(e.message,'通信エラー','error'));
 else sendGarticRoom(data).catch(e=>showActivityNotice(e.message,'通信エラー','error'));
}
async function processGarticHostAction(action){
 const s=garticRoom?.state;if(!garticRoom?.host||!s||action.expectedSeq!==s.seq||action.stage!==s.phase)return;
 const actor=s.players?.[s.turnIndex];if(!actor||actor.id!==action.userId)return;
 const content=String(action.content||'');
 if(s.phase==='draw'){if(!content.startsWith('data:image/jpeg;base64,')||content.length>30000)throw Error('絵のデータが大きすぎます。キャンバスを消去して描き直してください。');}
 else if(!content.trim()||content.length>100)throw Error('1〜100文字で入力してください。');
 s.history=[...(s.history||[]),{stage:s.phase,content,authorId:actor.id,authorName:actor.name}];
 s.turnCount++;s.seq++;
 if(s.turnCount>=s.maxTurns){s.phase='reveal';s.currentText='';s.currentDrawing='';}
 else{
  s.turnIndex=(s.turnIndex+1)%s.players.length;
  if(s.phase==='write'){s.phase='draw';s.currentText=content;s.currentDrawing='';}
  else if(s.phase==='draw'){s.phase='guess';s.currentDrawing=content;}
  else if(s.phase==='guess'){s.phase='draw';s.currentText=content;s.currentDrawing='';}
 }
 await broadcastGarticState();renderGarticRoom();
}
function renderGarticRoom(){
 const r=garticRoom;if(!r)return;const s=r.state,me=window.ISLAND_ONLINE?.user?.id,players=s.players||r.players||[],actor=players[s.turnIndex],isTurn=actor?.id===me,isHost=r.host;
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
  '<canvas id="garticRoomCanvas" width="640" height="360" aria-label="絵を描くキャンバス"></canvas><div class="gartic-toolbar"><button data-room-color="#17251f" style="background:#17251f">●</button><button data-room-color="#e56f5d" style="background:#e56f5d">●</button><button data-room-color="#e6c45c" style="background:#e6c45c">●</button><button data-room-color="#70b9ec" style="background:#70b9ec">●</button><button data-room-color="#8bcf8b" style="background:#8bcf8b">●</button><label>太さ <input id="garticRoomSize" type="range" min="2" max="18" value="6"></label><button id="garticRoomClear">消去</button></div><button id="garticRoomSubmit" class="primary">絵を送信する</button>';
 const content=s.phase==='write'?'':s.phase==='draw'?'<div class="gartic-prompt">お題：<b>'+garticEscape(s.currentText)+'</b></div>':'<p>前のプレイヤーの絵を見て、何を描いたのか予想してください。</p><img class="gartic-drawing-preview" src="'+s.currentDrawing+'" alt="フレンドの絵">';
 showPanel('✏ GARTIC PHONE · '+stageName,'<div class="gartic-progress">TURN '+(s.turnCount+1)+' / '+s.maxTurns+' · '+s.phase.toUpperCase()+'</div><div class="gartic-room-player-list">'+playerHtml+'</div>'+content+'<div class="gartic-room-turn">'+(isTurn?'あなたの番です！':'次は '+garticEscape(actor?.name||'プレイヤー')+' の番です')+'</div><div class="gartic-input-area">'+inputControls+'</div><p class="gartic-caption">伝言の内容は最後まで非公開。全員の手番が終わると順番に公開されます。</p>');
 if(isTurn&&(s.phase==='write'||s.phase==='guess'))$('garticRoomSubmit').onclick=()=>submitGarticRoomAction($('garticRoomText').value.trim());
 if(isTurn&&s.phase==='draw')setupGarticRoomCanvas();
}
function setupGarticRoomCanvas(){
 const canvas=$('garticRoomCanvas');if(!canvas)return;const ctx=canvas.getContext('2d');ctx.fillStyle='#fffaf0';ctx.fillRect(0,0,640,360);let drawing=false,last=null,color='#17251f',size=6;
 const point=e=>{const r=canvas.getBoundingClientRect();return{x:(e.clientX-r.left)*640/r.width,y:(e.clientY-r.top)*360/r.height};};
 canvas.addEventListener('pointerdown',e=>{drawing=true;canvas.setPointerCapture(e.pointerId);last=point(e);ctx.fillStyle=color;ctx.beginPath();ctx.arc(last.x,last.y,size/2,0,Math.PI*2);ctx.fill();});
 canvas.addEventListener('pointermove',e=>{if(!drawing)return;const p=point(e);ctx.strokeStyle=color;ctx.lineWidth=size;ctx.lineCap='round';ctx.lineJoin='round';ctx.beginPath();ctx.moveTo(last.x,last.y);ctx.lineTo(p.x,p.y);ctx.stroke();last=p;});
 const end=()=>{drawing=false;last=null;};canvas.addEventListener('pointerup',end);canvas.addEventListener('pointercancel',end);
 document.querySelectorAll('[data-room-color]').forEach(b=>b.onclick=()=>color=b.dataset.roomColor);$('garticRoomSize').oninput=e=>size=Number(e.target.value)||6;
 $('garticRoomClear').onclick=()=>{ctx.fillStyle='#fffaf0';ctx.fillRect(0,0,640,360);};
 $('garticRoomSubmit').onclick=()=>{const small=document.createElement('canvas');small.width=320;small.height=180;small.getContext('2d').drawImage(canvas,0,0,320,180);submitGarticRoomAction(small.toDataURL('image/jpeg',.34));};
}
async function closeGarticRoom(){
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