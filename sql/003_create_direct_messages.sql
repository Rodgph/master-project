create extension if not exists pgcrypto;

create table if not exists public.direct_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_key text not null,
  sender_profile_id uuid not null references public.profiles(id) on delete cascade,
  recipient_profile_id uuid not null references public.profiles(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default timezone('utc', now()),
  constraint direct_messages_body_check check (char_length(trim(body)) > 0 and char_length(body) <= 600),
  constraint direct_messages_participants_check check (sender_profile_id <> recipient_profile_id)
);

create index if not exists direct_messages_conversation_created_idx
  on public.direct_messages (conversation_key, created_at asc);

create index if not exists direct_messages_sender_idx
  on public.direct_messages (sender_profile_id);

create index if not exists direct_messages_recipient_idx
  on public.direct_messages (recipient_profile_id);

alter table public.direct_messages disable row level security;

grant select, insert on table public.direct_messages to anon, authenticated;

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
  end if;
end
$$;

notify pgrst, 'reload schema';
