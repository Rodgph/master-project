alter table public.profiles
  add column if not exists banner_type text,
  add column if not exists banner_value text not null default '';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'profiles_banner_type_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_banner_type_check
      check (banner_type in ('image', 'video', 'gif', 'color') or banner_type is null);
  end if;
end
$$;

notify pgrst, 'reload schema';
