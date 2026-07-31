-- ============================================================
--  Mango — esquema completo
--  Pegar entero en Supabase → SQL Editor → Run.
--  Es idempotente: se puede correr más de una vez.
-- ============================================================

create extension if not exists pgcrypto;

-- ------------------------------------------------------------
-- Tablas
-- ------------------------------------------------------------

create table if not exists public.profiles (
  id           uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Alguien',
  created_at   timestamptz not null default now()
);

-- Un "espacio" es un libro contable compartido (ej: "Casa").
create table if not exists public.spaces (
  id            uuid primary key default gen_random_uuid(),
  name          text not null,
  base_currency text not null default 'ARS',
  -- rates: cuántas unidades de base_currency vale 1 unidad de otra moneda.
  -- ej con base ARS: {"USD": 1350, "EUR": 1500}
  rates         jsonb not null default '{}'::jsonb,
  created_by    uuid not null references auth.users(id),
  created_at    timestamptz not null default now()
);

create table if not exists public.space_members (
  space_id  uuid not null references public.spaces(id) on delete cascade,
  user_id   uuid not null references auth.users(id) on delete cascade,
  role      text not null default 'member' check (role in ('owner','member')),
  -- pen: el color de lapicera con el que se firma cada movimiento
  pen       text not null default 'azul' check (pen in ('azul','rojo')),
  joined_at timestamptz not null default now(),
  primary key (space_id, user_id)
);

create table if not exists public.accounts (
  id                 uuid primary key default gen_random_uuid(),
  space_id           uuid not null references public.spaces(id) on delete cascade,
  name               text not null,
  currency           text not null default 'ARS',
  initial_balance    numeric(16,2) not null default 0,
  exclude_from_total boolean not null default false,
  archived           boolean not null default false,
  position           int not null default 0,
  created_at         timestamptz not null default now()
);

create table if not exists public.categories (
  id       uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces(id) on delete cascade,
  name     text not null,
  kind     text not null default 'expense' check (kind in ('expense','income')),
  emoji    text not null default '',
  archived boolean not null default false,
  position int not null default 0
);

create table if not exists public.transactions (
  id            uuid primary key default gen_random_uuid(),
  space_id      uuid not null references public.spaces(id) on delete cascade,
  type          text not null check (type in ('expense','income','transfer')),
  amount        numeric(16,2) not null check (amount >= 0),
  account_id    uuid not null references public.accounts(id) on delete restrict,
  to_account_id uuid references public.accounts(id) on delete restrict,
  to_amount     numeric(16,2),          -- transferencias entre monedas distintas
  category_id   uuid references public.categories(id) on delete set null,
  title         text,
  notes         text,
  occurred_at   timestamptz not null default now(),
  due_at        timestamptz,            -- pagos planificados
  paid          boolean not null default true,
  created_by    uuid not null default auth.uid() references auth.users(id),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint transfer_needs_destination
    check (type <> 'transfer' or to_account_id is not null)
);

create index if not exists transactions_space_date_idx
  on public.transactions (space_id, occurred_at desc);

create table if not exists public.budgets (
  id          uuid primary key default gen_random_uuid(),
  space_id    uuid not null references public.spaces(id) on delete cascade,
  category_id uuid not null references public.categories(id) on delete cascade,
  amount      numeric(16,2) not null check (amount > 0),
  currency    text not null default 'ARS',
  period      text not null default 'monthly' check (period in ('monthly','yearly')),
  created_at  timestamptz not null default now(),
  unique (space_id, category_id, period)
);

create table if not exists public.invites (
  code       text primary key,
  space_id   uuid not null references public.spaces(id) on delete cascade,
  created_by uuid not null references auth.users(id),
  expires_at timestamptz not null default (now() + interval '14 days'),
  used_at    timestamptz,
  used_by    uuid references auth.users(id)
);

-- ------------------------------------------------------------
-- Helpers (security definer: evitan recursión infinita en RLS)
-- ------------------------------------------------------------

create or replace function public.is_member(p_space uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (
    select 1 from public.space_members m
    where m.space_id = p_space and m.user_id = auth.uid()
  );
$$;

create or replace function public.shares_space(p_user uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (
    select 1
    from public.space_members mine
    join public.space_members theirs on theirs.space_id = mine.space_id
    where mine.user_id = auth.uid() and theirs.user_id = p_user
  );
$$;

-- ------------------------------------------------------------
-- Perfil automático al registrarse
-- ------------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(
      nullif(new.raw_user_meta_data->>'display_name', ''),
      split_part(new.email, '@', 1)
    )
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- updated_at automático
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists transactions_touch on public.transactions;
create trigger transactions_touch
  before update on public.transactions
  for each row execute function public.touch_updated_at();

-- ------------------------------------------------------------
-- RPC: crear espacio (+ categorías y cuenta por defecto)
-- ------------------------------------------------------------

create or replace function public.create_space(p_name text, p_currency text default 'ARS')
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_space uuid;
begin
  if auth.uid() is null then
    raise exception 'Necesitás iniciar sesión.';
  end if;

  insert into public.spaces (name, base_currency, created_by)
  values (p_name, upper(p_currency), auth.uid())
  returning id into v_space;

  insert into public.space_members (space_id, user_id, role, pen)
  values (v_space, auth.uid(), 'owner', 'azul');

  insert into public.accounts (space_id, name, currency, position)
  values (v_space, 'Efectivo', upper(p_currency), 0);

  insert into public.categories (space_id, name, kind, emoji, position) values
    (v_space, 'Supermercado', 'expense', '🛒', 0),
    (v_space, 'Alquiler',     'expense', '🏠', 1),
    (v_space, 'Servicios',    'expense', '💡', 2),
    (v_space, 'Transporte',   'expense', '🚗', 3),
    (v_space, 'Salidas',      'expense', '🍕', 4),
    (v_space, 'Salud',        'expense', '💊', 5),
    (v_space, 'Mascotas',     'expense', '🐶', 6),
    (v_space, 'Otros',        'expense', '📦', 7),
    (v_space, 'Sueldo',       'income',  '💼', 0),
    (v_space, 'Freelance',    'income',  '💻', 1),
    (v_space, 'Otros ingresos','income', '✨', 2);

  return v_space;
end;
$$;

-- ------------------------------------------------------------
-- RPC: invitar y unirse
-- ------------------------------------------------------------

create or replace function public.create_invite(p_space uuid)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_code text;
begin
  if not public.is_member(p_space) then
    raise exception 'No pertenecés a este espacio.';
  end if;

  -- código corto, legible, sin caracteres ambiguos
  v_code := upper(
    translate(
      substr(encode(gen_random_bytes(8), 'base64'), 1, 8),
      '01OIl+/=', 'ABCDEFGH'
    )
  );

  insert into public.invites (code, space_id, created_by)
  values (v_code, p_space, auth.uid());

  return v_code;
end;
$$;

create or replace function public.join_space(p_code text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_invite public.invites%rowtype;
  v_taken  int;
begin
  if auth.uid() is null then
    raise exception 'Necesitás iniciar sesión.';
  end if;

  select * into v_invite from public.invites
  where code = upper(trim(p_code));

  if not found then
    raise exception 'Ese código no existe.';
  end if;
  if v_invite.used_at is not null then
    raise exception 'Ese código ya fue usado.';
  end if;
  if v_invite.expires_at < now() then
    raise exception 'Ese código venció.';
  end if;

  select count(*) into v_taken from public.space_members
  where space_id = v_invite.space_id and pen = 'azul';

  insert into public.space_members (space_id, user_id, pen)
  values (v_invite.space_id, auth.uid(), case when v_taken > 0 then 'rojo' else 'azul' end)
  on conflict (space_id, user_id) do nothing;

  update public.invites
  set used_at = now(), used_by = auth.uid()
  where code = v_invite.code;

  return v_invite.space_id;
end;
$$;

-- ------------------------------------------------------------
-- Row Level Security
-- ------------------------------------------------------------

alter table public.profiles      enable row level security;
alter table public.spaces        enable row level security;
alter table public.space_members enable row level security;
alter table public.accounts      enable row level security;
alter table public.categories    enable row level security;
alter table public.transactions  enable row level security;
alter table public.budgets       enable row level security;
alter table public.invites       enable row level security;

-- profiles: me veo a mí y a quienes comparten espacio conmigo
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select
  using (id = auth.uid() or public.shares_space(id));

drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles for update
  using (id = auth.uid()) with check (id = auth.uid());

-- spaces
drop policy if exists spaces_select on public.spaces;
create policy spaces_select on public.spaces for select
  using (public.is_member(id));

drop policy if exists spaces_update on public.spaces;
create policy spaces_update on public.spaces for update
  using (public.is_member(id)) with check (public.is_member(id));

-- space_members
drop policy if exists members_select on public.space_members;
create policy members_select on public.space_members for select
  using (public.is_member(space_id));

drop policy if exists members_update on public.space_members;
create policy members_update on public.space_members for update
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists members_delete on public.space_members;
create policy members_delete on public.space_members for delete
  using (user_id = auth.uid());

-- invites: solo se ven los del propio espacio; se crean vía RPC
drop policy if exists invites_select on public.invites;
create policy invites_select on public.invites for select
  using (public.is_member(space_id));

-- tablas de datos: acceso total para miembros del espacio
do $$
declare t text;
begin
  foreach t in array array['accounts','categories','transactions','budgets'] loop
    execute format('drop policy if exists %I_all on public.%I', t, t);
    execute format(
      'create policy %I_all on public.%I for all using (public.is_member(space_id)) with check (public.is_member(space_id))',
      t, t
    );
  end loop;
end $$;

-- ------------------------------------------------------------
-- Realtime
-- ------------------------------------------------------------

do $$
declare t text;
begin
  foreach t in array array['transactions','accounts','categories','budgets','spaces','space_members'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;

-- Necesario para que los eventos DELETE lleguen con la fila completa
alter table public.transactions replica identity full;
alter table public.budgets      replica identity full;
alter table public.accounts     replica identity full;
alter table public.categories   replica identity full;
