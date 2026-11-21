-- Keep extensions out of the public schema (Supabase security advisor 0014).
-- The trigram indexes keep working; "extensions" is on the default search path.
alter extension pg_trgm set schema extensions;
