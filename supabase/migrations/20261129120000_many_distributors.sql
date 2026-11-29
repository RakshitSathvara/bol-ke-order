-- One shop, several distributors (Plan 03, release 1).
--
-- Additive only: the code already live keeps working on this schema until the
-- new code is deployed (CONTRIBUTING, rule 7). shops.distributor_id stays
-- until no code reads it.

-- ---------------------------------------------------------------------------
-- Which distributors a shop buys from
-- ---------------------------------------------------------------------------
-- Listed in the order they were added, which is the order the shop sees them in.

create table if not exists shop_distributors (
  shop_id uuid not null references shops (id) on delete cascade,
  distributor_id uuid not null references distributors (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (shop_id, distributor_id)
);

create index if not exists shop_distributors_distributor_idx on shop_distributors (distributor_id);

alter table shop_distributors enable row level security;

insert into shop_distributors (shop_id, distributor_id, created_at)
select id, distributor_id, created_at from shops
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- One product, stocked by more than one distributor
-- ---------------------------------------------------------------------------
-- Each distributor keeps its own row, item code and price; rows for the same
-- product share a product_key. Null means the row is a product of its own.

alter table catalogue_items add column if not exists product_key text;
create index if not exists catalogue_items_product_key_idx on catalogue_items (product_key);

-- ---------------------------------------------------------------------------
-- Which distributor each line and each placed order is for
-- ---------------------------------------------------------------------------
-- A draft is the whole spoken list and each of its lines carries a
-- distributor. Sending splits the draft into one order per distributor, and
-- a placed order's distributor_id is whose inbox it is in.

alter table order_lines add column if not exists distributor_id uuid references distributors (id);
alter table orders add column if not exists distributor_id uuid references distributors (id);
create index if not exists orders_distributor_idx on orders (distributor_id, status);

update orders o
set distributor_id = s.distributor_id
from shops s
where o.shop_id = s.id and o.distributor_id is null;

update order_lines l
set distributor_id = o.distributor_id
from orders o
where l.order_id = o.id and l.distributor_id is null;

-- Set by the distributor when accepting an order (Plan 03, step 9).
alter table order_lines add column if not exists out_of_stock boolean not null default false;

-- ---------------------------------------------------------------------------
-- Writing lines
-- ---------------------------------------------------------------------------
-- One writer for every place lines are stored, now with each line's
-- distributor. A line without distributor_id stores null, as before.

create or replace function public.insert_order_lines(p_order_id uuid, p_lines jsonb)
returns void
language sql
set search_path = public
as $$
  insert into order_lines (
    order_id, line_index, catalogue_item_id, distributor_id, raw_phrase, brand, item,
    variant, pack_size, quantity, unit, confidence, needs_clarification, clarification,
    resolved_by, delta_vs_last
  )
  select
    p_order_id,
    (t.ordinality - 1)::integer,
    nullif(t.line ->> 'catalogue_item_id', '')::uuid,
    nullif(t.line ->> 'distributor_id', '')::uuid,
    coalesce(t.line ->> 'raw_phrase', ''),
    t.line ->> 'brand',
    t.line ->> 'item',
    t.line ->> 'variant',
    t.line ->> 'pack_size',
    (t.line ->> 'quantity')::numeric,
    t.line ->> 'unit',
    (t.line ->> 'confidence')::real,
    jsonb_typeof(t.line -> 'clarification') = 'object',
    case when jsonb_typeof(t.line -> 'clarification') = 'object' then t.line -> 'clarification' end,
    t.line ->> 'resolved_by',
    t.line ->> 'delta_vs_last'
  from jsonb_array_elements(p_lines) with ordinality as t(line, ordinality);
$$;

revoke execute on function public.insert_order_lines(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.insert_order_lines(uuid, jsonb) to service_role;

-- Same signature as before, so the code already live keeps calling it.
create or replace function public.replace_order_lines(
  p_order_id uuid,
  p_lines jsonb,
  p_estimated_total numeric
)
returns void
language plpgsql
set search_path = public
as $$
begin
  perform 1 from orders where id = p_order_id and status = 'draft' for update;
  if not found then
    raise exception 'order % is not an open draft', p_order_id using errcode = 'P0002';
  end if;

  delete from order_lines where order_id = p_order_id;
  perform public.insert_order_lines(p_order_id, p_lines);
  update orders set estimated_total = p_estimated_total where id = p_order_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Sending: one order per distributor, in one transaction
-- ---------------------------------------------------------------------------
-- p_parts:      [{ "distributor_id": uuid, "lines": [...], "total": number }],
--               one per distributor being sent to.
-- p_rest_lines: what stays on the draft, for example the other distributor's
--               lines after "sirf Sharma ko bhej do". Empty when all was sent.
-- Totals are computed in code and passed in. Returns the new orders' ids, in
-- the order of p_parts. Either every part is placed or none is.

create or replace function public.send_draft(
  p_order_id uuid,
  p_parts jsonb,
  p_rest_lines jsonb,
  p_rest_total numeric
)
returns uuid[]
language plpgsql
set search_path = public
as $$
declare
  v_shop uuid;
  v_part jsonb;
  v_new uuid;
  v_ids uuid[] := '{}';
begin
  select shop_id into v_shop from orders where id = p_order_id and status = 'draft' for update;
  if not found then
    raise exception 'order % is not an open draft', p_order_id using errcode = 'P0002';
  end if;

  for v_part in select value from jsonb_array_elements(p_parts) loop
    insert into orders (shop_id, distributor_id, status, sent_at, updated_at, estimated_total)
    values (
      v_shop,
      (v_part ->> 'distributor_id')::uuid,
      'sent',
      now(),
      now(),
      (v_part ->> 'total')::numeric
    )
    returning id into v_new;
    perform public.insert_order_lines(v_new, v_part -> 'lines');
    v_ids := v_ids || v_new;
  end loop;

  delete from order_lines where order_id = p_order_id;
  perform public.insert_order_lines(p_order_id, p_rest_lines);
  update orders set estimated_total = p_rest_total, updated_at = now() where id = p_order_id;
  return v_ids;
end;
$$;

revoke execute on function public.send_draft(uuid, jsonb, jsonb, numeric) from public, anon, authenticated;
grant execute on function public.send_draft(uuid, jsonb, jsonb, numeric) to service_role;

-- ---------------------------------------------------------------------------
-- Matching across a shop's distributors
-- ---------------------------------------------------------------------------
-- The same scoring as match_catalogue, over several catalogues at once, with
-- each row's distributor and product key so the caller can tell one product
-- stocked twice from two products. match_catalogue is left as it is for the
-- code already live.

create or replace function public.match_catalogue_many(
  p_distributor_ids uuid[],
  p_phrase text,
  p_shop_id uuid default null,
  p_limit integer default 10,
  p_min_score real default 0.3
)
returns table (
  catalogue_item_id uuid,
  label text,
  score real,
  item_distributor_id uuid,
  item_product_key text
)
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
      i.distributor_id as dist_id,
      i.product_key as pkey,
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
    where i.distributor_id = any(p_distributor_ids)
      and q.phrase <> ''
  )
  select id, label, score, dist_id, pkey
  from scored
  where score >= p_min_score
  order by score desc, label, dist_id
  limit least(greatest(p_limit, 1), 20);
$$;

revoke execute on function public.match_catalogue_many(uuid[], text, uuid, integer, real) from public, anon, authenticated;
grant execute on function public.match_catalogue_many(uuid[], text, uuid, integer, real) to service_role;
