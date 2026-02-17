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

alter table public.profile_follows disable row level security;

grant select, insert, delete on table public.profile_follows to anon, authenticated;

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
        and tablename = 'profile_follows'
    ) then
      alter publication supabase_realtime add table public.profile_follows;
    end if;
  end if;
end
$$;

notify pgrst, 'reload schema';
