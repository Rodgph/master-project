create extension if not exists pgcrypto;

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

alter table public.group_chats disable row level security;
alter table public.group_chat_members disable row level security;

grant select, insert, delete on table public.group_chats to anon, authenticated;
grant select, insert, delete on table public.group_chat_members to anon, authenticated;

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
  end if;
end
$$;

notify pgrst, 'reload schema';
