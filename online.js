/* Island's RNG [ Survival ] · Frontier Network v0.11.1 */
(()=>{'use strict';
const $=id=>document.getElementById(id), esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const CONFIG_KEY='islandSurvivorOnlineConfig',PROFILE_KEY='islandSurvivorLocalProfile',BUCKET='profile-images';
const DEFAULT_SUPABASE={url:'https://azfwtsnjkqsodnggqtbq.supabase.co',key:'sb_publishable_g9CJS-FpvatgzUsvXHaqrQ_xm4Z1xMK'};

let sb=null,user=null,profile=null,activeServer=null,servers=[],chatChannel=null,positionTimer=null,remoteStates={},dmTarget=null,groupOpen=null,clanOpen=null,globalRealtime=null,dmRealtime=null,groupRealtime=null,clanRealtime=null,dmInboxRealtime=null,dmTypingChannel=null,groupTypingChannel=null,typingTimers={},groupInviteSelected=new Set(),groupFriendCache=[],worldEntered=false,groupInboxChannels=new Map(),pendingGarticInvite=null;
const messageSendLocks=new Set();
let chatServerOpen=null,chatChannelOpen=null,chatChannelRealtime=null;
let callSession=null,callInboxChannel=null,incomingCallInvite=null,incomingCallToast=null;
let worldChannel=null,actionChannel=null,locationChannel=null,eventChannel=null,worldSyncTimer=null,worldRevision=0,worldHostId=null,worldHost=false,worldSyncBusy=false,lastLocationRead=0,backendUrl=DEFAULT_SUPABASE.url,backendKey=DEFAULT_SUPABASE.key,authMode='username',trustDeviceSetting=localStorage.getItem('islandTrustedDevice')==='1';
const localProfile=()=>{let p;try{p=JSON.parse(localStorage.getItem(PROFILE_KEY)||'null')}catch{}if(!p){p={id:'IS-'+Math.random().toString(36).slice(2,10).toUpperCase(),username:'Survivor',bio:'',avatar_url:'',isGuest:true};localStorage.setItem(PROFILE_KEY,JSON.stringify(p));}return p;};
const setLocalProfile=p=>{localStorage.setItem(PROFILE_KEY,JSON.stringify(p));};
const currentProfile=()=>profile||localProfile();
function serverSeedFromId(id){let h=2166136261;for(const ch of String(id||''))h=Math.imul(h^ch.charCodeAt(0),16777619);return h>>>0||1;}
function setStatus(text,kind=''){const el=$('frontierStatus');if(el){el.textContent=text;el.className='frontier-pill '+(kind||'');}}
function showNotice(message,title='お知らせ',tone='info'){
 let layer=$('islandNoticeLayer');
 if(!layer){
  layer=document.createElement('div');layer.id='islandNoticeLayer';layer.className='island-notice-layer hidden';
  layer.innerHTML='<section class="island-notice-card" role="alertdialog" aria-modal="true" aria-labelledby="islandNoticeTitle" aria-describedby="islandNoticeMessage"><div class="island-notice-mark" aria-hidden="true">IR</div><div class="island-notice-copy"><div class="island-notice-kicker">ISLAND FRONTIER</div><h2 id="islandNoticeTitle">お知らせ</h2><p id="islandNoticeMessage"></p></div><button type="button" class="island-notice-close" data-notice-close>OK</button></section>';
  document.body.appendChild(layer);
  layer.addEventListener('click',e=>{if(e.target===layer||e.target.closest('[data-notice-close]'))layer.classList.add('hidden');});
  layer._escape=e=>{if(e.key==='Escape'&&!layer.classList.contains('hidden'))layer.classList.add('hidden');};
  document.addEventListener('keydown',layer._escape);
 }
 layer.dataset.tone=tone==='error'?'error':tone==='success'?'success':'info';
 $('islandNoticeTitle').textContent=String(title||'お知らせ');
 $('islandNoticeMessage').textContent=String(message??'');
 layer.classList.remove('hidden');
 layer.querySelector('[data-notice-close]')?.focus({preventScroll:true});
}
window.ISLAND_UI_ALERT=showNotice;
const DM_NOTICE_KEY='islandDmNotifications';
const dmNotificationsEnabled=()=>localStorage.getItem(DM_NOTICE_KEY)!=='0';
function renderDMNoticeSetting(){const b=$('dmNoticeToggle');if(b){b.textContent=dmNotificationsEnabled()?'通知：ON':'通知：OFF';b.classList.toggle('warning',!dmNotificationsEnabled());}}
function showDMToast(senderId,username,body){
 let el=$('islandDMToast');
 if(!el){el=document.createElement('button');el.id='islandDMToast';el.type='button';el.className='island-dm-toast';document.body.appendChild(el);}
 el.innerHTML='<span class="island-dm-toast-icon">✉</span><span><b class="island-dm-toast-title"></b><small class="island-dm-toast-body"></small></span><span class="island-dm-toast-arrow">›</span>';
 el.querySelector('.island-dm-toast-title').textContent=username+' からメッセージ';
 el.querySelector('.island-dm-toast-body').textContent=body||'添付ファイルが届きました';
 el.onclick=()=>{el.classList.remove('show');notify(()=>openDM(senderId));};
 el.classList.add('show');clearTimeout(el._hide);el._hide=setTimeout(()=>el.classList.remove('show'),10000);
}
const GARTIC_INVITE_PREFIX='[[ISLAND_GARTIC_PHONE_INVITE_V1]]';
function parseGarticInvite(body){
 const raw=String(body||'');if(!raw.startsWith(GARTIC_INVITE_PREFIX))return null;
 try{const data=JSON.parse(raw.slice(GARTIC_INVITE_PREFIX.length));if(data?.v!==1||!/^[0-9a-f-]{36}$/i.test(String(data.roomId||''))||Number(data.expiresAt||0)<Date.now())return null;return data;}catch{return null;}
}
function showGarticInviteToast(info,fromName='フレンド'){
 let box=$('islandGarticInviteToast');if(!box){box=document.createElement('section');box.id='islandGarticInviteToast';box.className='island-gartic-invite-toast';document.body.appendChild(box);}
 box.innerHTML='<div class="island-gartic-invite-mark">✏</div><div class="island-gartic-invite-copy"><b class="island-gartic-invite-title"></b><small>フレンドとお絵かき伝言ゲームを遊ぼう</small></div><button type="button" class="island-gartic-accept">参加</button><button type="button" class="island-gartic-dismiss" aria-label="閉じる">×</button>';
 box.querySelector('.island-gartic-invite-title').textContent=fromName+' から Gartic Phone の招待';
 box.querySelector('.island-gartic-accept').onclick=()=>{box.classList.remove('show');notify(()=>acceptGarticInvite(info));};
 box.querySelector('.island-gartic-dismiss').onclick=()=>box.classList.remove('show');
 box.classList.add('show');clearTimeout(box._hide);box._hide=setTimeout(()=>box.classList.remove('show'),18000);
}
async function acceptGarticInvite(info){
 if(!sb||!user)throw Error('招待に参加するにはログインしてください。');
 const {data,error}=await sb.from('gartic_room_members').select('room_id,host_id,expires_at').eq('room_id',info.roomId).eq('user_id',user.id).gt('expires_at',new Date().toISOString()).maybeSingle();
 if(error)throw error;if(!data)throw Error('この招待は終了したか、参加権限がありません。');
 const join=window.ISLAND_GAME_JOIN_GARTIC_ROOM;if(typeof join!=='function')throw Error('ガーティックフォンの画面を読み込めませんでした。ページを再読み込みしてください。');
 await join(info);
 try{localStorage.setItem('islandGarticInviteSeen:'+info.roomId,'1');}catch{}
}
async function joinPendingGarticInvite(){
 const info=pendingGarticInvite;if(!info)return;
 const join=window.ISLAND_GAME_JOIN_GARTIC_ROOM;if(typeof join!=='function')throw Error('ミニゲームの準備ができていません。');
 await join(info);pendingGarticInvite=null;
 try{localStorage.setItem('islandGarticInviteSeen:'+info.roomId,'1');}catch{}
}
async function checkPendingGarticInvites(){
 if(!sb||!user)return;
 const {data,error}=await sb.from('direct_messages').select('id,sender_id,body,created_at').eq('receiver_id',user.id).order('created_at',{ascending:false}).limit(30);
 if(error)throw error;
 for(const row of data||[]){
  const info=parseGarticInvite(row.body);if(!info)continue;
  try{if(localStorage.getItem('islandGarticInviteSeen:'+info.roomId)==='1')continue;}catch{}
  const {data:sender}=await sb.from('profiles').select('username,display_name').eq('id',row.sender_id).maybeSingle();
  showGarticInviteToast(info,sender?.display_name||sender?.username||'フレンド');break;
 }
}
async function createGarticRoom(roomId,friendIds){
 if(!sb||!user||!profile)throw Error('オンラインログインが必要です。');
 if(!/^[0-9a-f-]{36}$/i.test(String(roomId||'')))throw Error('ルームIDが正しくありません。');
 const ids=[...new Set((friendIds||[]).map(String).filter(Boolean))];
 if(ids.length<1||ids.length>5)throw Error('フレンドは1〜5人選択してください。');
 const all=await friendProfilesForGroups(),byId=new Map(all.map(p=>[p.id,p]));
 const friends=ids.map(id=>byId.get(id)).filter(Boolean);
 if(friends.length!==ids.length)throw Error('選択された中に承認済みでないフレンドがいます。フレンド一覧を更新してください。');
 const expiresAt=new Date(Date.now()+4*60*60*1000).toISOString();
 const members=[{room_id:roomId,user_id:user.id,host_id:user.id,expires_at:expiresAt},...friends.map(p=>({room_id:roomId,user_id:p.id,host_id:user.id,expires_at:expiresAt}))];
 const {error}=await sb.from('gartic_room_members').insert(members);if(error)throw error;
 const invite={v:1,roomId,hostId:user.id,hostName:profile.display_name||profile.username||'プレイヤー',hostTag:profile.player_tag||'',expiresAt:Date.parse(expiresAt)};
 const body=GARTIC_INVITE_PREFIX+JSON.stringify(invite);
 const outcomes=await Promise.all(friends.map(async friend=>{const result=await sb.from('direct_messages').insert({sender_id:user.id,receiver_id:friend.id,body,attachments:[]});return {friend,ok:!result.error,error:result.error?.message||''};}));
 const sent=outcomes.filter(x=>x.ok),failed=outcomes.filter(x=>!x.ok);
 return {roomId,expiresAt,friends,sent:sent.map(x=>x.friend),failed:failed.map(x=>({friend:x.friend,error:x.error}))};
}
async function isGarticRoomMember(roomId,memberId=user?.id){
 if(!sb||!user||!memberId)return false;
 const {data,error}=await sb.from('gartic_room_members').select('user_id').eq('room_id',roomId).eq('user_id',memberId).gt('expires_at',new Date().toISOString()).maybeSingle();
 if(error)throw error;return!!data;
}
async function joinGarticRoom(roomId,onEvent){
 if(!sb||!user)throw Error('ログインが必要です。');
 if(!await isGarticRoomMember(roomId,user.id))throw Error('このGartic Phoneルームへの参加権限がありません。');
 const channel=sb.channel('gartic:'+roomId,{config:{private:true,broadcast:{self:false,ack:true}}});
 channel.on('broadcast',{event:'game'},message=>{try{onEvent?.(message.payload||message);}catch(e){console.warn('Gartic room event:',e);}});
 return await new Promise((resolve,reject)=>{
  let settled=false;const timeout=setTimeout(()=>{if(settled)return;settled=true;sb.removeChannel(channel).catch(()=>{});reject(Error('Gartic Phoneルームへの接続がタイムアウトしました。'));},12000);
  channel.subscribe((status,error)=>{
   if(status==='SUBSCRIBED'&&!settled){settled=true;clearTimeout(timeout);resolve(channel);}
   else if(['CHANNEL_ERROR','TIMED_OUT','CLOSED'].includes(status)&&!settled){settled=true;clearTimeout(timeout);sb.removeChannel(channel).catch(()=>{});reject(error||Error('Gartic Phoneルームへ接続できませんでした。'));}
  });
 });
}
async function sendGarticRoomEvent(channel,payload){
 if(!channel)throw Error('ルーム接続がありません。');
 const safePayload={...(payload||{}),senderId:user?.id||null};
 const result=await channel.send({type:'broadcast',event:'game',payload:safePayload});
 if(result!=='ok')throw Error('ルーム通信に失敗しました（'+String(result)+'）。');
 return true;
}
async function leaveGarticRoom(roomId,channel,closeRoom=false){
 if(channel&&sb)await sb.removeChannel(channel).catch(()=>{});
 if(!sb||!user||!roomId)return;
 let q=sb.from('gartic_room_members').delete().eq('room_id',roomId);
 q=closeRoom?q.eq('host_id',user.id):q.eq('user_id',user.id);
 const {error}=await q;if(error)console.warn('Gartic room cleanup:',error.message);
}
function startDMNotifications(){
 if(!sb||!user||dmInboxRealtime)return;
 dmInboxRealtime=sb.channel('dm-inbox:'+user.id)
 .on('postgres_changes',{event:'INSERT',schema:'public',table:'direct_messages',filter:'receiver_id=eq.'+user.id},async p=>{
  if(!p.new||p.new.sender_id===user.id)return;
  const invite=parseGarticInvite(p.new.body);
  const {data}=await sb.from('profiles').select('username,display_name').eq('id',p.new.sender_id).maybeSingle();
  const senderName=data?.display_name||data?.username||'フレンド';
  if(invite){
   showGarticInviteToast(invite,senderName);
   if('Notification'in window&&Notification.permission==='granted'&&document.hidden){const n=new Notification(senderName+' から Gartic Phone の招待',{body:'参加してお絵かき伝言ゲームを遊ぼう！'});n.onclick=()=>{window.focus();showGarticInviteToast(invite,senderName);n.close();};}
   if(dmTarget?.id===p.new.sender_id&&!$('frontierUI')?.classList.contains('hidden'))loadDM().catch(console.warn);
   return;
  }
  if(dmTarget?.id===p.new.sender_id&&!$('frontierUI')?.classList.contains('hidden')){loadDM().then(()=>markDMRead(p.new.sender_id)).then(refreshDMInbox).catch(console.warn);return;}
  if(!dmNotificationsEnabled())return;
  showDMToast(p.new.sender_id,senderName,p.new.body);
  if(!$('frontierUI').classList.contains('hidden')&&document.querySelector('.frontier-page[data-page="dm"].active'))refreshDMInbox().catch(console.warn);
  if('Notification'in window&&Notification.permission==='granted'&&document.hidden){const n=new Notification(senderName+' からメッセージ',{body:p.new.body||'添付ファイルが届きました'});n.onclick=()=>{window.focus();notify(()=>openDM(p.new.sender_id));n.close();};}
 }).subscribe();
}

function toggleDMNotifications(){
 const next=!dmNotificationsEnabled();localStorage.setItem(DM_NOTICE_KEY,next?'1':'0');renderDMNoticeSetting();
 if(next&&'Notification'in window&&Notification.permission==='default')Notification.requestPermission().catch(()=>{});
 showNotice(next?'メッセージ通知をオンにしました。':'メッセージ通知をオフにしました。');
}
const GROUP_NOTICE_KEY='islandGroupNotifications';
const groupNotificationsEnabled=()=>localStorage.getItem(GROUP_NOTICE_KEY)!=='0';
function renderGroupNotificationSetting(){const b=$('groupNoticeToggle');if(b){b.textContent=groupNotificationsEnabled()?'グループ通知：ON':'グループ通知：OFF';b.classList.toggle('warning',!groupNotificationsEnabled());}}
function showGroupToast(groupId,groupName,username,body){
 let el=$('islandDMToast');if(!el){el=document.createElement('button');el.id='islandDMToast';el.type='button';el.className='island-dm-toast';document.body.appendChild(el);}
 el.innerHTML='<span class="island-dm-toast-icon">♧</span><span><b class="island-dm-toast-title"></b><small class="island-dm-toast-body"></small></span><span class="island-dm-toast-arrow">›</span>';
 el.querySelector('.island-dm-toast-title').textContent=groupName+' · '+username;el.querySelector('.island-dm-toast-body').textContent=body||'新しいメッセージが届きました';
 el.onclick=()=>{el.classList.remove('show');notify(async()=>{showUI('groups');await openGroup(groupId,groupName);});};el.classList.add('show');clearTimeout(el._hide);el._hide=setTimeout(()=>el.classList.remove('show'),11000);
}
async function syncGroupNotificationChannels(groups){
 if(!sb||!user)return;const wanted=new Map((groups||[]).map(x=>[String(x.id),x]));
 for(const [id,entry] of groupInboxChannels){if(!groupNotificationsEnabled()||!wanted.has(id)){await sb.removeChannel(entry.channel).catch(()=>{});groupInboxChannels.delete(id);}}
 if(!groupNotificationsEnabled())return;
 for(const [id,g] of wanted){if(groupInboxChannels.has(id))continue;
  const channel=sb.channel('group-inbox:'+user.id+':'+id).on('postgres_changes',{event:'INSERT',schema:'public',table:'group_messages',filter:'group_id=eq.'+id},async payload=>{
   const m=payload.new;if(!m||m.user_id===user.id)return;
   const visible=!$('frontierUI')?.classList.contains('hidden')&&document.querySelector('.frontier-page[data-page="groups"].active');
   if(groupOpen?.id===id&&visible){loadGroupChat().catch(console.warn);return;}
   const {data}=await sb.from('profiles').select('username,display_name').eq('id',m.user_id).maybeSingle(),sender=data?.display_name||data?.username||'メンバー';
   showGroupToast(id,g.name||'グループ',sender,m.body);
   if('Notification'in window&&Notification.permission==='granted'&&document.hidden){const n=new Notification((g.name||'グループ')+' · '+sender,{body:m.body||'添付ファイルが届きました'});n.onclick=()=>{window.focus();notify(async()=>{showUI('groups');await openGroup(id,g.name||'グループ');});n.close();};}
  }).subscribe();groupInboxChannels.set(id,{channel,name:g.name||'グループ'});
 }
}
function toggleGroupNotifications(){const next=!groupNotificationsEnabled();localStorage.setItem(GROUP_NOTICE_KEY,next?'1':'0');renderGroupNotificationSetting();if(next&&'Notification'in window&&Notification.permission==='default')Notification.requestPermission().catch(()=>{});refreshGroups().catch(console.warn);showNotice(next?'グループチャット通知をオンにしました。':'グループチャット通知をオフにしました。');}
async function sendOnce(key,task){const k=String(key||'chat');if(messageSendLocks.has(k))return;messageSendLocks.add(k);const actions={dm:'send-dm',group:'send-group',global:'send-global',clan:'send-clan'},type=k.split(':')[0],button=document.querySelector('[data-action="'+(actions[type]||'')+'"]');if(button)button.disabled=true;try{return await task();}finally{messageSendLocks.delete(k);if(button)button.disabled=false;}}
function notifyTyping(channel){if(channel&&user)channel.send({type:'broadcast',event:'typing',payload:{user_id:user.id,username:profile?.display_name||profile?.username||'Survivor'}}).catch(()=>{});}
function showTyping(id,name){const el=$(id);if(el)el.textContent=(name||'相手')+' が入力中…';clearTimeout(typingTimers[id]);typingTimers[id]=setTimeout(()=>{if(el)el.textContent='';},2400);}
async function signedChatMessages(rows){
 for(const m of rows||[]){m.signedAttachments=[];for(const a of (m.attachments||[])){if(!a?.path)continue;const {data,error}=await sb.storage.from('chat-media').createSignedUrl(a.path,3600);if(!error&&data?.signedUrl)m.signedAttachments.push({...a,url:data.signedUrl});}}
 return rows||[];
}
async function uploadChatFiles(inputId){
 const files=[...($(inputId)?.files||[])];
 if(files.length>6)throw Error('一度に送れるファイルは6個までです。');
 const mimeByExtension={jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',gif:'image/gif',mp4:'video/mp4',webm:'video/webm',mov:'video/quicktime'};
 const allowed=new Set(['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm','video/quicktime']);
 const out=[];
 for(const file of files){
  if(file.size>15*1024*1024)throw Error('画像・動画は1ファイル15MB以下にしてください。');
  const ext=String(file.name||'').split('.').pop().toLowerCase();
  const mime=(file.type||mimeByExtension[ext]||'').toLowerCase();
  if(!allowed.has(mime))throw Error('対応形式は JPG / PNG / WEBP / GIF / MP4 / WEBM / MOV です（ファイル形式を確認してください）。');
  const safe=String(file.name||'upload').replace(/[^\p{L}\p{N}._-]/gu,'_').slice(-70);
  const path=user.id+'/'+Date.now()+'-'+Math.random().toString(36).slice(2,8)+'-'+safe;
  const {error}=await sb.storage.from('chat-media').upload(path,file,{contentType:mime,upsert:false});
  if(error){
   if(out.length)await sb.storage.from('chat-media').remove(out.map(x=>x.path)).catch(()=>{});
   throw Error('画像・動画のアップロードに失敗しました：'+(error.message||'Storage access denied'));
  }
  out.push({path,name:file.name,mime,size:file.size});
 }
 return out;
}
function previewChatFiles(inputId,previewId){
 const input=$(inputId),box=$(previewId);if(!input||!box)return;
 for(const u of box._urls||[])URL.revokeObjectURL(u);box._urls=[];box.innerHTML='';
 for(const file of [...(input.files||[])]){
  const url=URL.createObjectURL(file);box._urls.push(url);
  const el=document.createElement(file.type.startsWith('video/')?'video':'img');el.src=url;
  if(el.tagName==='VIDEO'){el.controls=true;el.muted=true;}el.className='chat-preview-media';box.appendChild(el);
 }
}
async function friendProfilesForGroups(){
 if(groupFriendCache.length)return groupFriendCache;
 const {data,error}=await sb.from('friendships').select('requester_id,addressee_id').eq('status','accepted').or('requester_id.eq.'+user.id+',addressee_id.eq.'+user.id);
 if(error)throw error;
 const ids=[...new Set((data||[]).map(f=>f.requester_id===user.id?f.addressee_id:f.requester_id).filter(Boolean))];
 if(!ids.length){groupFriendCache=[];return [];}
 const result=await sb.from('profiles').select('id,player_tag,username,display_name,avatar_url').in('id',ids);
 if(result.error)throw result.error;groupFriendCache=result.data||[];return groupFriendCache;
}
async function searchGroupFriends(){
 const box=$('groupFriendSearch'),list=$('groupFriendResults');if(!box||!list||!sb||!user)return;
 try{
  const all=await friendProfilesForGroups(),q=box.value.trim().toLocaleLowerCase();
  const matches=all.filter(p=>!q||String(p.username||'').toLocaleLowerCase().includes(q)||String(p.display_name||'').toLocaleLowerCase().includes(q)||String(p.player_tag||'').toLocaleLowerCase().includes(q));
  list.innerHTML=matches.map(p=>{const name=p.display_name||p.username;return '<div class="frontier-listitem">'+avatarMarkup(p.avatar_url,name)+'<div class="frontier-person"><strong>'+esc(name)+'</strong><small>'+esc(p.player_tag||'')+'</small></div><button class="frontier-button '+(groupInviteSelected.has(p.id)?'primary':'')+'" data-group-friend-select="'+p.id+'">'+(groupInviteSelected.has(p.id)?'選択中':'追加')+'</button></div>';}).join('')||'<div class="frontier-empty">該当する承認済みフレンドはいません。</div>';
 }catch(e){list.innerHTML='<div class="frontier-empty">'+esc(e.message)+'</div>';}
}
async function refreshGroupMembers(){
 const box=$('groupMembers');if(!box||!groupOpen||!sb||!user)return;
 try{
  const {data,error}=await sb.from('group_members').select('user_id,role').eq('group_id',groupOpen.id).order('joined_at');if(error)throw error;
  const ids=(data||[]).map(x=>x.user_id),profiles=ids.length?await sb.from('profiles').select('id,username,display_name,avatar_url').in('id',ids):{data:[]};
  if(profiles.error)throw profiles.error;const map={};(profiles.data||[]).forEach(p=>map[p.id]=p);
  box.innerHTML='<div class="group-member-chips">'+(data||[]).map(m=>{const p=map[m.user_id]||{},name=p.display_name||p.username||'Player';return '<span class="group-member-chip">'+avatarMarkup(p.avatar_url,name)+'<b>'+esc(name)+'</b><small>'+esc(m.role)+'</small></span>';}).join('')+'</div>';
 }catch(e){box.textContent=e.message;}
}
async function addSelectedGroupMembers(){
 if(!groupOpen||!sb||!user)throw Error('グループを選択してください。');
 const selected=[...groupInviteSelected];if(!selected.length)throw Error('追加するフレンドを選択してください。');
 const present=await sb.from('group_members').select('user_id').eq('group_id',groupOpen.id);
 if(present.error)throw present.error;const existing=new Set((present.data||[]).map(x=>x.user_id));
 const rows=selected.filter(id=>!existing.has(id)).map(id=>({group_id:groupOpen.id,user_id:id,role:'member'}));
 if(!rows.length)throw Error('選択したフレンドは既にグループに参加しています。');
 const {error}=await sb.from('group_members').insert(rows);if(error)throw error;
 groupInviteSelected.clear();await searchGroupFriends();await refreshGroupMembers();showNotice('選択したフレンドをグループに追加しました。');
}
let worldRendererPromise=null;
function loadWorldRenderer(){
 if(window.ISLAND_3D?.ready&&!window.ISLAND_3D?.degraded)return Promise.resolve(window.ISLAND_3D);
 if(!worldRendererPromise)worldRendererPromise=import('./world3d.js').then(()=>{
  const api=window.ISLAND_3D;
  if(!api?.ready||api.degraded)throw new Error('Three.js 3D renderer is not ready: '+(api?.lastError||'WebGL initialization did not complete'));
  return api;
 }).catch(error=>{worldRendererPromise=null;window.ISLAND_GAME_FORCE_2D?.(error);throw error;});
 return worldRendererPromise;
}
let serverRefreshPromise=null,serverCacheAt=0;
function page(name){if(!user&&name!=='account')name='account';document.querySelectorAll('.frontier-page').forEach(p=>p.classList.toggle('active',p.dataset.page===name));const navPage=['dm','global','groups'].includes(name)?'dm':name;document.querySelectorAll('.frontier-nav').forEach(b=>b.classList.toggle('active',b.dataset.go===navPage));document.querySelectorAll('.chat-hub-tab').forEach(b=>b.classList.toggle('active',b.dataset.go===name));if(name==='servers')refreshServers();if(name==='friends')refreshFriends();if(name==='global')loadGlobalChat();if(name==='account')renderAccount();if(name==='groups'){renderGroupNotificationSetting();refreshGroups();}if(name==='chatservers')refreshChatServers();if(name==='clans')refreshClans();if(name==='dm'){renderDMNoticeSetting();refreshDMInbox().catch(console.warn);if(dmTarget)loadDM().catch(console.warn);}}
function showUI(name='home'){
 document.body.classList.remove('island-world-active','island-game-sidebar');
 $('frontierUI').classList.remove('hidden');page(name);
 $('frontierReturnGame')?.classList.toggle('hidden',!worldEntered);
 window.ISLAND_GAME_SET_MENU_ACTIVE?.(false);
 if(window.ISLAND_GAME_SET_PAUSED)window.ISLAND_GAME_SET_PAUSED(true);
}
function hideUI(){
 if(!sb||!user||!activeServer){showUI('account');return;}worldEntered=true;document.body.classList.add('island-world-active');$('frontierReturnGame')?.classList.add('hidden');$('frontierUI').classList.add('hidden');
 window.ISLAND_GAME_SET_TAB?.('world');window.ISLAND_GAME_SET_MENU_ACTIVE?.(true);window.ISLAND_GAME_SET_PAUSED?.(false);
 let warned=false;const check=()=>{if(!document.body.classList.contains('island-world-active'))return;window.ISLAND_GAME_RESIZE?.();window.ISLAND_3D?.resize?.();if(window.ISLAND_3D?.hasRendered||window.ISLAND_3D?.degraded)return;if(performance.now()-window.__island3DBootAt>18000&&!warned){warned=true;showNotice('3Dワールドの初期描画に時間がかかっています。3D表示のまま再試行しています。','3Dワールド');}requestAnimationFrame(check);};
 window.__island3DBootAt=performance.now();requestAnimationFrame(()=>requestAnimationFrame(check));
}

function loading(label='PREPARING YOUR FRONTIER',callback){
 const l=$('frontierLoading'),bar=$('frontierProgressBar'),txt=$('frontierLoadingText');
 txt.textContent=label;l.classList.remove('hidden');bar.style.width='0%';
 return new Promise(resolve=>{
  let n=0,finished=false;
  const tick=()=>{
   n=Math.min(100,n+Math.ceil(Math.random()*19+7));bar.style.width=n+'%';
   if(n<100){setTimeout(tick,75);return;}
   if(finished)return;finished=true;
   Promise.resolve().then(()=>callback?.()).then(()=>{
    l.classList.add('hidden');resolve(true);
   }).catch(error=>{
    l.classList.add('hidden');showUI('servers');showNotice(error?.message||String(error),'起動エラー','error');resolve(false);
   });
  };tick();
 });
}
function validHttpsURL(raw){try{const u=new URL(raw);return u.protocol==='https:'?u.href:'';}catch{return '';}}
function avatarMarkup(url,name,size='sm'){const safe=(url&&/^(https:\/\/|data:image\/(png|jpeg|webp);base64,)/i.test(url))?esc(url):'';return `<div class="frontier-avatar ${size}">${safe?`<img src="${safe}" alt="${esc(name||'Player')}" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove();this.parentElement.classList.add('no-image')">`:''}<span>${esc((name||'S').trim().slice(0,1).toUpperCase()||'S')}</span></div>`;}
function renderAccount(){
 const p=currentProfile(),url=p.avatar_url||'',displayName=p.display_name||p.username||'Survivor';
 const shell=document.querySelector('.frontier-shell');if(shell)shell.classList.toggle('auth-mode',!user);
 $('accountName').textContent=displayName;$('accountTag').textContent=p.player_tag||p.id||'GUEST';
 $('accountType').textContent=user?'CONNECTED ACCOUNT':'NOT SIGNED IN';
 $('accountEmail').textContent=user?(user.user_metadata?.login_mode==='username'?'LOGIN USERNAME · '+(p.username||''):'EMAIL · '+(user.email||'')):'ログインしていません';
 $('accountConnectState').textContent=sb?'ONLINE BACKEND CONNECTED':'ONLINE BACKEND NOT CONFIGURED';
 $('accountConnectState').className='frontier-pill '+(sb?'':'warning');
 if($('profileDisplayName'))$('profileDisplayName').value=displayName;
 if($('profileBio'))$('profileBio').value=p.bio||'';
 if($('loginUsernameCurrent'))$('loginUsernameCurrent').textContent=p.username||'未設定';if($('loginUsernameEditor'))$('loginUsernameEditor').hidden=!user||user.user_metadata?.login_mode!=='username';
 if($('avatarUrl'))$('avatarUrl').value=(url.startsWith('data:')?'':url);
 const img=$('accountAvatarImage'),fallback=$('accountAvatarFallback');
 img.onerror=()=>{img.hidden=true;fallback.hidden=false;};
 if(url){img.src=url;img.hidden=false;fallback.hidden=true;}
 else{img.removeAttribute('src');img.hidden=true;fallback.hidden=false;fallback.textContent=(displayName||'S').slice(0,1).toUpperCase();}
 const cfg=(()=>{try{return JSON.parse(localStorage.getItem(CONFIG_KEY)||'{}')}catch{return {}}})();
 $('supabaseUrl').value=cfg.url||DEFAULT_SUPABASE.url;$('supabaseAnon').value=cfg.key||DEFAULT_SUPABASE.key;
 $('accountAuthForm').hidden=!!user;const profileCard=$('profileEditor'),accountCard=document.querySelector('.account-card');
 if(profileCard)profileCard.hidden=!user;if(accountCard)accountCard.hidden=!user;
}
async function loadScript(){if(window.supabase?.createClient)return;await new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';s.onload=resolve;s.onerror=()=>reject(new Error('Supabase SDKを読み込めません。ネット接続を確認してください。'));document.head.appendChild(s);});}
function authStorage(){return{getItem:key=>{const primary=trustDeviceSetting?localStorage:sessionStorage,secondary=trustDeviceSetting?sessionStorage:localStorage;return primary.getItem(key)??secondary.getItem(key);},setItem:(key,value)=>{const primary=trustDeviceSetting?localStorage:sessionStorage,secondary=trustDeviceSetting?sessionStorage:localStorage;primary.setItem(key,value);secondary.removeItem(key);},removeItem:key=>{localStorage.removeItem(key);sessionStorage.removeItem(key);}};}
function migrateAuthStorage(){const keys=new Set([...Object.keys(localStorage),...Object.keys(sessionStorage)].filter(k=>/^sb-.+-auth-token$/.test(k)));for(const key of keys){const value=localStorage.getItem(key)||sessionStorage.getItem(key);if(value){(trustDeviceSetting?localStorage:sessionStorage).setItem(key,value);(trustDeviceSetting?sessionStorage:localStorage).removeItem(key);}}}
function setTrustDevice(checked){trustDeviceSetting=!!checked;localStorage.setItem('islandTrustedDevice',trustDeviceSetting?'1':'0');migrateAuthStorage();}
async function connectBackend(url,key){url=url.trim();key=key.trim();if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url)||key.length<30)throw new Error('Supabase Project URL と anon/publishable key を確認してください。');backendUrl=url;backendKey=key;localStorage.setItem(CONFIG_KEY,JSON.stringify({url,key}));trustDeviceSetting=$('authTrustDevice')?$('authTrustDevice').checked:localStorage.getItem('islandTrustedDevice')==='1';localStorage.setItem('islandTrustedDevice',trustDeviceSetting?'1':'0');migrateAuthStorage();await loadScript();sb=window.supabase.createClient(url,key,{auth:{storage:authStorage(),persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});const {data,error}=await sb.auth.getSession();if(error)throw error;user=data.session?.user||null;if(user)await afterAuth();sb.auth.onAuthStateChange((_event,session)=>{user=session?.user||null;setTimeout(()=>{if(user)afterAuth();else{profile=null;activeServer=null;renderAccount();}},0);});setStatus(user?'ONLINE · SIGNED IN':'BACKEND READY · SIGN IN');renderAccount();return true;}
function setAuthMode(mode){authMode=mode==='email'?'email':'username';document.querySelectorAll('[data-auth-mode]').forEach(b=>b.classList.toggle('active',b.dataset.authMode===authMode));$('authEmailField').hidden=authMode!=='email';$('authResetButton').hidden=authMode!=='email';$('authIdentityLabel').textContent=authMode==='email'?'新規登録時の表示名':'ユーザー名（3〜20文字）';$('authUsername').placeholder=authMode==='email'?'Survivor':'YourPlayerName';$('authUsername').autocomplete=authMode==='email'?'nickname':'username';$('authHelpText').textContent=authMode==='email'?'メール認証を使ってアカウントを作成・ログインします。':'ユーザー名とパスワードだけで登録・ログインできます。メールアドレスは不要です。';} 
async function usernameAuth(action){if(!sb)throw Error('接続設定を確認してください。');const username=$('authUsername').value.trim(),password=$('authPassword').value;if(!username||!password)throw Error('ユーザー名とパスワードを入力してください。');setTrustDevice($('authTrustDevice')?.checked??true);const response=await fetch(backendUrl+'/functions/v1/username-auth',{method:'POST',headers:{'Content-Type':'application/json','apikey':backendKey},body:JSON.stringify({action,username,password}),credentials:'omit'});const result=await response.json().catch(()=>({}));if(!response.ok)throw new Error(result.error||'ユーザー名ログインに失敗しました。');const {data,error}=await sb.auth.setSession({access_token:result.session.access_token,refresh_token:result.session.refresh_token});if(error)throw error;user=data.user||result.session.user;await afterAuth();page('servers');showNotice(action==='signup'?'アカウントを作成しました！サーバーを選択して出発できます。':'ログインしました。サーバーを選択してください。');}

async function afterAuth(){
 if(!sb||!user)return;
 try{
  const meta=user.user_metadata||{},fallback='Survivor-'+user.id.slice(0,5);
  let {data,error}=await sb.from('profiles').select('*').eq('id',user.id).maybeSingle();
  if(error)throw error;
  if(!data){
   const initialName=meta.username||fallback;
   const ins=await sb.from('profiles').insert({id:user.id,username:initialName,display_name:meta.display_name||initialName});
   if(ins.error)throw ins.error;
   ({data,error}=await sb.from('profiles').select('*').eq('id',user.id).single());if(error)throw error;
  }
  profile=data;
  let resumeServer=null;
  if(profile.active_server_id){
   const {data:server,error:serverError}=await sb.from('game_servers').select('*').eq('id',profile.active_server_id).maybeSingle();
   if(serverError)throw serverError;
   if(server&&(!activeServer||activeServer.id!==server.id)){
    const joined=await sb.rpc('join_game_server',{p_server_id:server.id});
    if(joined.error){console.warn('server resume:',joined.error.message);activeServer=null;}
    else{activeServer=server;resumeServer=server;}
   }
  }else if(!activeServer){activeServer=null;}
  // Load cloud/local progress before the world-sync host is allowed to publish a snapshot.
  await pullCloudSave();
  if(resumeServer){
   window.ISLAND_GAME_SET_WORLD_SEED?.(serverSeedFromId(resumeServer.id));
   await openServerChannel();
  }
  startDMNotifications();startCallInbox();renderDMNoticeSetting();renderGroupNotificationSetting();refreshGroups().catch(console.warn);refreshChatServers().catch(console.warn);checkPendingGarticInvites().catch(console.warn);renderAccount();refreshServers();setStatus('ONLINE · '+(profile.display_name||profile.username||'SURVIVOR'));
 }catch(e){console.warn(e);setStatus('CONNECTED · SETUP REQUIRED','warning');renderAccount();}
}

async function signUp(){if(!sb)throw Error('接続設定を確認してください。');setTrustDevice($('authTrustDevice')?.checked??true);if(authMode==='username'){await usernameAuth('signup');return;}const email=$('authEmail').value.trim(),password=$('authPassword').value,username=$('authUsername').value.trim()||'Survivor';if(!email||password.length<8)throw Error('メールアドレスと8文字以上のパスワードを入力してください。');const {data,error}=await sb.auth.signUp({email,password,options:{data:{username},emailRedirectTo:location.origin+location.pathname}});if(error)throw error;if(data.session){user=data.user;await afterAuth();page('servers');showNotice('アカウントを作成しました！サーバーを選択して出発できます。');}else showNotice('確認メールを送信しました。メール内のリンクから認証してください。');}
async function signIn(){if(!sb)throw Error('接続設定を確認してください。');setTrustDevice($('authTrustDevice')?.checked??true);if(authMode==='username'){await usernameAuth('login');return;}const {data,error}=await sb.auth.signInWithPassword({email:$('authEmail').value.trim(),password:$('authPassword').value});if(error)throw error;user=data.user;await afterAuth();page('servers');}
async function resetPassword(){if(!sb)throw Error('接続設定を確認してください。');const email=$('authEmail').value.trim();if(!email)throw Error('先にメールアドレスを入力してください。');const {error}=await sb.auth.resetPasswordForEmail(email,{redirectTo:location.origin+location.pathname});if(error)throw error;showNotice('パスワード再設定メールを送信しました。');}
async function signOut(){
if(positionTimer){clearInterval(positionTimer);positionTimer=null;}
if(worldSyncTimer){clearInterval(worldSyncTimer);worldSyncTimer=null;}if(callSession)await closeCallSession(false);if(callInboxChannel&&sb){await sb.removeChannel(callInboxChannel).catch(()=>{});callInboxChannel=null;}closeIncomingCallToast();if(chatChannelRealtime&&sb){await sb.removeChannel(chatChannelRealtime).catch(()=>{});chatChannelRealtime=null;}chatServerOpen=null;chatChannelOpen=null;
if(sb&&activeServer){try{await sb.rpc('leave_game_server');}catch(e){console.debug('leave server:',e?.message||e);}}
if(sb){for(const ch of [chatChannel,worldChannel,actionChannel,locationChannel,eventChannel,globalRealtime,dmRealtime,groupRealtime,clanRealtime,dmInboxRealtime,dmTypingChannel,groupTypingChannel])if(ch)await sb.removeChannel(ch);}
chatChannel=worldChannel=actionChannel=locationChannel=eventChannel=globalRealtime=dmRealtime=groupRealtime=clanRealtime=dmInboxRealtime=dmTypingChannel=groupTypingChannel=null;groupFriendCache=[];groupInviteSelected.clear();
worldHost=false;worldHostId=null;worldRevision=0;remoteStates={};window.ISLAND_GAME_SET_REMOTE_PLAYERS?.([]);
if(sb){const {error}=await sb.auth.signOut();if(error)throw error;}
user=null;profile=null;activeServer=null;dmTarget=null;groupOpen=null;clanOpen=null;renderAccount();setStatus('SIGNED OUT','warning');}
async function saveProfile(){
 const p=currentProfile(),displayName=$('profileDisplayName').value.trim(),bio=$('profileBio').value.trim();
 if(displayName.length<1||displayName.length>24)throw Error('表示名は1〜24文字で入力してください。');
 if(bio.length>160)throw Error('自己紹介は160文字以内にしてください。');
 if(sb&&user){
  const {error}=await sb.from('profiles').update({display_name:displayName,bio,updated_at:new Date().toISOString()}).eq('id',user.id);
  if(error)throw error;profile={...profile,display_name:displayName,bio};
 }else{setLocalProfile({...p,display_name:displayName,bio});profile=null;}
 renderAccount();setStatus('PROFILE SAVED');
}
async function changeLoginUsername(){
 if(!sb||!user||!profile)throw Error('ログインが必要です。');
 const newUsername=$('loginUsernameNew').value.trim(),password=$('loginUsernamePassword').value;
 if(!/^[\p{L}\p{N}_-]{3,20}$/u.test(newUsername))throw Error('新しいusernameは日本語・英数字・_・- の3〜20文字にしてください。');
 if(password.length<8)throw Error('現在のパスワードを入力してください。');
 if(!$('loginUsernameWarningRead').checked)throw Error('username変更の警告を確認してチェックしてください。');
 if(newUsername.normalize('NFC').toLocaleLowerCase('en-US')===String(profile.username||'').normalize('NFC').toLocaleLowerCase('en-US'))throw Error('現在と同じusernameです。');
 const response=await fetch(backendUrl+'/functions/v1/username-auth',{
  method:'POST',headers:{'Content-Type':'application/json','apikey':backendKey},
  body:JSON.stringify({action:'change_username',username:profile.username,password,new_username:newUsername}),credentials:'omit'
 });
 const result=await response.json().catch(()=>({}));
 if(!response.ok)throw new Error(result.error||'usernameを変更できませんでした。');
 if(result.reauthentication_required){await signOut();showNotice('usernameは変更されました。セキュリティのため、次回は新しいusernameでログインしてください。','再ログインが必要です','success');page('account');return;}
 if(result.session?.access_token&&result.session?.refresh_token){
  const {data,error}=await sb.auth.setSession({access_token:result.session.access_token,refresh_token:result.session.refresh_token});
  if(error)throw error;if(data.user)user=data.user;
 }
 profile={...profile,username:result.username||newUsername};
 $('loginUsernameNew').value='';$('loginUsernamePassword').value='';$('loginUsernameWarningRead').checked=false;
 renderAccount();showNotice('ログインusernameを変更しました。次回から「'+profile.username+'」でログインしてください。','変更完了','success');
}
async function removeOldAvatar(oldPath){if(sb&&user&&oldPath&&oldPath.startsWith(user.id+'/')){const {error}=await sb.storage.from(BUCKET).remove([oldPath]);if(error)console.warn('old avatar cleanup:',error.message);}}
async function saveAvatarURL(){const raw=$('avatarUrl').value.trim(),url=validHttpsURL(raw);if(!url)throw Error('https:// から始まる画像URLを入力してください。');const oldPath=profile?.avatar_path;if(sb&&user){const {error}=await sb.from('profiles').update({avatar_url:url,avatar_path:null,updated_at:new Date().toISOString()}).eq('id',user.id);if(error)throw error;profile={...profile,avatar_url:url,avatar_path:null};await removeOldAvatar(oldPath);}else{const p=localProfile();setLocalProfile({...p,avatar_url:url});}renderAccount();setStatus('AVATAR URL SAVED');}
function readAsDataURL(blob){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result));r.onerror=()=>reject(new Error('画像を読み込めませんでした。'));r.readAsDataURL(blob);});}
async function optimizeImage(file){if(!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error('PNG / JPG / WEBP画像を選択してください。');if(file.size>4*1024*1024)throw Error('画像は4MB以下にしてください。');const bmp=await createImageBitmap(file),scale=Math.min(1,512/Math.max(bmp.width,bmp.height)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bmp.width*scale));canvas.height=Math.max(1,Math.round(bmp.height*scale));const ctx=canvas.getContext('2d');ctx.drawImage(bmp,0,0,canvas.width,canvas.height);bmp.close?.();return await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('画像の変換に失敗しました。')),'image/webp',.86));}
async function uploadAvatar(){const file=$('avatarFile').files?.[0];if(!file)throw Error('画像ファイルを選択してください。');const blob=await optimizeImage(file);if(sb&&user){const oldPath=profile?.avatar_path,path=`${user.id}/avatar-${Date.now()}.webp`;const {error:upErr}=await sb.storage.from(BUCKET).upload(path,blob,{contentType:'image/webp',cacheControl:'3600',upsert:true});if(upErr)throw upErr;const {data}=sb.storage.from(BUCKET).getPublicUrl(path);const url=data.publicUrl;const {error}=await sb.from('profiles').update({avatar_url:url,avatar_path:path,updated_at:new Date().toISOString()}).eq('id',user.id);if(error){await sb.storage.from(BUCKET).remove([path]);throw error;}profile={...profile,avatar_url:url,avatar_path:path};await removeOldAvatar(oldPath);}else{const data=await readAsDataURL(blob),p=localProfile();setLocalProfile({...p,avatar_url:data});}renderAccount();$('avatarFile').value='';setStatus('AVATAR IMAGE SAVED');}
async function clearAvatar(){if(sb&&user){const oldPath=profile?.avatar_path;const {error}=await sb.from('profiles').update({avatar_url:null,avatar_path:null,updated_at:new Date().toISOString()}).eq('id',user.id);if(error)throw error;profile={...profile,avatar_url:null,avatar_path:null};await removeOldAvatar(oldPath);}else{const p=localProfile();setLocalProfile({...p,avatar_url:''});}renderAccount();}
async function refreshServers(force=false){
 const target=$('serverList');if(!target)return;
 if(!sb||!user){servers=[];target.innerHTML='<div class="frontier-empty">サーバーへ接続するには、先にアカウントへログインしてください。<br><button class="frontier-button primary" data-go="account">ログイン画面へ</button></div>';$('serverHeaderNote').textContent='ACCOUNT REQUIRED · ログイン後に稼働中のサーバー一覧を表示します。';return;}
 if(!force&&serverRefreshPromise)return serverRefreshPromise;
 if(!force&&serverCacheAt&&Date.now()-serverCacheAt<15000){target.innerHTML=servers.length?servers.map(s=>serverHTML(s)).join(''):'<div class="frontier-empty">現在公開サーバーがありません。管理者がサーバーを登録するまで参加できません。</div>';return;}
 const task=(async()=>{try{
  target.setAttribute('aria-busy','true');
  const {data,error}=await sb.from('game_servers').select('id,name,region,mode,max_players,sort_order').eq('is_public',true).order('sort_order');
  if(error)throw error;
  const ids=(data||[]).map(s=>s.id);let counts={};
  if(ids.length){const r=await sb.from('server_members').select('server_id').in('server_id',ids).gt('last_seen',new Date(Date.now()-90000).toISOString());if(r.error)throw r.error;(r.data||[]).forEach(m=>counts[m.server_id]=(counts[m.server_id]||0)+1);}
  servers=(data||[]).map(s=>({...s,online:counts[s.id]||0}));serverCacheAt=Date.now();
  target.innerHTML=servers.length?servers.map(s=>serverHTML(s)).join(''):'<div class="frontier-empty">現在公開サーバーがありません。管理者がサーバーを登録するまで参加できません。</div>';
  $('serverHeaderNote').textContent='LIVE DIRECTORY · 90秒以内に応答したプレイヤー数';
 }catch(e){target.innerHTML='<div class="frontier-empty">サーバー一覧を取得できません。<br>'+esc(e.message)+'</div>';showNotice('サーバー一覧を取得できませんでした。通信状態を確認してください。','接続エラー','error');}
 finally{target.removeAttribute('aria-busy');}})();
 serverRefreshPromise=task;try{return await task;}finally{serverRefreshPromise=null;}
}
function serverHTML(s){const count=s.online,cap=s.max_players||30;return `<div class="frontier-card server-live-card"><div class="frontier-row" style="justify-content:space-between"><span class="frontier-pill"><i class="frontier-online-dot"></i> LIVE SERVER</span><span class="meta">${esc(s.region||'REGION')}</span></div><h3 style="margin-top:11px">${esc(s.name)}</h3><p>${esc(s.mode||'SURVIVAL')} · ${count??0}/${cap} PLAYERS</p><div class="card-actions"><button class="frontier-button primary" data-join="${esc(s.id)}">サーバーに参加</button></div></div>`;}
let serverJoinPromise=null;
async function joinServer(id){
 if(serverJoinPromise)return serverJoinPromise;
 if(!sb||!user)throw Error('ログインが必要です。ゲスト／デモ参加は無効になっています。');
 if(String(id).startsWith('preview-'))throw Error('デモサーバーは利用できません。');
 const server=servers.find(v=>v.id===id);
 if(!server)throw Error('稼働中のサーバーが見つかりません。サーバー一覧を更新してください。');
 serverJoinPromise=(async()=>{
  try{
   return await loading('CONNECTING TO '+String(server.name||'SERVER').toUpperCase(),async()=>{
    try{
     const {error}=await sb.rpc('join_game_server',{p_server_id:id});
     if(error)throw error;
     activeServer=server;
     if(profile)profile={...profile,active_server_id:id};
     worldHost=false;worldHostId=null;worldRevision=0;remoteStates={};
     window.ISLAND_GAME_SET_REMOTE_PLAYERS?.([]);
     window.ISLAND_GAME_SET_WORLD_SEED?.(serverSeedFromId(server.id));
     $('selectedServerName').textContent=server.name;
     try{await loadWorldRenderer();}
     catch(error){console.warn('3D renderer unavailable; keeping playable fallback:',error);showNotice('3D描画を初期化できなかったため、2Dワールドで起動します。','グラフィック通知','error');}
     await openServerChannel();
     window.ISLAND_GAME_SET_TAB?.('world');
     hideUI();
    }catch(error){
     if(positionTimer){clearInterval(positionTimer);positionTimer=null;}
     if(worldSyncTimer){clearInterval(worldSyncTimer);worldSyncTimer=null;}
     for(const ch of [chatChannel,worldChannel,actionChannel,locationChannel,eventChannel]){
      if(ch)try{await sb.removeChannel(ch);}catch(cleanupError){console.warn('server channel cleanup:',cleanupError);}
     }
     chatChannel=worldChannel=actionChannel=locationChannel=eventChannel=null;
     activeServer=null;worldHost=false;worldHostId=null;worldRevision=0;remoteStates={};
     window.ISLAND_GAME_SET_REMOTE_PLAYERS?.([]);
     try{await sb.rpc('leave_game_server');}catch(leaveError){console.warn('server leave rollback:',leaveError?.message||leaveError);}
     throw error;
    }
   });
  }finally{serverJoinPromise=null;}
 })();
 return serverJoinPromise;
}
async function openServerChannel(){
 if(!sb||!user||!activeServer)throw new Error('サーバー情報を確認できません。');
 if(positionTimer){clearInterval(positionTimer);positionTimer=null;}
 if(worldSyncTimer){clearInterval(worldSyncTimer);worldSyncTimer=null;}
 for(const ch of [chatChannel,worldChannel,actionChannel,locationChannel,eventChannel])if(ch)try{await sb.removeChannel(ch);}catch(e){console.warn('old channel cleanup:',e);}
 chatChannel=worldChannel=actionChannel=locationChannel=eventChannel=null;
 worldHost=false;worldRevision=0;worldHostId=null;remoteStates={};lastLocationRead=0;
 window.ISLAND_GAME_SET_REMOTE_PLAYERS?.([]);
 const serverId=activeServer.id;
 const channel=sb.channel('world:'+serverId,{config:{broadcast:{ack:true,self:false},presence:{key:user.id}}});
 chatChannel=channel;
 channel.on('broadcast',{event:'activity'},({payload})=>{if(payload&&payload.user_id!==user?.id)window.ISLAND_GAME_ACTIVITY_EVENT?.(payload);});
 channel.on('presence',{event:'sync'},()=>{
  if(activeServer?.id!==serverId)return;
  const count=Object.keys(channel.presenceState()).length;
  const el=$('frontierStatus');if(el)el.title='このサーバーの接続中プレイヤー: '+count;
  readServerLocations().catch(console.warn);
 });
 return await new Promise((resolve,reject)=>{
  let done=false;
  const cleanup=()=>{
   if(positionTimer){clearInterval(positionTimer);positionTimer=null;}
   if(chatChannel===channel)chatChannel=null;
   Promise.resolve(sb.removeChannel(channel)).catch(e=>console.warn('failed channel cleanup:',e));
  };
  const finish=(error,value)=>{
   if(done)return;done=true;clearTimeout(timeout);
   if(error){cleanup();reject(error);}else resolve(value);
  };
  const timeout=setTimeout(()=>finish(new Error('サーバー接続が15秒以内に完了しませんでした。サーバー一覧へ戻ります。')),15000);
  channel.subscribe(async status=>{
   if(status==='SUBSCRIBED'&&!done){
    try{
     if(activeServer?.id!==serverId)throw new Error('参加先サーバーが変更されました。');
     await channel.track({user_id:user.id,username:profile?.display_name||profile?.username||'Survivor',avatar_url:profile?.avatar_url||'',joined_at:new Date().toISOString()});
     if(done||activeServer?.id!==serverId)return;
     if(positionTimer)clearInterval(positionTimer);
     positionTimer=setInterval(async()=>{
      if(!chatChannel||chatChannel!==channel||!activeServer||activeServer.id!==serverId)return;
      const pos=window.ISLAND_GAME_GET_NETWORK_STATE?.();if(!pos)return;
      try{
       const {error}=await sb.rpc('update_server_player_location',{p_x:pos.x,p_y:pos.y,p_hp:pos.hp,p_level:pos.level});
       if(error)throw error;
       if(worldHost&&Date.now()-lastLocationRead>2500){lastLocationRead=Date.now();readServerLocations().catch(console.warn);}
      }catch(e){console.debug('position sync:',e?.message||e);}
     },1200);
     startWorldSync(serverId);
     finish(null,true);
    }catch(error){finish(error);}
   }else if(!done&&(status==='CHANNEL_ERROR'||status==='TIMED_OUT'||status==='CLOSED')){
    finish(new Error('サーバーへのリアルタイム接続に失敗しました。通信状態を確認して再参加してください。'));
   }
  });
 });
}
async function readServerLocations(){if(!sb||!user||!activeServer)return;const {data,error}=await sb.from('server_player_locations').select('user_id,x,y,hp,level,updated_at').eq('server_id',activeServer.id).gt('updated_at',new Date(Date.now()-12000).toISOString());if(error)throw error;const rows=(data||[]).filter(r=>r.user_id!==user.id);const ids=rows.map(r=>r.user_id),profileMap={};if(ids.length){const result=await sb.from('profiles').select('id,username,display_name,avatar_url').in('id',ids);if(!result.error)(result.data||[]).forEach(p=>profileMap[p.id]=p);}const next={};for(const r of rows){const p=profileMap[r.user_id]||{};next[r.user_id]={user_id:r.user_id,x:Number(r.x),y:Number(r.y),hp:Number(r.hp),level:Number(r.level),username:p.display_name||p.username||'Survivor',avatar_url:p.avatar_url||'',lastSeen:new Date(r.updated_at).getTime()};}remoteStates=next;renderRemotePlayers();}
async function handleWorldActionRow(row){if(!worldHost||!sb||!user||!activeServer||!row?.id||row.server_id!==activeServer.id)return;try{const {data,error}=await sb.rpc('claim_world_action',{p_action_id:row.id});if(error)throw error;const actionRow=Array.isArray(data)?data[0]:data;if(!actionRow)return;const ok=window.ISLAND_GAME_APPLY_WORLD_ACTION?.(actionRow.action,actionRow.payload,actionRow.user_id);if(ok){await pushWorldState();}else{console.debug('world action rejected:',actionRow.action,actionRow.user_id);}}catch(e){console.warn('world action:',e?.message||e);}}
async function drainPendingWorldActions(serverId){if(!worldHost||!sb||!activeServer||activeServer.id!==serverId)return;const {data,error}=await sb.from('world_actions').select('id,server_id').eq('server_id',serverId).order('created_at',{ascending:true}).limit(100);if(error)throw error;for(const row of data||[])await handleWorldActionRow(row);}
async function readWorldState(){if(!sb||!user||!activeServer)return null;const {data,error}=await sb.from('world_states').select('snapshot,revision,host_user_id,updated_by').eq('server_id',activeServer.id).maybeSingle();if(error)throw error;if(!data)return null;worldRevision=Number(data.revision)||0;worldHostId=data.host_user_id||null;worldHost=worldHostId===user.id;if(data.snapshot&&data.updated_by!==user.id)window.ISLAND_GAME_APPLY_WORLD?.(data.snapshot);setStatus(worldHost?'WORLD SYNC · HOST':'WORLD SYNC · CLIENT');return data;}
async function pushWorldState(){if(!sb||!user||!activeServer||worldSyncBusy)return;const snapshot=window.ISLAND_GAME_EXPORT_WORLD?.();if(!snapshot)return;worldSyncBusy=true;try{const expected=worldRevision;const {data,error}=await sb.rpc('save_frontier_world_state',{p_server_id:activeServer.id,p_snapshot:snapshot,p_expected_revision:expected});if(error)throw error;const row=Array.isArray(data)?data[0]:data;if(row){const before=worldRevision;worldRevision=Number(row.revision)||worldRevision;worldHostId=row.host_user_id||null;worldHost=worldHostId===user.id;if(!row.accepted&&row.snapshot&&Number(row.revision)>before)window.ISLAND_GAME_APPLY_WORLD?.(row.snapshot);setStatus(worldHost?'WORLD SYNC · HOST':'WORLD SYNC · CLIENT');}}catch(e){console.warn('world sync:',e.message||e);setStatus('WORLD SYNC · RETRY','warning');}finally{worldSyncBusy=false;}}
function startWorldSync(serverId){worldChannel=sb.channel('shared-world:'+serverId).on('postgres_changes',{event:'*',schema:'public',table:'world_states',filter:`server_id=eq.${serverId}`},payload=>{const row=payload.new;if(!row||row.server_id!==activeServer?.id)return;const rev=Number(row.revision)||0;if(rev>worldRevision){worldRevision=rev;worldHostId=row.host_user_id||null;worldHost=worldHostId===user?.id;if(row.updated_by!==user?.id&&row.snapshot)window.ISLAND_GAME_APPLY_WORLD?.(row.snapshot);setStatus(worldHost?'WORLD SYNC · HOST':'WORLD SYNC · CLIENT');}}).subscribe(async status=>{if(status==='SUBSCRIBED'){try{await readWorldState();await pushWorldState();if(worldHost)await drainPendingWorldActions(serverId);}catch(e){console.warn('world initial sync:',e.message||e);}if(worldSyncTimer)clearInterval(worldSyncTimer);worldSyncTimer=setInterval(()=>pushWorldState(),4500);}});actionChannel=sb.channel('world-actions:'+serverId).on('postgres_changes',{event:'INSERT',schema:'public',table:'world_actions',filter:`server_id=eq.${serverId}`},payload=>{if(worldHost)handleWorldActionRow(payload.new);}).subscribe();locationChannel=sb.channel('server-locations:'+serverId).on('postgres_changes',{event:'*',schema:'public',table:'server_player_locations',filter:`server_id=eq.${serverId}`},payload=>{const row=payload.eventType==='DELETE'?(payload.old||payload.new):payload.new;if(payload.eventType==='DELETE'){if(row?.user_id){delete remoteStates[row.user_id];renderRemotePlayers();}return;}if(row?.user_id&&row.user_id!==user?.id){const present=Object.values(chatChannel?.presenceState?.()||{}).flat().find(m=>m.user_id===row.user_id)||{};remoteStates[row.user_id]={user_id:row.user_id,x:Number(row.x),y:Number(row.y),hp:Number(row.hp),level:Number(row.level),username:present.username||remoteStates[row.user_id]?.username||'Survivor',avatar_url:present.avatar_url||remoteStates[row.user_id]?.avatar_url||'',lastSeen:new Date(row.updated_at).getTime()};renderRemotePlayers();}}).subscribe(async status=>{if(status==='SUBSCRIBED'){try{await readServerLocations();}catch(e){console.warn('location initial sync:',e.message||e);}}});eventChannel=sb.channel('player-events:'+serverId+':'+user.id).on('postgres_changes',{event:'INSERT',schema:'public',table:'server_player_events',filter:`target_user_id=eq.${user.id}`},async payload=>{const row=payload.new;if(!row||row.target_user_id!==user?.id||row.server_id!==activeServer?.id)return;if(row.kind==='player_damage'){window.ISLAND_GAME_REMOTE_DAMAGE?.(Math.max(0,Math.min(1000,Number(row.payload?.amount)||0)));}await sb.from('server_player_events').delete().eq('id',row.id);}).subscribe();}
async function publishWorldAction(action,data={}){if(!sb||!user||!activeServer)return false;try{const {error}=await sb.from('world_actions').insert({server_id:activeServer.id,action,payload:data});if(error)throw error;return true;}catch(e){console.warn('world action:',e.message||e);return false;}}
async function publishWorldEvent(kind,targetUserId,payload={}){if(!sb||!user||!activeServer||!worldHost||!targetUserId)return false;try{const {error}=await sb.from('server_player_events').insert({server_id:activeServer.id,target_user_id:targetUserId,kind,payload});if(error)throw error;return true;}catch(e){console.warn('player event:',e?.message||e);return false;}}
function renderRemotePlayers(){const players=Object.values(remoteStates).filter(p=>Date.now()-(p.lastSeen||0)<12000).map(p=>({user_id:p.user_id,x:p.x,y:p.y,hp:p.hp,level:p.level,username:p.username,avatar_url:p.avatar_url}));window.ISLAND_GAME_SET_REMOTE_PLAYERS?.(players);}

async function refreshFriends(){
 const list=$('friendList');if(!list)return;if(!sb||!user){list.innerHTML='<div class="frontier-empty">フレンド機能はオンラインアカウント接続後に利用できます。</div>';return;}
 try{
  const {data,error}=await sb.from('friendships').select('*').or('requester_id.eq.'+user.id+',addressee_id.eq.'+user.id).order('created_at',{ascending:false});if(error)throw error;
  const ids=[...new Set((data||[]).flatMap(x=>[x.requester_id,x.addressee_id]).filter(id=>id!==user.id))],pmap={};
  if(ids.length){const p=await sb.from('profiles').select('id,player_tag,username,display_name,active_server_id,avatar_url,bio').in('id',ids);if(p.error)throw p.error;(p.data||[]).forEach(x=>pmap[x.id]=x);}
  list.innerHTML=(data||[]).map(f=>{
   const other=pmap[f.requester_id===user.id?f.addressee_id:f.requester_id]||{},name=other.display_name||other.username||'Survivor';
   const incoming=f.addressee_id===user.id&&f.status==='pending',accepted=f.status==='accepted';
   return '<div class="frontier-listitem">'+avatarMarkup(other.avatar_url,name)+'<div class="frontier-person"><strong>'+esc(name)+'</strong><small>'+esc(other.player_tag||'ID未取得')+' · '+esc(f.status)+'</small></div><div class="frontier-row">'+(incoming?'<button class="frontier-button" data-accept="'+f.id+'">承認</button>':'')+(accepted?'<button class="frontier-button primary" data-dm-open="'+other.id+'">メッセージ</button>':'')+(accepted?'<button class="frontier-button" data-group-friend="'+other.id+'">グループに追加</button>':'')+(accepted&&other.active_server_id?'<button class="frontier-button" data-friend-server="'+other.active_server_id+'">合流</button>':'')+'</div></div>';
  }).join('')||'<div class="frontier-empty">フレンドはまだいません。Player IDで検索して追加しましょう。</div>';
 }catch(e){list.innerHTML='<div class="frontier-empty">'+esc(e.message)+'</div>';}
}
async function findPlayer(){
 if(!sb||!user)throw Error('オンラインアカウントにログインしてください。');
 const q=$('friendSearch').value.trim().replace(/^@/,'').replace(/[%,()]/g,'');if(q.length<3)throw Error('Player ID または表示名を3文字以上入力してください。');
 const {data,error}=await sb.from('profiles').select('id,player_tag,username,display_name,active_server_id,avatar_url').or('player_tag.ilike.%'+q+'%,username.ilike.%'+q+'%,display_name.ilike.%'+q+'%').neq('id',user.id).limit(8);
 if(error)throw error;
 $('friendSearchResults').innerHTML=(data||[]).map(p=>{const name=p.display_name||p.username;return '<div class="frontier-listitem">'+avatarMarkup(p.avatar_url,name)+'<div class="frontier-person"><strong>'+esc(name)+'</strong><small>'+esc(p.player_tag||p.id.slice(0,8))+'</small></div><button class="frontier-button primary" data-addfriend="'+p.id+'">フレンド申請</button></div>';}).join('')||'<div class="frontier-empty">プレイヤーが見つかりませんでした。</div>';
}
async function addFriend(id){if(!sb||!user)throw Error('ログインが必要です。');const {error}=await sb.from('friendships').insert({requester_id:user.id,addressee_id:id,status:'pending'});if(error)throw error;showNotice('フレンド申請を送信しました。');refreshFriends();}
async function acceptFriend(id){const {error}=await sb.from('friendships').update({status:'accepted'}).eq('id',id).eq('addressee_id',user.id);if(error)throw error;refreshFriends();}
async function joinFriendServer(serverId){const {data,error}=await sb.from('game_servers').select('*').eq('id',serverId).maybeSingle();if(error)throw error;if(!data)throw Error('フレンドのサーバーは見つかりません。');servers=servers.filter(x=>x.id!==data.id).concat(data);await joinServer(data.id);}
function formatTime(v){return new Date(v).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'});}
function renderChatMessage(m,pmap={}){
 const p=pmap[m.user_id]||{},displayName=p.display_name||p.username||'Survivor',garticInvite=!!parseGarticInvite(m.body);
 const stickerMap={NICE:'✨ NICE! ✨',GG:'🎉 GG! 🎉',HEART:'💖 THANK YOU 💖'},sm=String(m.body||'').match(/^\[\[sticker:(NICE|GG|HEART)\]\]$/),sticker=sm?'<div class="chat-sticker">'+stickerMap[sm[1]]+'</div>':'';
 const media=(m.signedAttachments||[]).map(a=>a.mime?.startsWith('video/')?'<video class="chat-media" controls preload="metadata" src="'+esc(a.url)+'"></video>':'<a class="chat-media-link" href="'+esc(a.url)+'" target="_blank" rel="noopener"><img class="chat-media" src="'+esc(a.url)+'" alt="'+esc(a.name||'添付画像')+'" loading="lazy"></a>').join('');
 const bodyMarkup=sticker?sticker:garticInvite?'<p>🎨 Gartic Phone への招待（画面上の通知から参加できます）</p>':m.body?'<p>'+esc(m.body)+'</p>':'';
 return '<div class="frontier-message">'+avatarMarkup(p.avatar_url,displayName)+'<div class="frontier-message-body"><div><b>'+esc(displayName)+'</b><small>'+formatTime(m.created_at)+'</small></div>'+bodyMarkup+media+'</div></div>';
}

async function loadGlobalChat(){
 const feed=$('globalFeed');if(!feed)return;
 if(!sb||!user){feed.innerHTML='<div class="frontier-empty">グローバルチャットはオンラインログイン後に使用できます。</div>';return;}
 try{
  const {data,error}=await sb.from('global_messages').select('*').eq('channel','global').order('created_at',{ascending:true}).limit(80);if(error)throw error;
  const ids=[...new Set((data||[]).map(m=>m.user_id))],pmap={};
  if(ids.length){const r=await sb.from('profiles').select('id,username,display_name,avatar_url').in('id',ids);if(r.error)throw r.error;(r.data||[]).forEach(p=>pmap[p.id]=p);}
  const messages=await signedChatMessages(data||[]);feed.innerHTML=messages.map(m=>renderChatMessage(m,pmap)).join('')||'<div class="frontier-empty">最初のメッセージを送ってみよう。</div>';feed.scrollTop=feed.scrollHeight;
  if(!globalRealtime)globalRealtime=sb.channel('global-chat').on('postgres_changes',{event:'INSERT',schema:'public',table:'global_messages',filter:'channel=eq.global'},()=>loadGlobalChat().catch(console.warn)).on('broadcast',{event:'typing'},p=>{if(p.payload?.user_id!==user.id)showTyping('globalTyping',p.payload?.username||'プレイヤー');}).subscribe();
 }catch(e){feed.innerHTML='<div class="frontier-empty">'+esc(e.message)+'</div>';}
}
async function sendGlobal(){return sendOnce('global',async()=>{
 if(!sb||!user)throw Error('ログインが必要です。');const box=$('globalInput'),body=box.value.trim(),files=$('globalFiles')?.files;if(!body&&!(files?.length))return;if(body.length>500)throw Error('500文字以内で入力してください。');
 const attachments=await uploadChatFiles('globalFiles'),{error}=await sb.from('global_messages').insert({user_id:user.id,channel:'global',body:body||'（添付ファイル）',attachments});if(error)throw error;
 box.value='';$('globalFiles').value='';previewChatFiles('globalFiles','globalPreview');await loadGlobalChat();
});}

async function refreshDMInbox(){
 const list=$('dmInboxList');if(!list)return;
 if(!sb||!user){list.innerHTML='<div class="frontier-empty">ログインすると最近のDMが表示されます。</div>';return;}
 try{
  const {data,error}=await sb.from('direct_messages')
   .select('id,sender_id,receiver_id,body,attachments,created_at,read_at')
   .or('sender_id.eq.'+user.id+',receiver_id.eq.'+user.id)
   .order('created_at',{ascending:false}).limit(300);
  if(error)throw error;
  const latest=new Map();
  for(const m of data||[]){
   const partner=m.sender_id===user.id?m.receiver_id:m.sender_id;
   if(!partner||partner===user.id)continue;
   let row=latest.get(partner);
   if(!row){row={...m,partner,unread:0};latest.set(partner,row);}
   if(m.receiver_id===user.id&&!m.read_at)row.unread++;
  }
  const ids=[...latest.keys()],profiles={};
  if(ids.length){const r=await sb.from('profiles').select('id,username,display_name,avatar_url,player_tag').in('id',ids);if(r.error)throw r.error;(r.data||[]).forEach(p=>profiles[p.id]=p);}
  list.innerHTML=[...latest.values()].map(m=>{
   const p=profiles[m.partner]||{},name=p.display_name||p.username||'Survivor';
   const snippet=(m.body||'').trim()||(m.attachments?.length?'📎 添付ファイル':'メッセージ');
   return '<button class="dm-inbox-row" type="button" data-dm-open="'+esc(m.partner)+'">'+avatarMarkup(p.avatar_url,name)+'<span class="dm-inbox-copy"><b>'+esc(name)+'</b><small>'+esc(snippet)+'</small></span><span class="dm-inbox-time">'+formatTime(m.created_at)+'</span>'+(m.unread?'<span class="dm-inbox-unread">'+Math.min(99,m.unread)+'</span>':'')+'</button>';
  }).join('')||'<div class="frontier-empty">まだ会話はありません。フレンド一覧からメッセージを始めよう。</div>';
 }catch(e){list.innerHTML='<div class="frontier-empty">'+esc(e.message)+'</div>';}
}
async function markDMRead(partnerId){
 if(!sb||!user||!partnerId)return;
 const {error}=await sb.from('direct_messages').update({read_at:new Date().toISOString()})
  .eq('sender_id',partnerId).eq('receiver_id',user.id).is('read_at',null);
 if(error)console.warn('mark DM read:',error.message);
}
async function openDM(id){
 if(!sb||!user)throw Error('ログインが必要です。');if(id===user.id)throw Error('自分にはメッセージを送れません。');
 const {data,error}=await sb.from('profiles').select('id,username,display_name,player_tag,avatar_url').eq('id',id).single();if(error)throw error;dmTarget=data;
 const name=data.display_name||data.username;$('dmTitle').innerHTML=avatarMarkup(data.avatar_url,name)+'<span>'+esc(name)+' · '+esc(data.player_tag||'')+'</span>';
 if($('frontierUI').classList.contains('hidden'))showUI('dm');else page('dm');
 await loadDM();await markDMRead(id);await refreshDMInbox();
 if(dmRealtime)await sb.removeChannel(dmRealtime);
 dmRealtime=sb.channel('dm:'+user.id+':'+id).on('postgres_changes',{event:'INSERT',schema:'public',table:'direct_messages'},p=>{if([p.new.sender_id,p.new.receiver_id].includes(user.id)&&[p.new.sender_id,p.new.receiver_id].includes(id)){loadDM().catch(console.warn);if(p.new.sender_id===id)markDMRead(id).then(refreshDMInbox).catch(console.warn);}}).subscribe();
 if(dmTypingChannel)await sb.removeChannel(dmTypingChannel);
 const typingKey=[user.id,id].sort().join(':');
 dmTypingChannel=sb.channel('dm-typing:'+typingKey).on('broadcast',{event:'typing'},p=>{if(p.payload?.user_id!==user.id)showTyping('dmTyping',p.payload?.username||'相手');}).subscribe();
}
async function loadDM(){
 const feed=$('dmFeed');if(!feed||!dmTarget||!sb||!user)return;
 const a=user.id,b=dmTarget.id;
 const {data,error}=await sb.from('direct_messages').select('*').or('and(sender_id.eq.'+a+',receiver_id.eq.'+b+'),and(sender_id.eq.'+b+',receiver_id.eq.'+a+')').order('created_at',{ascending:true}).limit(100);
 if(error)throw error;
 const ids=[...new Set([a,b])],r=await sb.from('profiles').select('id,username,display_name,avatar_url').in('id',ids);if(r.error)throw r.error;
 const pmap={};(r.data||[]).forEach(p=>pmap[p.id]=p);
 const messages=await signedChatMessages(data||[]);
 feed.innerHTML=messages.map(m=>renderChatMessage({...m,user_id:m.sender_id},pmap)).join('')||'<div class="frontier-empty">会話はまだありません。絵文字や画像を送ってみよう！</div>';feed.scrollTop=feed.scrollHeight;
}
async function sendDM(){return sendOnce('dm:'+String(dmTarget?.id||'none'),async()=>{
 if(!dmTarget)throw Error('先にフレンドのメッセージを開いてください。');
 const body=$('dmInput').value.trim(),files=$('dmFiles')?.files;if(!body&&!(files?.length))return;if(body.length>2000)throw Error('2000文字以内で入力してください。');
 const attachments=await uploadChatFiles('dmFiles'),{error}=await sb.from('direct_messages').insert({sender_id:user.id,receiver_id:dmTarget.id,body:body||'（添付ファイル）',attachments});
 if(error)throw error;$('dmInput').value='';$('dmFiles').value='';previewChatFiles('dmFiles','dmPreview');await loadDM();
});}

async function refreshGroups(){
 const list=$('groupList');if(!list)return;if(!sb||!user){list.innerHTML='<div class="frontier-empty">グループチャットはオンラインログイン後に利用できます。</div>';return;}
 try{const {data,error}=await sb.from('group_members').select('group_id,role,friend_groups(id,name,owner_id)').eq('user_id',user.id);if(error)throw error;
 const groups=(data||[]).map(x=>({...x.friend_groups,role:x.role})).filter(g=>g?.id);await syncGroupNotificationChannels(groups);
 list.innerHTML=groups.map(g=>'<div class="frontier-listitem"><div><strong>'+esc(g.name)+'</strong><small>'+esc(g.role)+'</small></div><button class="frontier-button primary" data-group-open="'+g.id+'" data-group-name="'+esc(g.name)+'">開く</button></div>').join('')||'<div class="frontier-empty">グループがありません。フレンドを検索して新しいグループを作成できます。</div>';
 }catch(e){list.innerHTML='<div class="frontier-empty">'+esc(e.message)+'</div>';}
}
async function createGroup(){
 if(!sb||!user)throw Error('ログインが必要です。');const name=$('groupName').value.trim();
 if(name.length<2||name.length>40)throw Error('グループ名は2〜40文字にしてください。');
 const raw=$('groupInviteIDs').value.split(',').map(s=>s.trim().toUpperCase()).filter(Boolean);let inviteIds=[];
 if(raw.length){const {data:profiles,error}=await sb.from('profiles').select('id,player_tag').in('player_tag',raw);if(error)throw error;const candidates=(profiles||[]).map(x=>x.id).filter(id=>id!==user.id);
  if(candidates.length){const f=await sb.from('friendships').select('requester_id,addressee_id').eq('status','accepted').or('requester_id.eq.'+user.id+',addressee_id.eq.'+user.id);if(f.error)throw f.error;const accepted=new Set((f.data||[]).map(x=>x.requester_id===user.id?x.addressee_id:x.requester_id));inviteIds=candidates.filter(id=>accepted.has(id));}
 }
 for(const id of groupInviteSelected)if(!inviteIds.includes(id))inviteIds.push(id);
 const {data:group,error}=await sb.from('friend_groups').insert({name,owner_id:user.id}).select('id,name').single();if(error)throw error;
 const members=[{group_id:group.id,user_id:user.id,role:'owner'},...inviteIds.map(id=>({group_id:group.id,user_id:id,role:'member'}))];
 const result=await sb.from('group_members').insert(members);if(result.error)throw result.error;
 $('groupName').value='';$('groupInviteIDs').value='';groupInviteSelected.clear();await refreshGroups();await searchGroupFriends();await openGroup(group.id,group.name);
}
async function openGroup(id,name='Group'){
 groupOpen={id,name};$('groupTitle').textContent=name;page('groups');await loadGroupChat();await refreshGroupMembers();
 if(groupRealtime)await sb.removeChannel(groupRealtime);
 groupRealtime=sb.channel('group:'+id).on('postgres_changes',{event:'INSERT',schema:'public',table:'group_messages',filter:'group_id=eq.'+id},()=>loadGroupChat().catch(console.warn)).subscribe();
 if(groupTypingChannel)await sb.removeChannel(groupTypingChannel);
 groupTypingChannel=sb.channel('group-typing:'+id).on('broadcast',{event:'typing'},p=>{if(p.payload?.user_id!==user.id)showTyping('groupTyping',p.payload?.username||'メンバー');}).subscribe();
}
async function loadGroupChat(){
 const feed=$('groupFeed');if(!feed||!groupOpen||!sb||!user)return;
 const {data,error}=await sb.from('group_messages').select('*').eq('group_id',groupOpen.id).order('created_at',{ascending:true}).limit(100);if(error)throw error;
 const ids=[...new Set((data||[]).map(m=>m.user_id))],pmap={};
 if(ids.length){const r=await sb.from('profiles').select('id,username,display_name,avatar_url').in('id',ids);if(r.error)throw r.error;(r.data||[]).forEach(p=>pmap[p.id]=p);}
 const messages=await signedChatMessages(data||[]);feed.innerHTML=messages.map(m=>renderChatMessage(m,pmap)).join('')||'<div class="frontier-empty">グループで最初のメッセージを送ってみよう。</div>';feed.scrollTop=feed.scrollHeight;
}
async function sendGroup(){return sendOnce('group:'+String(groupOpen?.id||'none'),async()=>{
 if(!groupOpen)throw Error('先にグループを選択してください。');const body=$('groupInput').value.trim(),files=$('groupFiles')?.files;if(!body&&!(files?.length))return;
 const attachments=await uploadChatFiles('groupFiles'),{error}=await sb.from('group_messages').insert({group_id:groupOpen.id,user_id:user.id,body:body||'（添付ファイル）',attachments});if(error)throw error;
 $('groupInput').value='';$('groupFiles').value='';previewChatFiles('groupFiles','groupPreview');await loadGroupChat();
});}

async function refreshClans(){const list=$('clanList');if(!list)return;if(!sb||!user){list.innerHTML='<div class="frontier-empty">クランはオンラインログイン後に利用できます。</div>';return;}try{const [{data,error},{data:members,error:memberError}]=await Promise.all([sb.from('clans').select('id,name,tag,description,created_at').order('created_at').limit(50),sb.from('clan_members').select('clan_id,role').eq('user_id',user.id)]);if(error)throw error;if(memberError)throw memberError;const joined=new Map((members||[]).map(m=>[m.clan_id,m.role]));list.innerHTML=(data||[]).map(c=>`<div class="frontier-listitem"><div><strong>[${esc(c.tag)}] ${esc(c.name)}</strong><small>${esc(c.description||'Frontier Clan')} ${joined.has(c.id)?'· '+esc(joined.get(c.id)):''}</small></div><div class="frontier-row">${joined.has(c.id)?`<button class="frontier-button primary" data-clan-chat="${c.id}" data-clan-name="${esc(c.name)}">チャット</button>`:`<button class="frontier-button" data-clan-join="${c.id}">加入</button>`}</div></div>`).join('')||'<div class="frontier-empty">クランがありません。最初のクランを設立しましょう。</div>';}catch(e){list.innerHTML='<div class="frontier-empty">'+esc(e.message)+'</div>';}}
async function createClan(){if(!sb||!user)throw Error('ログインが必要です。');const name=$('clanName').value.trim(),tag=$('clanTag').value.trim().toUpperCase(),description=$('clanDescription').value.trim();if(name.length<3||tag.length<2||tag.length>6)throw Error('クラン名3文字以上、タグ2〜6文字で入力してください。');const {data,error}=await sb.rpc('create_frontier_clan',{p_name:name,p_tag:tag,p_description:description});if(error)throw error;$('clanName').value='';$('clanTag').value='';$('clanDescription').value='';showNotice('クランを設立しました！');await refreshClans();const {data:clan}=await sb.from('clans').select('id,name').eq('id',data).maybeSingle();if(clan)openClanChat(clan.id,clan.name);}
async function clanJoin(id){const {error}=await sb.from('clan_members').insert({clan_id:id,user_id:user.id,role:'member'});if(error)throw error;await refreshClans();showNotice('クランに加入しました。');}
async function openClanChat(id,name){clanOpen={id,name};$('clanChatTitle').textContent=name+' · CLAN CHANNEL';$('clanChatPanel').hidden=false;await loadClanChat();$('clanChatPanel').scrollIntoView({behavior:'smooth',block:'nearest'});if(clanRealtime)await sb.removeChannel(clanRealtime);clanRealtime=sb.channel('clan:'+id).on('postgres_changes',{event:'INSERT',schema:'public',table:'clan_messages',filter:`clan_id=eq.${id}`},()=>loadClanChat().catch(console.warn)).on('broadcast',{event:'typing'},p=>{if(p.payload?.user_id!==user.id)showTyping('clanTyping',p.payload?.username||'メンバー');}).subscribe();}
async function loadClanChat(){
 const feed=$('clanFeed');if(!feed||!clanOpen||!sb||!user)return;
 const {data,error}=await sb.from('clan_messages').select('*').eq('clan_id',clanOpen.id).order('created_at',{ascending:true}).limit(100);if(error)throw error;
 const ids=[...new Set((data||[]).map(m=>m.user_id))],pmap={};
 if(ids.length){const r=await sb.from('profiles').select('id,username,display_name,avatar_url').in('id',ids);if(r.error)throw r.error;(r.data||[]).forEach(p=>pmap[p.id]=p);}
 const messages=await signedChatMessages(data||[]);feed.innerHTML=messages.map(m=>renderChatMessage(m,pmap)).join('')||'<div class="frontier-empty">クランの最初のメッセージを送ろう。</div>';feed.scrollTop=feed.scrollHeight;
}
async function sendClan(){return sendOnce('clan:'+String(clanOpen?.id||'none'),async()=>{
 if(!clanOpen)throw Error('先に加入済みクランのチャットを開いてください。');const body=$('clanInput').value.trim(),files=$('clanFiles')?.files;if(!body&&!(files?.length))return;if(body.length>1000)throw Error('1000文字以内で入力してください。');
 const attachments=await uploadChatFiles('clanFiles'),{error}=await sb.from('clan_messages').insert({clan_id:clanOpen.id,user_id:user.id,body:body||'（添付ファイル）',attachments});if(error)throw error;
 $('clanInput').value='';$('clanFiles').value='';previewChatFiles('clanFiles','clanPreview');await loadClanChat();
});}

async function saveCloud(){if(!sb||!user)return;try{const raw=localStorage.getItem('islandSurvivorSave');if(!raw)return;const {error}=await sb.from('player_saves').upsert({user_id:user.id,save_data:JSON.parse(raw),updated_at:new Date().toISOString()},{onConflict:'user_id'});if(error)console.warn('cloud save:',error.message);}catch(e){console.warn('cloud save:',e);}}
async function pullCloudSave(){if(!sb||!user)return;try{const {data,error}=await sb.from('player_saves').select('save_data,updated_at').eq('user_id',user.id).maybeSingle();if(error)throw error;if(data?.save_data){localStorage.setItem('islandSurvivorSave',JSON.stringify(data.save_data));window.ISLAND_GAME_LOAD_SAVE?.();}}catch(e){console.warn('cloud load:',e.message);}}

// ===== Community chat servers, channels, and peer-to-peer calls =====
function currentName(){return profile?.display_name||profile?.username||'Survivor';}
function setServerChatHint(text){const el=$('chatChannelMembers');if(el)el.textContent=text;}
async function refreshChatServers(){
 const list=$('chatServerList');if(!list)return;
 if(!sb||!user){list.innerHTML='<div class="frontier-empty">ログインするとチャットサーバーを利用できます。</div>';return;}
 try{
  const [members,publicRows,owned]=await Promise.all([
   sb.from('chat_server_members').select('server_id,role').eq('user_id',user.id),
   sb.from('chat_servers').select('id,name,description,owner_id,is_public,created_at').eq('is_public',true).order('created_at',{ascending:false}).limit(60),
   sb.from('chat_servers').select('id,name,description,owner_id,is_public,created_at').eq('owner_id',user.id).order('created_at',{ascending:false})
  ]);
  if(members.error)throw members.error;if(publicRows.error)throw publicRows.error;if(owned.error)throw owned.error;
  const memberMap=new Map((members.data||[]).map(x=>[x.server_id,x.role])),byId=new Map();
  [...(publicRows.data||[]),...(owned.data||[])].forEach(x=>byId.set(x.id,x));
  const rows=[...byId.values()].sort((a,b)=>new Date(b.created_at)-new Date(a.created_at));
  list.innerHTML=rows.map(x=>{
   const joined=memberMap.has(x.id),owner=x.owner_id===user.id;
   const subtitle=(owner?'あなたが作成':joined?'参加中':'公開サーバー')+(x.description?' · '+esc(x.description):'');
   return '<div class="chat-server-item '+(chatServerOpen?.id===x.id?'active':'')+'"><div class="chat-server-item-copy"><b>'+esc(x.name)+'</b><small>'+subtitle+'</small></div>'+(joined||owner?'<button class="frontier-button small" data-chat-server-open="'+x.id+'">開く</button>':'<button class="frontier-button small primary" data-chat-server-join="'+x.id+'">参加</button>')+'</div>';
  }).join('')||'<div class="frontier-empty">まだサーバーがありません。上のフォームから最初のサーバーを作成できます。</div>';
 }catch(e){list.innerHTML='<div class="frontier-empty">'+esc(e.message||String(e))+'</div>';}
}
async function createChatServer(){
 if(!sb||!user)throw Error('ログインが必要です。');
 const name=$('chatServerName').value.trim(),description=$('chatServerDescription').value.trim();
 if(name.length<2||name.length>48)throw Error('サーバー名は2〜48文字で入力してください。');
 if(description.length>180)throw Error('説明は180文字以内で入力してください。');
 const button=document.querySelector('[data-action="create-chat-server"]');
 if(button){button.disabled=true;button.textContent='作成中…';}
 try{
  // The DB creates server, owner membership and default channels in one transaction.
  const {data:id,error}=await sb.rpc('create_chat_server',{p_name:name,p_description:description});
  if(error)throw error;
  if(!id||typeof id!=='string')throw Error('サーバーIDを取得できませんでした。もう一度お試しください。');
  $('chatServerName').value='';$('chatServerDescription').value='';
  await refreshChatServers();
  await openChatServer(id);
  showNotice('チャットサーバーを作成しました。#general と voice を用意しました。','作成完了','success');
 }catch(error){
  console.error('create_chat_server:',error);
  throw Error('サーバーを作成できませんでした: '+String(error?.message||error||'不明なエラー'));
 }finally{
  if(button){button.disabled=false;button.textContent='＋ 作成';}
 }
}
async function joinChatServer(id){
 if(!sb||!user)throw Error('ログインが必要です。');
 const server=await sb.from('chat_servers').select('id,name,is_public').eq('id',id).single();
 if(server.error)throw server.error;if(!server.data.is_public)throw Error('このサーバーは招待制です。');
 const {error}=await sb.from('chat_server_members').insert({server_id:id,user_id:user.id,role:'member'});
 if(error&&error.code!=='23505')throw error;
 await refreshChatServers();await openChatServer(id);showNotice(server.data.name+' に参加しました。','参加完了','success');
}
async function openChatServer(id){
 if(!sb||!user)throw Error('ログインが必要です。');
 const [server,member]=await Promise.all([
  sb.from('chat_servers').select('id,name,description,owner_id,is_public').eq('id',id).single(),
  sb.from('chat_server_members').select('role').eq('server_id',id).eq('user_id',user.id).maybeSingle()
 ]);
 if(server.error)throw server.error;
 if(member.error)throw member.error;
 if(!member.data){if(server.data.is_public)throw Error('先にサーバーへ参加してください。');throw Error('このサーバーへの参加権限がありません。');}
 chatServerOpen={...server.data,role:member.data.role};
 chatChannelOpen=null;
 $('chatServerTitle').textContent=chatServerOpen.name;
 $('chatChannelTitle').textContent='チャンネルを選択';
 $('chatChannelTypeLabel').textContent='COMMUNITY CHANNELS';
 $('chatServerFeed').innerHTML='<div class="frontier-empty">チャンネルを選択してください。</div>';
 $('chatServerTextPanel').hidden=false;$('chatServerVoicePanel').hidden=true;
 await refreshChatServers();await refreshChatChannels();
}
async function refreshChatChannels(){
 const list=$('chatChannelList');if(!list)return;
 if(!chatServerOpen){list.innerHTML='<div class="frontier-empty">サーバーを選択してください。</div>';return;}
 const {data,error}=await sb.from('chat_channels').select('*').eq('server_id',chatServerOpen.id).order('position').order('created_at');
 if(error)throw error;
 const rows=data||[];
 list.innerHTML=rows.map(c=>'<button class="chat-channel-button '+(chatChannelOpen?.id===c.id?'active':'')+'" data-chat-channel="'+c.id+'"><span>'+(c.kind==='voice'?'◖':'#')+'</span>'+esc(c.name)+'</button>').join('')||'<div class="frontier-empty">チャンネルがありません。</div>';
 if(!chatChannelOpen&&rows.length){const preferred=rows.find(c=>c.kind==='text')||rows[0];await openChatChannel(preferred.id);}
}
async function createChatChannel(){
 if(!sb||!user||!chatServerOpen)throw Error('先に参加中のサーバーを選択してください。');
 if(!['owner','admin'].includes(chatServerOpen.role))throw Error('チャンネルを作成できるのはサーバー管理者です。');
 const name=$('chatChannelName').value.trim().replace(/^#+/,'').replace(/^◖+/,'').trim(),kind=$('chatChannelKind').value;
 if(!name||name.length>48)throw Error('チャンネル名は1〜48文字で入力してください。');
 const {data,error}=await sb.from('chat_channels').insert({server_id:chatServerOpen.id,name,kind,position:Date.now()}).select('*').single();
 if(error)throw error;$('chatChannelName').value='';await refreshChatChannels();await openChatChannel(data.id);
}
async function openChatChannel(id){
 if(!sb||!user||!chatServerOpen)return;
 const {data,error}=await sb.from('chat_channels').select('*').eq('id',id).eq('server_id',chatServerOpen.id).single();
 if(error)throw error;
 chatChannelOpen=data;
 $('chatChannelTitle').textContent=data.name;
 $('chatChannelTypeLabel').textContent=data.kind==='voice'?'VOICE CHANNEL':'TEXT CHANNEL';
 $('chatChannelList').querySelectorAll('[data-chat-channel]').forEach(b=>b.classList.toggle('active',b.dataset.chatChannel===id));
 if(chatChannelRealtime){await sb.removeChannel(chatChannelRealtime);chatChannelRealtime=null;}
 if(data.kind==='voice'){
  $('chatServerTextPanel').hidden=true;$('chatServerVoicePanel').hidden=false;
  $('chatVoicePresence').textContent='ボイスチャンネルに参加すると、ここに参加者が表示されます。';
  setServerChatHint('VOICE');return;
 }
 $('chatServerTextPanel').hidden=false;$('chatServerVoicePanel').hidden=true;setServerChatHint('TEXT');
 await loadChatServerMessages();
 chatChannelRealtime=sb.channel('chat-text:'+id).on('postgres_changes',{event:'INSERT',schema:'public',table:'chat_messages',filter:'channel_id=eq.'+id},()=>loadChatServerMessages().catch(e=>console.warn('chat channel refresh:',e))).subscribe();
}
async function loadChatServerMessages(){
 const feed=$('chatServerFeed');if(!feed||!chatChannelOpen||chatChannelOpen.kind!=='text'||!sb||!user)return;
 const {data,error}=await sb.from('chat_messages').select('id,channel_id,user_id,body,created_at').eq('channel_id',chatChannelOpen.id).order('created_at',{ascending:true}).limit(120);
 if(error)throw error;
 const ids=[...new Set((data||[]).map(x=>x.user_id))],profiles={};
 if(ids.length){const r=await sb.from('profiles').select('id,username,display_name,avatar_url').in('id',ids);if(r.error)throw r.error;(r.data||[]).forEach(p=>profiles[p.id]=p);}
 feed.innerHTML=(data||[]).map(m=>{
  const p=profiles[m.user_id]||{},name=p.display_name||p.username||'Survivor';
  return '<div class="frontier-msg chat-server-message"><div class="chat-server-message-head">'+avatarMarkup(p.avatar_url,name)+'<b>'+esc(name)+'</b><small>'+formatTime(m.created_at)+'</small></div><div class="chat-server-message-body">'+esc(m.body).replace(/\n/g,'<br>')+'</div></div>';
 }).join('')||'<div class="frontier-empty">このチャンネルにはまだメッセージがありません。</div>';
 feed.scrollTop=feed.scrollHeight;
}
async function sendChatServerMessage(){
 return sendOnce('chat-server:'+String(chatChannelOpen?.id||'none'),async()=>{
  if(!sb||!user||!chatChannelOpen||chatChannelOpen.kind!=='text')throw Error('テキストチャンネルを選択してください。');
  const input=$('chatServerInput'),body=input.value.trim();if(!body)return;if(body.length>2000)throw Error('2000文字以内で入力してください。');
  const {error}=await sb.from('chat_messages').insert({channel_id:chatChannelOpen.id,user_id:user.id,body});
  if(error)throw error;input.value='';input.style.height='auto';await loadChatServerMessages();
 });
}
function updateCallStatus(text){const el=$('callStatus');if(el)el.textContent=text;}
function callTopic(peerId){return 'dm-call:'+[user.id,peerId].sort().join(':');}
function closeIncomingCallToast(){if(incomingCallToast){incomingCallToast.remove();incomingCallToast=null;}incomingCallInvite=null;}
function showIncomingCallToast(invite){
 if(!invite||invite.to!==user?.id||invite.expiresAt<Date.now())return;
 incomingCallInvite=invite;
 if(!incomingCallToast){incomingCallToast=document.createElement('section');incomingCallToast.id='islandIncomingCall';incomingCallToast.className='island-call-incoming';document.body.appendChild(incomingCallToast);}
 incomingCallToast.innerHTML='<span class="island-call-incoming-icon">☎</span><div class="island-call-incoming-copy"><b></b><small></small></div><button class="frontier-button primary" type="button" data-call-accept>応答</button><button class="frontier-button danger" type="button" data-call-reject>拒否</button>';
 incomingCallToast.querySelector('b').textContent=(invite.fromName||'フレンド')+' から'+(invite.mode==='video'?'ビデオ':'音声')+'通話';
 incomingCallToast.querySelector('small').textContent='マイク・カメラはOFFのまま接続します';
 incomingCallToast.querySelector('[data-call-accept]').onclick=()=>{const item=incomingCallInvite;closeIncomingCallToast();if(item)notify(()=>startCallSession({kind:'dm',roomId:item.roomId,peerId:item.from,title:item.fromName||'フレンド',mode:item.mode}));};
 incomingCallToast.querySelector('[data-call-reject]').onclick=()=>{const item=incomingCallInvite;closeIncomingCallToast();if(item)notify(()=>sendDMCallSignal(item.from,item.roomId,{type:'decline'}));};
}
function startCallInbox(){
 if(!sb||!user||callInboxChannel)return;
 const ch=sb.channel('dm-call-inbox:'+user.id,{config:{private:true,broadcast:{self:false,ack:true}}});
 ch.on('broadcast',{event:'invite'},p=>{const invite=p.payload||{};if(invite.from===user.id||invite.to!==user.id)return;showIncomingCallToast(invite);});
 ch.subscribe(status=>{if(status==='CHANNEL_ERROR'||status==='TIMED_OUT')console.warn('DM call inbox:',status);});
 callInboxChannel=ch;
}
async function sendDMCallSignal(peerId,roomId,payload){
 if(!sb||!user||!peerId)throw Error('ログインが必要です。');
 const channel=sb.channel(roomId||callTopic(peerId),{config:{private:true,broadcast:{self:false,ack:true}}});
 await new Promise((resolve,reject)=>{let done=false,t=setTimeout(()=>{if(!done){done=true;reject(Error('通話シグナルへの接続がタイムアウトしました。'));}},10000);channel.subscribe(status=>{if(status==='SUBSCRIBED'&&!done){done=true;clearTimeout(t);resolve();}else if(['CHANNEL_ERROR','TIMED_OUT','CLOSED'].includes(status)&&!done){done=true;clearTimeout(t);reject(Error('通話シグナルに接続できませんでした。'));}});});
 try{const result=await channel.send({type:'broadcast',event:'signal',payload:{from:user.id,to:peerId,...payload}});if(result!=='ok')throw Error('通話通知を送信できませんでした。');}
 finally{await sb.removeChannel(channel).catch(()=>{});}
}
async function inviteDMCall(mode){
 if(!sb||!user||!dmTarget)throw Error('先にDMの相手を選択してください。');
 if(dmTarget.id===user.id)throw Error('自分には通話をかけられません。');
 const topic=callTopic(dmTarget.id),channel=sb.channel('dm-call-inbox:'+dmTarget.id,{config:{private:true,broadcast:{self:false,ack:true}}});
 await new Promise((resolve,reject)=>{let done=false,t=setTimeout(()=>{if(!done){done=true;reject(Error('通話の呼び出しがタイムアウトしました。'));}},10000);channel.subscribe(status=>{if(status==='SUBSCRIBED'&&!done){done=true;clearTimeout(t);resolve();}else if(['CHANNEL_ERROR','TIMED_OUT','CLOSED'].includes(status)&&!done){done=true;clearTimeout(t);reject(Error('通話の呼び出しに接続できませんでした。'));}});});
 try{
  const result=await channel.send({type:'broadcast',event:'invite',payload:{from:user.id,to:dmTarget.id,fromName:currentName(),mode,roomId:topic,expiresAt:Date.now()+60000}});
  if(result!=='ok')throw Error('通話の呼び出しを送れませんでした。');
 }finally{await sb.removeChannel(channel).catch(()=>{});}
 await startCallSession({kind:'dm',roomId:topic,peerId:dmTarget.id,title:dmTarget.display_name||dmTarget.username||'フレンド',mode});
}
function buildCallPanel(session){
 let panel=$('islandCallPanel');if(!panel){panel=document.createElement('section');panel.id='islandCallPanel';panel.className='island-call-panel';document.body.appendChild(panel);}
 panel.innerHTML='<div class="island-call-window"><div class="island-call-head"><div><div class="frontier-eyebrow">ISLAND VOICE</div><h2 id="callTitle"></h2><p id="callStatus">接続中…</p></div><button type="button" class="island-call-x" data-action="call-leave">×</button></div><div class="island-call-stage"><div class="island-call-local"><video id="callSelfPreview" autoplay playsinline muted></video><span>YOU · LOCAL PREVIEW</span></div><div id="callRemoteStage" class="island-call-remote"><div class="island-call-empty">相手の参加を待っています</div></div></div><div class="island-call-participants" id="callParticipants"></div><div class="island-call-controls"><button type="button" id="callMicButton" class="island-call-toggle" data-action="call-toggle-mic">🎙 マイク OFF</button><button type="button" id="callVideoButton" class="island-call-toggle" data-action="call-toggle-video">▣ カメラ OFF</button><button type="button" class="frontier-button danger" data-action="call-leave">通話を終了</button></div><small class="island-call-privacy">マイク・カメラは最初OFFです。ボタンを押したときだけブラウザの許可を求めます。</small></div>';
 $('callTitle').textContent=session.title;
 updateCallStatus(session.kind==='voice'?'ボイスチャンネルに接続中':'相手が通話に応答するのを待っています…');
 $('callMicButton').onclick=()=>notify(()=>toggleCallMedia('audio'));
 $('callVideoButton').onclick=()=>notify(()=>toggleCallMedia('video'));
 panel.querySelectorAll('[data-action="call-leave"]').forEach(b=>b.onclick=()=>notify(()=>closeCallSession(true)));
}
function refreshCallUI(){
 if(!callSession)return;
 const mic=$('callMicButton'),video=$('callVideoButton'),local=$('callSelfPreview');
 if(mic){mic.textContent=callSession.micOn?'🎙 マイク ON':'🎙 マイク OFF';mic.classList.toggle('active',callSession.micOn);}
 if(video){video.textContent=callSession.videoOn?'▣ カメラ ON':'▣ カメラ OFF';video.classList.toggle('active',callSession.videoOn);}
 if(local){local.srcObject=callSession.localStream||null;local.classList.toggle('visible',!!callSession.videoOn);}
 const users=[...callSession.remoteUsers.values()];
 const participants=$('callParticipants');
 if(participants)participants.innerHTML='<span>参加者 '+(users.length+1)+'</span>'+users.map(x=>'<span class="island-call-person">'+esc(x.name||'プレイヤー')+'</span>').join('');
 const voice=$('chatVoicePresence');if(voice&&callSession.kind==='voice')voice.textContent='接続中: '+(users.map(x=>x.name).concat([currentName()])).join(' · ');
}
async function sendCallSignal(peerId,payload){
 if(!callSession?.channel||!user?.id)throw Error('通話チャンネルがありません。');
 const result=await callSession.channel.send({type:'broadcast',event:'signal',payload:{from:user.id,to:peerId,...payload}});
 if(result!=='ok')throw Error('通話シグナルを送信できませんでした。');
 return true;
}
function ensureCallPeer(peerId){
 if(!callSession||!peerId||peerId===user.id)return null;
 let pc=callSession.pcs.get(peerId);if(pc)return pc;
 pc=new RTCPeerConnection({iceServers:[{urls:'stun:stun.l.google.com:19302'},{urls:'stun:stun1.l.google.com:19302'}]});
 callSession.pcs.set(peerId,pc);
 const audioTransceiver=pc.addTransceiver('audio',{direction:'recvonly'});
 const videoTransceiver=pc.addTransceiver('video',{direction:'recvonly'});
 if(!callSession.transceivers)callSession.transceivers=new Map();
 callSession.transceivers.set(peerId,{audio:audioTransceiver,video:videoTransceiver});
 pc.onicecandidate=e=>{if(e.candidate)sendCallSignal(peerId,{type:'ice',candidate:e.candidate.toJSON?.()||e.candidate}).catch(console.warn);};
 pc.ontrack=e=>{
  if(!callSession)return;
  let stream=callSession.remoteStreams.get(peerId);
  if(!stream){stream=e.streams?.[0]||new MediaStream();callSession.remoteStreams.set(peerId,stream);}
  if(!stream.getTracks().some(t=>t.id===e.track.id))stream.addTrack(e.track);
  renderCallRemote(peerId,stream);
 };
 pc.onconnectionstatechange=()=>{
  if(pc.connectionState==='connected'){updateCallStatus('通話中 · 接続済み');if(callSession?.waitTimer){clearTimeout(callSession.waitTimer);callSession.waitTimer=null;}}
  else if(pc.connectionState==='failed')updateCallStatus('接続できません。ネットワークを確認してください。');
 };
 if(callSession.localStream)callSession.localStream.getTracks().forEach(track=>{
  const transceiver=callSession.transceivers.get(peerId)?.[track.kind];
  if(transceiver){transceiver.sender.replaceTrack(track).catch(console.warn);transceiver.direction='sendrecv';}
 });
 return pc;
}
function renderCallRemote(peerId,stream){
 const host=$('callRemoteStage');if(!host)return;
 let tile=host.querySelector('[data-call-peer="'+peerId+'"]');
 if(!tile){tile=document.createElement('div');tile.className='island-call-remote-tile';tile.dataset.callPeer=peerId;tile.innerHTML='<video autoplay playsinline></video><audio autoplay></audio><b></b>';host.querySelector('.island-call-empty')?.remove();host.appendChild(tile);}
 const video=tile.querySelector('video'),audio=tile.querySelector('audio'),name=callSession?.remoteUsers.get(peerId)?.name||'フレンド';
 const hasVideo=stream.getVideoTracks().some(t=>t.enabled);
 if(hasVideo){video.srcObject=stream;video.hidden=false;audio.srcObject=null;audio.hidden=true;}else{video.srcObject=null;video.hidden=true;audio.srcObject=stream;audio.hidden=false;}
 tile.querySelector('b').textContent=name;
}
async function negotiateCallPeer(peerId){
 if(!callSession)return;const pc=ensureCallPeer(peerId);if(!pc||pc.signalingState!=='stable')return;
 if(!callSession.localStream?.getTracks().some(t=>t.enabled))return;
 const offer=await pc.createOffer();await pc.setLocalDescription(offer);
 await sendCallSignal(peerId,{type:'offer',description:pc.localDescription.toJSON?.()||pc.localDescription});
}
async function handleCallSignal(payload){
 if(!callSession||!payload||payload.to!==user.id||payload.from===user.id)return;
 const peerId=payload.from,pc=ensureCallPeer(peerId);if(!pc)return;
 if(payload.type==='decline'){updateCallStatus('相手が通話を拒否しました');return;}
 if(payload.type==='bye'){pc.close();callSession.pcs.delete(peerId);callSession.remoteUsers.delete(peerId);callSession.remoteStreams.delete(peerId);$('callRemoteStage')?.querySelector('[data-call-peer="'+peerId+'"]')?.remove();refreshCallUI();if(callSession.kind==='dm')updateCallStatus('相手が通話を終了しました');return;}
 if(payload.type==='ice'){
  if(payload.candidate){
   if(pc.remoteDescription){try{await pc.addIceCandidate(new RTCIceCandidate(payload.candidate));}catch(e){console.warn('ICE candidate:',e);}}
   else{if(!callSession.pendingIce.has(peerId))callSession.pendingIce.set(peerId,[]);callSession.pendingIce.get(peerId).push(payload.candidate);}
  }
  return;
 }
 if(payload.type==='offer'){
  let collision=pc.signalingState!=='stable';
  if(collision){const polite=user.id.localeCompare(peerId)>0;if(!polite)return;await pc.setLocalDescription({type:'rollback'});}
  await pc.setRemoteDescription(new RTCSessionDescription(payload.description));
  const queued=callSession.pendingIce.get(peerId)||[];callSession.pendingIce.delete(peerId);
  for(const candidate of queued){try{await pc.addIceCandidate(new RTCIceCandidate(candidate));}catch(e){console.warn('queued ICE:',e);}}
  const answer=await pc.createAnswer();await pc.setLocalDescription(answer);
  await sendCallSignal(peerId,{type:'answer',description:pc.localDescription.toJSON?.()||pc.localDescription});return;
 }
 if(payload.type==='answer'&&pc.signalingState==='have-local-offer'){await pc.setRemoteDescription(new RTCSessionDescription(payload.description));const queued=callSession.pendingIce.get(peerId)||[];callSession.pendingIce.delete(peerId);for(const candidate of queued){try{await pc.addIceCandidate(new RTCIceCandidate(candidate));}catch(e){console.warn('queued ICE:',e);}}return;}
}
async function syncCallPresence(){
 if(!callSession)return;
 const state=callSession.channel.presenceState(),active=new Map();
 Object.values(state||{}).flat().forEach(p=>{if(p.user_id&&p.user_id!==user.id)active.set(p.user_id,p);});
 callSession.remoteUsers=active;
 for(const [peerId,meta] of active.entries()){
  ensureCallPeer(peerId);
  if(callSession.localStream?.getTracks().some(t=>t.enabled))negotiateCallPeer(peerId).catch(console.warn);
  if(!callSession.pcs.has(peerId))continue;
 }
 for(const [peerId,pc] of [...callSession.pcs.entries()])if(!active.has(peerId)){pc.close();callSession.pcs.delete(peerId);callSession.remoteStreams.delete(peerId);$('callRemoteStage')?.querySelector('[data-call-peer="'+peerId+'"]')?.remove();}
 const remoteStage=$('callRemoteStage');if(remoteStage&&!active.size&&!remoteStage.querySelector('.island-call-empty'))remoteStage.innerHTML='<div class="island-call-empty">相手の参加を待っています</div>';
 refreshCallUI();
}
async function startCallSession(options){
 if(!sb||!user)throw Error('ログインが必要です。');
 if(callSession)await closeCallSession(false);
 if(!window.RTCPeerConnection||!navigator.mediaDevices?.getUserMedia)throw Error('このブラウザではWebRTC通話を利用できません。');
 const session={kind:options.kind,roomId:options.roomId,peerId:options.peerId||null,title:options.title||'ボイスチャンネル',mode:options.mode||'audio',channel:null,localStream:null,micOn:false,videoOn:false,pcs:new Map(),transceivers:new Map(),pendingIce:new Map(),remoteUsers:new Map(),remoteStreams:new Map(),waitTimer:null};
 callSession=session;buildCallPanel(session);
 try{
  const ch=sb.channel(session.roomId,{config:{private:true,broadcast:{self:false,ack:true},presence:{key:user.id}}});
  session.channel=ch;
  ch.on('presence',{event:'sync'},()=>syncCallPresence().catch(console.warn));
  ch.on('broadcast',{event:'signal'},message=>handleCallSignal(message.payload||message).catch(e=>{console.warn(e);updateCallStatus('通信エラー: '+e.message);}));
  await new Promise((resolve,reject)=>{
   let done=false,t=setTimeout(()=>{if(!done){done=true;reject(Error('ボイスチャンネルへの接続がタイムアウトしました。'));}},12000);
   ch.subscribe(status=>{
    if(status==='SUBSCRIBED'&&!done){done=true;clearTimeout(t);resolve();}
    else if(['CHANNEL_ERROR','TIMED_OUT','CLOSED'].includes(status)&&!done){done=true;clearTimeout(t);reject(Error('ボイスチャンネルに接続できませんでした。'));}
   });
  });
  if(callSession!==session)throw Error('通話がキャンセルされました。');
  await ch.track({user_id:user.id,name:currentName(),avatar_url:profile?.avatar_url||'',joined_at:Date.now()});
  updateCallStatus(session.kind==='voice'?'ボイスチャンネルに参加しました。マイク・カメラはOFFです。':'接続しました。相手の応答を待っています。');
  session.waitTimer=setTimeout(()=>{if(callSession===session&&session.kind==='dm'&&!session.remoteUsers.size)updateCallStatus('応答がありません。しばらく待つか通話を終了してください。');},60000);
  await syncCallPresence();refreshCallUI();
 }catch(error){
  await closeCallSession(false);
  throw error;
 }
}
async function toggleCallMedia(kind){
 if(!callSession)throw Error('通話に参加していません。');
 const session=callSession,isAudio=kind==='audio',currentlyOn=isAudio?session.micOn:session.videoOn;
 const field=isAudio?'micOn':'videoOn',trackName=isAudio?'audio':'video';
 if(currentlyOn){
  for(const [peerId,pc] of session.pcs){
   const transceiver=session.transceivers.get(peerId)?.[trackName];
   if(transceiver){await transceiver.sender.replaceTrack(null);transceiver.direction='recvonly';}
  }
  session.localStream?.getTracks().filter(t=>t.kind===trackName).forEach(track=>{track.stop();session.localStream.removeTrack(track);});
  session[field]=false;refreshCallUI();
  for(const peerId of session.pcs.keys())await negotiateCallPeer(peerId).catch(console.warn);
  updateCallStatus('通話中 · '+(session.micOn?'マイクON':'マイクOFF')+' / '+(session.videoOn?'カメラON':'カメラOFF'));
  return;
 }
 let stream;
 try{stream=await navigator.mediaDevices.getUserMedia(isAudio?{audio:true,video:false}:{audio:false,video:true});}
 catch(e){throw Error((isAudio?'マイク':'カメラ')+'を利用できません。ブラウザの権限設定を確認してください。 '+(e.message||''));}
 if(callSession!==session){stream.getTracks().forEach(track=>track.stop());return;}
 const track=stream.getTracks().find(t=>t.kind===trackName);
 if(!track){stream.getTracks().forEach(t=>t.stop());throw Error((isAudio?'マイク':'カメラ')+'のトラックを取得できませんでした。');}
 if(!session.localStream)session.localStream=new MediaStream();
 session.localStream.addTrack(track);
 for(const [peerId,pc] of session.pcs){
  const transceiver=session.transceivers.get(peerId)?.[trackName];
  if(!transceiver)continue;
  await transceiver.sender.replaceTrack(track);
  transceiver.direction='sendrecv';
 }
 session[field]=true;refreshCallUI();
 for(const peerId of session.pcs.keys())await negotiateCallPeer(peerId).catch(console.warn);
 updateCallStatus('通話中 · '+(session.micOn?'マイクON':'マイクOFF')+' / '+(session.videoOn?'カメラON':'カメラOFF'));
}
async function closeCallSession(sendBye=true){
 const session=callSession;if(!session)return;
 callSession=null;
 if(session.waitTimer)clearTimeout(session.waitTimer);
 if(sendBye){for(const peerId of session.pcs.keys())await session.channel?.send({type:'broadcast',event:'signal',payload:{from:user?.id,to:peerId,type:'bye'}}).catch(()=>{});}
 for(const pc of session.pcs.values())pc.close();
 session.localStream?.getTracks().forEach(t=>t.stop());
 if(sb&&session.channel)await sb.removeChannel(session.channel).catch(()=>{});
 $('islandCallPanel')?.remove();
 if($('chatVoicePresence')&&session.kind==='voice')$('chatVoicePresence').textContent='ボイスチャンネルから退出しました。';
 if(session.kind==='voice'&&$('chatServerVoicePanel')&&!$('chatServerVoicePanel').hidden)$('chatServerVoicePanel').querySelector('[data-action="join-server-voice"]')?.focus({preventScroll:true});
}
async function joinServerVoice(){
 if(!chatServerOpen||!chatChannelOpen||chatChannelOpen.kind!=='voice')throw Error('ボイスチャンネルを選択してください。');
 await startCallSession({kind:'voice',roomId:'voice:'+chatChannelOpen.id,title:chatServerOpen.name+' / '+chatChannelOpen.name});
}

function notify(task){Promise.resolve().then(task).catch(e=>{console.error(e);showNotice(e.message||String(e),'エラー','error');});}
async function startActivityFromHome(kind){
 if(!['gartic','typing','race'].includes(kind))return;
 if(!sb||!user){showUI('account');showNotice('ミニゲームに参加するにはログインしてください。');return;}
 if(typeof window.ISLAND_GAME_START_ACTIVITY!=='function'){showNotice('ミニゲームの読み込みに失敗しました。','起動エラー','error');return;}
 /* Gartic Phone is a standalone party game: never create or join an island world for it. */
 if(kind==='gartic'){window.ISLAND_GAME_START_ACTIVITY('gartic');return;}
 if(!activeServer){showUI('servers');showNotice('このゲームを始めるには先に参加サーバーを選択してください。');return;}
 await enterWorld();if(!document.body.classList.contains('island-world-active'))return;
 window.ISLAND_GAME_START_ACTIVITY(kind);
}
async function enterWorld(){if(!sb||!user){showUI('account');showNotice('プレイするにはオンラインアカウントへのログインが必要です。','ログインが必要です');return;}if(!activeServer){showUI('servers');showNotice('出発するサーバーを選択してください。','サーバー未選択');return;}await loading('LOADING ISLAND WORLD',async()=>{await loadWorldRenderer();hideUI();});if(pendingGarticInvite&&document.body.classList.contains('island-world-active'))await joinPendingGarticInvite();}
document.addEventListener('click',e=>{const homeActivity=e.target.closest('[data-home-activity]');if(homeActivity){notify(()=>startActivityFromHome(homeActivity.dataset.homeActivity));return;}const authModeBtn=e.target.closest('[data-auth-mode]');if(authModeBtn){setAuthMode(authModeBtn.dataset.authMode);return;}const go=e.target.closest('[data-go]');if(go){page(go.dataset.go);return;}const act=e.target.closest('[data-action]')?.dataset.action;if(act){const tasks={play:enterWorld,servers:()=>page('servers'),account:()=>page('account'),friends:()=>page('friends'),global:()=>page('global'),groups:()=>page('groups'),clans:()=>page('clans'),connect:()=>connectBackend($('supabaseUrl').value,$('supabaseAnon').value).then(()=>showNotice('接続設定を保存しました。')),signup:signUp,signin:signIn,signout:signOut,'reset-password':resetPassword,'save-profile':saveProfile,'change-login-username':changeLoginUsername,'save-avatar-url':saveAvatarURL,'upload-avatar':uploadAvatar,'clear-avatar':clearAvatar,'join-local':enterWorld,'create-clan':createClan,'send-global':sendGlobal,'find-friend':findPlayer,'refresh-servers':refreshServers,'create-group':createGroup,'send-dm':sendDM,'send-group':sendGroup,'send-clan':sendClan,'toggle-dm-notifications':toggleDMNotifications,'toggle-group-notifications':toggleGroupNotifications,'refresh-dm-inbox':refreshDMInbox,'add-group-members':addSelectedGroupMembers,'create-chat-server':createChatServer,'refresh-chat-servers':refreshChatServers,'create-chat-channel':createChatChannel,'send-chat-server':sendChatServerMessage,'join-server-voice':joinServerVoice,'call-dm-audio':()=>inviteDMCall('audio'),'call-dm-video':()=>inviteDMCall('video'),'back-title':()=>showUI('home')};if(tasks[act])notify(tasks[act]);return;}const join=e.target.closest('[data-join]');if(join){notify(()=>joinServer(join.dataset.join));return;}const add=e.target.closest('[data-addfriend]');if(add){notify(()=>addFriend(add.dataset.addfriend));return;}const accept=e.target.closest('[data-accept]');if(accept){notify(()=>acceptFriend(accept.dataset.accept));return;}const dm=e.target.closest('[data-dm-open]');if(dm){notify(()=>openDM(dm.dataset.dmOpen));return;}const fs=e.target.closest('[data-friend-server]');if(fs){notify(()=>joinFriendServer(fs.dataset.friendServer));return;}const clan=e.target.closest('[data-clan-join]');if(clan){notify(()=>clanJoin(clan.dataset.clanJoin));return;}const cc=e.target.closest('[data-clan-chat]');if(cc){notify(()=>openClanChat(cc.dataset.clanChat,cc.dataset.clanName));return;}const groupFriend=e.target.closest('[data-group-friend]');if(groupFriend){const id=groupFriend.dataset.groupFriend;groupInviteSelected.add(id);showUI('groups');searchGroupFriends();return;}const groupSelect=e.target.closest('[data-group-friend-select]');if(groupSelect){const id=groupSelect.dataset.groupFriendSelect;if(groupInviteSelected.has(id))groupInviteSelected.delete(id);else groupInviteSelected.add(id);searchGroupFriends();return;}const group=e.target.closest('[data-group-open]');if(group){notify(()=>openGroup(group.dataset.groupOpen,group.dataset.groupName||'Group'));return;}const chatServerOpenBtn=e.target.closest('[data-chat-server-open]');if(chatServerOpenBtn){notify(()=>openChatServer(chatServerOpenBtn.dataset.chatServerOpen));return;}const chatServerJoinBtn=e.target.closest('[data-chat-server-join]');if(chatServerJoinBtn){notify(()=>joinChatServer(chatServerJoinBtn.dataset.chatServerJoin));return;}const chatChannelBtn=e.target.closest('[data-chat-channel]');if(chatChannelBtn){notify(()=>openChatChannel(chatChannelBtn.dataset.chatChannel));return;}});
document.addEventListener('input',e=>{if(e.target?.id==='avatarUrl'){const url=validHttpsURL(e.target.value.trim()),img=$('accountAvatarImage'),fallback=$('accountAvatarFallback');if(url){img.src=url;img.hidden=false;fallback.hidden=true;}}});
document.addEventListener('change',e=>{if(e.target?.id==='authTrustDevice'){setTrustDevice(e.target.checked);}if(e.target?.id==='avatarFile'&&e.target.files?.[0]){const file=e.target.files[0];if(file.size<=4*1024*1024&&['image/png','image/jpeg','image/webp'].includes(file.type)){const reader=new FileReader();reader.onload=()=>{const img=$('accountAvatarImage'),fallback=$('accountAvatarFallback');img.src=String(reader.result);img.hidden=false;fallback.hidden=true;};reader.readAsDataURL(file);}else{showNotice('PNG / JPG / WEBPの4MB以下の画像を選んでください。');e.target.value='';}}});
document.addEventListener('input',e=>{
 const id=e.target?.id;
 if(['dmInput','groupInput','globalInput','clanInput','chatServerInput'].includes(id)){
  e.target.style.height='auto';e.target.style.height=Math.min(112,e.target.scrollHeight)+'px';
  e.target.style.overflowY=e.target.scrollHeight>112?'auto':'hidden';
 }
 if(id==='dmInput')notifyTyping(dmTypingChannel);
 if(id==='groupInput')notifyTyping(groupTypingChannel);
 if(id==='globalInput')notifyTyping(globalRealtime);
 if(id==='clanInput')notifyTyping(clanRealtime);
 if(id==='groupFriendSearch')searchGroupFriends();
});
document.addEventListener('keydown',e=>{
 const target=e.target;
 if(!['dmInput','groupInput','globalInput','clanInput','chatServerInput'].includes(target?.id))return;
 if(e.key!=='Enter'||e.shiftKey||e.isComposing)return;
 e.preventDefault();
 const action={dmInput:sendDM,groupInput:sendGroup,globalInput:sendGlobal,clanInput:sendClan,chatServerInput:sendChatServerMessage}[target.id];
 if(action)notify(action);
});
document.addEventListener('change',e=>{if(e.target?.id==='dmFiles')previewChatFiles('dmFiles','dmPreview');if(e.target?.id==='groupFiles')previewChatFiles('groupFiles','groupPreview');if(e.target?.id==='globalFiles')previewChatFiles('globalFiles','globalPreview');if(e.target?.id==='clanFiles')previewChatFiles('clanFiles','clanPreview');});
document.addEventListener('click',e=>{const emoji=e.target.closest('[data-emoji]');if(emoji){const target=$(emoji.dataset.target||'dmInput');if(target){target.value+=emoji.dataset.emoji;target.focus();target.dispatchEvent(new Event('input',{bubbles:true}));}return;}const sticker=e.target.closest('[data-sticker]');if(sticker){const target=$(sticker.dataset.target||'dmInput');if(target){target.value+=(target.value?' ':'')+'[[sticker:'+sticker.dataset.sticker+']]';target.focus();target.dispatchEvent(new Event('input',{bubbles:true}));}return;}});
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target?.id==='friendSearch'){e.preventDefault();notify(findPlayer);}if(e.key==='Enter'&&e.target?.id==='groupFriendSearch'){e.preventDefault();searchGroupFriends();}});

function init(){localProfile();renderDMNoticeSetting();setAuthMode('username');if($('authTrustDevice'))$('authTrustDevice').checked=localStorage.getItem('islandTrustedDevice')==='1';if(!localStorage.getItem(CONFIG_KEY))localStorage.setItem(CONFIG_KEY,JSON.stringify(DEFAULT_SUPABASE));renderAccount();$('selectedServerName').textContent='No server selected';window.ISLAND_GAME_SET_MENU_ACTIVE?.(false);if(window.ISLAND_GAME_SET_PAUSED)window.ISLAND_GAME_SET_PAUSED(true);showUI('account');const cfg=localStorage.getItem(CONFIG_KEY);if(cfg){const connect=()=>{try{const c=JSON.parse(localStorage.getItem(CONFIG_KEY)||'{}');connectBackend(c.url,c.key).then(()=>{showUI(user?'servers':'account');}).catch(e=>{console.warn(e);setStatus('BACKEND DISCONNECTED','warning');showUI('account');});}catch(e){console.warn(e);setStatus('BACKEND DISCONNECTED','warning');showUI('account');}};if('requestIdleCallback'in window)requestIdleCallback(connect,{timeout:1400});else setTimeout(connect,350);}}
$('frontierReturnGame').addEventListener('click',()=>hideUI());window.ISLAND_ONLINE={showUI,page,joinServer,saveCloud,publishWorldAction,publishWorldEvent,listGarticFriends:friendProfilesForGroups,createGarticRoom,joinGarticRoom,sendGarticRoomEvent,leaveGarticRoom,isGarticRoomMember,
 broadcastActivity(payload){if(!chatChannel||!user||!activeServer)return Promise.resolve(false);return chatChannel.send({type:'broadcast',event:'activity',payload:{...payload,user_id:user.id,username:profile?.username||'Survivor'}});},
 syncPlayerLocation(){if(!sb||!user||!activeServer)return Promise.resolve(false);const pos=window.ISLAND_GAME_GET_NETWORK_STATE?.();if(!pos)return Promise.resolve(false);return sb.rpc('update_server_player_location',{p_x:pos.x,p_y:pos.y,p_hp:pos.hp,p_level:pos.level}).then(({error})=>{if(error)throw error;return true;});},
 get displayName(){return profile?.display_name||profile?.username||'Survivor'},
 get user(){return user},get activeServer(){return activeServer},get isConnected(){return!!(sb&&user&&activeServer)},get isWorldHost(){return!!worldHost},get worldRevision(){return worldRevision}};
setInterval(()=>{if(sb&&user&&activeServer&&!String(activeServer.id).startsWith('preview-'))sb.rpc('heartbeat_game_server').then(()=>{}).catch(()=>{});},30000);
setInterval(()=>{if(sb&&user)saveCloud();},45000);
window.addEventListener('beforeunload',()=>{if(sb&&user)saveCloud();});
init();
})();