create extension if not exists pgcrypto;

create table if not exists public.stories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default timezone('utc', now()),
  expires_at timestamptz not null default timezone('utc', now()) + interval '24 hours',
  caption text,
  visibility text not null default 'public',
  constraint stories_visibility_check
    check (visibility in ('public', 'private', 'friends'))
);

create index if not exists stories_user_created_idx
  on public.stories (user_id, created_at desc);

create index if not exists stories_expires_idx
  on public.stories (expires_at);

create table if not exists public.story_media (
  id uuid primary key default gen_random_uuid(),
  story_id uuid references public.stories(id) on delete cascade,
  owner_user_id uuid not null references public.profiles(id) on delete cascade,
  type text not null,
  provider text not null,
  provider_id text not null,
  playback_url text,
  image_url text,
  poster_url text,
  duration_ms integer,
  width integer,
  height integer,
  size_bytes bigint,
  mime_type text,
  status text not null default 'uploaded',
  created_at timestamptz not null default timezone('utc', now()),
  constraint story_media_type_check
    check (type in ('video', 'image')),
  constraint story_media_provider_check
    check (provider in ('cf_stream', 'cf_images', 'r2'))
);

create index if not exists story_media_story_idx
  on public.story_media (story_id);

create index if not exists story_media_owner_created_idx
  on public.story_media (owner_user_id, created_at desc);

create unique index if not exists story_media_provider_id_unique
  on public.story_media (provider, provider_id);

alter table public.stories disable row level security;
alter table public.story_media disable row level security;

grant select, insert, update, delete on table public.stories to anon, authenticated;
grant select, insert, update, delete on table public.story_media to anon, authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'stories'
    ) then
      alter publication supabase_realtime add table public.stories;
    end if;

    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'story_media'
    ) then
      alter publication supabase_realtime add table public.story_media;
    end if;
  end if;
end
$$;

notify pgrst, 'reload schema';
