-- The license server's database (Supabase project vfd-vault-licenses). Already applied; kept here so the
-- schema the functions rely on is on record. Only the service role (the server functions) touches it.

create table public.licenses (
  id uuid primary key default gen_random_uuid(),
  key text not null unique check (key ~ '^VFDV(-[0-9A-HJKMNP-TV-Z]{4}){4}$'),
  status text not null default 'active' check (status in ('active','disabled','refunded')),
  source text not null check (source in ('sale','admin')),
  email text check (char_length(email) <= 320),
  note text check (char_length(note) <= 500),
  max_devices int not null default 3 check (max_devices between 1 and 50),
  polar_order_id text unique,
  checkout_id text unique,
  amount_cents int,
  currency text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index licenses_email_idx on public.licenses (lower(email));
create index licenses_created_idx on public.licenses (created_at desc);

create table public.activations (
  id uuid primary key default gen_random_uuid(),
  license_id uuid not null references public.licenses(id) on delete cascade,
  device_id text not null check (device_id ~ '^[A-Za-z0-9_-]{16,64}$'),
  label text check (char_length(label) <= 60),
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  unique (license_id, device_id)
);
create index activations_license_idx on public.activations (license_id);

create table public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  added_at timestamptz not null default now()
);

create table public.signing_keys (
  id int primary key default 1 check (id = 1),
  private_jwk jsonb not null,
  public_jwk jsonb not null,
  created_at timestamptz not null default now()
);

create table public.events (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  kind text not null,
  license_id uuid references public.licenses(id) on delete set null,
  detail jsonb
);
create index events_at_idx on public.events (at desc);
create index events_license_idx on public.events (license_id);

alter table public.licenses enable row level security;
alter table public.activations enable row level security;
alter table public.admins enable row level security;
alter table public.signing_keys enable row level security;
alter table public.events enable row level security;
revoke all on public.licenses, public.activations, public.admins, public.signing_keys, public.events from anon, authenticated;

-- Add a phone to a key in one step with the key locked, so phones unlocking at once can't pass the limit.
create or replace function public.activate_device(p_license uuid, p_device text, p_label text, p_may_add boolean)
returns text language plpgsql set search_path = '' as $$
declare lic record; n int;
begin
  select id, status, max_devices into lic from public.licenses where id = p_license for update;
  if not found then return 'not_found'; end if;
  if lic.status <> 'active' then return lic.status; end if;
  update public.activations set last_seen = now() where license_id = p_license and device_id = p_device;
  if found then return 'ok'; end if;
  if not p_may_add then return 'device_removed'; end if;
  select count(*) into n from public.activations where license_id = p_license;
  if n >= lic.max_devices then return 'device_limit'; end if;
  insert into public.activations (license_id, device_id, label) values (p_license, p_device, p_label);
  return 'added';
end; $$;

create or replace function public.license_stats() returns json language sql stable set search_path = '' as $$
  select json_build_object('total', count(*), 'sales', count(*) filter (where source = 'sale'), 'made', count(*) filter (where source = 'admin'),
    'active', count(*) filter (where status = 'active'), 'off', count(*) filter (where status <> 'active'),
    'revenue_cents', coalesce(sum(amount_cents) filter (where source = 'sale' and status <> 'refunded'), 0)) from public.licenses;
$$;

revoke all on function public.activate_device(uuid, text, text, boolean) from public, anon, authenticated;
revoke all on function public.license_stats() from public, anon, authenticated;
grant execute on function public.activate_device(uuid, text, text, boolean) to service_role;
grant execute on function public.license_stats() to service_role;
