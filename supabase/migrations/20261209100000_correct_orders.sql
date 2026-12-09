-- Correct orders: prices saved when an order is sent, pieces per box, what the
-- agency accepted of each line, and the shop's list of items no agency has now.
-- Additive: code that does not read the new columns keeps working.

-- How many selling units one box holds. A box of goods sold by the piece costs
-- box_size x the piece rate; without it the price of a box is not known.
alter table catalogue_items
  add column box_size integer check (box_size > 0);

alter table order_lines
  -- The agency's rate for one selling unit, and how many selling units the
  -- ordered unit holds, as they were when the order was sent. Null on open
  -- drafts and on orders sent before this migration.
  add column unit_price numeric(10, 2) check (unit_price >= 0),
  add column units_per numeric(12, 4) check (units_per > 0),
  -- What the agency can supply, in the line's own unit; 0 is "not available".
  -- The ordered quantity is never changed. Null until the agency accepts.
  add column accepted_quantity numeric(10, 2)
    check (accepted_quantity >= 0 and accepted_quantity <= quantity),
  -- What the shop did about a quantity the agency could not supply.
  add column shortage_action text check (shortage_action in ('next_order', 'pending', 'ignored'));

alter table orders
  -- The value of the accepted quantities, at the saved prices.
  add column accepted_total numeric(12, 2);

-- The one writer of lines, now with the saved price. A line sent without them
-- stores nulls, as before.
create or replace function public.insert_order_lines(p_order_id uuid, p_lines jsonb)
returns void
language sql
set search_path = public
as $$
  insert into order_lines (
    order_id, line_index, catalogue_item_id, distributor_id, raw_phrase, brand, item,
    variant, pack_size, quantity, unit, confidence, needs_clarification, clarification,
    resolved_by, delta_vs_last, unit_price, units_per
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
    t.line ->> 'delta_vs_last',
    (t.line ->> 'unit_price')::numeric,
    (t.line ->> 'units_per')::numeric
  from jsonb_array_elements(p_lines) with ordinality as t(line, ordinality);
$$;

-- "Pending orders": items the shop wants and no agency has now. product_key is
-- the product's shared key, or a catalogue row's id for a product only one
-- agency has; null for an item in no catalogue, which is kept by its name.
create table pending_items (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops (id) on delete cascade,
  product_key text,
  name text not null check (length(name) between 1 and 200),
  quantity numeric(10, 2) not null check (quantity > 0),
  unit text not null
    check (unit in ('piece', 'carton', 'box', 'dozen', 'kg', 'litre', 'packet')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Asking again for the same product changes its quantity, so there is one row of each.
create unique index pending_items_product_idx on pending_items (shop_id, product_key)
  where product_key is not null;
create unique index pending_items_name_idx on pending_items (shop_id, lower(name))
  where product_key is null;

alter table pending_items enable row level security;
