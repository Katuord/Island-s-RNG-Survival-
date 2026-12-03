-- v0.11.1: remove recursive RLS evaluation and make server creation atomic.
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create or replace function private.is_chat_server_member(p_server_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
 select coalesce((select auth.uid()) is not null and exists(
  select 1 from public.chat_server_members m
  where m.server_id=p_server_id and m.user_id=(select auth.uid())
 ),false);
$$;
create or replace function private.is_chat_server_admin(p_server_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
 select coalesce((select auth.uid()) is not null and exists(
  select 1 from public.chat_server_members m
  where m.server_id=p_server_id and m.user_id=(select auth.uid()) and m.role in ('owner','admin')
 ),false);
$$;
create or replace function private.is_chat_channel_member(p_channel_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
 select coalesce((select auth.uid()) is not null and exists(
  select 1 from public.chat_channels c
  join public.chat_server_members m on m.server_id=c.server_id
  where c.id=p_channel_id and m.user_id=(select auth.uid())
 ),false);
$$;
create or replace function private.is_chat_voice_channel_member(p_channel_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
 select coalesce((select auth.uid()) is not null and exists(
  select 1 from public.chat_channels c
  join public.chat_server_members m on m.server_id=c.server_id
  where c.id=p_channel_id and c.kind='voice' and m.user_id=(select auth.uid())
 ),false);
$$;
revoke all on function private.is_chat_server_member(uuid) from public, anon;
revoke all on function private.is_chat_server_admin(uuid) from public, anon;
revoke all on function private.is_chat_channel_member(uuid) from public, anon;
revoke all on function private.is_chat_voice_channel_member(uuid) from public, anon;
grant execute on function private.is_chat_server_member(uuid) to authenticated;
grant execute on function private.is_chat_server_admin(uuid) to authenticated;
grant execute on function private.is_chat_channel_member(uuid) to authenticated;
grant execute on function private.is_chat_voice_channel_member(uuid) to authenticated;

drop policy if exists "chat servers visible to public or members" on public.chat_servers;
create policy "chat servers visible to public or members" on public.chat_servers
 for select to authenticated using (
  is_public or owner_id=(select auth.uid()) or private.is_chat_server_member(id)
 );
drop policy if exists "players create own chat servers" on public.chat_servers;
create policy "players create own chat servers" on public.chat_servers
 for insert to authenticated with check (owner_id=(select auth.uid()));
drop policy if exists "owners update own chat servers" on public.chat_servers;
create policy "owners update own chat servers" on public.chat_servers
 for update to authenticated using (owner_id=(select auth.uid()))
 with check (owner_id=(select auth.uid()));
drop policy if exists "owners delete own chat servers" on public.chat_servers;
create policy "owners delete own chat servers" on public.chat_servers
 for delete to authenticated using (owner_id=(select auth.uid()));

drop policy if exists "chat members read memberships" on public.chat_server_members;
create policy "chat members read memberships" on public.chat_server_members
 for select to authenticated using (
  user_id=(select auth.uid()) or private.is_chat_server_admin(server_id)
 );
drop policy if exists "players join public chat servers" on public.chat_server_members;
create policy "players join public chat servers" on public.chat_server_members
 for insert to authenticated with check (
  (user_id=(select auth.uid()) and exists(
   select 1 from public.chat_servers s where s.id=chat_server_members.server_id and (s.is_public or s.owner_id=(select auth.uid()))
  ))
  or (private.is_chat_server_admin(server_id) and exists(
   select 1 from public.friendships f where f.status='accepted' and (
    (f.requester_id=(select auth.uid()) and f.addressee_id=chat_server_members.user_id)
    or (f.addressee_id=(select auth.uid()) and f.requester_id=chat_server_members.user_id)
   )
  ))
 );
drop policy if exists "chat members or owners remove memberships" on public.chat_server_members;
create policy "chat members or owners remove memberships" on public.chat_server_members
 for delete to authenticated using (
  user_id=(select auth.uid()) or private.is_chat_server_admin(server_id)
 );

drop policy if exists "chat server members read channels" on public.chat_channels;
create policy "chat server members read channels" on public.chat_channels
 for select to authenticated using (private.is_chat_server_member(server_id));
drop policy if exists "chat admins create channels" on public.chat_channels;
create policy "chat admins create channels" on public.chat_channels
 for insert to authenticated with check (private.is_chat_server_admin(server_id));
drop policy if exists "chat admins delete channels" on public.chat_channels;
create policy "chat admins delete channels" on public.chat_channels
 for delete to authenticated using (private.is_chat_server_admin(server_id));

drop policy if exists "chat members read messages" on public.chat_messages;
create policy "chat members read messages" on public.chat_messages
 for select to authenticated using (private.is_chat_channel_member(channel_id));
drop policy if exists "chat members send own messages" on public.chat_messages;
create policy "chat members send own messages" on public.chat_messages
 for insert to authenticated with check (
  user_id=(select auth.uid()) and private.is_chat_channel_member(channel_id)
 );
drop policy if exists "players delete own chat messages" on public.chat_messages;
create policy "players delete own chat messages" on public.chat_messages
 for delete to authenticated using (user_id=(select auth.uid()) and private.is_chat_channel_member(channel_id));

-- Create owner membership and initial channels in a single transaction.
create or replace function public.create_chat_server(p_name text,p_description text default '')
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
 v_user_id uuid := (select auth.uid());
 v_server_id uuid;
 v_name text := btrim(coalesce(p_name,''));
 v_description text := btrim(coalesce(p_description,''));
begin
 if v_user_id is null then raise exception 'ログインが必要です。' using errcode='42501'; end if;
 if char_length(v_name)<2 or char_length(v_name)>48 then raise exception 'サーバー名は2〜48文字で入力してください。' using errcode='22023'; end if;
 if char_length(v_description)>180 then raise exception '説明は180文字以内で入力してください。' using errcode='22023'; end if;
 insert into public.chat_servers(owner_id,name,description,is_public)
 values(v_user_id,v_name,v_description,true) returning id into v_server_id;
 insert into public.chat_server_members(server_id,user_id,role)
 values(v_server_id,v_user_id,'owner');
 insert into public.chat_channels(server_id,name,kind,position) values
 (v_server_id,'general','text',0),(v_server_id,'voice','voice',1);
 return v_server_id;
end;
$$;
revoke all on function public.create_chat_server(text,text) from public, anon;
grant execute on function public.create_chat_server(text,text) to authenticated;

-- Realtime policies use non-recursive helper checks too.
drop policy if exists "chat voice members receive private realtime" on realtime.messages;
create policy "chat voice members receive private realtime" on realtime.messages
 for select to authenticated using (
  extension in ('broadcast','presence') and private is true
  and (select realtime.topic()) ~ '^voice:[0-9a-fA-F-]{36}$'
  and private.is_chat_voice_channel_member(substring((select realtime.topic()) from 7)::uuid)
 );
drop policy if exists "chat voice members send private realtime" on realtime.messages;
create policy "chat voice members send private realtime" on realtime.messages
 for insert to authenticated with check (
  extension in ('broadcast','presence') and private is true
  and (select realtime.topic()) ~ '^voice:[0-9a-fA-F-]{36}$'
  and private.is_chat_voice_channel_member(substring((select realtime.topic()) from 7)::uuid)
);
