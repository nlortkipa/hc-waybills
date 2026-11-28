#!/bin/bash
# Starts SQL Server and, the first time, attaches a copy of the seed database files.
set -euo pipefail

/opt/mssql/bin/sqlservr &
pid=$!

sql() { /opt/mssql-tools18/bin/sqlcmd -C -S localhost -U sa -P "$MSSQL_SA_PASSWORD" -b "$@"; }

for _ in $(seq 1 60); do sql -Q 'SELECT 1' >/dev/null 2>&1 && break; sleep 2; done

if [ "$(sql -h -1 -W -Q "SET NOCOUNT ON; SELECT COUNT(*) FROM sys.databases WHERE name = '$SCALE_DB'")" = "0" ]; then
  mdf=$(ls /seed/*.mdf | head -1)
  ldf=$(ls /seed/*.ldf 2>/dev/null | head -1 || true)
  echo "Attaching a copy of $mdf as [$SCALE_DB]"
  mkdir -p /var/opt/mssql/seeded
  cp "$mdf" /var/opt/mssql/seeded/db.mdf
  files="(FILENAME = '/var/opt/mssql/seeded/db.mdf')"
  if [ -n "$ldf" ]; then
    cp "$ldf" /var/opt/mssql/seeded/db_log.ldf
    files="$files, (FILENAME = '/var/opt/mssql/seeded/db_log.ldf')"
  fi
  sql -Q "CREATE DATABASE [$SCALE_DB] ON $files FOR ATTACH"
fi
touch /var/opt/mssql/.attached

wait $pid
