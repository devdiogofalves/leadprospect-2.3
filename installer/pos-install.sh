#!/bin/bash
# ============================================================================
# LeadsProspect v2.0 — pós-instalação (roda dentro do install-v2.sh)
# Cria o admin, agenda os workers e prepara SMTP/Evolution.
# ============================================================================
set -e
RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'; NC='\033[0m'
log()  { echo -e "${GREEN}[POS]${NC} $1"; }
warn() { echo -e "${YELLOW}[POS-WARN]${NC} $1"; }

APP_DIR="${APP_DIR:-/opt/leadsprospect}"
DOMAIN="${DOMAIN:-prospecta.contatte.com.br}"
ADMIN_EMAIL="${ADMIN_EMAIL:-admin@admin.com}"
ADMIN_PASSWORD="${ADMIN_PASSWORD:?Defina ADMIN_PASSWORD no ambiente}"
cd "$APP_DIR/supabase"
set -a; . ./.env 2>/dev/null || true; set +a

# --- admin ----------------------------------------------------------------
log "Criando usuário admin ($ADMIN_EMAIL)..."
SRK="${SERVICE_ROLE_KEY:-}"
if [ -z "$SRK" ]; then
  SRK=$(grep '^SERVICE_ROLE_KEY=' .env | cut -d= -f2-)
fi
if [ -n "$SRK" ]; then
  curl -s -X POST "https://$DOMAIN/auth/v1/admin/users" \
    -H "apikey: $SRK" -H "Authorization: Bearer $SRK" \
    -H "Content-Type: application/json" \
    -d "{\"email\":\"$ADMIN_EMAIL\",\"password\":\"$ADMIN_PASSWORD\",\"email_confirm\":true,\"app_metadata\":{\"is_admin\":true,\"role\":\"admin\"},\"user_metadata\":{\"is_admin\":true,\"account_active\":true}}" \
    >/dev/null 2>&1 || warn "Admin pode já existir"
fi

# --- worker a cada 15s (cron do host) -------------------------------------
log "Agendando worker (15s)..."
cp "$APP_DIR/scripts/worker-tick.sh" /opt/leadsbooster/scripts/ 2>/dev/null || true
mkdir -p /opt/leadsbooster/scripts
cp "$APP_DIR/scripts/worker-tick.sh" /opt/leadsbooster/scripts/ 2>/dev/null || true
chmod +x /opt/leadsbooster/scripts/*.sh 2>/dev/null || true
if [ -x /opt/leadsbooster/scripts/worker-tick.sh ]; then
  ( crontab -l 2>/dev/null | grep -v worker-tick; echo "* * * * * /opt/leadsbooster/scripts/worker-tick.sh" ) | crontab - 2>/dev/null || true
fi
if [ -x /opt/leadsbooster/scripts/apply-smtp.sh ]; then
  ( crontab -l 2>/dev/null | grep -v apply-smtp; echo "* * * * * /opt/leadsbooster/scripts/apply-smtp.sh >/tmp/apply-smtp.log 2>&1" ) | crontab - 2>/dev/null || true
fi

# --- Evolution ------------------------------------------------------------
log "Evolution API: configure o webhook ao criar o primeiro chip (/whatsapp)."
if ! grep -q '^EVOLUTION_API_KEY=' .env 2>/dev/null; then
  echo "EVOLUTION_API_KEY=${EVOLUTION_API_KEY:-$(openssl rand -hex 24)}" >> .env
fi

log "Pós-instalação concluída."
