insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'profile-media',
  'profile-media',
  true,
  26214400,
  array[
    'image/jpeg',
    'image/png',
    'image/gif',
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
      and policyname = 'profile_media_select'
  ) then
    create policy profile_media_select
      on storage.objects
      for select
      to anon, authenticated
      using (bucket_id = 'profile-media');
  end if;

  if not exists (
    select 1
    from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'profile_media_insert'
  ) then
    create policy profile_media_insert
      on storage.objects
      for insert
      to anon, authenticated
      with check (bucket_id = 'profile-media');
  end if;

  if not exists (
    select 1
    from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'profile_media_delete'
  ) then
    create policy profile_media_delete
      on storage.objects
      for delete
      to anon, authenticated
      using (bucket_id = 'profile-media');
  end if;
end
$$;
