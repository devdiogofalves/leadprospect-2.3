#!/bin/bash
# Aplica a configuração de SMTP salva em /admin (tabela smtp_config) no GoTrue.
# Roda por cron (1x/min): só reinicia o auth quando algo mudou.
set -u
cd /tmp/supabase-project || exit 1

VALS=$(docker exec -i supabase-db psql -U supabase_admin -d postgres -tA -F'|' -c \
  "SELECT host,port,username,password,sender_name,from_email,admin_email FROM smtp_config WHERE id=1;" 2>/dev/null)
[ -z "$VALS" ] && exit 0

IFS='|' read -r HOST PORT USER PASS SNAME FROME ADMINE <<< "$VALS"
SIG="${HOST}|${PORT}|${USER}|${SNAME}|${FROME}|${ADMINE}"

STATE=/tmp/smtp_applied.sig
PREV=""
[ -f "$STATE" ] && PREV=$(cat "$STATE")
if [ "$SIG" = "$PREV" ]; then exit 0; fi

# só aplica se há host configurado
if [ -z "$HOST" ]; then exit 0; fi

python3 - "$HOST" "$PORT" "$USER" "$PASS" "$SNAME" "$FROME" "$ADMINE" <<'PY'
import sys, re
host, port, user, passwd, sname, frome, admine = sys.argv[1:8]
p = '/tmp/supabase-project/.env'
env = open(p).read()
def setv(k, v):
    global env
    if re.search(rf'^{k}=.*$', env, re.M):
        env = re.sub(rf'^{k}=.*$', f'{k}={v}', env, flags=re.M)
    else:
        env = env.rstrip('\n') + f'\n{k}={v}\n'
setv('SMTP_HOST', host)
setv('SMTP_PORT', port)
setv('SMTP_USER', user)
setv('SMTP_PASS', passwd)
setv('SMTP_SENDER_NAME', sname)
setv('SMTP_ADMIN_EMAIL', admine or 'admin@contatte.com.br')
open(p,'w').write(env)
print('env atualizado')
PY

echo "$SIG" > "$STATE"
docker compose up -d --force-recreate --no-deps auth >/dev/null 2>&1 || docker restart supabase-auth >/dev/null 2>&1
echo "SMTP aplicado: $HOST:$PORT ($USER)"
