-- Words the shopkeeper adds by hand on the Catalogue screen.
-- 'manual' sits beside 'seed' (from the catalogue file) and 'clarification'
-- (learned from an answered question). Both non-seed kinds are his own words,
-- so the matcher prefers them equally.

alter table catalogue_aliases drop constraint catalogue_aliases_source_check;
alter table catalogue_aliases
  add constraint catalogue_aliases_source_check
  check (source in ('seed', 'clarification', 'manual'));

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
            ) + case when a.source <> 'seed' then 0.1 else 0 end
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
