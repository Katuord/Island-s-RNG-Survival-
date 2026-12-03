-- v0.9.2: remove circular group RLS and support private media in all chat rooms.
-- Safe to re-run on databases where the live repair has already been applied.

create or replace function public.is_frontier_group_member(p_group_id uuid)
returns boolean
language sql stable security definer
set search_path = public, pg_temp
set row_security = off
as $$
  select exists (
    select 1 from public.group_members gm
    where gm.group_id = p_group_id and gm.user_id = auth.uid()
  );
$$;

create or replace function public.is_frontier_group_owner(p_group_id uuid)
returns boolean
language sql stable security definer
set search_path = public, pg_temp
set row_security = off
as $$
  select exists (
    select 1 from public.friend_groups fg
    where fg.id = p_group_id and fg.owner_id = auth.uid()
  );
$$;

revoke all on function public.is_frontier_group_member(uuid) from public;
revoke all on function public.is_frontier_group_owner(uuid) from public;
grant execute on function public.is_frontier_group_member(uuid) to authenticated;
grant execute on function public.is_frontier_group_owner(uuid) to authenticated;

drop policy if exists "group owner and members read group" on public.friend_groups;
drop policy if exists "group visible to members" on public.friend_groups;
create policy "group owner and members read group" on public.friend_groups
for select to authenticated
using (owner_id = auth.uid() or public.is_frontier_group_member(id));

drop policy if exists "group member list" on public.group_members;
create policy "group member list" on public.group_members
for select to authenticated
using (user_id = auth.uid() or public.is_frontier_group_member(group_id));

drop policy if exists "group owner invites accepted friends" on public.group_members;
create policy "group owner invites accepted friends" on public.group_members
for insert to authenticated
with check (
  (user_id = auth.uid() and role = 'owner' and public.is_frontier_group_owner(group_id))
  or
  (role = 'member' and public.is_frontier_group_owner(group_id)
    and exists (
      select 1 from public.friendships f
      where f.status = 'accepted'
      and (
        (f.requester_id = auth.uid() and f.addressee_id = group_members.user_id)
        or (f.addressee_id = auth.uid() and f.requester_id = group_members.user_id)
      )
    )
  )
);

drop policy if exists "group messages by members" on public.group_messages;
create policy "group messages by members" on public.group_messages
for select to authenticated
using (public.is_frontier_group_member(group_id));

drop policy if exists "group send by members" on public.group_messages;
create policy "group send by members" on public.group_messages
for insert to authenticated
with check (user_id = auth.uid() and public.is_frontier_group_member(group_id));

alter table public.direct_messages add column if not exists attachments jsonb not null default '[]'::jsonb;
alter table public.group_messages add column if not exists attachments jsonb not null default '[]'::jsonb;
alter table public.global_messages add column if not exists attachments jsonb not null default '[]'::jsonb;
alter table public.clan_messages add column if not exists attachments jsonb not null default '[]'::jsonb;

do $$
begin
  if not exists(select 1 from pg_constraint where conrelid='public.direct_messages'::regclass and conname='direct_messages_attachments_array')
  then alter table public.direct_messages add constraint direct_messages_attachments_array check(jsonb_typeof(attachments)='array'); end if;
  if not exists(select 1 from pg_constraint where conrelid='public.group_messages'::regclass and conname='group_messages_attachments_array')
  then alter table public.group_messages add constraint group_messages_attachments_array check(jsonb_typeof(attachments)='array'); end if;
  if not exists(select 1 from pg_constraint where conrelid='public.global_messages'::regclass and conname='global_messages_attachments_array')
  then alter table public.global_messages add constraint global_messages_attachments_array check(jsonb_typeof(attachments)='array'); end if;
  if not exists(select 1 from pg_constraint where conrelid='public.clan_messages'::regclass and conname='clan_messages_attachments_array')
  then alter table public.clan_messages add constraint clan_messages_attachments_array check(jsonb_typeof(attachments)='array'); end if;
end $$;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('chat-media','chat-media',false,15728640,
  array['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm','video/quicktime'])
on conflict(id) do update
set public=false,file_size_limit=15728640,allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists "chat media upload own folder" on storage.objects;
create policy "chat media upload own folder" on storage.objects
for insert to authenticated
with check (
  bucket_id='chat-media'
  and (storage.foldername(name))[1]=(select auth.uid())::text
);

drop policy if exists "chat media read shared attachments" on storage.objects;
create policy "chat media read shared attachments" on storage.objects
for select to authenticated
using (
  bucket_id='chat-media'
  and (
    (storage.foldername(name))[1]=(select auth.uid())::text
    or exists (
      select 1 from public.direct_messages dm
      where dm.attachments @> jsonb_build_array(jsonb_build_object('path',storage.objects.name))
        and (dm.sender_id=auth.uid() or dm.receiver_id=auth.uid())
    )
    or exists (
      select 1 from public.group_messages gm
      where gm.attachments @> jsonb_build_array(jsonb_build_object('path',storage.objects.name))
        and public.is_frontier_group_member(gm.group_id)
    )
    or exists (
      select 1 from public.global_messages gm
      where gm.attachments @> jsonb_build_array(jsonb_build_object('path',storage.objects.name))
    )
    or exists (
      select 1 from public.clan_messages cm
      join public.clan_members mine on mine.clan_id=cm.clan_id
      where cm.attachments @> jsonb_build_array(jsonb_build_object('path',storage.objects.name))
        and mine.user_id=auth.uid()
    )
  )
);

drop policy if exists "chat media delete own folder" on storage.objects;
create policy "chat media delete own folder" on storage.objects
for delete to authenticated
using (
  bucket_id='chat-media'
  and (storage.foldername(name))[1]=(select auth.uid())::text
);
