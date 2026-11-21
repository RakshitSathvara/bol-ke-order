-- Catalogue matcher: the top candidates for one spoken product phrase.
-- Deterministic and readable, so a wrong match can be explained at 2 am.
--
-- A row's score is the best of:
--   * its own text (brand, name, variant, pack) against the phrase
--   * any alias against the phrase            ("surf" for every Surf Excel pack)
--   * any alias plus the pack against the phrase ("surf excel 1 kg")
-- Two packs or variants scoring alike is the signal to ask the shopkeeper.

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
          select max(greatest(
            similarity(a.alias, q.phrase),
            similarity(a.alias || ' ' || coalesce(lower(i.pack_size), ''), q.phrase)
          ))
          from catalogue_aliases a
          where a.catalogue_item_id = i.id
        ), 0)
      ) as score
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

-- Only the server (secret key) may call it.
revoke execute on function public.match_catalogue(uuid, text, integer, real) from public, anon, authenticated;
grant execute on function public.match_catalogue(uuid, text, integer, real) to service_role;
