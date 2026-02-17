insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'direct-message-media',
  'direct-message-media',
  true,
  20971520,
  array[
    'image/jpeg',
    'image/png',
    'image/gif',
    'audio/webm',
    'audio/mpeg',
    'audio/ogg',
    'audio/wav',
    'audio/x-wav',
    'audio/mp4',
    'audio/aac',
    'audio/flac',
    'video/mp4',
    'video/webm',
    'video/quicktime'
  ]::text[]
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

do $$
begin
  if not exists (
    select 1
    from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'direct_message_media_select'
  ) then
    create policy direct_message_media_select
      on storage.objects
      for select
      to anon, authenticated
      using (bucket_id = 'direct-message-media');
  end if;

  if not exists (
    select 1
    from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'direct_message_media_insert'
  ) then
    create policy direct_message_media_insert
      on storage.objects
      for insert
      to anon, authenticated
      with check (bucket_id = 'direct-message-media');
  end if;

  if not exists (
    select 1
    from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'direct_message_media_delete'
  ) then
    create policy direct_message_media_delete
      on storage.objects
      for delete
      to anon, authenticated
      using (bucket_id = 'direct-message-media');
  end if;
end
$$;
