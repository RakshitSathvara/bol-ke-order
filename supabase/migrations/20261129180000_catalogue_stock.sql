-- A distributor can mark an item out of stock on the Catalogue screen. The
-- shop's order page then routes the product to another distributor that has
-- it, or says it is not available and leaves it off (lib/orders/route.ts).
-- Additive: code that does not read the column keeps working.
alter table catalogue_items
  add column in_stock boolean not null default true;
