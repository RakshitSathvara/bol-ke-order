-- Demo data: two distributors, one shop that buys from both, one open draft.
-- Ids match domain/demo.ts and scripts/lib.mjs. Safe to run more than once.
-- The catalogue and the past orders come from the seed scripts
-- (npm run seed:catalogue, then npm run seed:orders).
--
-- All three have finished their first-time setup (Plan 04), and have a made-up
-- address. In Docker this runs after the migrations, so the migration's own
-- "set up already" update does not reach these rows: they are set here.

insert into distributors (id, name, whatsapp_number, address, setup_done_at)
values
  -- Placeholder numbers: orders reach distributors on the distributor site.
  ('00000000-0000-4000-8000-000000000001', 'Sharma Traders', '+910000000000', 'Demo address: Station Road, Anand', '2026-11-01T00:00:00Z'),
  ('00000000-0000-4000-8000-000000000004', 'Gupta Agency', '+910000000000', 'Demo address: GIDC, Vallabh Vidyanagar', '2026-11-01T00:00:00Z')
on conflict (id) do update set
  name = excluded.name,
  address = coalesce(distributors.address, excluded.address),
  setup_done_at = coalesce(distributors.setup_done_at, excluded.setup_done_at);

insert into shops (id, name, language_code, distributor_id, address, setup_done_at)
values (
  '00000000-0000-4000-8000-000000000002',
  'Ramesh Kirana Store',
  'hi-IN',
  '00000000-0000-4000-8000-000000000001',
  'Demo address: Bhalej Road, Anand',
  '2026-11-01T00:00:00Z'
)
on conflict (id) do update set
  address = coalesce(shops.address, excluded.address),
  setup_done_at = coalesce(shops.setup_done_at, excluded.setup_done_at);

-- The shop buys from both: active links, as every link made before Plan 04.
-- Sharma Traders comes first: the shop sees its distributors in the order
-- they were added.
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
