-- From acceptance to payment: the delivery date, the time of each step, the
-- shop's check of what arrived, and what it owes each agency. Additive.

alter table orders
  -- When the agency says the goods will arrive. The first date is kept when it changes.
  add column expected_date date,
  add column first_expected_date date,
  add column accepted_at timestamptz,
  add column dispatched_at timestamptz,
  -- Null on orders delivered before this migration: those need no check.
  add column delivered_at timestamptz,
  -- When the shop said what it received. Only then is the order complete.
  add column confirmed_at timestamptz,
  -- open: the shop reported a problem and the agency has not agreed. agreed: settled.
  add column problem_status text check (problem_status in ('open', 'agreed')),
  add column problem_reply text check (length(problem_reply) <= 300),
  -- What the shop owes for the order: the goods it confirmed.
  add column payable_total numeric(12, 2),
  -- The value of goods reported as a problem, until the agency agrees.
  add column disputed_total numeric(12, 2) not null default 0;

alter table order_lines
  -- Good goods received, in the line's own unit.
  add column received_quantity numeric(10, 2) check (received_quantity >= 0),
  add column received_reason text check (received_reason in ('short', 'damaged', 'expired', 'wrong_item')),
  add column received_note text check (length(received_note) <= 300);

-- A record of money paid, kept by both sides. Nothing is ever deleted or
-- changed: a mistake is put right by a 'correction' entry that names the entry
-- it corrects. An entry counts once the other side has confirmed it.
create table payments (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops (id),
  distributor_id uuid not null references distributors (id),
  -- The order it is for; null for an advance, or for the opening balance.
  order_id uuid references orders (id),
  kind text not null check (kind in ('payment', 'opening', 'correction')),
  -- payment: money paid. opening: what was owed at the start. correction: the
  -- difference, added to the entry it corrects, and it may be negative.
  amount numeric(12, 2) not null check (kind = 'correction' or amount > 0),
  method text check (method in ('cash', 'online')),
  paid_on date not null,
  recorded_by text not null check (recorded_by in ('shop', 'distributor')),
  status text not null default 'waiting' check (status in ('waiting', 'confirmed', 'rejected')),
  corrects uuid references payments (id),
  note text check (length(note) <= 300),
  created_at timestamptz not null default now(),
  answered_at timestamptz
);

create index payments_pair_idx on payments (shop_id, distributor_id, created_at desc);
create index payments_order_idx on payments (order_id);
-- The opening balance is entered once; one the other side refused may be entered again.
create unique index payments_opening_idx on payments (shop_id, distributor_id)
  where kind = 'opening' and status <> 'rejected';

alter table payments enable row level security;

-- Accepting an order: the accepted quantities, the total, the date and the
-- status change together, and only from 'sent'.
create function public.accept_order(
  p_order_id uuid,
  p_lines jsonb,
  p_total numeric,
  p_expected_date date,
  p_note text
)
returns void
language plpgsql
set search_path = public
as $$
begin
  perform 1 from orders where id = p_order_id and status = 'sent' for update;
  if not found then
    raise exception 'order % is not waiting to be accepted', p_order_id using errcode = 'P0002';
  end if;

  update order_lines l
  set accepted_quantity = (a.line ->> 'accepted_quantity')::numeric,
      out_of_stock = (a.line ->> 'accepted_quantity')::numeric = 0
  from jsonb_array_elements(p_lines) as a(line)
  where l.order_id = p_order_id and l.line_index = (a.line ->> 'line_index')::integer;

  update orders
  set status = 'accepted', accepted_total = p_total, expected_date = p_expected_date,
      first_expected_date = p_expected_date, distributor_note = p_note,
      accepted_at = now(), updated_at = now()
  where id = p_order_id;
end;
$$;

revoke execute on function public.accept_order(uuid, jsonb, numeric, date, text) from public, anon, authenticated;
grant execute on function public.accept_order(uuid, jsonb, numeric, date, text) to service_role;
