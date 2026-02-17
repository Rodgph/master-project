create table if not exists public.direct_message_edits (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.direct_messages(id) on delete cascade,
  editor_profile_id uuid not null references public.profiles(id) on delete cascade,
  previous_body text not null,
  new_body text not null,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists direct_message_edits_message_created_idx
  on public.direct_message_edits (message_id, created_at desc);

create index if not exists direct_message_edits_editor_created_idx
  on public.direct_message_edits (editor_profile_id, created_at desc);

alter table if exists public.direct_message_edits disable row level security;

grant select, insert on table public.direct_message_edits to anon, authenticated;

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
        and tablename = 'direct_message_edits'
    ) then
      alter publication supabase_realtime add table public.direct_message_edits;
    end if;
  end if;
end
$$;

notify pgrst, 'reload schema';
