# The demo database for docker-compose.yml: Postgres with the app's migrations
# and seed applied the first time it starts. Files run in name order.
FROM postgres:17-alpine
COPY docker/db/000-supabase-compat.sql /docker-entrypoint-initdb.d/000-supabase-compat.sql
COPY supabase/migrations/ /docker-entrypoint-initdb.d/
COPY supabase/seed.sql /docker-entrypoint-initdb.d/zzz-seed.sql
