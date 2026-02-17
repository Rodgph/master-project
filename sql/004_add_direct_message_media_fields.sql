alter table if exists public.direct_messages
  add column if not exists message_type text not null default 'text',
  add column if not exists media_url text;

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
end
$$;

notify pgrst, 'reload schema';
