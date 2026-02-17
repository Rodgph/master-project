do $$
begin
  if to_regclass('public.direct_message_pins') is null then
    return;
  end if;

  delete from public.direct_message_pins
  where message_id is null;

  if exists (
    select 1
    from pg_constraint
    where conname = 'direct_message_pins_message_id_fkey'
      and conrelid = 'public.direct_message_pins'::regclass
  ) then
    alter table public.direct_message_pins
      drop constraint direct_message_pins_message_id_fkey;
  end if;

  alter table public.direct_message_pins
    alter column message_id set not null;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'direct_message_pins_message_id_fkey'
      and conrelid = 'public.direct_message_pins'::regclass
  ) then
    alter table public.direct_message_pins
      add constraint direct_message_pins_message_id_fkey
      foreign key (message_id)
      references public.direct_messages(id)
      on delete cascade;
  end if;

  if exists (
    select 1
    from pg_constraint
    where conname = 'direct_message_pins_pkey'
      and conrelid = 'public.direct_message_pins'::regclass
  ) then
    alter table public.direct_message_pins
      drop constraint direct_message_pins_pkey;
  end if;

  alter table public.direct_message_pins
    add constraint direct_message_pins_pkey
    primary key (conversation_key, message_id);
end
$$;

create index if not exists direct_message_pins_conversation_created_idx
  on public.direct_message_pins (conversation_key, created_at desc);

notify pgrst, 'reload schema';
