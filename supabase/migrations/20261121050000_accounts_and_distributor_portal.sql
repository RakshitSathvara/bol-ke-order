-- Two sites, two kinds of login: the store and its distributor.

-- ---------------------------------------------------------------------------
-- Accounts: who can sign in, and to which site
-- ---------------------------------------------------------------------------
-- password_hash is scrypt with a per-account salt (lib/auth/password.mjs).
-- A store account belongs to one shop; a distributor account to one distributor.
-- Five wrong passwords lock the account for fifteen minutes.

create table accounts (
  id uuid primary key default gen_random_uuid(),
  role text not null check (role in ('store', 'distributor')),
  login_id text not null unique check (login_id = lower(login_id)),
  password_hash text not null,
  display_name text not null,
  shop_id uuid references shops (id) on delete cascade,
  distributor_id uuid not null references distributors (id) on delete cascade,
  failed_attempts integer not null default 0,
  locked_until timestamptz,
  last_login_at timestamptz,
  created_at timestamptz not null default now(),
  check ((role = 'store') = (shop_id is not null))
);

create index accounts_distributor_idx on accounts (distributor_id);
create index accounts_shop_idx on accounts (shop_id);

alter table accounts enable row level security;

-- ---------------------------------------------------------------------------
-- Order life cycle, now that the distributor has a screen
-- ---------------------------------------------------------------------------
--   draft       the store is still speaking it
--   sent        the store placed it; it is in the distributor's inbox
--   accepted    the distributor will supply it
--   dispatched  it has left the distributor
--   delivered   it reached the shop
--   declined    the distributor cannot supply it (see distributor_note)
--   cancelled   the store took it back before the distributor acted

alter table orders drop constraint orders_status_check;
update orders set status = 'sent', sent_at = coalesce(sent_at, now()) where status = 'confirmed';
alter table orders
  add constraint orders_status_check
  check (status in ('draft', 'sent', 'accepted', 'dispatched', 'delivered', 'declined', 'cancelled'));

alter table orders add column if not exists updated_at timestamptz not null default now();
alter table orders add column if not exists distributor_note text;

-- ---------------------------------------------------------------------------
-- Catalogue: the distributor's own item codes
-- ---------------------------------------------------------------------------

alter table catalogue_items add column if not exists distributor_item_code text;
create unique index if not exists catalogue_items_code_idx
  on catalogue_items (distributor_id, distributor_item_code)
  where distributor_item_code is not null;

-- ---------------------------------------------------------------------------
-- Spoken names per shop
-- ---------------------------------------------------------------------------
-- shop_id null: a name that came with the catalogue, shared by every shop.
-- shop_id set:  a name one shop added or taught by answering a question.
-- One shop's habits no longer change what another shop's words match.

alter table catalogue_aliases add column if not exists shop_id uuid references shops (id) on delete cascade;
alter table catalogue_aliases drop constraint catalogue_aliases_catalogue_item_id_alias_key;
create unique index catalogue_aliases_unique_idx
  on catalogue_aliases (
    catalogue_item_id,
    alias,
    coalesce(shop_id, '00000000-0000-0000-0000-000000000000'::uuid)
  );

drop function public.match_catalogue(uuid, text, integer, real);

create function public.match_catalogue(
  p_distributor_id uuid,
  p_phrase text,
  p_shop_id uuid default null,
  p_limit integer default 5,
  p_min_score real default 0.3
)
returns table (catalogue_item_id uuid, label text, score real)
language sql
stable
set search_path = public, extensions
as $$
  with q as (
    select lower(btrim(p_phrase)) as phrase
  ),
  scored as (
    select
      i.id,
      concat_ws(' ', i.name, i.variant, i.pack_size) as label,
      greatest(
        similarity(i.search_text, q.phrase),
        coalesce((
          select max(
            greatest(
              similarity(a.alias, q.phrase),
              similarity(a.alias || ' ' || coalesce(lower(i.pack_size), ''), q.phrase)
            ) + case when a.source <> 'seed' then 0.1 else 0 end
          )
          from catalogue_aliases a
          where a.catalogue_item_id = i.id
            and (a.shop_id is null or a.shop_id = p_shop_id)
        ), 0)
      )::real as score
    from catalogue_items i
    cross join q
    where i.distributor_id = p_distributor_id
      and q.phrase <> ''
  )
  select id, label, score
  from scored
  where score >= p_min_score
  order by score desc, label
  limit least(greatest(p_limit, 1), 10);
$$;

revoke execute on function public.match_catalogue(uuid, text, uuid, integer, real) from public, anon, authenticated;
grant execute on function public.match_catalogue(uuid, text, uuid, integer, real) to service_role;
