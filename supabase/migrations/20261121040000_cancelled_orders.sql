-- Removing a confirmed order from the Orders screen marks it cancelled instead
-- of deleting the row. Deleting would also delete its utterances (they cascade),
-- and with them the timings the Activity screen is built from.

alter table orders drop constraint orders_status_check;
alter table orders
  add constraint orders_status_check
  check (status in ('draft', 'confirmed', 'sent', 'cancelled'));
