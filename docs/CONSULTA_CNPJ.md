# Consulta CNPJ — plataforma separada

- **Domínio:** `consulta.contatte.com.br`
- **Serviço:** `consulta-cnpj.service` (systemd), uvicorn na porta `8099`
- **Proxy:** nginx do Supabase encaminha `172.18.0.1:8099`
- **Fonte dos dados:** OpenCNPJ / Receita Federal (shards NDJSON + Parquet)

## Estrutura
```
cnpj-platform/
  api_lite.py            # FastAPI: /api/cnpj, /api/search, /api/pessoa, auth
  auth.py                # PBKDF2 + token HMAC
  static/                # index.html, login.html, admin.html, guia.html
  scripts/               # build_index.py, build_sqlite_duck.py
  consulta-cnpj.service  # unit systemd
```

## Login
Tabela `public.consulta_users` (no Postgres do Supabase):
- senha com PBKDF2-HMAC-SHA256 (salt)
- perfis `admin` e `user`
- token HMAC com validade de 12h em cookie HttpOnly

Rota inicial: `/login.html`. Admin acessa `/admin.html` para cadastrar/editar/excluir usuários.

## Buscas
- `GET /api/cnpj/{cnpj}` — CNPJ exato
- `GET /api/search?nome=&uf=&municipio=&socio=` — empresas
- `GET /api/pessoa?nome=&cpf=&uf=&municipio=` — pessoa física (sócio)
  - A Receita divulga só os 6 dígitos centrais do CPF (`***345856**`)

## Instalação
```bash
cp cnpj-platform/* /opt/cnpj-api/
cp cnpj-platform/consulta-cnpj.service /etc/systemd/system/
systemctl daemon-reload && systemctl enable --now consulta-cnpj
```
Configure `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` e `CONSULTA_AUTH_SECRET` no unit.

⚠️ A base de dados (123 GB) **não** vai no repositório. Baixe de `https://file.opencnpj.org/releases/receita/data.zip`.
