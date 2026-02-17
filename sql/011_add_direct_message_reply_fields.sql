alter table if exists public.direct_messages
  add column if not exists reply_to_message_id uuid;

do $$
begin
  if to_regclass('public.direct_messages') is null then
    return;
  end if;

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

notify pgrst, 'reload schema';
