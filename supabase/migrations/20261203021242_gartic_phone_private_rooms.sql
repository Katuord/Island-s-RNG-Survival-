create table if not exists public.gartic_room_members (
  room_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  host_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '4 hours'),
  primary key (room_id, user_id),
  constraint gartic_room_member_expiry check (expires_at > created_at)
);
create index if not exists gartic_room_members_user_expiry_idx on public.gartic_room_members(user_id, expires_at);
alter table public.gartic_room_members enable row level security;
grant select, insert, delete on public.gartic_room_members to authenticated;
drop policy if exists "gartic room members can read own room" on public.gartic_room_members;
create policy "gartic room members can read own room" on public.gartic_room_members
 for select to authenticated using (user_id=(select auth.uid()) or host_id=(select auth.uid()));
drop policy if exists "gartic host can invite accepted friends" on public.gartic_room_members;
create policy "gartic host can invite accepted friends" on public.gartic_room_members
 for insert to authenticated with check (
  host_id=(select auth.uid()) and (
   user_id=(select auth.uid()) or exists (
    select 1 from public.friendships f where f.status='accepted' and (
     (f.requester_id=(select auth.uid()) and f.addressee_id=user_id) or
     (f.addressee_id=(select auth.uid()) and f.requester_id=user_id)
    )
   )
  )
 );
drop policy if exists "gartic members or host can leave room" on public.gartic_room_members;
create policy "gartic members or host can leave room" on public.gartic_room_members
 for delete to authenticated using (user_id=(select auth.uid()) or host_id=(select auth.uid()));
drop policy if exists "gartic room members receive private broadcasts" on realtime.messages;
create policy "gartic room members receive private broadcasts" on realtime.messages
 for select to authenticated using (
  extension='broadcast' and private is true and exists (
   select 1 from public.gartic_room_members m where m.user_id=(select auth.uid())
    and m.expires_at>now() and ('gartic:'||m.room_id::text)=(select realtime.topic())
  )
 );
drop policy if exists "gartic room members send private broadcasts" on realtime.messages;
create policy "gartic room members send private broadcasts" on realtime.messages
 for insert to authenticated with check (
  extension='broadcast' and private is true and exists (
   select 1 from public.gartic_room_members m where m.user_id=(select auth.uid())
    and m.expires_at>now() and ('gartic:'||m.room_id::text)=(select realtime.topic())
  )
 );
