# LeadsProspect v2.0 — Instalador

Instalação completa do **LeadsProspect** (Supabase self-hosted + Evolution API + frontend PWA) em uma VPS Ubuntu 22.04+.

## Requisitos
- VPS Ubuntu 22.04+ (1 vCPU / 2 GB RAM mín.)
- Domínio apontado para o IP da VPS (A)
- Portas 80/443 livres

## Instalação

```bash
git clone https://github.com/devdiogofalves/instalador_leadprospect_v2.git
cd instalador_leadprospect_v2
DOMAIN=seu.dominio.com.br bash install-v2.sh
```

Ou direto:
```bash
curl -fsSL https://raw.githubusercontent.com/devdiogofalves/instalador_leadprospect_v2/main/install-v2.sh | DOMAIN=seu.dominio.com.br bash
```

## O que este instalador já configura (v2.0)
- **Supabase self-hosted** (db, auth, rest, storage, edge functions, realtime, studio)
- **RLS multi-tenant** (cada cliente só vê os próprios leads/disparos) + acesso admin
- **Constraints únicas** corretas (upserts do painel funcionam)
- **Tabelas**: `google_oauth_config`, `smtp_config`, `user_menu_permissions`
- **Storage**: bucket `knowledge-docs` com policies por usuário
- **E-mails em pt-BR** (templates servidos por `templates-server`) + SMTP configurável em `/admin → E-mail (SMTP)`
- **Workers** (`dispatch-worker`, `qualification-worker`) via pg_cron + cron do host (resposta a cada 15s)
- **Evolution API** (WhatsApp) com webhook integrado ao painel
- **Frontend PWA** (instalável, com botão “Instalar app”)
- **IA**: OpenAI `gpt-4o-mini` + Gemini (fallback), RAG com embeddings, autoagendamento com Google Meet
- **Popups de erro em português**

## Pós-instalação
1. Acesse `https://seu.dominio.com.br`
2. Entre como **admin** (definido na instalação)
3. **/admin → E-mail (SMTP)** — configure o envio (recuperação de senha)
4. **/whatsapp** — conecte um chip
5. **/admin → Google OAuth** — (opcional) configure o Google Calendar

## Estrutura
```
install-v2.sh          # instalador principal
pos-install.sh          # pós-instalação (admin, workers, SMTP)
supabase/
  docker-compose.yml    # stack completa (+ templates-server)
  .env.example
  migrations/           # 001..007 (RLS, constraints, tabelas, cron, RPC)
  functions/            # edge functions (qualification, evolution, admin, etc.)
  templates/            # e-mails em pt-BR
frontend/               # src + dist (build de produção)
evolution/              # .env da Evolution API
scripts/                # worker-tick.sh, apply-smtp.sh
```

## Atualizações futuras
Para atualizar o frontend: reconstrua o `frontend/dist` e copie para `/var/www/leadsbooster`.
Para atualizar as funções: copie as pastas para `/opt/leadsprospect/supabase/functions/` e recrie `supabase-edge-functions`.
