-- Minimal demo data for the voice-in slice: one distributor, one shop, one draft order.
-- Ids match domain/demo.ts. Safe to run more than once.
-- The 200-SKU catalogue and the three past orders arrive with the catalogue plan.

insert into distributors (id, name, whatsapp_number)
values (
  '00000000-0000-4000-8000-000000000001',
  'Demo Distributor',
  -- Placeholder. Replace with one of the five allow-listed test phones.
  '+910000000000'
)
on conflict (id) do nothing;

insert into shops (id, name, language_code, distributor_id)
values (
  '00000000-0000-4000-8000-000000000002',
  'Ramesh Kirana Store',
  'hi-IN',
  '00000000-0000-4000-8000-000000000001'
)
on conflict (id) do nothing;

insert into orders (id, shop_id, status)
values (
  '00000000-0000-4000-8000-000000000003',
  '00000000-0000-4000-8000-000000000002',
  'draft'
)
on conflict (id) do nothing;
