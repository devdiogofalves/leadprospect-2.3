#!/bin/bash
# Roda o qualification-worker 4x por minuto (a cada 15s) para resposta mais rápida.
# O pg_cron continua chamando 1x/min como backup.
cd /tmp/supabase-project || exit 1
SRK=$(grep '^SERVICE_ROLE_KEY=' .env 2>/dev/null | cut -d= -f2-)
[ -z "$SRK" ] && exit 1
exec 9>/tmp/qualification-worker.lock
flock -n 9 || exit 0
for i in 1 2 3 4; do
  curl -s -m 20 -X POST "https://prospecta.contatte.com.br/functions/v1/qualification-worker" \
    -H "Authorization: Bearer $SRK" -H "apikey: $SRK" -H "Content-Type: application/json" \
    -d '{}' >/dev/null 2>&1
  sleep 15
done
