-- Island's RNG [ Survival ] · Frontier multiplayer/auth additions v0.6.0
-- Apply to the existing v0.5 schema. This file contains no service-role key.

-- 1) Username-only authentication lookup. Only the server-side Edge Function
--    with service_role can read this table.
create table if not exists public.username_login_lookup (
  user_id uuid primary key references auth.users(id) on delete cascade,
  username_key text not null unique,
  created_at timestamptz not null default now()
);
alter table public.username_login_lookup enable row level security;
revoke all on public.username_login_lookup from public, anon, authenticated;
drop policy if exists "deny direct access to username lookup" on public.username_login_lookup;
create policy "deny direct access to username lookup"
on public.username_login_lookup for all to anon, authenticated using(false) with check(false);

create or replace function public.sync_username_login_lookup()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if tg_op='UPDATE' and auth.uid() is not null and auth.uid()<>new.id then raise exception 'Not allowed'; end if;
  insert into public.username_login_lookup(user_id,username_key)
  values(new.id,lower(trim(new.username)))
  on conflict(user_id) do update set username_key=excluded.username_key;
  return new;
end; $$;
revoke all on function public.sync_username_login_lookup() from public,anon,authenticated;
create or replace function public.handle_new_frontier_user()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare v_username text;
begin
  v_username:=trim(coalesce(new.raw_user_meta_data->>'username',''));
  if char_length(v_username)<3 or char_length(v_username)>20 or v_username !~ '^[[:alnum:]_-]+$' then
    v_username:='Island_'||substr(replace(new.id::text,'-',''),1,8);
  end if;
  perform pg_advisory_xact_lock(hashtextextended(lower(v_username),0));
  if exists(select 1 from public.username_login_lookup where username_key=lower(v_username)) then
    v_username:='Island_'||substr(replace(new.id::text,'-',''),1,8);
  end if;
  insert into public.profiles(id,username) values(new.id,v_username) on conflict(id) do nothing;
  return new;
end; $$;
revoke all on function public.handle_new_frontier_user() from public,anon,authenticated;
drop trigger if exists sync_username_login_lookup_trigger on public.profiles;
create trigger sync_username_login_lookup_trigger
  after insert or update of username on public.profiles
  for each row execute function public.sync_username_login_lookup();
insert into public.username_login_lookup(user_id,username_key)
select distinct on(lower(trim(p.username))) p.id,lower(trim(p.username))
from public.profiles p where trim(p.username)<>''
order by lower(trim(p.username)),p.created_at
on conflict do nothing;

-- Rate limit for the username-auth Edge Function. Identifiers are SHA-256 hashes.
create table if not exists public.username_auth_limits (
  identity_key text primary key,
  window_started_at timestamptz not null default now(),
  attempts integer not null default 0,
  blocked_until timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.username_auth_limits enable row level security;
revoke all on public.username_auth_limits from public,anon,authenticated;
drop policy if exists "deny direct access to auth limits" on public.username_auth_limits;
create policy "deny direct access to auth limits"
on public.username_auth_limits for all to anon,authenticated using(false) with check(false);
create or replace function public.consume_username_auth_attempt(p_identity_key text)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare v public.username_auth_limits%rowtype;
begin
  if p_identity_key is null or length(p_identity_key)<32 or length(p_identity_key)>128 then return false; end if;
  insert into public.username_auth_limits(identity_key,window_started_at,attempts,updated_at)
    values(p_identity_key,now(),1,now()) on conflict(identity_key) do nothing;
  select * into v from public.username_auth_limits where identity_key=p_identity_key for update;
  if v.blocked_until is not null and v.blocked_until>now() then return false; end if;
  if v.window_started_at<now()-interval '15 minutes' then
    update public.username_auth_limits set window_started_at=now(),attempts=1,blocked_until=null,updated_at=now() where identity_key=p_identity_key;
    return true;
  end if;
  if v.attempts>=9 then
    update public.username_auth_limits set blocked_until=now()+interval '15 minutes',updated_at=now() where identity_key=p_identity_key;
    return false;
  end if;
  update public.username_auth_limits set attempts=attempts+1,updated_at=now() where identity_key=p_identity_key;
  return true;
end; $$;
revoke all on function public.consume_username_auth_attempt(text) from public,anon,authenticated;
grant execute on function public.consume_username_auth_attempt(text) to service_role;

-- 2) One shared world snapshot per server, not one independent island per client.
create table if not exists public.world_states (
  server_id uuid primary key references public.game_servers(id) on delete cascade,
  snapshot jsonb not null default '{}'::jsonb,
  revision bigint not null default 0,
  updated_by uuid references auth.users(id) on delete set null,
  host_user_id uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  check(pg_column_size(snapshot)<=900000)
);
alter table public.world_states add column if not exists host_user_id uuid references auth.users(id) on delete set null;
alter table public.world_states enable row level security;
revoke all on public.world_states from anon,authenticated;
grant select,insert,update on public.world_states to authenticated;
drop policy if exists "world state read by server members" on public.world_states;
create policy "world state read by server members" on public.world_states for select to authenticated
using(exists(select 1 from public.server_members sm where sm.server_id=world_states.server_id and sm.user_id=(select auth.uid())));
drop policy if exists "world state insert by elected host" on public.world_states;
create policy "world state insert by elected host" on public.world_states for insert to authenticated
with check(host_user_id=(select auth.uid()) and exists(
  select 1 from public.server_members sm where sm.server_id=world_states.server_id and sm.user_id=(select auth.uid())
    and sm.last_seen>now()-interval '90 seconds'
    and sm.user_id=(select sm2.user_id from public.server_members sm2 where sm2.server_id=world_states.server_id
      and sm2.last_seen>now()-interval '90 seconds' order by sm2.joined_at,sm2.user_id limit 1)
));
drop policy if exists "world state update by elected host" on public.world_states;
create policy "world state update by elected host" on public.world_states for update to authenticated
using(exists(
  select 1 from public.server_members sm where sm.server_id=world_states.server_id and sm.user_id=(select auth.uid())
    and sm.last_seen>now()-interval '90 seconds'
    and sm.user_id=(select sm2.user_id from public.server_members sm2 where sm2.server_id=world_states.server_id
      and sm2.last_seen>now()-interval '90 seconds' order by sm2.joined_at,sm2.user_id limit 1)
))
with check(host_user_id=(select auth.uid()) and exists(
  select 1 from public.server_members sm where sm.server_id=world_states.server_id and sm.user_id=(select auth.uid())
    and sm.last_seen>now()-interval '90 seconds'
    and sm.user_id=(select sm2.user_id from public.server_members sm2 where sm2.server_id=world_states.server_id
      and sm2.last_seen>now()-interval '90 seconds' order by sm2.joined_at,sm2.user_id limit 1)
));
create index if not exists world_states_updated_by_idx on public.world_states(updated_by);
create index if not exists world_states_host_user_idx on public.world_states(host_user_id);
drop function if exists public.save_frontier_world_state(uuid,jsonb,bigint);
create function public.save_frontier_world_state(p_server_id uuid,p_snapshot jsonb,p_expected_revision bigint)
returns table(snapshot jsonb,revision bigint,accepted boolean,host_user_id uuid)
language plpgsql security invoker set search_path=public,pg_temp as $$
declare v_leader uuid; v_row public.world_states%rowtype;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if p_snapshot is null or pg_column_size(p_snapshot)>900000 then raise exception 'World snapshot is empty or too large'; end if;
  if not exists(select 1 from public.server_members sm where sm.server_id=p_server_id and sm.user_id=auth.uid() and sm.last_seen>now()-interval '90 seconds') then
    raise exception 'Join the game server before syncing its world';
  end if;
  select sm.user_id into v_leader from public.server_members sm where sm.server_id=p_server_id and sm.last_seen>now()-interval '90 seconds'
    order by sm.joined_at,sm.user_id limit 1;
  insert into public.world_states(server_id,snapshot,revision,updated_by,host_user_id,updated_at)
    values(p_server_id,p_snapshot,1,auth.uid(),v_leader,now()) on conflict(server_id) do nothing returning * into v_row;
  if found then return query select v_row.snapshot,v_row.revision,true,v_row.host_user_id; return; end if;
  select * into v_row from public.world_states where server_id=p_server_id for update;
  if v_row.host_user_id is distinct from v_leader then
    update public.world_states set host_user_id=v_leader,updated_at=now() where server_id=p_server_id returning * into v_row;
  end if;
  if auth.uid() is distinct from v_leader or v_row.revision<>coalesce(p_expected_revision,0) then
    return query select v_row.snapshot,v_row.revision,false,v_row.host_user_id; return;
  end if;
  update public.world_states set snapshot=p_snapshot,revision=revision+1,updated_by=auth.uid(),updated_at=now()
    where server_id=p_server_id returning * into v_row;
  return query select v_row.snapshot,v_row.revision,true,v_row.host_user_id;
end; $$;
revoke all on function public.save_frontier_world_state(uuid,jsonb,bigint) from public,anon;
grant execute on function public.save_frontier_world_state(uuid,jsonb,bigint) to authenticated;

-- 3) Authenticated player position. Clients can update only their own position via RPC.
create table if not exists public.server_player_locations (
  server_id uuid not null references public.game_servers(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  x double precision not null,
  y double precision not null,
  hp integer not null default 100,
  level integer not null default 1,
  updated_at timestamptz not null default now(),
  primary key(server_id,user_id),
  check(x between 2 and 85),check(y between 2 and 85),check(hp between 0 and 1000000),check(level between 1 and 1000000)
);
alter table public.server_player_locations enable row level security;
revoke all on public.server_player_locations from anon,authenticated;
grant select,delete on public.server_player_locations to authenticated;
create index if not exists server_player_locations_user_idx on public.server_player_locations(user_id);
drop policy if exists "active server members read player locations" on public.server_player_locations;
create policy "active server members read player locations" on public.server_player_locations for select to authenticated
using(exists(select 1 from public.server_members sm where sm.server_id=server_player_locations.server_id and sm.user_id=(select auth.uid()) and sm.last_seen>now()-interval '90 seconds'));

drop policy if exists "own player location cleanup" on public.server_player_locations;
create policy "own player location cleanup" on public.server_player_locations for delete to authenticated
using((select auth.uid())=user_id);
create or replace function public.update_server_player_location(p_x double precision,p_y double precision,p_hp integer,p_level integer)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare v_server uuid;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select sm.server_id into v_server from public.server_members sm where sm.user_id=auth.uid() and sm.last_seen>now()-interval '90 seconds' limit 1;
  if v_server is null then raise exception 'Join a server first'; end if;
  if p_x is null or p_y is null or p_x not between 2 and 85 or p_y not between 2 and 85 then raise exception 'Invalid player position'; end if;
  insert into public.server_player_locations(server_id,user_id,x,y,hp,level,updated_at)
    values(v_server,auth.uid(),p_x,p_y,greatest(0,least(coalesce(p_hp,100),1000000)),greatest(1,least(coalesce(p_level,1),1000000)),now())
  on conflict(server_id,user_id) do update set x=excluded.x,y=excluded.y,hp=excluded.hp,level=excluded.level,updated_at=now();
end; $$;
revoke all on function public.update_server_player_location(double precision,double precision,integer,integer) from public,anon;
grant execute on function public.update_server_player_location(double precision,double precision,integer,integer) to authenticated;

-- 4) Client actions are queued with auth.uid() supplied by Postgres. Only the
--    elected host can read/claim them and validate them against the world snapshot.
create table if not exists public.world_actions (
  id uuid primary key default gen_random_uuid(),
  server_id uuid not null references public.game_servers(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  action text not null check(action in ('build','gather','damage','repair','repair_all','demolish','craft','research','shop_purchase')),
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  check(pg_column_size(payload)<=10000)
);
create index if not exists world_actions_server_created_idx on public.world_actions(server_id,created_at);
create index if not exists world_actions_user_idx on public.world_actions(user_id);
alter table public.world_actions enable row level security;
revoke all on public.world_actions from anon,authenticated;
grant select,insert,delete on public.world_actions to authenticated;
drop policy if exists "active members submit world actions" on public.world_actions;
create policy "active members submit world actions" on public.world_actions for insert to authenticated
with check(user_id=(select auth.uid()) and exists(select 1 from public.server_members sm where sm.server_id=world_actions.server_id and sm.user_id=(select auth.uid()) and sm.last_seen>now()-interval '90 seconds'));
drop policy if exists "world host reads pending actions" on public.world_actions;
create policy "world host reads pending actions" on public.world_actions for select to authenticated
using(exists(select 1 from public.server_members sm where sm.server_id=world_actions.server_id and sm.user_id=(select auth.uid()) and sm.last_seen>now()-interval '90 seconds'
  and sm.user_id=(select sm2.user_id from public.server_members sm2 where sm2.server_id=world_actions.server_id and sm2.last_seen>now()-interval '90 seconds' order by sm2.joined_at,sm2.user_id limit 1)));
drop policy if exists "world host deletes claimed actions" on public.world_actions;
create policy "world host deletes claimed actions" on public.world_actions for delete to authenticated
using(exists(select 1 from public.server_members sm where sm.server_id=world_actions.server_id and sm.user_id=(select auth.uid()) and sm.last_seen>now()-interval '90 seconds'
  and sm.user_id=(select sm2.user_id from public.server_members sm2 where sm2.server_id=world_actions.server_id and sm2.last_seen>now()-interval '90 seconds' order by sm2.joined_at,sm2.user_id limit 1)));
drop function if exists public.claim_world_action(uuid);
create function public.claim_world_action(p_action_id uuid)
returns table(id uuid,server_id uuid,user_id uuid,action text,payload jsonb,created_at timestamptz)
language plpgsql security invoker set search_path=public,pg_temp as $$
declare v_action public.world_actions%rowtype; v_leader uuid;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select * into v_action from public.world_actions where world_actions.id=p_action_id for update;
  if not found then return; end if;
  select sm.user_id into v_leader from public.server_members sm where sm.server_id=v_action.server_id and sm.last_seen>now()-interval '90 seconds'
    order by sm.joined_at,sm.user_id limit 1;
  if v_leader is distinct from auth.uid() then raise exception 'Only the current world host can claim actions'; end if;
  delete from public.world_actions where world_actions.id=p_action_id;
  return query select v_action.id,v_action.server_id,v_action.user_id,v_action.action,v_action.payload,v_action.created_at;
end; $$;
revoke all on function public.claim_world_action(uuid) from public,anon;
grant execute on function public.claim_world_action(uuid) to authenticated;

-- 5) Server-scoped damage/heal events can only be emitted by the current world host.
create table if not exists public.server_player_events (
  id uuid primary key default gen_random_uuid(),
  server_id uuid not null references public.game_servers(id) on delete cascade,
  target_user_id uuid not null references auth.users(id) on delete cascade,
  source_user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null check(kind in ('player_damage','player_heal')),
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  check(pg_column_size(payload)<=2000)
);
create index if not exists server_player_events_target_idx on public.server_player_events(target_user_id,created_at);
create index if not exists server_player_events_server_idx on public.server_player_events(server_id);
create index if not exists server_player_events_source_idx on public.server_player_events(source_user_id);
alter table public.server_player_events enable row level security;
revoke all on public.server_player_events from anon,authenticated;
grant select,insert,delete on public.server_player_events to authenticated;
drop policy if exists "players read their own server events" on public.server_player_events;
create policy "players read their own server events" on public.server_player_events for select to authenticated
using(target_user_id=(select auth.uid()) and exists(select 1 from public.server_members sm where sm.server_id=server_player_events.server_id and sm.user_id=(select auth.uid()) and sm.last_seen>now()-interval '90 seconds'));
drop policy if exists "world host sends player events" on public.server_player_events;
create policy "world host sends player events" on public.server_player_events for insert to authenticated
with check(source_user_id=(select auth.uid()) and exists(
  select 1 from public.server_members host where host.server_id=server_player_events.server_id and host.user_id=(select auth.uid()) and host.last_seen>now()-interval '90 seconds'
    and host.user_id=(select sm.user_id from public.server_members sm where sm.server_id=server_player_events.server_id and sm.last_seen>now()-interval '90 seconds' order by sm.joined_at,sm.user_id limit 1)
) and exists(select 1 from public.server_player_locations loc where loc.server_id=server_player_events.server_id and loc.user_id=server_player_events.target_user_id and loc.updated_at>now()-interval '12 seconds'));
drop policy if exists "players consume their own events" on public.server_player_events;
create policy "players consume their own events" on public.server_player_events for delete to authenticated using(target_user_id=(select auth.uid()));

-- Presence/positions/world/actions are streamed to active members through Realtime.
do $$ begin alter publication supabase_realtime add table public.world_states; exception when duplicate_object then null; end $$;
do $$ begin alter publication supabase_realtime add table public.server_player_locations; exception when duplicate_object then null; end $$;
do $$ begin alter publication supabase_realtime add table public.world_actions; exception when duplicate_object then null; end $$;
do $$ begin alter publication supabase_realtime add table public.server_player_events; exception when duplicate_object then null; end $$;

-- Refresh server membership and remove stale position when changing/closing servers.
create or replace function public.join_game_server(p_server_id uuid)
returns void language plpgsql set search_path=public,pg_temp as $$
declare v_max integer; v_count integer;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select max_players into v_max from public.game_servers where id=p_server_id and is_public=true;
  if v_max is null then raise exception 'Server not found or private'; end if;
  select count(*) into v_count from public.server_members where server_id=p_server_id and last_seen>now()-interval '90 seconds' and user_id<>auth.uid();
  if v_count>=v_max then raise exception 'Server is full'; end if;
  delete from public.server_members where user_id=auth.uid();
  delete from public.server_player_locations where user_id=auth.uid();
  insert into public.server_members(server_id,user_id,joined_at,last_seen) values(p_server_id,auth.uid(),now(),now());
  update public.profiles set active_server_id=p_server_id,updated_at=now() where id=auth.uid();
end; $$;
create or replace function public.leave_game_server()
returns void language plpgsql set search_path=public,pg_temp as $$
begin
  delete from public.server_player_locations where user_id=auth.uid();
  delete from public.server_members where user_id=auth.uid();
  update public.profiles set active_server_id=null where id=auth.uid();
end; $$;