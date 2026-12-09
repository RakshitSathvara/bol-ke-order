#!/bin/sh
# Applies the migrations a local database does not have yet, so a database made
# before a new migration keeps its data. Runs on every start (the "migrate"
# service) and, with "record", at the end of a new database's first start, when
# Postgres has just run every file itself.
set -e
FILES=/docker-entrypoint-initdb.d
sql() { psql -v ON_ERROR_STOP=1 -q "$@"; }

had=$(sql -tAc "select to_regclass('local_setup.migrations') is not null")
sql -c "create schema if not exists local_setup" \
    -c "create table if not exists local_setup.migrations (name text primary key)"

for file in "$FILES"/2*.sql; do
  name=$(basename "$file")
  # A database from before this file existed has every migration up to this one.
  if [ "$1" = "record" ] || { [ "$had" = "f" ] && [ "${name%%_*}" -le 20261130120000 ]; }; then
    sql -c "insert into local_setup.migrations values ('$name') on conflict do nothing"
  fi
  if [ "$(sql -tAc "select count(*) from local_setup.migrations where name = '$name'")" = "0" ]; then
    echo "Applying $name"
    sql --single-transaction -f "$file" -c "insert into local_setup.migrations values ('$name')"
  fi
done
