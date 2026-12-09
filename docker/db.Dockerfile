# The demo database for docker-compose.yml: Postgres with the app's migrations
# and seed applied the first time it starts. Files run in name order.
FROM postgres:17-alpine
COPY docker/db/000-supabase-compat.sql /docker-entrypoint-initdb.d/000-supabase-compat.sql
COPY supabase/migrations/ /docker-entrypoint-initdb.d/
COPY supabase/seed.sql /docker-entrypoint-initdb.d/zzz-seed.sql
# The "migrate" service: later migrations, for a database that already exists.
COPY docker/db/migrate.sh /usr/local/bin/migrate
# zzzz-record.sh runs last on a new database and notes that every file was applied.
COPY docker/db/record.sh /docker-entrypoint-initdb.d/zzzz-record.sh
# Git on Windows may check the scripts out with line endings sh cannot read.
RUN sed -i 's/\r$//' /usr/local/bin/migrate /docker-entrypoint-initdb.d/zzzz-record.sh \
  && chmod +x /usr/local/bin/migrate /docker-entrypoint-initdb.d/zzzz-record.sh
