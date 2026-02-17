create table if not exists public.profile_stories (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  media_type text not null default 'image',
  media_url text,
  text_overlay text,
  background_color text,
  created_at timestamptz not null default timezone('utc', now()),
  expires_at timestamptz not null default timezone('utc', now()) + interval '24 hours'
);

alter table if exists public.profile_stories
  add column if not exists media_type text not null default 'image',
  add column if not exists media_url text,
  add column if not exists text_overlay text,
  add column if not exists background_color text,
  add column if not exists created_at timestamptz not null default timezone('utc', now()),
  add column if not exists expires_at timestamptz not null default timezone('utc', now()) + interval '24 hours';

do $$
begin
  if to_regclass('public.profile_stories') is null then
    return;
  end if;

  update public.profile_stories
  set media_type = 'image'
  where media_type is null
    or media_type not in ('image', 'gif', 'video', 'text');

  alter table public.profile_stories
    drop constraint if exists profile_stories_media_type_check;

  alter table public.profile_stories
    add constraint profile_stories_media_type_check
    check (media_type in ('image', 'gif', 'video', 'text'));

  alter table public.profile_stories
    drop constraint if exists profile_stories_content_check;

  alter table public.profile_stories
    add constraint profile_stories_content_check
    check (
      (media_type = 'text' and coalesce(char_length(trim(text_overlay)), 0) > 0)
      or
      (media_type <> 'text' and coalesce(char_length(trim(media_url)), 0) > 0)
    );
end
$$;

create index if not exists profile_stories_profile_created_idx
  on public.profile_stories (profile_id, created_at desc);

create index if not exists profile_stories_expires_idx
  on public.profile_stories (expires_at desc);

alter table if exists public.profile_stories disable row level security;

grant select, insert, delete on table public.profile_stories to anon, authenticated;

do $$
begin
  if exists (
    select 1
    from pg_publication
    where pubname = 'supabase_realtime'
  ) then
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'profile_stories'
    ) then
      alter publication supabase_realtime add table public.profile_stories;
    end if;
  end if;
end
$$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'story-media',
  'story-media',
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
      and policyname = 'story_media_select'
  ) then
    create policy story_media_select
      on storage.objects
      for select
      to anon, authenticated
      using (bucket_id = 'story-media');
  end if;

  if not exists (
    select 1
    from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'story_media_insert'
  ) then
    create policy story_media_insert
      on storage.objects
      for insert
      to anon, authenticated
      with check (bucket_id = 'story-media');
  end if;

  if not exists (
    select 1
    from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'story_media_delete'
  ) then
    create policy story_media_delete
      on storage.objects
      for delete
      to anon, authenticated
      using (bucket_id = 'story-media');
  end if;
end
$$;

notify pgrst, 'reload schema';
