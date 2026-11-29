-- Supabase gives every project a few things a plain Postgres does not have, and
-- the migrations in supabase/migrations expect them. The local Docker database
-- creates them first. Nothing in this file runs on the real Supabase project.

-- The API roles. PostgREST serves the app as service_role, which skips
-- row-level security the way Supabase's secret key does.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;

grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
alter default privileges in schema public grant execute on functions to service_role;

-- Extensions live in their own schema, which is on the search path.
create schema extensions;
grant usage on schema extensions to anon, authenticated, service_role;
do $$
begin
  execute format('alter database %I set search_path = "$user", public, extensions', current_database());
end
$$;

-- Storage is not part of the local setup. The migrations only register buckets
-- in it; the app copes without it (voice clips are not kept).
create schema storage;
create table storage.buckets (
  id text primary key,
  name text not null unique,
  public boolean not null default false,
  file_size_limit bigint,
  allowed_mime_types text[],
  created_at timestamptz not null default now()
);
