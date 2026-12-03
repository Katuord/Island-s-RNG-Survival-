-- v0.9.1: profile display name and media attachments for every chat channel
alter table public.profiles add column if not exists display_name text not null default '';
update public.profiles set display_name=username where display_name is null or btrim(display_name)='';

alter table public.direct_messages add column if not exists attachments jsonb not null default '[]'::jsonb;
alter table public.group_messages add column if not exists attachments jsonb not null default '[]'::jsonb;
alter table public.global_messages add column if not exists attachments jsonb not null default '[]'::jsonb;
alter table public.clan_messages add column if not exists attachments jsonb not null default '[]'::jsonb;

do $$ begin
 if not exists(select 1 from pg_constraint where conrelid='public.direct_messages'::regclass and conname='direct_messages_attachments_array')
 then alter table public.direct_messages add constraint direct_messages_attachments_array check(jsonb_typeof(attachments)='array'); end if;
 if not exists(select 1 from pg_constraint where conrelid='public.group_messages'::regclass and conname='group_messages_attachments_array')
 then alter table public.group_messages add constraint group_messages_attachments_array check(jsonb_typeof(attachments)='array'); end if;
 if not exists(select 1 from pg_constraint where conrelid='public.global_messages'::regclass and conname='global_messages_attachments_array')
 then alter table public.global_messages add constraint global_messages_attachments_array check(jsonb_typeof(attachments)='array'); end if;
 if not exists(select 1 from pg_constraint where conrelid='public.clan_messages'::regclass and conname='clan_messages_attachments_array')
 then alter table public.clan_messages add constraint clan_messages_attachments_array check(jsonb_typeof(attachments)='array'); end if;
end $$;

create index if not exists direct_messages_attachments_gin on public.direct_messages using gin(attachments);
create index if not exists group_messages_attachments_gin on public.group_messages using gin(attachments);
create index if not exists global_messages_attachments_gin on public.global_messages using gin(attachments);
create index if not exists clan_messages_attachments_gin on public.clan_messages using gin(attachments);

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('chat-media','chat-media',false,15728640,array['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm','video/quicktime'])
on conflict(id) do update set public=false,file_size_limit=15728640,allowed_mime_types=excluded.allowed_mime_types;

-- Exact row correlation is important: a member of one group/clan must never
-- inherit access to messages or attachments belonging to a different group/clan.
drop policy if exists "group messages by members" on public.group_messages;
create policy "group messages by members" on public.group_messages for select to authenticated
using(exists(select 1 from public.group_members gm where gm.group_id=group_messages.group_id and gm.user_id=(select auth.uid())));
drop policy if exists "group send by members" on public.group_messages;
create policy "group send by members" on public.group_messages for insert to authenticated
with check(user_id=(select auth.uid()) and exists(
 select 1 from public.group_members gm where gm.group_id=group_messages.group_id and gm.user_id=(select auth.uid())
));
drop policy if exists "clan chat read members" on public.clan_messages;
create policy "clan chat read members" on public.clan_messages for select to authenticated
using(exists(select 1 from public.clan_members cm where cm.clan_id=clan_messages.clan_id and cm.user_id=(select auth.uid())));
drop policy if exists "clan chat send members" on public.clan_messages;
create policy "clan chat send members" on public.clan_messages for insert to authenticated
with check(user_id=(select auth.uid()) and exists(
 select 1 from public.clan_members cm where cm.clan_id=clan_messages.clan_id and cm.user_id=(select auth.uid())
));

-- Private media is uploadable/removable only by its owner. Reads are granted
-- only when a message row is visible to the current authenticated user.
drop policy if exists "chat media upload own folder" on storage.objects;
create policy "chat media upload own folder" on storage.objects for insert to authenticated
with check(bucket_id='chat-media' and (storage.foldername(name))[1]=(select auth.uid())::text);
drop policy if exists "chat media read shared attachments" on storage.objects;
create policy "chat media read shared attachments" on storage.objects for select to authenticated
using(
 bucket_id='chat-media' and (
  (storage.foldername(name))[1]=(select auth.uid())::text
  or exists(select 1 from public.direct_messages dm
    where dm.attachments @> jsonb_build_array(jsonb_build_object('path',storage.objects.name))
      and (dm.sender_id=(select auth.uid()) or dm.receiver_id=(select auth.uid())))
  or exists(select 1 from public.group_messages gm
    join public.group_members mine on mine.group_id=gm.group_id and mine.user_id=(select auth.uid())
    where gm.attachments @> jsonb_build_array(jsonb_build_object('path',storage.objects.name)))
  or exists(select 1 from public.global_messages gl
    where gl.channel='global'
      and gl.attachments @> jsonb_build_array(jsonb_build_object('path',storage.objects.name)))
  or exists(select 1 from public.clan_messages cm
    join public.clan_members mine on mine.clan_id=cm.clan_id and mine.user_id=(select auth.uid())
    where cm.attachments @> jsonb_build_array(jsonb_build_object('path',storage.objects.name)))
 )
);
drop policy if exists "chat media delete own folder" on storage.objects;
create policy "chat media delete own folder" on storage.objects for delete to authenticated
using(bucket_id='chat-media' and (storage.foldername(name))[1]=(select auth.uid())::text);
