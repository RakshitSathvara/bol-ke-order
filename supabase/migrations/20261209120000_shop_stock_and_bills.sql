-- The shop's own stock, every change to it, and its customers' bills.

create table shop_items (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops (id) on delete cascade,
  -- The product's shared key, or a catalogue row's id; null for a product no agency lists.
  product_key text,
  label text not null check (length(label) between 1 and 200),
  brand text,
  -- What it is counted and sold in. Cartons, boxes and dozens are converted.
  unit text not null check (unit in ('piece', 'box', 'kg', 'litre', 'packet')),
  case_size integer check (case_size > 0),
  box_size integer check (box_size > 0),
  quantity numeric(12, 3) not null default 0 check (quantity >= 0),
  selling_price numeric(10, 2) check (selling_price >= 0),
  -- Average cost of one unit, from the agencies' rates.
  average_cost numeric(12, 4) check (average_cost >= 0),
  low_level numeric(12, 3) not null default 0 check (low_level >= 0),
  -- Since when it has been at or below its low level; null while there is enough.
  low_since timestamptz,
  -- False until the starting stock, a count or a delivery has been entered.
  counted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index shop_items_product_idx on shop_items (shop_id, product_key)
  where product_key is not null;
create unique index shop_items_label_idx on shop_items (shop_id, lower(label))
  where product_key is null;

create table bills (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops (id) on delete cascade,
  status text not null default 'open' check (status in ('open', 'closed', 'cancelled')),
  payment_method text check (payment_method in ('cash', 'online')),
  total numeric(12, 2) not null default 0,
  created_at timestamptz not null default now(),
  closed_at timestamptz,
  cancelled_at timestamptz,
  -- No credit: a closed bill always says how it was paid.
  check (status <> 'closed' or (payment_method is not null and closed_at is not null))
);

-- One customer at a time.
create unique index bills_one_open_idx on bills (shop_id) where status = 'open';
create index bills_closed_idx on bills (shop_id, closed_at desc);

create table bill_lines (
  id uuid primary key default gen_random_uuid(),
  bill_id uuid not null references bills (id) on delete cascade,
  line_index integer not null,
  -- Null when the shop does not keep what was asked for: never charged.
  shop_item_id uuid references shop_items (id),
  label text not null,
  -- What was asked for, in the shop item's unit; the customer is charged for `quantity`.
  asked numeric(12, 3) not null check (asked > 0),
  quantity numeric(12, 3) not null check (quantity >= 0 and quantity <= asked),
  unit text not null,
  -- As they are at the moment of sale; fixed once the bill closes.
  selling_price numeric(10, 2),
  unit_cost numeric(12, 4),
  returned numeric(12, 3) not null default 0 check (returned >= 0 and returned <= quantity),
  unique (bill_id, line_index)
);

-- Every change to the stock, with its reason. Rows are only ever added.
create table stock_moves (
  id bigint generated always as identity primary key,
  shop_id uuid not null references shops (id) on delete cascade,
  shop_item_id uuid not null references shop_items (id) on delete cascade,
  change numeric(12, 3) not null,
  quantity_after numeric(12, 3) not null,
  reason text not null check (
    reason in ('opening', 'delivery', 'sale', 'expired', 'damaged', 'lost', 'count', 'return')
  ),
  -- The cost of one unit at that moment, for the accounts.
  unit_cost numeric(12, 4),
  order_id uuid references orders (id),
  bill_id uuid references bills (id),
  note text check (length(note) <= 300),
  created_at timestamptz not null default now()
);

create index stock_moves_item_idx on stock_moves (shop_item_id, id desc);
create index stock_moves_shop_idx on stock_moves (shop_id, created_at desc);

alter table shop_items enable row level security;
alter table bills enable row level security;
alter table bill_lines enable row level security;
alter table stock_moves enable row level security;

-- The one writer of shop stock: it changes the quantity, the average cost and
-- the low-stock mark, and writes the history, all together. Refuses to go
-- below zero (P0003): the caller asks for a count instead.
create function public.move_stock(
  p_item_id uuid,
  p_change numeric,
  p_reason text,
  p_unit_cost numeric default null,
  p_order_id uuid default null,
  p_bill_id uuid default null,
  p_note text default null
)
returns numeric
language plpgsql
set search_path = public
as $$
declare
  v shop_items%rowtype;
  v_after numeric;
  v_cost numeric;
begin
  select * into v from shop_items where id = p_item_id for update;
  if not found then
    raise exception 'no stock item %', p_item_id using errcode = 'P0002';
  end if;
  v_after := v.quantity + p_change;
  if v_after < 0 then
    raise exception 'not enough stock of %', v.label using errcode = 'P0003';
  end if;

  -- Goods coming in at a known cost move the average; nothing else does.
  v_cost := v.average_cost;
  if p_change > 0 and p_unit_cost is not null and p_reason in ('opening', 'delivery') then
    v_cost := case
      when v.average_cost is null or v.quantity = 0 then p_unit_cost
      else (v.quantity * v.average_cost + p_change * p_unit_cost) / v_after
    end;
  end if;

  update shop_items
  set quantity = v_after,
      average_cost = v_cost,
      counted = true,
      low_since = case when v_after > low_level then null else coalesce(low_since, now()) end,
      updated_at = now()
  where id = p_item_id;

  insert into stock_moves (shop_id, shop_item_id, change, quantity_after, reason, unit_cost, order_id, bill_id, note)
  values (v.shop_id, p_item_id, p_change, v_after, p_reason, coalesce(p_unit_cost, v.average_cost), p_order_id, p_bill_id, p_note);
  return v_after;
end;
$$;

-- The shop's check of a delivery: what it received of each line, the amount to
-- pay, and the good goods into its stock. p_stock holds the changes to make,
-- which may be negative when an earlier check is put right:
-- [{ item_id, change, unit_cost }].
create function public.confirm_delivery(
  p_order_id uuid,
  p_lines jsonb,
  p_payable numeric,
  p_disputed numeric,
  p_problem text,
  p_stock jsonb
)
returns void
language plpgsql
set search_path = public
as $$
declare
  v_move jsonb;
begin
  -- A first check, or one put right while the agency has not agreed.
  perform 1 from orders
  where id = p_order_id and status = 'delivered'
    and (confirmed_at is null or problem_status = 'open')
  for update;
  if not found then
    raise exception 'order % has no delivery to check', p_order_id using errcode = 'P0002';
  end if;

  update order_lines l
  set received_quantity = (a.line ->> 'received_quantity')::numeric,
      received_reason = a.line ->> 'received_reason',
      received_note = a.line ->> 'received_note'
  from jsonb_array_elements(p_lines) as a(line)
  where l.order_id = p_order_id and l.line_index = (a.line ->> 'line_index')::integer;

  for v_move in select value from jsonb_array_elements(p_stock) loop
    perform public.move_stock(
      (v_move ->> 'item_id')::uuid, (v_move ->> 'change')::numeric, 'delivery',
      (v_move ->> 'unit_cost')::numeric, p_order_id
    );
  end loop;

  update orders
  set confirmed_at = coalesce(confirmed_at, now()), payable_total = p_payable,
      disputed_total = p_disputed, problem_status = p_problem
  where id = p_order_id;
end;
$$;

-- Closing a bill: the lines get the price and cost of this moment, the stock
-- goes down and the sale is saved, or nothing happens at all.
create function public.close_bill(p_bill_id uuid, p_method text)
returns void
language plpgsql
set search_path = public
as $$
declare
  v_line record;
begin
  perform 1 from bills where id = p_bill_id and status = 'open' for update;
  if not found then
    raise exception 'bill % is not open', p_bill_id using errcode = 'P0002';
  end if;

  for v_line in
    select l.id, l.shop_item_id, l.quantity, l.selling_price, i.average_cost
    from bill_lines l join shop_items i on i.id = l.shop_item_id
    where l.bill_id = p_bill_id and l.quantity > 0
    order by l.shop_item_id
  loop
    if v_line.selling_price is null then
      raise exception 'a line has no selling price' using errcode = 'P0004';
    end if;
    update bill_lines set unit_cost = v_line.average_cost where id = v_line.id;
    perform public.move_stock(v_line.shop_item_id, -v_line.quantity, 'sale', null, null, p_bill_id);
  end loop;

  update bills
  set status = 'closed', payment_method = p_method, closed_at = now(),
      total = (select coalesce(sum(round(quantity * selling_price, 2)), 0) from bill_lines where bill_id = p_bill_id)
  where id = p_bill_id;
  if not exists (select 1 from bill_lines where bill_id = p_bill_id and quantity > 0) then
    raise exception 'bill % has nothing to charge for', p_bill_id using errcode = 'P0004';
  end if;
end;
$$;

-- A customer brings goods back. Good goods go back on the shelf; damaged ones
-- come back and are written off, so they count as a loss.
create function public.return_goods(p_line_id uuid, p_quantity numeric, p_good boolean)
returns void
language plpgsql
set search_path = public
as $$
declare
  v bill_lines%rowtype;
begin
  select l.* into v from bill_lines l join bills b on b.id = l.bill_id
  where l.id = p_line_id and b.status = 'closed' for update of l;
  if not found or p_quantity <= 0 or v.returned + p_quantity > v.quantity then
    raise exception 'nothing to return' using errcode = 'P0002';
  end if;
  update bill_lines set returned = returned + p_quantity where id = p_line_id;
  perform public.move_stock(v.shop_item_id, p_quantity, 'return', v.unit_cost, null, v.bill_id);
  if not p_good then
    perform public.move_stock(v.shop_item_id, -p_quantity, 'damaged', v.unit_cost, null, v.bill_id);
  end if;
end;
$$;

-- Cancelling a closed bill puts everything not yet returned back.
create function public.cancel_bill(p_bill_id uuid)
returns void
language plpgsql
set search_path = public
as $$
declare
  v_status text;
  v_line record;
begin
  select status into v_status from bills where id = p_bill_id and status <> 'cancelled' for update;
  if not found then
    raise exception 'bill % cannot be cancelled', p_bill_id using errcode = 'P0002';
  end if;
  if v_status = 'closed' then
    for v_line in
      select shop_item_id, quantity - returned as left_over, unit_cost
      from bill_lines where bill_id = p_bill_id and quantity > returned
    loop
      perform public.move_stock(v_line.shop_item_id, v_line.left_over, 'return', v_line.unit_cost, null, p_bill_id);
    end loop;
  end if;
  update bills set status = 'cancelled', cancelled_at = now() where id = p_bill_id;
end;
$$;

revoke execute on function public.move_stock(uuid, numeric, text, numeric, uuid, uuid, text) from public, anon, authenticated;
revoke execute on function public.confirm_delivery(uuid, jsonb, numeric, numeric, text, jsonb) from public, anon, authenticated;
revoke execute on function public.close_bill(uuid, text) from public, anon, authenticated;
revoke execute on function public.return_goods(uuid, numeric, boolean) from public, anon, authenticated;
revoke execute on function public.cancel_bill(uuid) from public, anon, authenticated;
grant execute on function public.move_stock(uuid, numeric, text, numeric, uuid, uuid, text) to service_role;
grant execute on function public.confirm_delivery(uuid, jsonb, numeric, numeric, text, jsonb) to service_role;
grant execute on function public.close_bill(uuid, text) to service_role;
grant execute on function public.return_goods(uuid, numeric, boolean) to service_role;
grant execute on function public.cancel_bill(uuid) to service_role;
