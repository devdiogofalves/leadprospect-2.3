# Instalação — LeadsProspect / Prospecta v2.2

## Visão geral
- **Domínio:** `prospecta.contatte.com.br`
- **Stack:** Supabase self-hosted (Docker) + PWA React/Vite + Evolution API + pg_cron
- **Plataforma auxiliar:** `consulta.contatte.com.br` (API CNPJ própria, systemd)

## 1. Pré-requisitos
- VPS com Docker + Docker Compose
- Nginx + Certbot
- Domínios `prospecta` e `consulta` apontando para o IP da VPS
- Chaves: `JWT_SECRET`, `ANON_KEY`, `SERVICE_ROLE_KEY` (JWTs assinados com o mesmo secret)

## 2. Subir o Supabase
```bash
cd supabase
cp .env.example .env
# edite .env com JWT_SECRET, ANON_KEY, SERVICE_ROLE_KEY, SMTP_*, EVOLUTION_*
docker compose up -d
```

⚠️ O GoTrue precisa das variáveis `GOTRUE_SMTP_*` e do volume `./volumes/auth:/html` para templates pt-BR.

⚠️ A porta `9999` do GoTrue deve estar no **nível do serviço** no `docker-compose.yml`, não dentro de `environment`.

## 3. Banco de dados
Aplique as migrations em ordem:
```bash
for f in supabase/migrations/*.sql; do
  docker exec -i supabase-db psql -U supabase_admin -d postgres -f - < "$f"
done
```
Ou use `supabase/schema.sql` como referência do schema completo.

Migrations da 2.2:
- `009_planos_menu.sql` — menus por plano
- `010_support_attachments.sql` — anexos + PK/replica/publication do Realtime
- `011_handoff_group.sql` — grupo de WhatsApp para handoff humano

## 4. Edge Functions
```bash
docker compose up -d --force-recreate --no-deps functions
```
As functions ficam em `supabase/functions/`. Destacam-se:
- `dispatch-worker` — fila de disparo com anti-ban
- `qualification-worker` — IA + handoff para humano
- `webhook-qualification` — recebe MESSAGES_UPSERT da Evolution
- `enriquecer-lead` / `auto-enriquecer` — CNPJ + sócios + WhatsApp
- `enfileirar-enriquecidos` — coloca leads com WhatsApp confirmado na fila

## 5. Frontend
```bash
cd frontend
npm install
npm run build
cp -r dist/* /var/www/leadsbooster/
# preserve registerSW.js no index.html
```

## 6. Cron jobs (pg_cron)
```sql
SELECT cron.schedule('dispatch-worker','* * * * *', $$select net.http_post(url=>'http://api-gw:8000/functions/v1/dispatch-worker',headers=>'{"Authorization":"Bearer <SERVICE_ROLE_KEY>"}'::jsonb)$$);
```
Repetir para `qualification-worker` e `enriquecimento-worker`.

## 7. Disparos anti-ban
Configurar em `/disparo-humanizado` (tabela `dispatch_settings`):
- delay mín/máx (padrão 10–30 min)
- janela comercial 9–18h
- proxy (opcional)
- limite diário e warm-up

## 8. Handoff para humano
```sql
UPDATE public.dispatch_settings
SET handoff_group_jid = '120363...@g.us'
WHERE user_id = '<uuid>';
```
Quando o lead pedir humano, a conversa vira `handoff`, a IA para e um alerta vai para o grupo.

## 9. Plataforma CNPJ
Ver `cnpj-platform/` e `docs/CONSULTA_CNPNJ.md`.
