-- v0.9.0: private DM/group media and owner-managed group members
alter table public.direct_messages add column if not exists attachments jsonb not null default '[]'::jsonb;
alter table public.group_messages add column if not exists attachments jsonb not null default '[]'::jsonb;
do $$ begin
 if not exists(select 1 from pg_constraint where conrelid='public.direct_messages'::regclass and conname='direct_messages_attachments_array')
 then alter table public.direct_messages add constraint direct_messages_attachments_array check(jsonb_typeof(attachments)='array'); end if;
 if not exists(select 1 from pg_constraint where conrelid='public.group_messages'::regclass and conname='group_messages_attachments_array')
 then alter table public.group_messages add constraint group_messages_attachments_array check(jsonb_typeof(attachments)='array'); end if;
end $$;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('chat-media','chat-media',false,15728640,array['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm','video/quicktime'])
on conflict(id) do update set public=false,file_size_limit=15728640,allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists "chat media upload own folder" on storage.objects;
create policy "chat media upload own folder" on storage.objects for insert to authenticated
with check(bucket_id='chat-media' and (storage.foldername(name))[1]=(select auth.uid())::text);
drop policy if exists "chat media read shared attachments" on storage.objects;
create policy "chat media read shared attachments" on storage.objects for select to authenticated using(
 bucket_id='chat-media' and (
  (storage.foldername(name))[1]=(select auth.uid())::text
  or exists(select 1 from public.direct_messages dm
   where dm.attachments @> jsonb_build_array(jsonb_build_object('path',storage.objects.name))
    and (dm.sender_id=(select auth.uid()) or dm.receiver_id=(select auth.uid())))
  or exists(select 1 from public.group_messages gm
   join public.group_members mine on mine.group_id=gm.group_id and mine.user_id=(select auth.uid())
   where gm.attachments @> jsonb_build_array(jsonb_build_object('path',storage.objects.name)))
 )
);
drop policy if exists "chat media delete own folder" on storage.objects;
create policy "chat media delete own folder" on storage.objects for delete to authenticated
using(bucket_id='chat-media' and (storage.foldername(name))[1]=(select auth.uid())::text);
drop policy if exists "group member list" on public.group_members;
create policy "group member list" on public.group_members for select to authenticated
using(user_id=(select auth.uid()) or exists(
 select 1 from public.friend_groups g where g.id=group_members.group_id and g.owner_id=(select auth.uid())
));
drop policy if exists "group owner invites accepted friends" on public.group_members;
create policy "group owner invites accepted friends" on public.group_members for insert to authenticated
with check(
 (user_id=(select auth.uid()) and role='owner' and exists(
   select 1 from public.friend_groups g where g.id=group_members.group_id and g.owner_id=(select auth.uid())
 ))
 or
 (role='member' and exists(
   select 1 from public.friend_groups g where g.id=group_members.group_id and g.owner_id=(select auth.uid())
 ) and exists(
   select 1 from public.friendships f where f.status='accepted'
    and ((f.requester_id=(select auth.uid()) and f.addressee_id=group_members.user_id)
      or (f.addressee_id=(select auth.uid()) and f.requester_id=group_members.user_id))
 ))
);
