-- Demo data: two distributors, one shop that buys from both, one open draft.
-- Ids match domain/demo.ts and scripts/lib.mjs. Safe to run more than once.
-- The catalogue and the past orders come from the seed scripts
-- (npm run seed:catalogue, then npm run seed:orders).

insert into distributors (id, name, whatsapp_number)
values
  -- Placeholder numbers: orders reach distributors on the distributor site.
  ('00000000-0000-4000-8000-000000000001', 'Sharma Traders', '+910000000000'),
  ('00000000-0000-4000-8000-000000000004', 'Gupta Agency', '+910000000000')
on conflict (id) do update set name = excluded.name;

insert into shops (id, name, language_code, distributor_id)
values (
  '00000000-0000-4000-8000-000000000002',
  'Ramesh Kirana Store',
  'hi-IN',
  '00000000-0000-4000-8000-000000000001'
)
on conflict (id) do nothing;

-- The shop buys from both. Sharma Traders comes first: the shop sees its
-- distributors in the order they were added.
insert into shop_distributors (shop_id, distributor_id, created_at)
values ('00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000001', '2026-11-01T00:00:00Z')
on conflict do nothing;

insert into shop_distributors (shop_id, distributor_id, created_at)
values ('00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000004', now())
on conflict do nothing;

insert into orders (id, shop_id, status)
values (
  '00000000-0000-4000-8000-000000000003',
  '00000000-0000-4000-8000-000000000002',
  'draft'
)
on conflict (id) do nothing;
