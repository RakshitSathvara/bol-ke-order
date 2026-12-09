-- Plan 04, step 1: sign-in by phone number, and each side's first-time setup.
--
-- Additive: the code already live keeps working on this schema until the new
-- code is deployed (CONTRIBUTING, rule 7). The one row change it makes to
-- live data is deleting the accounts left from the password sign-in, which
-- no code reads.

-- ---------------------------------------------------------------------------
-- Shops and distributors: an address, and when the first-time setup finished
-- ---------------------------------------------------------------------------
-- The rows that exist were set up before there was a setup, so they count as
-- done. A shop or distributor created by a sign-in starts with null.

alter table shops add column if not exists address text check (length(address) <= 300);
alter table shops add column if not exists setup_done_at timestamptz;
update shops set setup_done_at = now() where setup_done_at is null;

-- README: "still written, no longer read". A shop that signs up has no
-- distributor until one accepts it.
alter table shops alter column distributor_id drop not null;

alter table distributors add column if not exists address text check (length(address) <= 300);
alter table distributors add column if not exists setup_done_at timestamptz;
update distributors set setup_done_at = now() where setup_done_at is null;

-- ---------------------------------------------------------------------------
-- A link needs the other side's yes (Plan 04, decision 1)
-- ---------------------------------------------------------------------------
--   pending   one side asked; requested_by says which
--   active    both agreed: the shop sees the distributor's items and prices,
--             can order from it, and the distributor sees the shop's orders
--   declined  the other side said no; the shop can ask again
--
-- status defaults to active, so the rows that exist, and the rows the live
-- "Add a shop" writes until the new code is deployed, stay as they are.
-- requested_by is null on those rows: they were made before anyone asked.

alter table shop_distributors
  add column if not exists status text not null default 'active'
    check (status in ('pending', 'active', 'declined')),
  add column if not exists requested_by text check (requested_by in ('shop', 'distributor')),
  add column if not exists decided_at timestamptz;

create index if not exists shop_distributors_distributor_status_idx
  on shop_distributors (distributor_id, status);

-- ---------------------------------------------------------------------------
-- Accounts: one per phone number, from its first sign-in
-- ---------------------------------------------------------------------------
-- login_id is the number in international form (+91...), and is unique, so a
-- number is a shop or a distributor, never both (decision 6). The account
-- exists before its shop or business does, so both ids start empty.

-- Left from the password sign-in (removed on 29 Nov). Nothing can use them.
delete from accounts where password_hash is not null;

alter table accounts drop constraint if exists accounts_check;
alter table accounts alter column password_hash drop not null;
alter table accounts alter column distributor_id drop not null;
alter table accounts alter column display_name drop not null;
alter table accounts
  add constraint accounts_one_side
    check (
      (role = 'store' and distributor_id is null)
      or (role = 'distributor' and shop_id is null)
    ),
  add constraint accounts_login_is_phone
    check (login_id ~ '^\+[1-9][0-9]{7,14}$');

-- ---------------------------------------------------------------------------
-- A distributor a shop wants that is not with us yet (decision 8)
-- ---------------------------------------------------------------------------
-- Kept for the team, and shown only to the shop that typed it. Nothing is
-- sent to that number. When the number signs up as a distributor, each
-- waiting row becomes a pending link asked by its shop, and is marked joined.

create table if not exists distributor_requests (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops (id) on delete cascade,
  name text not null check (length(name) between 1 and 80),
  address text check (length(address) <= 300),
  phone text not null check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  status text not null default 'waiting' check (status in ('waiting', 'joined', 'dropped')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (shop_id, phone)
);

create index if not exists distributor_requests_phone_idx on distributor_requests (phone, status);

alter table distributor_requests enable row level security;

-- ---------------------------------------------------------------------------
-- A shop a distributor supplies that has not signed up yet
-- ---------------------------------------------------------------------------
-- The same, the other way round: shown only to the distributor that typed it.
-- When the number signs up as a shop, it becomes a pending link asked by the
-- distributor, the first thing on the shop's second setup screen.

create table if not exists shop_invites (
  id uuid primary key default gen_random_uuid(),
  distributor_id uuid not null references distributors (id) on delete cascade,
  shop_name text not null check (length(shop_name) between 1 and 80),
  phone text not null check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  status text not null default 'waiting' check (status in ('waiting', 'joined', 'dropped')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (distributor_id, phone)
);

create index if not exists shop_invites_phone_idx on shop_invites (phone, status);

alter table shop_invites enable row level security;

-- ---------------------------------------------------------------------------
-- The groceries a shop picked at setup (Plan 04, step 9)
-- ---------------------------------------------------------------------------
-- Not a list of what it may order: speech-to-text listens for these names
-- first, and the Catalogue screen can show "my items". Named shop_picks, not
-- shop_items as the plan has it, because another branch's migration already
-- creates a shop_items table for the shop's stock.

create table if not exists shop_picks (
  shop_id uuid not null references shops (id) on delete cascade,
  product_key text not null,
  created_at timestamptz not null default now(),
  primary key (shop_id, product_key)
);

alter table shop_picks enable row level security;

-- ---------------------------------------------------------------------------
-- A category for each product, for the two pickers
-- ---------------------------------------------------------------------------

alter table catalogue_items add column if not exists category text check (length(category) <= 40);
