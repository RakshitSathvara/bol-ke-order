#!/bin/sh
# The end of a new database's first start: Postgres has just run every migration.
PGUSER="$POSTGRES_USER" PGDATABASE="${POSTGRES_DB:-$POSTGRES_USER}" migrate record
