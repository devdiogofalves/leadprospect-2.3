# LeadsProspect 2.3

Versão consolidada do **LeadsProspect** (Supabase self-hosted + Evolution API + PWA) com a
**plataforma própria de consulta de CNPJ** (`consulta.contatte.com.br`) e
**enriquecimento automático dos contatos**.

## Destaques da 2.3

- **Enriquecimento automático** dos leads (1 por minuto):
  1. localiza o **CNPJ pelo nome da empresa** na base da Receita (74,3 milhões);
  2. preenche **sócios, porte, natureza jurídica, telefone e e-mail**;
  3. **confirma o WhatsApp** na Evolution e mostra o número;
  4. se não houver correspondente, **deixa em branco** (nada é inventado).
- **Plataforma de consulta CNPJ** isolada (domínio próprio), com busca por nome, sócio,
  UF, município, CNAE e situação, exportação CSV/Excel e layout responsivo.
- **RLS multi-tenant**, constraints corretas, e-mails em pt-BR (recuperação de senha),
  workers agendados, PWA instalável, IA (OpenAI/Gemini) com RAG.

## Requisitos

- VPS Ubuntu 22.04+ (mínimo 8 vCPU / 8 GB RAM para a base de CNPJ; 362 GB livres recomendados)
- Domínio apontado para o IP (A)
- Portas 80/443 livres

## Instalação

```bash
git clone https://github.com/devdiogofalves/leadprospect-2.3.git
cd leadprospect-2.3
DOMAIN=prospecta.contatte.com.br bash installer/install-v2.sh
```

## Estrutura

```
installer/                 # install-v2.sh, pos-install.sh (instalação automatizada)
docs/INSTALACAO.md         # guia completo de instalação
docs/CONSULTA_CNPJ.md      # plataforma CNPJ separada
supabase/
  docker-compose.yml       # stack completa (+ templates-server + cnpj-api)
  .env.example
  migrations/              # 001..008
  functions/               # 111 edge functions
  templates/               # e-mails pt-BR
frontend/                  # src + dist (PWA)
cnpj-platform/             # API de consulta CNPJ (DuckDB + base da Receita)
  api_lite.py
  static/                  # interface web responsiva
  scripts/build_index.py   # gera os índices Parquet a partir dos shards
  scripts/build_sqlite_duck.py
evolution/                 # .env da Evolution API
scripts/                   # worker-tick.sh, apply-smtp.sh
```

## Plataforma de consulta CNPJ

1. Baixe a base consolidada:
   `https://file.opencnpj.org/releases/receita/data.zip`
2. Extraia os shards `*.ndjson` para `cnpj-platform/shards/`
3. Gere os índices:
   `python3 scripts/build_index.py`
4. Suba o container e aponte `https://consulta.suaempresa.com.br` para ele.

## Enriquecimento

- Worker automático (pg_cron, a cada minuto) processa 1 lead sem CNPJ.
- No painel, o botão **“Enriquecer”** (em *Leads Enriquecidos*) faz a consulta sob demanda.
- Tentativas sem correspondente são registradas (`cnpj_busca_tentada_em`) para não repetir.

## Atualizações

- Frontend: reconstrua `frontend/dist` e publique em `/var/www/leadsbooster`.
- Funções: copie as pastas para `supabase/functions/` e recrie `supabase-edge-functions`.


## v2.3 — novidades

- Suporte: chat em tempo real, anexos e **exclusão de conversa** no `/admin`
- Página **Alterar senha** com opção **Manter logado** no menu Conta
- **Handoff para humano**: detecção ampliada + notificação no grupo WhatsApp (`handoff_group_jid`)
- **Anti-ban**: delays gaussianos 10–30 min, janela comercial, proxy, warm-up, áudio
- **Enfileiramento de enriquecidos** com WhatsApp confirmado (`enfileirar-enriquecidos`)
- Login próprio para `consulta.contatte.com.br` (admin cadastra usuários/senhas)
- Menu por plano (`009_planos_menu.sql`) e configuração de suporte (`010_support_attachments.sql`)

### Configuração inicial do handoff
```sql
UPDATE public.dispatch_settings
SET handoff_group_jid = '120363...@g.us'
WHERE user_id = '<uuid do usuario>';
```


## Estrutura completa (v2.3)

```
.
├── frontend/               # PWA React/Vite + dist pronto
│   ├── src/                # páginas, componentes, hooks, lib
│   └── dist/               # build servido em /var/www/leadsbooster
├── supabase/
│   ├── docker-compose.yml  # stack Docker (auth, db, realtime, storage, functions…)
│   ├── .env.example        # variáveis (sem segredos)
│   ├── schema.sql          # dump schema-only do banco em produção
│   ├── migrations/         # 001..011 (planos, anexos, handoff, enriquecimento…)
│   ├── functions/          # 115 edge functions (Deno)
│   ├── templates/          # e-mails GoTrue pt-BR
│   └── volumes/            # nginx/envoy/kong/pooler/vector (config, sem dados)
├── cnpj-platform/          # API + interface de consulta.contatte.com.br
│   ├── api_lite.py         # FastAPI (CNPJ, busca, pessoa, login/admin)
│   ├── auth.py             # PBKDF2 + HMAC
│   ├── static/             # index, login, admin, guia
│   ├── scripts/            # build_index.py, build_sqlite_duck.py
│   └── consulta-cnpj.service
├── installer/              # scripts de instalação/pós-instalação
├── docs/                   # INSTALACAO.md, CONSULTA_CNPJ.md
└── scripts/                # utilitários
```

## Novidades da 2.3 (detalhe)

- Suporte: **realtime**, anexos privados e **excluir conversa** no `/admin`
- **Alterar senha** no menu Conta, com opção **Manter logado**
- **Handoff para humano**: detecta pedido de atendente e notifica o grupo WhatsApp
- **Anti-ban nos disparos**: delays gaussianos, janela comercial, proxy, warm-up, áudio
- **`enfileirar-enriquecidos`**: leads com WhatsApp confirmado entram na fila de disparo
- **Login próprio** em `consulta.contatte.com.br` com cadastro de usuários pelo admin

## Segurança

Nenhum segredo, chave ou base de dados está versionada. Use `.env.example` como guia.
A base CNPJ (~123 GB) é baixada separadamente (ver `docs/CONSULTA_CNPJ.md`).


## O que é novo na 2.3

- **Cadastro público** (`/cadastro`): nome, e-mail e WhatsApp. Convite por e-mail para definir senha; conta nasce **pausada** e o time é avisado no grupo WhatsApp.
- **Chatbot de ajuda** embutido no painel (sem IA, respostas prontas).
- **Templates de e-mail simplificados** — evitam o erro `550 SPAM` do provedor.
- **Erros traduzidos** para português em todos os popups.
- **Fluxo de convite corrigido** — o link abre “Definir nova senha” em vez de entrar direto.
- Handoff para humano, anti-ban e enriquecimento na fila.

## Instalação sem erros do passado

👉 **Leia `docs/INSTALACAO-V2.3.md` antes de instalar.** Ele documenta cada armadilha já encontrada (JWT, GoTrue 9999, tokens vazios, RLS, GRANTs, `registerSW.js`, crons com placeholder, proxy da consulta CNPJ, Realtime com PK e templates de e-mail).

## Estrutura

```
frontend/            # PWA + build
supabase/
  docker-compose.yml
  .env.example
  schema.sql         # dump schema-only
  migrations/        # 001..012
  functions/         # edge functions (Deno)
  templates/         # e-mails GoTrue pt-BR (simples)
  volumes/           # nginx, envoy, kong, pooler, auth, vector
cnpj-platform/       # API + interface consulta.contatte.com.br
landing/             # LP v2.3 com chatbot embutido
installer/           # scripts de instalação
docs/                # INSTALACAO.md, INSTALACAO-V2.3.md, CONSULTA_CNPJ.md
```

Segredos e a base CNPJ não são versionados.
