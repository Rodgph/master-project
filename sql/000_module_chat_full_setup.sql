-- ModuleChat full setup (profiles + direct messages + media + realtime)
-- Safe to run multiple times.

create extension if not exists pgcrypto;

-- Profiles
create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  username text not null unique,
  bio text not null default '',
  avatar_url text not null default '',
  banner_type text,
  banner_value text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_banner_type_check
    check (banner_type in ('image', 'video', 'gif', 'color') or banner_type is null)
);

alter table if exists public.profiles
  add column if not exists banner_type text,
  add column if not exists banner_value text not null default '';

do $$
begin
  if to_regclass('public.profiles') is null then
    return;
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'profiles_banner_type_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_banner_type_check
      check (banner_type in ('image', 'video', 'gif', 'color') or banner_type is null);
  end if;
end
$$;

create or replace function public.handle_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists set_profiles_updated_at on public.profiles;
create trigger set_profiles_updated_at
before update on public.profiles
for each row
execute function public.handle_updated_at();

alter table if exists public.profiles enable row level security;

drop policy if exists "profiles_select_all" on public.profiles;
create policy "profiles_select_all"
on public.profiles
for select
using (true);

drop policy if exists "profiles_insert_all" on public.profiles;
create policy "profiles_insert_all"
on public.profiles
for insert
with check (true);

drop policy if exists "profiles_update_all" on public.profiles;
create policy "profiles_update_all"
on public.profiles
for update
using (true)
with check (true);

grant usage on schema public to anon, authenticated;
grant select, insert, update on table public.profiles to anon, authenticated;

-- Direct messages
create table if not exists public.direct_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_key text not null,
  sender_profile_id uuid not null references public.profiles(id) on delete cascade,
  recipient_profile_id uuid not null references public.profiles(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default timezone('utc', now()),
  constraint direct_messages_body_check
    check (char_length(trim(body)) > 0 and char_length(body) <= 600),
  constraint direct_messages_participants_check
    check (sender_profile_id <> recipient_profile_id)
);

alter table if exists public.direct_messages
  add column if not exists message_type text not null default 'text',
  add column if not exists media_url text,
  add column if not exists reply_to_message_id uuid;

do $$
begin
  if to_regclass('public.direct_messages') is null then
    return;
  end if;

  update public.direct_messages
  set message_type = 'text'
  where message_type is null
    or message_type not in ('text', 'image', 'gif', 'video', 'audio');

  alter table public.direct_messages
    drop constraint if exists direct_messages_message_type_check;

  alter table public.direct_messages
    add constraint direct_messages_message_type_check
    check (message_type in ('text', 'image', 'gif', 'video', 'audio'));

  if not exists (
    select 1
    from pg_constraint
    where conname = 'direct_messages_reply_to_message_fk'
      and conrelid = 'public.direct_messages'::regclass
  ) then
    alter table public.direct_messages
      add constraint direct_messages_reply_to_message_fk
      foreign key (reply_to_message_id)
      references public.direct_messages(id)
      on delete set null;
  end if;
end
$$;

create index if not exists direct_messages_conversation_created_idx
  on public.direct_messages (conversation_key, created_at asc);

create index if not exists direct_messages_sender_idx
  on public.direct_messages (sender_profile_id);

create index if not exists direct_messages_recipient_idx
  on public.direct_messages (recipient_profile_id);

alter table if exists public.direct_messages disable row level security;
grant select, insert, delete on table public.direct_messages to anon, authenticated;

-- Profile follows
create table if not exists public.profile_follows (
  follower_profile_id uuid not null references public.profiles(id) on delete cascade,
  following_profile_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default timezone('utc', now()),
  constraint profile_follows_not_self_check
    check (follower_profile_id <> following_profile_id),
  primary key (follower_profile_id, following_profile_id)
);

create index if not exists profile_follows_following_idx
  on public.profile_follows (following_profile_id);

create index if not exists profile_follows_follower_created_idx
  on public.profile_follows (follower_profile_id, created_at desc);

alter table if exists public.profile_follows disable row level security;
grant select, insert, delete on table public.profile_follows to anon, authenticated;

-- Group chats
create table if not exists public.group_chats (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  avatar_url text not null default '',
  created_by_profile_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.group_chat_members (
  group_chat_id uuid not null references public.group_chats(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default timezone('utc', now()),
  primary key (group_chat_id, profile_id)
);

create index if not exists group_chat_members_profile_idx
  on public.group_chat_members (profile_id, created_at desc);

create index if not exists group_chat_members_group_idx
  on public.group_chat_members (group_chat_id);

alter table if exists public.group_chats disable row level security;
alter table if exists public.group_chat_members disable row level security;
grant select, insert, delete on table public.group_chats to anon, authenticated;
grant select, insert, delete on table public.group_chat_members to anon, authenticated;

-- Favorite direct messages
create table if not exists public.direct_message_favorites (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  message_id uuid not null references public.direct_messages(id) on delete cascade,
  created_at timestamptz not null default timezone('utc', now()),
  primary key (profile_id, message_id)
);

create index if not exists direct_message_favorites_profile_created_idx
  on public.direct_message_favorites (profile_id, created_at desc);

create index if not exists direct_message_favorites_message_idx
  on public.direct_message_favorites (message_id);

alter table if exists public.direct_message_favorites disable row level security;
grant select, insert, delete on table public.direct_message_favorites to anon, authenticated;

-- Pinned message per conversation
create table if not exists public.direct_message_pins (
  conversation_key text primary key,
  message_id uuid references public.direct_messages(id) on delete set null,
  pinned_by_profile_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists direct_message_pins_message_idx
  on public.direct_message_pins (message_id);

create index if not exists direct_message_pins_pinned_by_idx
  on public.direct_message_pins (pinned_by_profile_id);

create or replace function public.set_direct_message_pins_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

drop trigger if exists set_direct_message_pins_updated_at on public.direct_message_pins;
create trigger set_direct_message_pins_updated_at
before update on public.direct_message_pins
for each row
execute function public.set_direct_message_pins_updated_at();

alter table if exists public.direct_message_pins disable row level security;
grant select, insert, update, delete on table public.direct_message_pins to anon, authenticated;

-- Realtime publication (profiles + direct_messages + follows + groups + favorites + pins)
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
        and tablename = 'direct_messages'
    ) then
      alter publication supabase_realtime add table public.direct_messages;
    end if;

    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'profiles'
    ) then
      alter publication supabase_realtime add table public.profiles;
    end if;

    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'profile_follows'
    ) then
      alter publication supabase_realtime add table public.profile_follows;
    end if;

    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'group_chats'
    ) then
      alter publication supabase_realtime add table public.group_chats;
    end if;

    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'group_chat_members'
    ) then
      alter publication supabase_realtime add table public.group_chat_members;
    end if;

    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'direct_message_favorites'
    ) then
      alter publication supabase_realtime add table public.direct_message_favorites;
    end if;

    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'direct_message_pins'
    ) then
      alter publication supabase_realtime add table public.direct_message_pins;
    end if;
  end if;
end
$$;

-- Storage bucket: direct-message-media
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

-- Storage bucket: profile-media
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

notify pgrst, 'reload schema';
