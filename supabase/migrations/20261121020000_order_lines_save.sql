-- Saving order lines, and remembering answers to clarifications.

-- The open question on a line: { "question_hi": text, "options": text[] }.
-- Stored so a reloaded tab shows the same question. needs_clarification stays
-- as the quick flag; it is true exactly when this is not null.
alter table order_lines add column if not exists clarification jsonb;

-- Replaces every line of a draft order and its total in one transaction, so a
-- dropped connection can never leave half an order.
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

  insert into order_lines (
    order_id, line_index, catalogue_item_id, raw_phrase, brand, item, variant,
    pack_size, quantity, unit, confidence, needs_clarification, clarification,
    resolved_by, delta_vs_last
  )
  select
    p_order_id,
    (t.ordinality - 1)::integer,
    nullif(t.line ->> 'catalogue_item_id', '')::uuid,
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

  update orders set estimated_total = p_estimated_total where id = p_order_id;
end;
$$;

revoke execute on function public.replace_order_lines(uuid, jsonb, numeric) from public, anon, authenticated;
grant execute on function public.replace_order_lines(uuid, jsonb, numeric) to service_role;

-- Matcher, now preferring what a shopkeeper has already told us. An alias
-- learned from a clarification scores 0.1 higher than a seed alias, so
-- "surf excel 1 kg" stops being a tie once he has answered "Matic".
create or replace function public.match_catalogue(
  p_distributor_id uuid,
  p_phrase text,
  p_limit integer default 5,
  p_min_score real default 0.3
)
returns table (catalogue_item_id uuid, label text, score real)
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
      greatest(
        similarity(i.search_text, q.phrase),
        coalesce((
          select max(
            greatest(
              similarity(a.alias, q.phrase),
              similarity(a.alias || ' ' || coalesce(lower(i.pack_size), ''), q.phrase)
            ) + case when a.source = 'clarification' then 0.1 else 0 end
          )
          from catalogue_aliases a
          where a.catalogue_item_id = i.id
        ), 0)
      )::real as score
    from catalogue_items i
    cross join q
    where i.distributor_id = p_distributor_id
      and q.phrase <> ''
  )
  select id, label, score
  from scored
  where score >= p_min_score
  order by score desc, label
  limit least(greatest(p_limit, 1), 10);
$$;

revoke execute on function public.match_catalogue(uuid, text, integer, real) from public, anon, authenticated;
grant execute on function public.match_catalogue(uuid, text, integer, real) to service_role;
