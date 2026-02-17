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

notify pgrst, 'reload schema';
