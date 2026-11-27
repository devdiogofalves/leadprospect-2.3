#!/bin/bash
# ============================================================================
# LeadsProspect v2.0 — Instalador completo (auto-instalação em VPS Ubuntu 22.04+)
#
# Instala: Docker, Supabase self-hosted, Evolution API, frontend (PWA) e os
# ajustes de produção (RLS multi-tenant, SMTP pt-BR, pg_cron, storage, etc).
#
# Uso:
#   DOMAIN=meusite.com.br bash install-v2.sh
# ============================================================================
set -e

RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'; NC='\033[0m'
log()  { echo -e "${GREEN}[INFO]${NC} $1"; }
warn() { echo -e "${YELLOW}[WARN]${NC} $1"; }
error(){ echo -e "${RED}[ERROR]${NC} $1"; exit 1; }

# ============================================================================
# CONFIG
# ============================================================================
DOMAIN="${DOMAIN:-prospecta.contatte.com.br}"
ADMIN_EMAIL="${ADMIN_EMAIL:-admin@admin.com}"
ADMIN_PASSWORD="${ADMIN_PASSWORD:?Defina ADMIN_PASSWORD no ambiente}"
POSTGRES_PASSWORD="${POSTGRES_PASSWORD:-$(openssl rand -hex 18)}"
JWT_SECRET="${JWT_SECRET:-$(openssl rand -hex 32)}"
EVOLUTION_API_KEY="${EVOLUTION_API_KEY:-$(openssl rand -hex 24)}"
APP_DIR="${APP_DIR:-/opt/leadsprospect}"
REPO_DIR="$(cd "$(dirname "$0")" && pwd)"

log "=== LeadsProspect v2.0 — instalação ==="
log "Domínio: $DOMAIN"

# ============================================================================
# 1. DEPENDÊNCIAS
# ============================================================================
log "=== 1. Dependências ==="
apt-get update -qq
apt-get install -y -qq curl git ca-certificates openssl dnsutils 2>/dev/null
if ! command -v docker >/dev/null 2>&1; then
  curl -fsSL https://get.docker.com | sh
fi
systemctl enable docker >/dev/null 2>&1 || true
systemctl start docker >/dev/null 2>&1 || true
docker compose version >/dev/null 2>&1 || apt-get install -y -qq docker-compose-plugin

# ============================================================================
# 2. ESTRUTURA
# ============================================================================
log "=== 2. Estrutura em $APP_DIR ==="
mkdir -p "$APP_DIR"
cp -r "$REPO_DIR/supabase" "$APP_DIR/supabase"
cp -r "$REPO_DIR/frontend" "$APP_DIR/frontend"
cp -r "$REPO_DIR/evolution" "$APP_DIR/evolution"
mkdir -p "$APP_DIR/scripts"
cp -r "$REPO_DIR/scripts/." "$APP_DIR/scripts/" 2>/dev/null || true

# ============================================================================
# 3. .env
# ============================================================================
log "=== 3. Gerando .env ==="
cd "$APP_DIR/supabase"
if [ ! -f .env ]; then
  cp .env.example .env
  sed -i "s|^DOMAIN=.*|DOMAIN=$DOMAIN|" .env 2>/dev/null || echo "DOMAIN=$DOMAIN" >> .env
  sed -i "s|^POSTGRES_PASSWORD=.*|POSTGRES_PASSWORD=$POSTGRES_PASSWORD|" .env
  sed -i "s|^JWT_SECRET=.*|JWT_SECRET=$JWT_SECRET|" .env
  sed -i "s|^EVOLUTION_API_KEY=.*|EVOLUTION_API_KEY=$EVOLUTION_API_KEY|" .env
  sed -i "s|^SITE_URL=.*|SITE_URL=https://$DOMAIN|" .env 2>/dev/null || echo "SITE_URL=https://$DOMAIN" >> .env
  sed -i "s|^API_EXTERNAL_URL=.*|API_EXTERNAL_URL=https://$DOMAIN|" .env 2>/dev/null || echo "API_EXTERNAL_URL=https://$DOMAIN" >> .env
  sed -i "s|^SUPABASE_PUBLIC_URL=.*|SUPABASE_PUBLIC_URL=https://$DOMAIN|" .env 2>/dev/null || echo "SUPABASE_PUBLIC_URL=https://$DOMAIN" >> .env
fi
set -a; . ./.env; set +a

# ============================================================================
# 4. SUBIR O SUPABASE
# ============================================================================
log "=== 4. Subindo Supabase ==="
docker compose up -d --build 2>/dev/null || docker compose up -d
log "Aguardando o banco..."
for i in $(seq 1 60); do
  if docker exec supabase-db pg_isready -U postgres >/dev/null 2>&1; then break; fi
  sleep 5
done

# ============================================================================
# 5. MIGRATIONS CONSOLIDADAS
# ============================================================================
log "=== 5. Aplicando migrations (RLS, constraints, tabelas, cron) ==="
for f in "$APP_DIR"/supabase/migrations/*.sql; do
  log "  -> $(basename "$f")"
  docker exec -i supabase-db psql -U supabase_admin -d postgres < "$f" >/dev/null 2>&1 || warn "  (falha parcial em $(basename "$f"))"
done

# ============================================================================
# 6. EVOLUTION API
# ============================================================================
log "=== 6. Evolution API ==="
if [ -f "$APP_DIR/evolution/.env" ]; then
  docker run -d --name evolution-api --restart unless-stopped \
    --network supabase_default \
    -p 8080:8080 \
    --env-file "$APP_DIR/evolution/.env" \
    atendai/evolution-api:latest >/dev/null 2>&1 || warn "Evolution já está no ar ou falhou"
fi

# ============================================================================
# 7. FRONTEND (PWA)
# ============================================================================
log "=== 7. Frontend ==="
mkdir -p /var/www/leadsbooster
cp -r "$APP_DIR/frontend/dist/." /var/www/leadsbooster/ 2>/dev/null || warn "Sem dist pré-gerado"
# Garante o registro do service worker (PWA)
if [ -f /var/www/leadsbooster/index.html ] && ! grep -q registerSW /var/www/leadsbooster/index.html; then
  python3 - <<'PY'
p='/var/www/leadsbooster/index.html'
s=open(p).read()
if 'registerSW.js' not in s and '<script type="module" crossorigin src="/assets/' in s:
    s=s.replace('<script type="module" crossorigin src="/assets/',
                '<script id="vite-plugin-pwa:register-sw" src="/registerSW.js"></script>\n  <script type="module" crossorigin src="/assets/')
    open(p,'w').write(s)
PY
fi

# ============================================================================
# 8. PÓS-INSTALAÇÃO (admin, worker, SMTP, Evolution)
# ============================================================================
log "=== 8. Pós-instalação ==="
if [ -f "$REPO_DIR/pos-install.sh" ]; then
  bash "$REPO_DIR/pos-install.sh" || warn "pos-install falhou (veja o log)"
fi

log ""
log "============================================================"
log "  Instalação concluída!"
log "  Painel:  https://$DOMAIN"
log "  Admin:   $ADMIN_EMAIL / $ADMIN_PASSWORD"
log "============================================================"
log "Próximos passos: configure o SMTP em /admin -> E-mail (SMTP)"
log "                e conecte um WhatsApp em /whatsapp"
