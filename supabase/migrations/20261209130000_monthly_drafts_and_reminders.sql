-- The Manager's monthly drafts and the Notifier's reminders.

-- One draft per agency per month, kept apart from the shop's one open order:
-- nothing here reaches an agency until the shop approves it and sends the order.
create table monthly_drafts (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops (id) on delete cascade,
  distributor_id uuid not null references distributors (id),
  -- The first day of the month it is for.
  month date not null check (extract(day from month) = 1),
  status text not null default 'ready' check (status in ('ready', 'approved', 'skipped')),
  -- How this shop usually orders from this agency: { per_month, weekdays }.
  pattern jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (shop_id, distributor_id, month)
);

create table monthly_draft_lines (
  id uuid primary key default gen_random_uuid(),
  draft_id uuid not null references monthly_drafts (id) on delete cascade,
  line_index integer not null,
  catalogue_item_id uuid not null references catalogue_items (id) on delete cascade,
  unit text not null
    check (unit in ('piece', 'carton', 'box', 'dozen', 'kg', 'litre', 'packet')),
  last_quantity numeric(10, 2) not null default 0,
  suggested numeric(10, 2) not null check (suggested >= 0),
  -- What the shop wants: the suggestion until it is changed.
  quantity numeric(10, 2) not null check (quantity >= 0),
  selected boolean not null default true,
  -- Fresh goods: the month's amount is a target, ordered this much at a time.
  per_order numeric(10, 2) check (per_order > 0),
  -- Why: [{ text, values }], each a sentence looked up in the screen's language.
  reasons jsonb not null default '[]'::jsonb,
  unique (draft_id, line_index)
);

alter table monthly_drafts enable row level security;
alter table monthly_draft_lines enable row level security;

-- Writing a draft and its lines together. A draft that is there already is left
-- alone, so two screens opening at once make one. Returns whether it was made.
create function public.create_monthly_draft(
  p_shop_id uuid,
  p_distributor_id uuid,
  p_month date,
  p_pattern jsonb,
  p_lines jsonb
)
returns boolean
language plpgsql
set search_path = public
as $$
declare
  v_id uuid;
begin
  insert into monthly_drafts (shop_id, distributor_id, month, pattern)
  values (p_shop_id, p_distributor_id, p_month, p_pattern)
  on conflict (shop_id, distributor_id, month) do nothing
  returning id into v_id;
  if v_id is null then
    return false;
  end if;
  insert into monthly_draft_lines (
    draft_id, line_index, catalogue_item_id, unit, last_quantity, suggested, quantity, selected, per_order, reasons
  )
  select v_id, (t.ordinality - 1)::integer, (t.line ->> 'catalogue_item_id')::uuid, t.line ->> 'unit',
         (t.line ->> 'last_quantity')::numeric, (t.line ->> 'suggested')::numeric, (t.line ->> 'suggested')::numeric,
         (t.line ->> 'selected')::boolean, (t.line ->> 'per_order')::numeric, t.line -> 'reasons'
  from jsonb_array_elements(p_lines) with ordinality as t(line, ordinality);
  return true;
end;
$$;

revoke execute on function public.create_monthly_draft(uuid, uuid, date, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.create_monthly_draft(uuid, uuid, date, jsonb, jsonb) to service_role;

-- Which reminders the shop has been given, so each appears once.
create table reminders_told (
  shop_id uuid not null references shops (id) on delete cascade,
  key text not null check (length(key) <= 200),
  told_at timestamptz not null default now(),
  primary key (shop_id, key)
);

alter table reminders_told enable row level security;

-- The types of reminder the shop has turned off.
alter table shops
  add column reminders_off text[] not null default '{}'
    check (reminders_off <@ array['delivery', 'late', 'month', 'back', 'low', 'season']);
