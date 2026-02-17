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

notify pgrst, 'reload schema';
