# Instalação v2.3 — LeadsProspect / Prospecta

Este guia consolida **todas as correções feitas em produção**. Siga na ordem para evitar os erros que já aconteceram.

## Visão geral

- **Domínio principal:** `prospecta.contatte.com.br`
- **Consulta CNPJ:** `consulta.contatte.com.br` ( porta 8099, systemd)
- **Landing page:** `lp.contatte.com.br` / `b2b.contatte.com.br`
- **Stack:** Supabase self-hosted (Docker) + PWA React/Vite + Evolution API + pg_cron

## 1. Pré-requisitos

- Ubuntu 22.04+ com Docker e Docker Compose
- Nginx + Certbot (ou o proxy do próprio Supabase)
- Domínios com A record apontando para a VPS
- `git`, `curl`, `openssl`, `python3`

## 2. Chaves (JWT)

Gere um `JWT_SECRET` e assine **ANON_KEY** e **SERVICE_ROLE_KEY** com o **mesmo secret**.

⚠️ **Erro do passado:** usar anon key do Supabase Cloud ou assinar as chaves com secrets diferentes causava 401 “Unauthorized” em `/auth/v1/token`.

```bash
openssl rand -hex 32   # JWT_SECRET
```

## 3. Subir o Supabase

```bash
cd supabase
cp .env.example .env
# preencha JWT_SECRET, ANON_KEY, SERVICE_ROLE_KEY, SMTP_*, EVOLUTION_*
docker compose up -d
```

⚠️ **Erro do passado:** a porta `9999` do GoTrue tem que estar no **nível do serviço** no `docker-compose.yml`, não dentro de `environment`.

⚠️ **Erro do passado:** `auth.users` com colunas de token (`confirmation_token`, etc.) em `NULL` fazia o GoTrue falhar em runtime. Use **string vazia** `''`.

## 4. Banco de dados

Aplique as migrations em ordem (`001` → `012`) ou use `supabase/schema.sql` como referência.

⚠️ **Erro do passado:** RLS de admin com verificação de e-mail quebrava ao trocar o e-mail do admin. Use `has_role(auth.uid(), 'admin')`.

⚠️ **Erro do passado:** `user_api_keys` e `user_integrations` sem `GRANT SELECT,INSERT,UPDATE,DELETE TO authenticated` — as functions falhavam silenciosamente.

## 5. Edge Functions

```bash
docker compose up -d --force-recreate --no-deps functions
```

Functions importantes da 2.3:
- `cadastro-publico` — cadastro com convite por e-mail (conta nasce pausada)
- `ajuda-chat` — chatbot sem IA (respostas prontas)
- `send-email-lead` — envio de e-mail para leads via SMTP
- `dispatch-worker` / `qualification-worker` / `worker-enriquecer`
- `enfileirar-enriquecidos` — WhatsApp confirmado entra na fila

## 6. Templates de e-mail

Os templates em `supabase/templates/` são **simples de propósito**.

⚠️ **Erro do passado:** templates HTML pesados eram classificados como SPAM pelo provedor (`550 This message was classified as SPAM`). Não volte a colocar HTML complexo, imagens remotas ou many links.

Monte no GoTrue com o volume:

```yaml
auth:
  volumes:
    - ./volumes/auth:/html
```

⚠️ **Erro do passado:** alterar o `.env` sem recriar o container do auth não aplicava nada. Sempre:

```bash
docker compose up -d --force-recreate --no-deps auth
```

## 7. SMTP

Configure em `/admin → E-mail (SMTP)`:
- Host: `contatte.com.br`
- Porta: **465 (SSL)**
- Usuário: `noreply@contatte.com.br`
- From: `noreply@contatte.com.br`

⚠️ **Erro do passado:** porta 587 com a senha antiga falhava com `535 Incorrect authentication data`. Na 465 a autenticação funciona.

## 8. Frontend

```bash
cd frontend
npm install
npm run build
cp -r dist/* /var/www/leadsbooster/
```

⚠️ **Erro do passado:** o build sobrescrevia `index.html` e removia o `registerSW.js`. O instalador já corrige isso — se fizer manual, reinsira:

```html
<script id="vite-plugin-pwa:register-sw" src="/registerSW.js"></script>
```

## 9. Crons (pg_cron)

Jobs: `dispatch-worker`, `qualification-worker`, `enriquecimento-worker` (a cada minuto) e `auto-prospect` (a cada 30 min).

⚠️ **Erro do passado:** o service role key estava placeholder `REPLACE_SRK` no cron. Confira com:

```sql
SELECT jobname, command LIKE '%REPLACE_SRK%' FROM cron.job;
```

## 10. Consulta CNPJ (segunda plataforma)

```bash
cp -r cnpj-platform/* /opt/cnpj-api/
cp cnpj-platform/consulta-cnpj.service /etc/systemd/system/
systemctl daemon-reload && systemctl enable --now consulta-cnpj
```

Configure no unit: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `CONSULTA_AUTH_SECRET`, `CNPJ_INTERNAL_TOKEN`.

⚠️ **Erro do passado:** as edge functions chamavam `/api/search` sem token depois que o login foi adicionado → 401. Use o header `X-Internal-Token` com `CNPJ_INTERNAL_TOKEN`.

⚠️ **Erro do passado:** proxy do domínio apontava para o LeadsProspect. Deve ser `proxy_pass http://172.18.0.1:8099;`.

A base CNPJ (~123 GB) **não** vai no repositório. Baixe de `https://file.opencnpj.org/releases/receita/data.zip`.

## 11. Realtime do suporte

```sql
ALTER TABLE public.support_messages ADD PRIMARY KEY (id);
ALTER TABLE public.support_messages REPLICA IDENTITY FULL;
ALTER PUBLICATION supabase_realtime ADD TABLE public.support_messages;
```
Depois reinicie o Realtime.

⚠️ **Erro do passado:** sem PK, o Realtime retornava `Error 400: no primary key`.

## 12. Verificação final

- `/auth` → login funciona
- `/cadastro` → convite chega e o link abre “Definir nova senha”
- “Esqueci minha senha” → HTTP 200 e e-mail recebido
- `/admin → Clientes` → novo cliente aparece como `paused`
- `consulta.contatte.com.br` → login e busca por CNPJ
- Suporte → mensagem aparece sem recarregar

## Novidades da 2.3

- Cadastro público com convite e conta pausada
- Aviso de novo cliente no grupo WhatsApp
- Chatbot de ajuda embutido no painel
- Templates de e-mail simplificados (anti-spam)
- Erros traduzidos para português
- Fluxo de convite → definir senha corrigido
- Handoff para humano com grupo configurado
- Anti-ban nos disparos (delays, janela, proxy, áudio)
- Enfileiramento de leads enriquecidos com WhatsApp confirmado
