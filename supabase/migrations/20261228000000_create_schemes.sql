-- Schemes that the application can list. Only published rows are visible to app users.
create table public.schemes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique
    constraint schemes_code_format check (code ~ '^[A-Z0-9]+(-[A-Z0-9]+)*$'),
  name text not null
    constraint schemes_name_not_blank check (btrim(name) <> ''),
  description text not null
    constraint schemes_description_not_blank check (btrim(description) <> ''),
  jurisdiction text not null
    constraint schemes_jurisdiction_allowed check (jurisdiction in ('central', 'kerala')),
  status text not null default 'draft'
    constraint schemes_status_allowed check (status in ('draft', 'published', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.created_at := old.created_at;
  new.updated_at := now();
  return new;
end;
$$;

-- A trigger does not need EXECUTE on its function to fire, so no API role gets it.
revoke execute on function public.set_updated_at() from public, anon, authenticated, service_role;

create trigger schemes_set_updated_at
  before update on public.schemes
  for each row execute function public.set_updated_at();

-- Two separate layers. Privileges say which commands a role may run at all;
-- RLS says which rows those commands may touch.
alter table public.schemes enable row level security;

-- service_role is revoked too: nothing uses it, and it bypasses RLS.
revoke all on table public.schemes from public, anon, authenticated, service_role;
grant select on table public.schemes to anon, authenticated;

create policy "Published schemes are readable"
  on public.schemes
  for select
  to anon, authenticated
  using (status = 'published');

-- No insert, update or delete policy: app users cannot write, even if a privilege
-- were granted by mistake.
