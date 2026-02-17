alter table if exists public.direct_messages
  add column if not exists reply_to_message_ids uuid[] not null default '{}';

do $$
begin
  if to_regclass('public.direct_messages') is null then
    return;
  end if;

  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'direct_messages'
      and column_name = 'reply_to_message_id'
  ) then
    update public.direct_messages
    set reply_to_message_ids = array[reply_to_message_id]::uuid[]
    where reply_to_message_id is not null
      and coalesce(array_length(reply_to_message_ids, 1), 0) = 0;
  end if;
end
$$;

create index if not exists direct_messages_reply_to_message_ids_idx
  on public.direct_messages using gin (reply_to_message_ids);

notify pgrst, 'reload schema';
